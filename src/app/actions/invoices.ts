"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/server/lib/session";
import {
  confirmInvoice,
  bulkConfirm,
  cancelInvoice,
  recordPayment,
  voidPayment,
  sendInvoice,
} from "@/server/modules/invoices";
import { PaymentMethod } from "@/generated/prisma/enums";
import { toOkError, toOkSuccess } from "./shared";

export async function confirmInvoiceAction(invoiceId: string) {
  const session = await requireSession();
  try {
    const result = await confirmInvoice(session, { invoiceId });
    revalidatePath("/admin/invoices");
    revalidatePath(`/admin/invoices/${invoiceId}`);
    return toOkSuccess(result);
  } catch (err: unknown) {
    return toOkError(err, "Failed to confirm invoice");
  }
}

export async function bulkConfirmAction(invoiceIds: string[]) {
  const session = await requireSession();
  try {
    const result = await bulkConfirm(session, { invoiceIds });
    revalidatePath("/admin/invoices");
    return toOkSuccess(result);
  } catch (err: unknown) {
    return toOkError(err, "Bulk confirm failed");
  }
}

export async function cancelInvoiceAction(invoiceId: string, reason?: string) {
  const session = await requireSession();
  try {
    const result = await cancelInvoice(session, { invoiceId, reason });
    revalidatePath("/admin/invoices");
    revalidatePath(`/admin/invoices/${invoiceId}`);
    return toOkSuccess(result);
  } catch (err: unknown) {
    return toOkError(err, "Failed to cancel invoice");
  }
}

export async function recordPaymentAction(formData: FormData) {
  const session = await requireSession();
  const invoiceId = formData.get("invoiceId")?.toString() || "";
  const method = formData.get("method")?.toString() as PaymentMethod;
  const amountStr = formData.get("amount")?.toString() || "0";
  const amount = parseInt(amountStr, 10);
  const paidOnStr = formData.get("paidOn")?.toString();
  const paidOn = paidOnStr ? new Date(`${paidOnStr}T00:00:00.000Z`) : undefined;
  const note = formData.get("note")?.toString();

  try {
    const result = await recordPayment(session, {
      invoiceId,
      method,
      amount,
      paidOn,
      note,
    });
    revalidatePath("/admin/invoices");
    revalidatePath(`/admin/invoices/${invoiceId}`);
    return toOkSuccess(result);
  } catch (err: unknown) {
    return toOkError(err, "Failed to record payment");
  }
}

export async function voidPaymentAction(paymentId: string, note: string) {
  const session = await requireSession();
  try {
    const result = await voidPayment(session, { paymentId, note });
    revalidatePath("/admin/invoices");
    return toOkSuccess(result);
  } catch (err: unknown) {
    return toOkError(err, "Failed to void payment");
  }
}

export async function sendInvoiceAction(invoiceId: string) {
  const session = await requireSession();
  try {
    const result = await sendInvoice(session, { invoiceId });
    revalidatePath("/admin/invoices");
    revalidatePath(`/admin/invoices/${invoiceId}`);
    return toOkSuccess(result);
  } catch (err: unknown) {
    return toOkError(err, "Failed to send invoice");
  }
}

