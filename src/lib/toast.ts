import { createElement } from "react";
import { CircleAlert, CircleCheck, X } from "lucide-react";
import toast from "react-hot-toast";

type ToastKind = "success" | "error";

const visibleToastIds: string[] = [];

function hash(value: string) {
  let result = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return (result >>> 0).toString(36);
}

function messageFrom(error: unknown): string {
  if (typeof error === "string") return error;
  if (!error || typeof error !== "object") return "";

  const value = error as {
    message?: unknown;
    detail?: unknown;
    response?: { detail?: unknown; message?: unknown; data?: { detail?: unknown; message?: unknown } };
  };
  const candidates = [
    value.response?.data?.detail,
    value.response?.data?.message,
    value.response?.detail,
    value.response?.message,
    value.detail,
    value.message,
  ];
  return candidates.find((candidate): candidate is string => typeof candidate === "string" && !!candidate.trim()) ?? "";
}

function isUnsafeMessage(message: string) {
  const trimmed = message.trim();
  if (trimmed.length > 120) return true;
  if ((trimmed.match(/,/g)?.length ?? 0) >= 5) return true;
  if (/^(?:\{|\[)|(?:\}|\])$/.test(trimmed) || /^[\[{]/.test(trimmed)) return true;
  if (/\n\s*at\s|\bat\s+[^\n]+\([^\n]+:\d+:\d+\)/i.test(trimmed)) return true;
  try {
    JSON.parse(trimmed);
    return true;
  } catch {
    return false;
  }
}

function renderToast(kind: ToastKind, message: string, id: string) {
  const isError = kind === "error";
  return toast.custom(
    (item) =>
      createElement(
        "div",
        {
          role: isError ? "alert" : "status",
          className: `pointer-events-auto flex w-[min(360px,calc(100vw-2rem))] items-start gap-3 rounded-lg border px-3 py-2.5 shadow-lg ${isError ? "border-loss/30 bg-surface text-heading" : "border-gain/30 bg-surface text-heading"}`,
        },
        createElement(isError ? CircleAlert : CircleCheck, {
          size: 18,
          className: `mt-0.5 shrink-0 ${isError ? "text-loss" : "text-gain"}`,
          "aria-hidden": true,
        }),
        createElement("p", { className: "line-clamp-2 min-w-0 flex-1 break-words text-sm leading-5" }, message),
        createElement(
          "button",
          {
            type: "button",
            "aria-label": "Dismiss notification",
            onClick: () => toast.dismiss(item.id),
            className: "-mr-1 inline-flex size-7 shrink-0 items-center justify-center rounded text-muted transition-colors hover:bg-surface-hover hover:text-heading focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
          },
          createElement(X, { size: 16, "aria-hidden": true }),
        ),
      ),
    { id, duration: isError ? 6000 : 4000 },
  );
}

function show(kind: ToastKind, message: string) {
  const id = `notice:${kind}:${hash(message)}`;
  const existing = visibleToastIds.indexOf(id);
  if (existing >= 0) visibleToastIds.splice(existing, 1);
  while (visibleToastIds.length >= 3) {
    const oldest = visibleToastIds.shift();
    if (oldest) toast.remove(oldest);
  }
  visibleToastIds.push(id);
  renderToast(kind, message, id);
}

export function showSuccess(message: string, title?: string) {
  show("success", title ? `${title}: ${message}` : message);
}

export function showError(error: unknown, fallback: string) {
  console.error("Request failed:", error);
  const message = messageFrom(error).trim();
  show("error", !message || isUnsafeMessage(message) ? fallback : message);
}
