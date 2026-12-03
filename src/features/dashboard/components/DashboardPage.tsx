"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { ArrowRight, Bot, CheckCircle2, ChevronLeft, ChevronRight, Circle, Clock, IndianRupee, Phone, PhoneCall, PhoneForwarded, Sigma } from "lucide-react";
import type { CostTrendPoint } from "@/components/CostSplit";
import CostSplit from "@/components/CostSplit";
import { getCallCostSummary } from "@/lib/api";
import type { CallCostSummary } from "@/types/types";
import CampaignsStatCard from "@/features/dashboard/components/CampaignsStatCard";
import StatCard from "@/features/dashboard/components/StatCard";
import { useAgents, useCampaigns, useLiveCallsAllocation, usePlivoNumbers, usePlivoPools, useRepresentatives } from "@/hooks/hooks";
import { formatWindow } from "@/features/campaigns/components/CampaignsTab";
import {
  Card,
  ErrorState,
  LinkRow,
  StatusBadge,
  Table,
  usePagination,
  formatDate,
  formatDuration,
  formatMoney,
} from "@/components/ui";
import { DASHBOARD_CAMPAIGN_COLUMNS } from "@/components/skeletons/table-columns";
import { TableSkeleton } from "@/components/skeletons";
import SegmentedTabs from "@/components/ui/SegmentedTabs";


const RECENT_HEAD = DASHBOARD_CAMPAIGN_COLUMNS.map((column) => column.label);
const PERIODS = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 0, label: "All time" },
] as const;
function costTrendFromSummary(summary?: CallCostSummary): CostTrendPoint[] {
  const trend = [...(summary?.by_day ?? [])]
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((item) => ({
      date: new Date(`${item.day}T00:00:00Z`).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      }),
      cost: item.grand_total?.INR ?? item.sarvam_cost + item.plivo_cost_inr,
    }));

  // The API's daily totals and period grand total can differ by a paise due to
  // rounding each independently. Keep the cumulative trend endpoint aligned
  // with the authoritative total shown in the donut.
  const total = summary?.grand_total?.INR;
  if (total !== undefined && trend.length > 0) {
    const priorTotal = trend.slice(0, -1).reduce((sum, point) => sum + point.cost, 0);
    trend[trend.length - 1].cost = Math.max(0, total - priorTotal);
  }

  return trend;
}

function DashboardPageContent() {
  const campaigns = useCampaigns();
  const liveCallsAllocation = useLiveCallsAllocation();
  const agents = useAgents();
  const representatives = useRepresentatives();
  const plivoNumbers = usePlivoNumbers();
  const plivoPools = usePlivoPools();
  const [days, setDays] = useState<number>(30);

  const count = (q: { isLoading: boolean; data?: unknown[] }) => (q.isLoading || !q.data ? "-" : q.data.length);
  const running = campaigns.data?.filter((c) => c.status === "running").length ?? 0;
  const scheduled = campaigns.data?.filter((c) => c.status === "scheduled").length ?? 0;
  const activeReps = representatives.data?.filter((r) => r.active).length ?? 0;
  const recent = [...(campaigns.data ?? [])].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const recentPagination = usePagination(recent, 5);

  const steps = [
    { done: !!agents.data?.length, label: "Create a calling agent", href: "/calling-agent/agents/new" },
    { done: !!plivoPools.data?.length, label: "Group Plivo numbers into a Plivo pool", href: "/number-pool" },
    { done: activeReps > 0, label: "Add a transfer agent to take interested leads", href: "/?tab=calling-agent&callingTab=representatives" },
    { done: !!campaigns.data?.length, label: "Create a campaign and upload its leads sheet", href: "/campaigns/new" },
  ];
  const loaded = [agents, plivoPools, representatives, campaigns].every((q) => q.isSuccess);
  const dashboardReady = true;
  const setupDone = steps.every((s) => s.done);

  return (
    <div className="space-y-6" data-dashboard-ready={dashboardReady ? "true" : undefined}>
      
      <div className="w-full overflow-visible">
        <h2 id="analytics-heading" className="mb-3 text-lg font-semibold text-heading">
        Analytics
      </h2>
        <div className="grid w-full grid-cols-2 items-stretch gap-3 overflow-visible sm:grid-cols-3 xl:grid-cols-6 lg:gap-4">
          <CampaignsStatCard running={running} scheduled={scheduled} total={campaigns.data?.length} />
          <StatCard
            title="Account cap"
            icon={<PhoneForwarded size={22} />}
            value={liveCallsAllocation.data?.account_cap ?? "-"}
            subtext="Maximum live call slots"
            color="purple"
            loading={liveCallsAllocation.isLoading}
            compact
          />
          <StatCard
            title="Reserved"
            icon={<PhoneCall size={22} />}
            value={liveCallsAllocation.data?.reserved ?? "-"}
            subtext={liveCallsAllocation.data
              ? `Allocation ${liveCallsAllocation.data.allocation} · Remaining ${liveCallsAllocation.data.remaining}`
              : "Live call slots currently reserved"}
            color="orange"
            loading={liveCallsAllocation.isLoading}
            compact
            wrapSubtext
          />
          <StatCard
            title="Agents"
            icon={<Bot size={22} />}
            tone="blue"
            value={count(agents)}
            label="agents"
            loading={false}
            compact
            href="/?tab=calling-agent&callingTab=agents"
          />
          <StatCard
            title="Transfer agents"
            icon={<PhoneForwarded size={22} />}
            tone="green"
            value={count(representatives)}
            label={`${activeReps} active`}
            loading={false}
            compact
            href="/?tab=calling-agent&callingTab=representatives"
          />
          <StatCard
            title="Caller numbers"
            icon={<Phone size={22} />}
            tone="purple"
            value={count(plivoNumbers)}
            label={`${plivoPools.data?.length ?? 0} pools`}
            loading={false}
            compact
            href="/number-pool"
          />
        </div>
      </div>

      <CostSection days={days} setDays={setDays} />

      <div className={clsx("grid gap-6", loaded && !setupDone && "lg:grid-cols-3")}>
        <Card
          flush
          title="Recent campaigns"
          className={clsx("recent-table", loaded && !setupDone && "lg:col-span-2")}
          actions={
            <Link href="/campaigns" className="inline-flex items-center gap-1 text-sm font-medium text-accent-text underline-offset-2 hover:underline">
              View all <ArrowRight size={14} aria-hidden />
            </Link>
          }
        >
          {campaigns.isError ? (
            <div className="p-5">
              <ErrorState message={(campaigns.error as Error).message} onRetry={() => campaigns.refetch()} />
            </div>
          ) : campaigns.isSuccess && !campaigns.isFetching && recent.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted">
              No campaigns yet.{" "}
              <Link href="/campaigns/new" className="font-medium text-accent-text underline underline-offset-2">
                Create one
              </Link>
            </p>
          ) : (
            <>
              <Table
                bare
                head={RECENT_HEAD}
                columns={DASHBOARD_CAMPAIGN_COLUMNS}
                headClassNames={["", "", "hidden xl:table-cell", ""]}
                columnClassNames={["", "", "hidden xl:table-column", ""]}
                label="Recent campaigns"
                loading={campaigns.isFetching}
                mobileChevronLast
                skeleton={<TableSkeleton columns={DASHBOARD_CAMPAIGN_COLUMNS} rows={4} />}
                className="recent-campaigns-table"
              >
                {recentPagination.pageItems.map((c) => (
                  <LinkRow key={c.id} href={`/campaigns/${c.id}`}>
                    <td className="max-w-xs truncate whitespace-nowrap px-4 py-3 font-medium text-heading">{c.name}</td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="tnum hidden whitespace-nowrap px-4 py-3 text-body xl:table-cell">{formatWindow(c.window_start, c.window_end)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted">{formatDate(c.updated_at)}</td>
                  </LinkRow>
                ))}
              </Table>
              {recent.length > 0 && (
                <div className="flex w-full items-center justify-between gap-2 border-t border-hairline px-4 py-3 text-sm text-muted">
                  <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                    <span aria-live="polite">
                      Showing {recentPagination.start + 1}-{Math.min(recentPagination.start + recentPagination.pageSize, recentPagination.total)} of {recentPagination.total}
                    </span>
                    <label className="flex items-center gap-2">
                      <span>Rows</span>
                      <select
                        value={recentPagination.pageSize}
                        onChange={(event) => recentPagination.setPageSize(Number(event.target.value))}
                        className="h-9 rounded-md border border-hairline bg-surface px-2 text-sm text-heading"
                      >
                        {[1, 5, 10, 15].map((size) => <option key={size} value={size}>{size}</option>)}
                      </select>
                    </label>
                  </div>
                  {recentPagination.total > recentPagination.pageSize && (
                    <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                      <button
                        type="button"
                        aria-label="Previous page"
                        onClick={() => recentPagination.setPage(recentPagination.page - 1)}
                        disabled={recentPagination.page === 1}
                        className="btn-blue-filled inline-flex min-h-10 items-center gap-1 rounded-md px-2 font-medium disabled:cursor-not-allowed disabled:opacity-40 sm:px-4"
                      >
                        <ChevronLeft size={16} aria-hidden /> Previous
                      </button>
                      <span aria-live="polite">Page {recentPagination.page} of {recentPagination.pageCount}</span>
                      <button
                        type="button"
                        aria-label="Next page"
                        onClick={() => recentPagination.setPage(recentPagination.page + 1)}
                        disabled={recentPagination.page === recentPagination.pageCount}
                        className="btn-blue-filled inline-flex min-h-10 items-center gap-1 rounded-md px-2 font-medium disabled:cursor-not-allowed disabled:opacity-40 sm:px-4"
                      >
                        Next <ChevronRight size={16} aria-hidden />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </Card>

        {loaded && !setupDone && (
          <Card title="Get set up" description={`${steps.filter((s) => s.done).length} of ${steps.length} done`}>
            <ol className="space-y-1">
              {steps.map((s) => (
                <li key={s.label}>
                  <Link href={s.href} className="flex min-h-10 items-center gap-3 rounded-md px-2 py-2 text-sm transition-colors hover:bg-surface-hover">
                    {s.done ? (
                      <CheckCircle2 size={18} className="shrink-0 text-gain" aria-label="Done" />
                    ) : (
                      <Circle size={18} className="shrink-0 text-faint" aria-label="To do" />
                    )}
                    <span className={s.done ? "text-muted line-through" : "font-medium text-heading"}>{s.label}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </Card>
        )}
      </div>
    </div>
  );
}

export default DashboardPageContent;

/*------------------------------- CostStatCard UI ---------------------------------------*/
const TONES = {
  green:  "bg-emerald-100 text-emerald-900 dark:bg-primary-soft dark:text-primary-soft-text",
  amber:  "bg-amber-100 text-amber-900 dark:bg-primary-soft dark:text-primary-soft-text",
  pink:   "bg-pink-100 text-pink-900 dark:bg-primary-soft dark:text-primary-soft-text",
  purple: "bg-purple-100 text-purple-900 dark:bg-primary-soft dark:text-primary-soft-text",
  blue:   "bg-sky-100 text-sky-900 dark:bg-primary-soft dark:text-primary-soft-text",
} as const;

function CostStatCard({
  label,
  value,
  hint,
  icon,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon: React.ReactNode;
  tone: keyof typeof TONES;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col rounded-2xl border border-hairline bg-surface p-3">
      <div className={clsx("flex h-8 shrink-0 items-center gap-2 rounded-lg px-2 text-sm font-medium", TONES[tone])}>
        <span className="shrink-0" aria-hidden>{icon}</span>
        <span className="truncate">{label}</span>
      </div>
      <div className="flex-1 pt-2">
        <div className="truncate text-xl font-bold tabular-nums font-numeric text-heading">{value}</div>
        <p className="mt-1 text-xs text-muted">{hint}</p>
      </div>
    </div>
  );
}


/* --------------------------------- Costs ---------------------------------- */

function CostSection({ days, setDays }: { days: number; setDays: (d: number) => void }) {
  const summary = useQuery({
    queryKey: ["call-costs", "summary", days],
    queryFn: () => getCallCostSummary(days || undefined),
    retry: false,
  });

  const s = summary.data;
  const trend = costTrendFromSummary(s);
  const v = (n: React.ReactNode) => (summary.isLoading || !s ? "-" : n);
  const callDays = days > 0 ? days : s?.by_day?.length || 1; // "All time" uses the number of days with data

  return (
    <section aria-labelledby="cost-heading" className="space-y-4" data-dashboard-costs-error={summary.isError ? "true" : undefined}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="cost-heading" className="text-lg font-semibold text-heading">
            Call costs
          </h2>
        </div>
<SegmentedTabs ariaLabel="Period" variant="segmented" activeId={String(days)} onChange={(id) => setDays(Number(id))} items={PERIODS.map((p) => ({ id: String(p.days), label: p.label }))} />
      </div>

      {summary.isError ? (
        <ErrorState title="Couldn't load call costs" message={(summary.error as Error).message} onRetry={() => summary.refetch()} />
      ) : (
        <>
          <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] items-stretch gap-3 lg:gap-4 [&>div]:min-w-0 [&>div>a]:h-full [&>div>a]:min-w-0 [&>div>a:hover]:shadow-md [&>div>div]:h-full [&>div>div:hover]:shadow-md">
<div className="min-w-0">
  <CostStatCard
    tone="green"
    label="Total AI cost"
    icon={<IndianRupee size={20} />}
    value={v(s?.total_cost === undefined ? "-" : `₹${formatMoney(s.total_cost)}`)}
    hint={s ? `₹${formatMoney(s.average_per_call.total_cost, 2)} per call on average` : undefined}
  />
</div>
<div className="min-w-0">
  <CostStatCard
    tone="amber"
    label="Plivo cost"
    icon={<Phone size={20} />}
    value={v(s?.plivo_cost_inr === undefined ? "-" : `₹${formatMoney(s.plivo_cost_inr)}`)}
    hint={s?.plivo_billed_attempts !== undefined ? `${s.plivo_billed_attempts.toLocaleString()} billed attempts` : undefined}
  />
</div>
<div className="min-w-0">
  <CostStatCard
    tone="pink"
    label="Total calls"
    icon={<PhoneCall size={20} />}
    value={v((s?.calls_by_type?.total ?? s?.calls)?.toLocaleString())}
    hint={s?.calls_by_type ? (
      <span className="block whitespace-nowrap">{s.calls_by_type.campaign.toLocaleString()} campaign · {s.calls_by_type.test.toLocaleString()} test</span>
    ) : s ? `${Math.round(s.calls / callDays).toLocaleString()} calls per day on average` : undefined}
  />
</div>
<div className="min-w-0">
  <CostStatCard
    tone="purple"
    label="Talk time"
    icon={<Clock size={20} />}
    value={v(formatDuration(s?.seconds))}
    hint={s ? `${formatDuration(s.average_per_call.seconds)} per call on average` : undefined}
  />
</div>
<div className="min-w-0">
  <CostStatCard
    tone="blue"
    label="Tokens used"
    icon={<Sigma size={20} />}
    value={v(((s?.prompt_tokens ?? 0) + (s?.completion_tokens ?? 0)).toLocaleString())}
    hint={s ? `${(s.tts_chars ?? 0).toLocaleString()} characters spoken` : undefined}
  />
</div>
          </div>

          <CostSplit
            loading={summary.isFetching}
            summaryData={s}
            totalLabel="Total Campaigns cost"
            trend={trend}
            trendLoading={summary.isFetching}
            stackUntil2xl
          />
          <p className="text-xs text-muted">Per-call costs are on each campaign&apos;s Costs tab.</p>
        </>
      )}

    </section>
  );
}
