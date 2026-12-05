"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/server/lib/session";
import * as customerService from "@/server/modules/customers/service";
import {
  createCustomerSchema,
  updateCustomerSchema,
} from "@/server/modules/customers/schema";
import { extractFieldErrors, toActionError, type ActionState } from "./shared";

export type { ActionState };

export async function createCustomerAction(
  _prevState: ActionState | null,
  formData: FormData
): Promise<ActionState> {
  const session = await requireSession();
  const rawData = Object.fromEntries(formData.entries());
  const parsed = createCustomerSchema.safeParse(rawData);

  if (!parsed.success) {
    return {
      success: false,
      error: "Please fix the validation errors.",
      fieldErrors: extractFieldErrors(parsed.error),
    };
  }

  try {
    const customer = await customerService.createCustomer(session, parsed.data);
    revalidatePath("/admin/customers");
    return { success: true, data: customer };
  } catch (err) {
    return toActionError(err);
  }
}

export async function updateCustomerAction(
  _prevState: ActionState | null,
  formData: FormData
): Promise<ActionState> {
  const session = await requireSession();
  const rawData = Object.fromEntries(formData.entries());
  const id = rawData.id?.toString();

  if (!id) {
    return { success: false, error: "Customer ID is required" };
  }

  const parsed = updateCustomerSchema.safeParse({
    name: rawData.name,
    email: rawData.email,
    phone: rawData.phone,
    billingAddress: rawData.billingAddress,
    isActive: rawData.isActive === "true" ? true : rawData.isActive === "false" ? false : undefined,
  });

  if (!parsed.success) {
    return {
      success: false,
      error: "Please fix the validation errors.",
      fieldErrors: extractFieldErrors(parsed.error),
    };
  }

  try {
    const updated = await customerService.updateCustomer(session, id, parsed.data);
    revalidatePath("/admin/customers");
    return { success: true, data: updated };
  } catch (err) {
    return toActionError(err);
  }
}

