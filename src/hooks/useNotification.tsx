import { showError, showSuccess } from "@/lib/toast";

/** Backwards-compatible wrappers; notifications are rendered by the shared toast helper. */
export const showSuccessNotification = (message: string, options?: { title?: string }) =>
  showSuccess(message, options?.title);

export const showErrorNotification = (message: string, options?: { title?: string }) =>
  showError(message, options?.title ? `${options.title}. Please try again.` : "Something went wrong. Please try again.");
