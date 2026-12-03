"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { DashboardStatValueSkeleton, OverviewStatValueSkeleton } from "@/components/skeletons";

const TONES = {
  green: "bg-emerald-100 text-emerald-900 dark:bg-primary-soft dark:text-primary-soft-text",
  amber: "bg-amber-100 text-amber-900 dark:bg-primary-soft dark:text-primary-soft-text",
  pink: "bg-pink-100 text-pink-900 dark:bg-primary-soft dark:text-primary-soft-text",
  purple: "bg-purple-100 text-purple-900 dark:bg-primary-soft dark:text-primary-soft-text",
  blue: "bg-sky-100 text-sky-900 dark:bg-primary-soft dark:text-primary-soft-text",
} as const;
type Tone = keyof typeof TONES;

const OVERVIEW_COLORS = {
  blue: { pill: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300" },
  pink: { pill: "bg-pink-100 text-pink-700 dark:bg-pink-500/15 dark:text-pink-300" },
  emerald: { pill: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
  purple: { pill: "bg-purple-100 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300" },
  red: { pill: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300" },
  orange: { pill: "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300" },
  violet: { pill: "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300" },
  amber: { pill: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
  teal: { pill: "bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300" },
  sky: { pill: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300" },
  indigo: { pill: "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300" },
  green: { pill: "bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300" },
} as const;

type OverviewColor = keyof typeof OVERVIEW_COLORS;

type OverviewProps = {
  title: string;
  value: ReactNode;
  subtext?: ReactNode;
  icon: ReactNode;
  color: OverviewColor;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  compact?: boolean;
  wrapSubtext?: boolean;
};

type DashboardProps = {
  title: string;
  icon: ReactNode;
  tone: Tone;
  value: ReactNode;
  label: ReactNode;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  href?: string;
  compact?: boolean;
  wrapLabel?: boolean;
};

export default function StatCard(props: OverviewProps | DashboardProps) {
  if ("color" in props) {
    const colors = OVERVIEW_COLORS[props.color];
    return (
      <article className={`flex h-full min-h-[112px] min-w-0 flex-col rounded-2xl border border-hairline bg-surface p-3 ${props.compact ? "" : "gap-2 shadow-sm"}`}>
        <div className={`flex w-full min-w-0 items-center text-sm font-medium ${props.compact ? "h-8 shrink-0 gap-2 rounded-lg px-2" : "gap-2.5 rounded-full px-4 py-2"} ${colors.pill}`}>
          <span className={`flex shrink-0 ${props.compact ? "" : "[&>svg]:h-4 [&>svg]:w-4"}`} aria-hidden="true">
            {props.icon}
          </span>
          <h3 className="truncate">{props.title}</h3>
        </div>
        <div className={`min-w-0 ${props.compact ? "min-h-[54px] flex-1 pt-2" : "mt-auto"}`}>
          {props.error ? (
            <div className="min-h-[48px] text-xs text-muted">
              <p>Unable to load</p>
              {props.onRetry && <button type="button" onClick={props.onRetry} className="mt-1 font-medium text-link hover:underline">Retry</button>}
            </div>
          ) : props.loading ? <OverviewStatValueSkeleton /> : (
            <>
              <p className={props.compact ? "truncate text-xl font-bold tabular-nums font-numeric text-heading" : "break-words font-sans text-2xl font-semibold leading-7 tracking-tight text-heading tabular-nums"}>{props.value}</p>
              <p className={`mt-1 text-xs text-muted ${props.compact ? "truncate" : props.wrapSubtext ? "min-h-8 whitespace-normal break-words" : "min-h-4 truncate"}`}>{props.subtext ?? "\u00a0"}</p>
            </>
          )}
        </div>
      </article>
    );
  }

  const { title, icon, tone, value, label, loading = false, error = false, onRetry, href, compact = false, wrapLabel = false } = props;

  const content = (
    <div className={`flex h-full min-w-0 flex-col rounded-2xl border border-hairline bg-surface ${compact ? "p-3" : "p-4"}`}>
      <div className={`flex shrink-0 items-center gap-2 rounded-lg text-sm font-medium ${compact ? "h-8 px-2" : "h-10 px-3"} ${TONES[tone]}`}>
        <span className="shrink-0" aria-hidden="true">
          {icon}
        </span>
        <span className="truncate">{title}</span>
      </div>
      <div className={`min-w-0 flex-1 ${compact ? "min-h-[54px] pt-2" : "min-h-[60px] pt-3"}`}>
        {error ? (
          <div className="min-h-[46px] text-xs text-muted">
            <p>Unable to load</p>
            {onRetry && <button type="button" onClick={onRetry} className="mt-1 font-medium text-link hover:underline">Retry</button>}
          </div>
        ) : loading ? <DashboardStatValueSkeleton /> : (
          <>
            <p className={`truncate font-bold tabular-nums font-numeric text-heading ${compact ? "text-xl" : "text-2xl"}`}>{value}</p>
            <p className={`${compact ? "mt-1" : "mt-1.5"} text-xs text-muted ${wrapLabel ? "whitespace-normal break-words" : "truncate"}`}>{label}</p>
          </>
        )}
      </div>
    </div>
  );

  const className = `block h-full w-full min-w-0 rounded-2xl transition-shadow duration-200 hover:shadow-md motion-reduce:transition-none${href ? " cursor-pointer" : ""}`;

  return href ? (
    <Link href={href} className={className}>
      {content}
    </Link>
  ) : (
    <div className={className}>
      {content}
    </div>
  );
}
