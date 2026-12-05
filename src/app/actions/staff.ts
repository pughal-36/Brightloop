"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/server/lib/session";
import * as staffService from "@/server/modules/staff/service";
import { createStaffSchema, deactivateStaffSchema } from "@/server/modules/staff/schema";
import { extractFieldErrors, toActionError, type ActionState } from "./shared";

export type { ActionState };

export async function createStaffAction(
  _prevState: ActionState | null,
  formData: FormData
): Promise<ActionState> {
  const session = await requireSession();
  const rawData = Object.fromEntries(formData.entries());
  const parsed = createStaffSchema.safeParse(rawData);

  if (!parsed.success) {
    return {
      success: false,
      error: "Please fix the validation errors.",
      fieldErrors: extractFieldErrors(parsed.error),
    };
  }

  try {
    const result = await staffService.createStaff(session, parsed.data);
    revalidatePath("/admin/staff");
    return {
      success: true,
      data: result,
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function deactivateStaffAction(
  _prevState: ActionState | null,
  formData: FormData
): Promise<ActionState> {
  const session = await requireSession();
  const rawData = Object.fromEntries(formData.entries());
  const parsed = deactivateStaffSchema.safeParse(rawData);

  if (!parsed.success) {
    return { success: false, error: "Invalid user ID" };
  }

  try {
    await staffService.deactivateStaff(session, parsed.data);
    revalidatePath("/admin/staff");
    return { success: true };
  } catch (err) {
    return toActionError(err);
  }
}

