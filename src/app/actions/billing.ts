"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/server/lib/session";
import { runBilling, previewBilling } from "@/server/modules/billing";
import { toOkError, toOkSuccess } from "./shared";

export async function runBillingAction(formData: FormData) {
  const session = await requireSession();
  const asOfDateStr = formData.get("asOfDate")?.toString();
  const asOfDate = asOfDateStr ? new Date(`${asOfDateStr}T00:00:00.000Z`) : undefined;

  try {
    const result = await runBilling(session, { asOfDate });
    revalidatePath("/admin/billing");
    revalidatePath("/admin/subscriptions");
    return toOkSuccess(result);
  } catch (err: unknown) {
    return toOkError(err, "Failed to run billing");
  }
}

export async function previewBillingAction(asOfDateStr?: string) {
  const session = await requireSession();
  const asOfDate = asOfDateStr ? new Date(`${asOfDateStr}T00:00:00.000Z`) : undefined;

  try {
    const result = await previewBilling(session, { asOfDate });
    return toOkSuccess(result);
  } catch (err: unknown) {
    return toOkError(err, "Failed to preview billing");
  }
}

