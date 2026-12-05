"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/server/lib/session";
import * as subService from "@/server/modules/subscriptions/service";
import {
  createBlankSubscriptionSchema,
  createFromTemplateSchema,
  updateDraftSubscriptionSchema,
  transitionSubscriptionSchema,
  createTemplateSchema,
  updateTemplateSchema,
} from "@/server/modules/subscriptions/schema";
import { extractFieldErrors, toActionError, type ActionState } from "./shared";

export type { ActionState };

export async function createBlankSubscriptionAction(
  _prevState: ActionState | null,
  payload: unknown
): Promise<ActionState> {
  const session = await requireSession();
  const parsed = createBlankSubscriptionSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      success: false,
      error: "Validation failed",
      fieldErrors: extractFieldErrors(parsed.error, { fullPath: true, keepFirst: false }),
    };
  }

  try {
    const sub = await subService.createSubscriptionBlank(session, parsed.data);
    revalidatePath("/admin/subscriptions");
    return { success: true, data: sub };
  } catch (err) {
    return toActionError(err);
  }
}

export async function createFromTemplateAction(
  _prevState: ActionState | null,
  payload: unknown
): Promise<ActionState> {
  const session = await requireSession();
  const parsed = createFromTemplateSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      success: false,
      error: "Validation failed",
      fieldErrors: extractFieldErrors(parsed.error, { fullPath: true, keepFirst: false }),
    };
  }

  try {
    const sub = await subService.createSubscriptionFromTemplate(session, parsed.data);
    revalidatePath("/admin/subscriptions");
    return { success: true, data: sub };
  } catch (err) {
    return toActionError(err);
  }
}

export async function updateDraftSubscriptionAction(
  id: string,
  payload: unknown
): Promise<ActionState> {
  const session = await requireSession();
  const parsed = updateDraftSubscriptionSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      success: false,
      error: "Validation failed",
      fieldErrors: extractFieldErrors(parsed.error, { fullPath: true, keepFirst: false }),
    };
  }

  try {
    const sub = await subService.updateDraftSubscription(session, id, parsed.data);
    revalidatePath(`/admin/subscriptions/${id}`);
    revalidatePath("/admin/subscriptions");
    return { success: true, data: sub };
  } catch (err) {
    return toActionError(err);
  }
}

export async function deleteDraftSubscriptionAction(id: string): Promise<ActionState> {
  const session = await requireSession();
  try {
    await subService.deleteDraftSubscription(session, id);
    revalidatePath("/admin/subscriptions");
    return { success: true };
  } catch (err) {
    return toActionError(err);
  }
}

export async function transitionSubscriptionAction(
  payload: unknown
): Promise<ActionState> {
  const session = await requireSession();
  const parsed = transitionSubscriptionSchema.safeParse(payload);
  if (!parsed.success) {
    return { success: false, error: "Invalid transition parameters" };
  }

  try {
    const sub = await subService.transitionSubscription(session, parsed.data);
    revalidatePath(`/admin/subscriptions/${parsed.data.subscriptionId}`);
    revalidatePath("/admin/subscriptions");
    return { success: true, data: sub };
  } catch (err) {
    return toActionError(err);
  }
}

export async function createQuotationTemplateAction(
  _prevState: ActionState | null,
  payload: unknown
): Promise<ActionState> {
  const session = await requireSession();
  const parsed = createTemplateSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      success: false,
      error: "Validation failed",
      fieldErrors: extractFieldErrors(parsed.error, { fullPath: true, keepFirst: false }),
    };
  }

  try {
    const tmpl = await subService.createQuotationTemplate(session, parsed.data);
    revalidatePath("/admin/subscriptions");
    return { success: true, data: tmpl };
  } catch (err) {
    return toActionError(err);
  }
}

export async function updateQuotationTemplateAction(
  id: string,
  payload: unknown
): Promise<ActionState> {
  const session = await requireSession();
  const parsed = updateTemplateSchema.safeParse(payload);
  if (!parsed.success) {
    return { success: false, error: "Validation failed" };
  }

  try {
    const tmpl = await subService.updateQuotationTemplate(session, id, parsed.data);
    revalidatePath("/admin/subscriptions");
    return { success: true, data: tmpl };
  } catch (err) {
    return toActionError(err);
  }
}

