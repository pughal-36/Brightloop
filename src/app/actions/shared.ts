import type { ZodError } from "zod";
import { AppError } from "@/server/errors";

export interface ActionState<T = unknown> {
  success?: boolean;
  data?: T;
  error?: string;
  fieldErrors?: Record<string, string>;
  locked?: boolean;
}

export function extractFieldErrors(
  error: ZodError,
  options: { fullPath?: boolean; keepFirst?: boolean } = {}
): Record<string, string> {
  const { fullPath = false, keepFirst = true } = options;
  const fieldErrors: Record<string, string> = {};

  for (const issue of error.issues) {
    const fieldName = fullPath
      ? issue.path.join(".") || "form"
      : issue.path[0]?.toString() || "form";

    if (!keepFirst || !fieldErrors[fieldName]) {
      fieldErrors[fieldName] = issue.message;
    }
  }

  return fieldErrors;
}

export function getErrorMessage(err: unknown, fallback = "An unexpected error occurred."): string {
  return err instanceof Error ? err.message : fallback;
}

export function toActionError(err: unknown): ActionState<never> {
  if (err instanceof AppError) {
    return { success: false, error: err.message };
  }
  return { success: false, error: "An unexpected error occurred." };
}

export type OkResult<T> =
  | { ok: true; data: T; error?: never }
  | { ok: false; error: string; data?: never };

export function toOkSuccess<T>(data: T): OkResult<T> {
  return { ok: true, data };
}

export function toOkError(err: unknown, fallback: string): OkResult<never> {
  return { ok: false, error: getErrorMessage(err, fallback) };
}
