import type { ReactNode } from "react";

export default function BlurredEmptyState({
  title,
  description,
  icon,
  children,
}: {
  title: string;
  description?: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="relative flex min-h-0 w-full min-w-0 flex-1">
      <div
        aria-hidden="true"
        className="relative min-h-0 w-full flex-1 blur-[5px] opacity-75 pointer-events-none select-none"
      >
        {children}
      </div>
      <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 p-4 text-center">
        <span aria-hidden="true" className="text-muted">{icon}</span>
        <h4 className="text-base font-semibold text-heading">{title}</h4>
        {description && <p className="max-w-xs text-sm text-muted">{description}</p>}
      </div>
    </div>
  );
}
