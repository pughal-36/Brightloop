"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/server/lib/session";
import { parseRupeesToPaise } from "@/lib/money";
import { DiscountType } from "@/generated/prisma/client";
import * as discountService from "@/server/modules/discounts/service";
import { createDiscountSchema } from "@/server/modules/discounts/schema";
import {
  extractFieldErrors,
  getErrorMessage,
  toActionError,
  type ActionState,
} from "./shared";

export type { ActionState };

export async function createDiscountAction(
  _prevState: ActionState | null,
  formData: FormData
): Promise<ActionState> {
  const session = await requireSession();
  const rawData = Object.fromEntries(formData.entries());

  let value = 0;
  try {
    if (rawData.type === DiscountType.FIXED) {
      value = parseRupeesToPaise(rawData.valueRupees?.toString() || "0");
    } else {
      const pct = parseFloat(rawData.valuePercent?.toString() || "0");
      value = Math.round(pct * 100);
    }
  } catch (err) {
    return { success: false, error: getErrorMessage(err) };
  }

  let minPurchase: number | null = null;
  if (rawData.minPurchaseRupees && rawData.minPurchaseRupees.toString().trim() !== "") {
    try {
      minPurchase = parseRupeesToPaise(rawData.minPurchaseRupees.toString());
    } catch (err) {
      return { success: false, error: getErrorMessage(err) };
    }
  }

  const productIdsRaw = formData.getAll("productIds");
  const productIds =
    productIdsRaw.length > 0 ? productIdsRaw.map((p) => p.toString()) : undefined;

  const parsed = createDiscountSchema.safeParse({
    name: rawData.name,
    type: rawData.type,
    value,
    minPurchase,
    minQty: rawData.minQty ? parseInt(rawData.minQty.toString(), 10) : null,
    startDate: rawData.startDate,
    endDate: rawData.endDate,
    usageLimit: rawData.usageLimit ? parseInt(rawData.usageLimit.toString(), 10) : undefined,
    scope: rawData.scope,
    productIds,
  });

  if (!parsed.success) {
    return {
      success: false,
      error: "Validation failed",
      fieldErrors: extractFieldErrors(parsed.error, { keepFirst: false }),
    };
  }

  try {
    const disc = await discountService.createDiscount(session, parsed.data);
    revalidatePath("/admin/discounts");
    return { success: true, data: disc };
  } catch (err) {
    return toActionError(err);
  }
}

export async function deactivateDiscountAction(
  _prevState: ActionState | null,
  formData: FormData
): Promise<ActionState> {
  const session = await requireSession();
  const id = formData.get("id")?.toString();
  if (!id) {
    return { success: false, error: "Discount ID is required" };
  }

  try {
    await discountService.deactivateDiscount(session, id);
    revalidatePath("/admin/discounts");
    return { success: true };
  } catch (err) {
    return toActionError(err);
  }
}
