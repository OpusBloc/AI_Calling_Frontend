"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowDownUp, ArrowUp, Clock, IndianRupee, PhoneCall } from "lucide-react";

import { getCallCosts } from "@/lib/api";
import type {
  CampaignCallsSummary,
  ScheduledCampaignCall,
} from "@/types/types";
import CostSplit, { rupees, type CostTrendPoint } from "@/components/CostSplit";
import SelectMenu from "@/components/SelectMenu";
import StatCard from "@/features/dashboard/components/StatCard";
import {
  Card,
  ErrorState,
  Table,
  TablePagination,
  TableMessage,
  formatDuration,
} from "@/components/ui";
import { TableSkeleton } from "@/components/skeletons";
import { COST_CALL_COLUMNS } from "@/components/skeletons/table-columns";

const RECENT_LIMIT = 500;

const HEAD = COST_CALL_COLUMNS.map((column) => column.label);
type CostSortKey = "duration" | "ai" | "plivo" | "total";

const toNum = (value: unknown): number | undefined => {
  const number = Number(value);

  return value != null && value !== "" && Number.isFinite(number)
    ? number
    : undefined;
};

function CostSortHead({
  label,
  active,
  dir,
  onClick,
}: {
  label: string;
  active: boolean;
  dir: "asc" | "desc" | null;
  ariaSort: "ascending" | "descending" | "none";
  onClick: () => void;
}) {
  const SortIcon = !active ? ArrowDownUp : dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      aria-label={`Sort by ${label}: ${!active ? "normal" : dir === "asc" ? "low to high" : "high to low"}`}
      onClick={onClick}
      className="inline-flex cursor-pointer items-center gap-1 rounded px-1 py-0.5 text-[11px] font-medium tracking-[0.08em] text-heading focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <span>{label}</span>
      <SortIcon size={16} aria-hidden className="text-blue-600 dark:text-blue-400" />
    </button>
  );
}

export default function CampaignCosts({
  calls,
  summary,
  callsLoading,
  totalPlivoBilling,
  billedSeconds,
  billedMinutes,
  reportCostBreakdown,
  reportTotalCost,
  billingLoading,
}: {
  calls: ScheduledCampaignCall[] | undefined;
  summary?: CampaignCallsSummary;
  callsLoading: boolean;
  totalAiCost?: number;
  totalPlivoBilling?: number | string;
  billedSeconds?: number;
  billedMinutes?: number;
  reportCostBreakdown?: {
    stt?: number;
    llm?: number;
    tts?: number;
    sarvam_gst?: number;
    telephony?: number;
    noise_cancellation?: number;
  };
  reportTotalCost?: number;
  billingLoading: boolean;
}) {
  const costs = useQuery({
    queryKey: ["call-costs", "list", 1, RECENT_LIMIT],
    queryFn: () => getCallCosts(1, RECENT_LIMIT),
    retry: false,
  });
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<{ key: CostSortKey; dir: "asc" | "desc" } | null>(null);

  const owners = useMemo(() => {
    const map = new Map<
      string,
      { lead: string; phone: string; plivoCost: number | null }
    >();

    for (const call of calls ?? []) {
      for (const attempt of call.attempt_history ?? []) {
        const amount =
          attempt.total_amount == null ? null : Number(attempt.total_amount);

        const owner = {
          lead: call.lead_name || call.phone_e164,
          phone: call.phone_e164,
          plivoCost:
            amount !== null && Number.isFinite(amount) ? amount : null,
        };

        map.set(attempt.id, owner);

        if (attempt.plivo_call_uuid) {
          map.set(attempt.plivo_call_uuid, owner);
        }
      }
    }

    return map;
  }, [calls]);

  const rows = useMemo(
    () =>
      (costs.data?.items ?? [])
        .map((cost) => {
          const owner =
            owners.get(cost.attempt_id ?? "") ?? owners.get(cost.call_uuid);

          const plivoCost = owner?.plivoCost;

          return {
            ...cost,
            owner,
            plivoCost,
            combinedCost:
              plivoCost == null ? null : plivoCost + cost.total_cost,
          };
        })
        .filter((cost) => cost.owner),
    [costs.data, owners],
  );

  const trend = useMemo<CostTrendPoint[]>(() => {
    const daily = new Map<string, number>();
    for (const cost of rows) {
      const timestamp = cost.started_at ?? cost.created_at;
      const parsed = new Date(timestamp);
      if (Number.isNaN(parsed.getTime())) continue;
      const day = parsed.toISOString().slice(0, 10);
      daily.set(day, (daily.get(day) ?? 0) + (cost.combinedCost ?? cost.total_cost));
    }

    return [...daily]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, cost]) => ({
        date: new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
          timeZone: "UTC",
        }),
        cost,
      }));
  }, [rows]);

  const sortedRows = useMemo(() => {
    if (!sort) return rows;
    const value = (cost: (typeof rows)[number]): number | null | undefined => {
      switch (sort.key) {
        case "duration": return cost.duration_seconds;
        case "ai": return cost.total_cost;
        case "plivo": return cost.plivoCost;
        case "total": return cost.combinedCost;
      }
    };
    return [...rows].sort((a, b) => {
      const first = value(a);
      const second = value(b);
      if (first == null) return second == null ? 0 : 1;
      if (second == null) return -1;
      return sort.dir === "asc" ? first - second : second - first;
    });
  }, [rows, sort]);

  const toggleSort = (key: CostSortKey) => {
    setSort((current) => current?.key !== key ? { key, dir: "asc" } : current.dir === "asc" ? { key, dir: "desc" } : null);
  };

  const head = HEAD.map((label, index) => {
    const key: CostSortKey | null = index === 3 ? "duration" : index === 4 ? "ai" : index === 5 ? "plivo" : index === 6 ? "total" : null;
    if (!key) return label;
    const dir = sort?.key === key ? sort.dir : null;
    const active = dir !== null;
    return (
      <CostSortHead
        key={label}
        label={label}
        active={active}
        dir={dir}
        ariaSort={dir ? (dir === "asc" ? "ascending" : "descending") : "none"}
        onClick={() => toggleSort(key)}
      />
    );
  });

  const pageCount = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageItems = sortedRows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const mobileItems = pageItems.map((cost) => {
    const totalCost = cost.combinedCost == null ? "-" : rupees(cost.combinedCost, 2);
    const avatarSource = cost.owner!.lead?.trim() || cost.owner!.phone;
    return {
      id: cost.call_uuid,
      avatar: avatarSource.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join(""),
      title: cost.owner!.lead || "Unnamed lead",
      subtitle: cost.owner!.phone || "-",
      keyValue: {
        label: "Total cost",
        value: <span className="tnum font-semibold">{totalCost}</span>,
        subValue: formatDuration(cost.duration_seconds),
      },
      details: [
        { label: "When", value: new Date(cost.started_at ?? cost.created_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" }), fullWidth: true },
        { label: "Duration", value: formatDuration(cost.duration_seconds) },
        { label: "AI cost", value: rupees(cost.total_cost, 2) },
        { label: "Plivo cost", value: cost.plivoCost == null ? "-" : rupees(cost.plivoCost, 2) },
        { label: "Total cost", value: totalCost },
      ],
    };
  });

  const loading = costs.isLoading || callsLoading || billingLoading;

  const v = (value: React.ReactNode) => (value == null || value === "-" ? 0 : value);

  // Use the API summary values directly.
  const aiCosts = summary?.ai_costs;

  const breakdown = reportCostBreakdown;
  const sttCost = toNum(breakdown?.stt) ?? toNum(aiCosts?.stt_cost_inr) ?? 0;
  const ttsCost = toNum(breakdown?.tts) ?? toNum(aiCosts?.tts_cost_inr) ?? 0;

  const llmCost = toNum(breakdown?.llm) ?? Object.values(aiCosts?.llm_cost_by_provider ?? {}).reduce(
    (total, provider) => {
      // Only INR amounts can be added to the rupee breakdown.
      if (provider.currency !== "INR") return total;
      return total + (toNum(provider.amount) ?? 0);
    },
    0,
  );

  const aiCost = breakdown
    ? sttCost + llmCost + ttsCost + (toNum(breakdown.sarvam_gst) ?? 0)
    : toNum(aiCosts?.total_cost_inr_including_tax) ?? 0;

  const plivoBilling =
    toNum(breakdown?.telephony) ?? toNum(summary?.total_plivo_cost_inr) ?? toNum(totalPlivoBilling) ?? 0;

  const noiseCancellationCost = toNum(breakdown?.noise_cancellation) ?? 0;
  const grandTotal = reportTotalCost ?? aiCost + plivoBilling + noiseCancellationCost;

  const answeredCalls = summary?.answered_calls ?? 0;
  const talkTime = summary?.total_talk_seconds ?? 0;
  const billedSecondsValue = billedSeconds ?? summary?.billed_seconds;
  const billedMinutesValue = billedMinutes ?? summary?.billed_minutes;
  const billedDurationSeconds = billedSecondsValue ?? (billedMinutesValue !== undefined ? billedMinutesValue * 60 : 0);


  if (costs.isError) {
    return (
      <ErrorState
        title="Couldn't load call costs"
        message={(costs.error as Error).message}
        onRetry={() => costs.refetch()}
      />
    );
  }

  return (
    <>
      {/* Campaign cost summary */}
      <div className="grid auto-rows-fr grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <StatCard
          title="AI cost"
          value={v(rupees(aiCost, 2))}
          icon={<IndianRupee />}
          color="emerald"
          loading={loading}
          subtext="STT, LLM, TTS and tax"
        />

        <StatCard
          title="Telephony"
          value={v(rupees(plivoBilling, 2))}
          icon={<PhoneCall />}
          color="amber"
          loading={loading}
          subtext="Plivo telephony charges"
        />

        <StatCard
          title="Noise cancellation"
          value={v(rupees(noiseCancellationCost, 2))}
          icon={<IndianRupee />}
          color="purple"
          loading={loading}
          subtext="Additional campaign cost"
        />

        <StatCard
          title="Total campaign cost"
          value={v(rupees(grandTotal, 2))}
          icon={<IndianRupee />}
          color="sky"
          loading={loading}
          subtext="AI + telephony + noise cancellation"
        />

        <StatCard
          title="Answered calls"
          value={v(answeredCalls)}
          icon={<PhoneCall />}
          color="green"
          loading={loading}
          subtext="Successfully answered calls"
        />

        <StatCard
          title="AI talk time"
          value={v(formatDuration(talkTime))}
          icon={<Clock />}
          color="violet"
          loading={loading}
          subtext={`${summary?.total_talk_minutes ?? 0} minutes total`}
        />

        <StatCard
          title="Total charged time"
          value={v(formatDuration(billedDurationSeconds))}
          icon={<Clock />}
          color="orange"
          loading={billingLoading}
          subtext={`Total call time you pay for · ${billedMinutesValue?.toLocaleString(undefined, { maximumFractionDigits: 2 }) ?? "-"} min`}
          wrapSubtext
        />

      </div>

      {/* AI + Plivo cost breakdown */}
      <CostSplit
        loading={loading}
        campaignEmptyState={!loading && grandTotal === 0}
        parts={{
          stt: sttCost,
          llm: llmCost,
          tts: ttsCost,
          aiTotal: aiCost,
          gst: toNum(breakdown?.sarvam_gst) ?? 0,
        }}
        plivoBilling={plivoBilling}
        plivoLabel="Telephony"
        summaryCaptionParts={[
          `AI cost ${rupees(aiCost, 2)}`,
          `Telephony ${rupees(plivoBilling, 2)}`,
          ...(toNum(breakdown?.noise_cancellation) ? [`Noise cancellation ${rupees(toNum(breakdown?.noise_cancellation), 2)}`] : []),
        ]}
        additionalParts={breakdown?.noise_cancellation !== undefined ? [{ key: "noise-cancellation", label: "Noise cancellation", value: breakdown.noise_cancellation }] : []}
        totalOverride={reportTotalCost}
        description="Breakdown of this campaign's AI, telephony, and noise cancellation costs."
        trend={trend}
        trendLoading={loading}
      />

      {/* Per-call costs */}
      <Card
        flush
        allowOverflow
        className="blue-fields"
        title="Cost per call"
        description="Newest first. AI costs include speech-to-text, model, and text-to-speech."
      >
        <div className="space-y-3">
          <SelectMenu
            label="Sort by"
            value={sort?.key ?? "newest"}
            onChange={(value) => {
              setSort(value === "newest" ? null : { key: value as CostSortKey, dir: sort?.dir ?? "asc" });
            }}
            options={[
              { value: "newest", label: "Newest first" },
              { value: "duration", label: "Duration" },
              { value: "ai", label: "AI cost" },
              { value: "plivo", label: "Plivo cost" },
              { value: "total", label: "Total cost" },
            ]}
            className="w-full"
            showNativeSelect={false}
          />
          <Table bare head={head} headClassNames={["", "hidden lg:table-cell"]} columnClassNames={["", "hidden lg:table-column"]} columns={COST_CALL_COLUMNS} label="Cost per call" className="blue-table" loading={loading} skeleton={<TableSkeleton columns={COST_CALL_COLUMNS} />} mobileItems={mobileItems} mobileListDense>
            {rows.length === 0 ? (
              <TableMessage cols={HEAD.length}>
                No calls in this campaign have been costed yet. Costs appear
                once a call ends.
              </TableMessage>
            ) : (
              pageItems.map((cost) => {
                const callDate = new Date(cost.started_at ?? cost.created_at);
                return (
                  <tr key={cost.call_uuid}>
                    <td className="max-w-xs min-w-0 px-4 py-2 font-medium text-heading">
                      <span className="block truncate">{cost.owner!.lead}</span>
                      <span className="hidden break-all text-xs font-normal text-muted md:block lg:hidden">{cost.owner!.phone || "-"}</span>
                    </td>

                    <td className="tnum hidden whitespace-nowrap px-4 py-2 text-body lg:table-cell">
                      {cost.owner!.phone || "-"}
                    </td>

                    <td className="whitespace-nowrap px-4 py-2 text-muted">
                      <span className="hidden md:inline lg:hidden">{callDate.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>
                      <span className="hidden lg:inline">{callDate.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" })}</span>
                    </td>

                    <td className="tnum whitespace-nowrap px-4 py-2 text-body">
                      {formatDuration(cost.duration_seconds)}
                    </td>

                    <td className="tnum px-4 py-2 text-body">
                      {rupees(cost.total_cost, 2)}
                    </td>

                    <td className="tnum px-4 py-2 text-body">
                      {cost.plivoCost == null ? "-" : rupees(cost.plivoCost, 2)}
                    </td>

                    <td className="tnum px-4 py-2 font-semibold text-heading">
                      {cost.combinedCost == null ? "-" : rupees(cost.combinedCost, 2)}
                    </td>
                  </tr>
                );
              })
            )}
          </Table>
        </div>
      </Card>
      <div className="mt-4 flex items-center justify-between">
        <TablePagination
          total={sortedRows.length}
          page={currentPage}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
          bordered={false}
          className="!bg-transparent !px-0"
        />
      </div>
    </>
  );
}
