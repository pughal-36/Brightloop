import "server-only";
import { AppError } from "@/server/errors";
import { requireRole, type Session } from "@/server/lib/session";
import { Role, DiscountScope, DiscountType } from "@/generated/prisma/client";
import { percentOf } from "@/lib/money";
import { getTodayDateString } from "@/lib/dates";
import { findProductById } from "@/server/modules/catalog/repo";
import {
  createDiscountRecord,
  updateDiscountRecord,
  deactivateDiscountRecord,
  findDiscountById,
  listDiscountRecords,
  listActiveDiscountsForEvaluation,
} from "./repo";
import {
  createDiscountSchema,
  updateDiscountSchema,
  listDiscountsSchema,
  type LineForDiscount,
  type DiscountCandidate,
  type BestDiscountResult,
} from "./schema";

function toDateString(d: Date | string): string {
  if (typeof d === "string") {
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
    return new Date(d).toISOString().slice(0, 10);
  }
  return getTodayDateString(d);
}

/**
 * Pure evaluation function for discounts.
 * ZERO database access. Pure synchronous function.
 * Follows spec 06:
 * - Best single discount: largest amount, never stacks.
 * - Dates: today within [startDate, endDate].
 * - Limit: usedCount < usageLimit.
 * - Thresholds: minPurchase and minQty.
 * - Scope: SUBSCRIPTION includes planFee and whole subtotal;
 *          PRODUCTS applies only to matching products and never to planFee.
 * - Fixed discounts never exceed the base amount.
 */
export function evaluateBestDiscount(
  arg1:
    | LineForDiscount[]
    | {
        subscriptionLines?: LineForDiscount[];
        lines?: LineForDiscount[];
        planFee?: number;
        date?: Date | string;
        candidateDiscounts?: DiscountCandidate[];
        discounts?: DiscountCandidate[];
      }
    | { planFee: number; lines?: LineForDiscount[] },
  arg2?: number | LineForDiscount[] | DiscountCandidate[],
  arg3?: Date | string | DiscountCandidate[],
  arg4?: DiscountCandidate[]
): BestDiscountResult | null {
  let lines: LineForDiscount[] = [];
  let planFee = 0;
  let date: Date | string = new Date();
  let candidateDiscounts: DiscountCandidate[] = [];

  // Parse polymorphic arguments
  if (Array.isArray(arg1)) {
    lines = arg1;
    if (typeof arg2 === "number") {
      planFee = arg2;
      if (arg3 instanceof Date || typeof arg3 === "string") {
        date = arg3;
        if (Array.isArray(arg4)) {
          candidateDiscounts = arg4;
        }
      } else if (Array.isArray(arg3)) {
        candidateDiscounts = arg3;
      }
    }
  } else if (arg1 && typeof arg1 === "object") {
    if ("subscriptionLines" in arg1 && Array.isArray(arg1.subscriptionLines)) {
      lines = arg1.subscriptionLines;
    } else if ("lines" in arg1 && Array.isArray(arg1.lines)) {
      lines = arg1.lines;
    }
    if ("planFee" in arg1 && typeof arg1.planFee === "number") {
      planFee = arg1.planFee;
    }
    if ("date" in arg1 && arg1.date) {
      date = arg1.date;
    }
    if ("candidateDiscounts" in arg1 && Array.isArray(arg1.candidateDiscounts)) {
      candidateDiscounts = arg1.candidateDiscounts;
    } else if ("discounts" in arg1 && Array.isArray(arg1.discounts)) {
      candidateDiscounts = arg1.discounts;
    }

    // Support evaluateBestDiscount(subscription, lines, date, discounts)
    if (Array.isArray(arg2)) {
      lines = arg2 as LineForDiscount[];
    }
    if (arg3 instanceof Date || typeof arg3 === "string") {
      date = arg3;
    }
    if (Array.isArray(arg4)) {
      candidateDiscounts = arg4;
    }
  }

  if (!candidateDiscounts || candidateDiscounts.length === 0) {
    return null;
  }

  const evalDateStr = toDateString(date);

  let bestResult: BestDiscountResult | null = null;

  for (const disc of candidateDiscounts) {
    if (!disc.isActive) {
      continue;
    }

    if (disc.usedCount >= disc.usageLimit) {
      continue;
    }

    const startStr = toDateString(disc.startDate);
    const endStr = toDateString(disc.endDate);
    if (evalDateStr < startStr || evalDateStr > endStr) {
      continue;
    }

    let baseAmount = 0;
    let applicableQty = 0;

    if (disc.scope === DiscountScope.SUBSCRIPTION) {
      const linesAmount = lines.reduce((sum, l) => sum + l.amount, 0);
      baseAmount = linesAmount + planFee;
      applicableQty = lines.reduce((sum, l) => sum + l.qty, 0);
    } else if (disc.scope === DiscountScope.PRODUCTS) {
      const allowedProductIds =
        disc.productIds ||
        (disc.products ? disc.products.map((p) => p.productId) : []);

      const matchingLines = lines.filter((l) => allowedProductIds.includes(l.productId));
      if (matchingLines.length === 0) {
        continue;
      }

      baseAmount = matchingLines.reduce((sum, l) => sum + l.amount, 0);
      applicableQty = matchingLines.reduce((sum, l) => sum + l.qty, 0);
    } else {
      continue;
    }

    if (disc.minPurchase != null && baseAmount < disc.minPurchase) {
      continue;
    }

    if (disc.minQty != null && applicableQty < disc.minQty) {
      continue;
    }

    if (baseAmount <= 0) {
      continue;
    }

    // Calculate discount amount in paise
    let calculatedAmount = 0;
    if (disc.type === DiscountType.FIXED) {
      // Fixed discount in paise, never exceeds the base amount
      calculatedAmount = Math.min(disc.value, baseAmount);
    } else if (disc.type === DiscountType.PERCENT) {
      // Percent discount in basis points (e.g. 1000 = 10.00%)
      calculatedAmount = percentOf(baseAmount, disc.value / 100);
    }

    if (calculatedAmount <= 0) {
      continue;
    }

    // Pick single best (largest amount)
    if (!bestResult || calculatedAmount > bestResult.amount) {
      bestResult = {
        discount: disc,
        discountId: disc.id,
        amount: calculatedAmount,
        scope: disc.scope,
        baseAmount,
      };
    }
  }

  return bestResult;
}

async function validateDiscountProducts(productIds?: string[]) {
  if (!productIds) return;
  for (const pid of productIds) {
    const product = await findProductById(pid);
    if (!product) {
      throw new AppError("VALIDATION", 422, `Product ${pid} not found`);
    }
  }
}

export async function createDiscount(session: Session, rawInput: unknown) {
  requireRole(session, Role.ADMIN);

  const input = createDiscountSchema.parse(rawInput);

  if (input.scope === DiscountScope.PRODUCTS) {
    await validateDiscountProducts(input.productIds);
  }

  return createDiscountRecord({
    name: input.name.trim(),
    type: input.type,
    value: input.value,
    minPurchase: input.minPurchase,
    minQty: input.minQty,
    startDate: input.startDate,
    endDate: input.endDate,
    usageLimit: input.usageLimit,
    scope: input.scope,
    productIds: input.productIds,
  });
}

export async function updateDiscount(
  session: Session,
  id: string,
  rawInput: unknown
) {
  requireRole(session, Role.ADMIN);

  const input = updateDiscountSchema.parse(rawInput);
  const existing = await findDiscountById(id);
  if (!existing) {
    throw new AppError("NOT_FOUND", 404, "Discount not found");
  }

  await validateDiscountProducts(input.productIds);

  return updateDiscountRecord(id, {
    name: input.name ? input.name.trim() : undefined,
    type: input.type,
    value: input.value,
    minPurchase: input.minPurchase,
    minQty: input.minQty,
    startDate: input.startDate,
    endDate: input.endDate,
    usageLimit: input.usageLimit,
    scope: input.scope,
    isActive: input.isActive,
    productIds: input.productIds,
  });
}

export async function deactivateDiscount(session: Session, id: string) {
  requireRole(session, Role.ADMIN);

  const existing = await findDiscountById(id);
  if (!existing) {
    throw new AppError("NOT_FOUND", 404, "Discount not found");
  }

  return deactivateDiscountRecord(id);
}

export async function getDiscount(session: Session, id: string) {
  requireRole(session, Role.ADMIN, Role.STAFF);

  const discount = await findDiscountById(id);
  if (!discount) {
    throw new AppError("NOT_FOUND", 404, "Discount not found");
  }

  return discount;
}

export async function listDiscounts(session: Session, rawInput?: unknown) {
  requireRole(session, Role.ADMIN, Role.STAFF);

  const input = listDiscountsSchema.parse(rawInput ?? {});
  const { items, total } = await listDiscountRecords(input);

  return {
    items,
    total,
    page: input.page,
    pageSize: input.pageSize,
    totalPages: Math.ceil(total / input.pageSize),
  };
}

export async function evaluateDiscountsFromDb(
  session: Session,
  subscriptionLines: LineForDiscount[],
  planFee: number,
  date: Date = new Date()
) {
  requireRole(session, Role.ADMIN, Role.STAFF, Role.CUSTOMER);
  const activeDiscounts = await listActiveDiscountsForEvaluation();
  return evaluateBestDiscount(subscriptionLines, planFee, date, activeDiscounts);
}
