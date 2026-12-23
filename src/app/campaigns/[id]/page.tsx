"use client";

import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import {  useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import {
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Clock,
  Download,
  Loader2,
  ArrowDownUp,
  ArrowDown,
  ArrowUp,
  ArrowLeft,
  Bot,
  IndianRupee,
  LayoutDashboard,
  Pause,
  Pencil,
  PhoneCall,
  Phone,
  PhoneForwarded,
  PhoneOff,
  Play,
  Radio,
  Settings2,
  Tags,
  Timer,
  Trash2,
} from "lucide-react";

import { deleteCampaign, exportCampaignCalls, exportCampaignNotCalled, getCampaignCallDetail, updateCampaign } from "@/lib/api";
import type { CampaignCallDetailAttempt, CampaignCallSummary, CampaignCallsResponse, CampaignCallbacksResponse, CampaignCallsSummary, CallOutcome, Campaign, CampaignReport, PlivoPool } from "@/types/types";
import {
  useAgents,
  useCampaign,
  useCampaignCallDetail,
  useCampaignCallbacks,
  useCampaignCalls,
  useCampaignClassificationCalls,
  useCampaignClassifications,
  useCampaignReport,
  useCampaignUnclassifiedCalls,
  useClassifications,
  useLiveCallsAllocation,
  usePlivoPools,
  usePostCampaignCallOutcome,
  useRepresentatives,
  useScheduleCampaign,
} from "@/hooks/hooks";
import { showSuccessNotification } from "@/hooks/useNotification";
import { showError } from "@/lib/toast";
import { confirmDialog } from "@/components/ConfirmDialog";
import PageHeader from "@/components/PageHeader";
import Portal from "@/components/ui/Portal";
import { formatDays, formatWindow } from "@/features/campaigns/components/CampaignsTab";
import DispatchPanel, { useToggleDispatch } from "@/features/campaigns/components/DispatchPanel";
import CampaignCosts from "@/features/campaigns/components/CampaignCosts";
import SelectMenu from "@/components/SelectMenu";
import StatCard from "@/features/dashboard/components/StatCard";
import { exportCampaignClassificationSheet, getCampaignClassificationCalls, listWhatsAppDeliveries, type ClassificationCall, type ClassificationCallsResponse } from "@/lib/callingAgentApi";


import {
  Badge,
  Button,
  Card,
  ChipList,
  DetailList,
  Drawer,
  EmptyState,
  ErrorState,
  SearchInput,
  Select,
  StatusBadge,
  Table,
  TableMessage,
  Tabs,
  formatDate,
  formatDuration,
  formatMoney,
  getPageSizes,
  humanize,
  useTabParam,
} from "@/components/ui";
import { CallDetailsSkeleton, CampaignClassificationSkeleton, CampaignDetailSkeleton, ChartSkeleton, SkeletonBoundary, TableSkeleton, useSkeletonVisibility } from "@/components/skeletons";
import { CALL_COLUMNS } from "@/components/skeletons/table-columns";

const OUTCOMES: CallOutcome[] = ["completed", "no_answer", "not_connected", "busy", "failed", "hung_up", "cancelled"];
const CALL_HEAD = CALL_COLUMNS.map((column) => column.label);
const formatCallCost = (amount: number) => `₹${formatMoney(amount, 2)}`;
const formatCallbackAtIST = (value: string | null | undefined) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h12",
    timeZone: "Asia/Kolkata",
  }).format(date);
};
type SortKey = "talk" | "plivo" | "ai" | "total";
const CLASSIFICATION_BAR_COLORS = [
  "var(--classification-series-1)",
  "var(--classification-series-2)",
  "var(--classification-series-3)",
  "var(--classification-series-4)",
] as const;
const CLASSIFICATION_COLORS: Record<string, string> = {
  "call disconnected": "#2a8be6",
  "call again": "#a23fd8",
  "not answered": "#e879a8",
  unclassified: "#1db88a",
  "not interested": "#f0a40c",
  "wrong number": "#ef6c3a",
  interested: "#15965f",
};
const CLASSIFICATION_FALLBACK_COLORS = ["#7c63d8", "#0f9fb5", "#c84d75", "#697b35", "#82624d", "#5268c9"] as const;
// Must match the backend: an outcome can only be recorded while a call is live
const ACTIVE = new Set(["dialing", "ringing", "in_progress"]);
const displayAttemptText = (value: string | null | undefined) => {
  const text = value?.trim();
  return !text || text.startsWith("\u00e2\u20ac") || text.startsWith("\u00e2\u0080")
    ? "Not available"
    : text;
};
const formatDateWithSeconds = (value: string | null | undefined) => {
  const text = displayAttemptText(value);
  if (text === "Not available") return text;
  const date = new Date(text);
  return Number.isNaN(date.getTime())
    ? "Not available"
    : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" });
};
const formatInitiationTime = (value: string | null | undefined) => {
  if (!value) return "-";
  const normalizedValue = value.includes("T") ? value : value.replace(" ", "T");
  const date = new Date(normalizedValue);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(date);
};
const getCampaignAiCost = (report: CampaignReport | undefined) =>
  (report?.calls ?? []).reduce((total, call) => total + call.sarvam_cost, 0);

const TABS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "calls", label: "Calls", icon: PhoneCall },
  { id: "costs", label: "Costs", icon: IndianRupee },
  { id: "classification", label: "Classification", icon: Tags },
  { id: "settings", label: "Settings", icon: Settings2 },
] as const;

export default function CampaignDetailsPage() {
  // useTabParam reads the URL, which needs a Suspense boundary in the app router
  return (
    <Suspense fallback={<CampaignDetailSkeleton />}>
      <CampaignDetails />
    </Suspense>
  );
}

function CampaignDetails() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [tab, setTab] = useTabParam(TABS.map((t) => t.id));

  // Fetch the selected campaign immediately instead of waiting for a separate ID-list request.
  const campaignQuery = useCampaign(id);
  const liveCallsAllocation = useLiveCallsAllocation();
  const plivoPools = usePlivoPools();
  const needsCallData = tab === "overview" || tab === "calls" || tab === "costs";
  const report = useCampaignReport(id, needsCallData);
  const costCalls = useCampaignCalls(id, needsCallData);
  const schedule = useScheduleCampaign();
  const campaign = campaignQuery.data;
  const dispatch = useToggleDispatch(id, campaign?.name ?? "Campaign");
  const pageLoading = campaignQuery.isLoading;

  const remove = useMutation({
    mutationFn: () => deleteCampaign(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      await queryClient.invalidateQueries({ queryKey: ["campaign-ids"] });
      showSuccessNotification(`"${campaign?.name}" was deleted.`, { title: "Campaign deleted" });
      router.replace("/campaigns");
    },
  });

  const finishCampaign = useMutation({
    mutationFn: (status: "cancelled" | "completed") => updateCampaign(id, { status }),
    onSuccess: async (_updated, status) => {
      const campaignName = campaign?.name ?? "Campaign";
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["campaigns"] }),
        queryClient.invalidateQueries({ queryKey: ["campaign-ids"] }),
        queryClient.invalidateQueries({ queryKey: ["campaigns", id] }),
        queryClient.invalidateQueries({ queryKey: ["live-calls-allocation"] }),
      ]);
      showSuccessNotification(
        status === "cancelled" ? `"${campaignName}" was stopped.` : `"${campaignName}" was marked as completed.`,
        { title: status === "cancelled" ? "Campaign stopped" : "Campaign completed" },
      );
    },
    onError: (error) => showError(error, "Couldn't update the campaign status. Please try again."),
  });

  const backButton = (
    <button
      type="button"
      aria-label="Back to campaigns"
      title="Back to campaigns"
      onClick={() => router.push("/?tab=campaigns")}
      className="mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:text-heading focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <ArrowLeft size={18} aria-hidden="true" />
    </button>
  );

  if (pageLoading) return <CampaignDetailSkeleton />;

  if (campaignQuery.isError) {
    const err = campaignQuery.error as Error & { status?: number };
    if (err.status === 404) {
      return (
        <div className="mx-auto max-w-7xl space-y-8 px-6 py-6">
          <PageHeader title="Campaign not found" leading={backButton} />
          <EmptyState title="This campaign doesn't exist" text="It may have been deleted, or the link is wrong." />
        </div>
      );
    }
    return (
      <div className="mx-auto max-w-7xl space-y-8 px-6 py-6">
        <PageHeader title="Campaign" leading={backButton} />
        <ErrorState message={err.message} onRetry={() => campaignQuery.refetch()} />
      </div>
    );
  }

  if (!campaign) {
    return (
      <div className="mx-auto max-w-7xl space-y-8 px-6 py-6">
        <PageHeader title="Campaign not found" leading={backButton} />
        <EmptyState
          title="This campaign doesn't exist"
          text="It may have been deleted, or the link is wrong."
        />
      </div>
    );
  }

  const handleSchedule = () =>
    schedule.mutate(id, {
      onSuccess: (r) =>
        showSuccessNotification(`${r.created_calls} new call${r.created_calls === 1 ? "" : "s"} scheduled.`, {
          title: "Campaign scheduled",
        }),
    });

  const handleDelete = async () => {
    const ok = await confirmDialog({
      title: "Delete campaign?",
      message: `"${campaign.name}" and its calls will be permanently deleted. This cannot be undone.`,
      confirmLabel: "Delete campaign",
    });
    if (ok) remove.mutate();
  };

  const handleFinish = async (status: "cancelled" | "completed") => {
    const stop = status === "cancelled";
    const ok = await confirmDialog({
      title: stop ? "Stop campaign?" : "Mark campaign as completed?",
      message: stop
        ? `"${campaign.name}" will be stopped. This action is final.`
        : `"${campaign.name}" will be marked as completed. This action is final.`,
      confirmLabel: stop ? "Stop campaign" : "Mark as completed",
      tone: stop ? "danger" : "warning",
    });
    if (ok) finishCampaign.mutate(status);
  };

  const canFinish = ["scheduled", "running", "paused"].includes(campaign.status);

  // One main action, depending on where the campaign is in its life
  const primary =
    campaign.status === "draft" ? (
      <Button className="btn-blue-filled" onClick={handleSchedule} loading={schedule.isPending}>
        {!schedule.isPending && <CalendarClock size={16} aria-hidden />} Schedule calls
      </Button>
    ) : campaign.status === "scheduled" || campaign.status === "running" ? (
      <Button variant="secondary" className="btn-blue" onClick={() => dispatch.toggle(false)} loading={dispatch.pending}>
        {!dispatch.pending && <Pause size={16} aria-hidden />} Pause calls
      </Button>
    ) : campaign.status === "paused" ? (
      <Button className="btn-blue-filled" onClick={() => dispatch.toggle(true)} loading={dispatch.pending}>
        {!dispatch.pending && <Play size={16} aria-hidden />} Resume calls
      </Button>
    ) : null;

  const callCount = report.data?.summary.total_calls;

  return (
    <div className="w-full min-w-0 overflow-x-hidden px-0 py-6 pb-24">
      <div className="border-b border-hairline">
      <PageHeader
        title={campaign.name}
        leading={backButton}
        meta={<StatusBadge status={campaign.status} />}
        description={
          <span className="flex flex-wrap items-center gap-x-1.5">
            <span>Created {new Date(campaign.created_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" })}</span>
            <span aria-hidden>|</span>
            <span>Updated {new Date(campaign.updated_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" })}</span>
            <span aria-hidden>|</span>
            
            <span className="tnum text-xs text-muted">
               {(campaign.plivo_pool_ids ?? []).length} Plivo pool{(campaign.plivo_pool_ids ?? []).length === 1 ? "" : "s"}
            </span>
          </span>
        }
        actions={
          <>
            <Button variant="secondary" onClick={handleDelete} loading={remove.isPending} className="btn-red">
              <Trash2 size={16} aria-hidden /> Delete
            </Button>
            {canFinish && (
              <>
                <Button variant="secondary" onClick={() => handleFinish("cancelled")} loading={finishCampaign.isPending} className="btn-red">
                  <PhoneOff size={16} aria-hidden /> Stop
                </Button>
                <Button variant="secondary" onClick={() => handleFinish("completed")} loading={finishCampaign.isPending} className="btn-blue">
                  <CheckCircle2 size={16} aria-hidden /> Mark as completed
                </Button>
              </>
            )}
            <Button variant="secondary" onClick={() => router.push(`/campaigns/${id}/edit`)} className="btn-blue">
              <Pencil size={16} aria-hidden /> Edit
            </Button>
            {primary}
          </>
        }
      />
        <div className="mt-4">
          <Tabs
            label="Campaign sections"
            tabs={TABS.map((t) => (t.id === "calls" && callCount !== undefined ? { ...t, count: callCount } : t))}
            active={tab}
            onChange={setTab}
          />
        </div>
      </div>
      <div role="tabpanel" className="relative z-0 min-w-0 space-y-6 overflow-x-hidden pt-4">
{tab === "overview" && <Overview campaignId={id} maxLiveCalls={liveCallsAllocation.data?.campaigns.find((item) => item.id === id)?.max_live_calls} maxLiveCallsLoading={liveCallsAllocation.isLoading} report={report.data} callsSummary={costCalls.data?.summary} callsLoading={costCalls.isLoading} loading={report.isLoading} error={report.isError ? (report.error as Error).message : null} onRetry={() => report.refetch()} lastSchedule={schedule.data} />}
          {tab === "calls" && (
            <CallsCard
              campaignId={id}
              calls={report.data?.calls}
              callRecords={costCalls.data?.calls}
              pools={plivoPools.data}
              poolIds={campaign.plivo_pool_ids ?? []}
              loading={report.isLoading}
              error={report.isError ? (report.error as Error).message : null}
              onRetry={() => report.refetch()}
            />
          )}
          {tab === "costs" && (
            <CampaignCosts
              campaignId={id}
              calls={costCalls.data?.calls}
              summary={costCalls.data?.summary}
              callsLoading={costCalls.isLoading}
              totalAiCost={getCampaignAiCost(report.data)}
              totalPlivoBilling={report.data?.summary.total_billing}
              billedSeconds={report.data?.summary.cost_breakdown?.usage?.billed_seconds}
              billedMinutes={report.data?.summary.cost_breakdown?.usage?.billed_minutes}
              reportCostBreakdown={report.data?.summary.cost_breakdown?.parts}
              reportTotalCost={report.data?.summary.total_cost}
              billingLoading={report.isLoading}
            />
          )}
          {tab === "classification" && (
            <CampaignClassificationChart campaignId={id} agentId={campaign.agent_id} />
          )}
          {tab === "settings" && <SettingsTab campaign={campaign} />}
      </div>
    </div>
  );
}

function CampaignClassificationChart({ campaignId, agentId }: { campaignId: string; agentId: string }) {
  const summary = useCampaignClassifications(campaignId);
  const configured = useClassifications(agentId, campaignId);
  const agents = useAgents();
  const [selected, setSelected] = useState<{ id: string | null; name: string } | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [graphPage, setGraphPage] = useState(1);
  const loading = summary.status === "pending" || configured.isLoading || agents.isLoading;
  const showLoading = useSkeletonVisibility(loading);

  if (loading || showLoading) return showLoading ? <ChartSkeleton height="h-72" /> : null;

  if (summary.status === "error") return <ErrorState message={summary.error.message} onRetry={() => summary.refetch()} />;

  const classifications = summary.data.classifications ?? [];
  const configuredClassifications = configured.data?.classifications ?? [];
  const agentClassifications = agents.data?.find((agent) => agent.id === agentId)?.classifications ?? [];
  const categories = configuredClassifications.length
    ? configuredClassifications
    : classifications.length
      ? classifications
      : agentClassifications;
  const bars: Array<{ id: string | null; name: string; calls: number }> = categories.map((classification) => ({
    id: classification.id,
    name: classification.name,
    calls: classifications.find((item) => item.id === classification.id)?.calls ?? 0,
  }));
  if ((summary.data.unclassified_calls ?? 0) > 0 || bars.length === 0) {
    bars.push({ id: null, name: "Unclassified", calls: summary.data.unclassified_calls ?? 0 });
  }
  const totalClassifiedCalls = bars.reduce((total, bar) => total + bar.calls, 0);
  const donutItems = [...bars]
    .sort((a, b) => b.calls - a.calls)
    .map((bar, index) => {
      const key = bar.name.replaceAll("_", " ").trim().toLowerCase();
      return { ...bar, color: CLASSIFICATION_COLORS[key] ?? CLASSIFICATION_FALLBACK_COLORS[index % CLASSIFICATION_FALLBACK_COLORS.length] };
    });
  const circumference = 2 * Math.PI * 60;
  const noCallValues = bars.every((bar) => bar.calls === 0);
  const maxCalls = Math.max(1, ...bars.map((bar) => bar.calls));
  const graphPageSize = 10;
  const graphPageCount = Math.max(1, Math.ceil(bars.length / graphPageSize));
  const graphBars = bars.slice((graphPage - 1) * graphPageSize, graphPage * graphPageSize);
  const yTicks = [...new Set([maxCalls, Math.ceil(maxCalls * 0.75), Math.ceil(maxCalls * 0.5), Math.ceil(maxCalls * 0.25), 0])];

  return (
    <>
    <Card
      title="Call classifications"
      description={(
        <>
          <span className="md:hidden">Tap a slice or a row to view its calls.</span>
          <span className="hidden md:inline">{summary.data.total_calls} calls grouped by classification. Select a bar to view its calls.</span>
        </>
      )}
      flush
      actions={<ClassificationExportButton campaignId={campaignId} categories={bars} />}
      actionsClassName="w-full sm:w-auto"
      className="[&>div:first-child]:px-3.5 md:[&>div:first-child]:px-5"
    >
      <div className="p-3.5 md:p-5">
      <div className="md:hidden">
        <svg viewBox="0 0 200 200" className="mx-auto block w-full max-w-[220px] outline-none focus:outline-none focus-visible:outline-none" style={{ WebkitTapHighlightColor: "transparent" }} role="img" aria-label={`Donut chart of ${totalClassifiedCalls} calls across ${donutItems.length} classifications`}>
          {totalClassifiedCalls > 0 ? (
            <>
              {donutItems.reduce<{ offset: number; circles: ReactNode[] }>((acc, item) => {
                const segmentLength = (item.calls / totalClassifiedCalls) * circumference;
                const isSelected = Boolean(selected && selected.id === item.id && selected.name === item.name);
                acc.circles.push(
                  <circle
                    key={item.id ?? item.name}
                    cx="100"
                    cy="100"
                    r="60"
                    fill="none"
                    stroke={item.color}
                    strokeWidth="28"
                    strokeDasharray={`${Math.max(0, segmentLength - 1.5)} ${circumference - Math.max(0, segmentLength - 1.5)}`}
                    strokeDashoffset={-acc.offset}
                    transform="rotate(-90 100 100)"
                    opacity={selected && !isSelected ? 0.3 : 1}
                    className="cursor-pointer transition-opacity outline-none focus:outline-none focus-visible:outline-none"
                    style={{ WebkitTapHighlightColor: "transparent" }}
                    aria-hidden="true"
                    onClick={() => setSelected((current) => current && current.id === item.id && current.name === item.name ? null : { id: item.id, name: item.name })}
                  />,
                );
                acc.offset += segmentLength;
                return acc;
              }, { offset: 0, circles: [] }).circles}
              {selected ? (
                <>
                  <text x="100" y="96" textAnchor="middle" className="fill-heading font-mono text-[26px] font-medium">{donutItems.find((item) => item.id === selected.id && item.name === selected.name)?.calls ?? 0}</text>
                  <text x="100" y="116" textAnchor="middle" fontSize={selected.name.length > 16 ? 8 : 11} className="fill-muted">{selected.name.replaceAll("_", " ")}</text>
                </>
              ) : (
                <>
                  <text x="100" y="96" textAnchor="middle" className="fill-heading font-mono text-[26px] font-medium">{totalClassifiedCalls}</text>
                  <text x="100" y="116" textAnchor="middle" className="fill-muted text-[11px]">calls</text>
                </>
              )}
            </>
          ) : (
            <>
              <circle cx="100" cy="100" r="60" fill="none" stroke="currentColor" strokeWidth="28" className="text-hairline outline-none focus:outline-none focus-visible:outline-none" style={{ WebkitTapHighlightColor: "transparent" }} aria-hidden="true" />
              <text x="100" y="104" textAnchor="middle" className="fill-muted text-[11px]">No calls yet</text>
            </>
          )}
        </svg>
        <div className="mt-3 space-y-1">
          {donutItems.map((item) => {
            const isSelected = Boolean(selected && selected.id === item.id && selected.name === item.name);
            const percentage = totalClassifiedCalls ? (item.calls / totalClassifiedCalls) * 100 : 0;
            return (
              <div key={item.id ?? item.name}>
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelected((current) => current && current.id === item.id && current.name === item.name ? null : { id: item.id, name: item.name })}
                  className={clsx(
                    "flex min-h-[48px] w-full items-center gap-2.5 rounded-md border px-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                    isSelected ? "border-blue-500 bg-blue-50 dark:border-blue-400 dark:bg-blue-950/40" : "border-transparent hover:bg-surface-hover",
                  )}
                >
                  <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate text-sm text-heading">{item.name.replaceAll("_", " ")}</span>
                  <span className="tnum shrink-0 font-mono font-medium text-heading">{item.calls}</span>
                  <span className="w-10 shrink-0 text-right text-xs text-muted">{percentage > 0 && percentage < 1 ? "<1%" : `${Math.round(percentage)}%`}</span>
                </button>
                {isSelected && (
                  <Button
                    className="btn-blue-filled mt-1 min-h-[44px] w-full"
                    onClick={() => setDetailsOpen(true)}
                  >
                    View details
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <div className="hidden md:block">
      <div
        role="group"
        aria-label="Calls by classification"
        className="no-scrollbar flex min-h-64 gap-2 overflow-x-auto px-2 pb-2 pt-5"
      >
        <div className="relative h-40 w-7 shrink-0 text-right text-xs text-muted" aria-hidden="true">
          {yTicks.map((tick) => (
            <span
              key={tick}
              className="absolute right-0 -translate-y-1/2 tnum"
              style={{ top: `${(1 - tick / maxCalls) * 100}%` }}
            >
              {tick}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="pointer-events-none absolute inset-x-0 top-0 z-0 h-40" aria-hidden="true">
            {yTicks.map((tick) => (
              <span
                key={tick}
                className="absolute inset-x-0 border-t border-dashed border-hairline"
                style={{ top: `${(1 - tick / maxCalls) * 100}%` }}
              />
            ))}
          </div>
          <div
            className="relative z-10 grid h-56 w-full gap-3"
            style={{ gridTemplateColumns: `repeat(${graphBars.length}, minmax(0, 1fr))` }}
          >
            {graphBars.map((bar, pageIndex) => {
              const index = (graphPage - 1) * graphPageSize + pageIndex;
              const color = CLASSIFICATION_BAR_COLORS[index % CLASSIFICATION_BAR_COLORS.length];
              const barHeight = noCallValues ? 28 + ((index * 37 + 19) % 58) : Math.max(5, (bar.calls / maxCalls) * 100);
              return (
                <button
                  key={bar.id ?? "unclassified"}
                  type="button"
                  onClick={() => {
                    setSelected({ id: bar.id, name: bar.name });
                    setDetailsOpen(true);
                  }}
                  aria-label={`View ${bar.calls} calls for ${bar.name}`}
                  className="group grid h-56 w-full grid-rows-[10rem_2rem] justify-items-center gap-2 rounded-md text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <span className="relative flex h-40 w-full items-end justify-center overflow-visible border-b border-hairline">
                    <span
                      className="tnum absolute z-10 text-xs font-semibold text-heading"
                      style={{ bottom: `calc(${barHeight}% + 4px)` }}
                    >
                      {bar.calls}
                    </span>
                    <span
                      className={clsx(
                        "block w-1/2 max-w-20 rounded-t-md transition-[height,opacity] group-hover:opacity-90",
                        noCallValues && "animate-pulse opacity-40",
                      )}
                      style={{
                        height: `${barHeight}%`,
                        backgroundColor: color,
                        boxShadow: noCallValues ? undefined : `0 2px 8px ${color}35`,
                      }}
                    />
                  </span>
                  <span className="line-clamp-2 min-h-8 w-full break-words px-0.5 text-xs font-medium leading-normal text-heading">
                    {bar.name.replaceAll("_", " ")}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      </div>
      {graphPageCount > 1 && (
        <div className="mt-3 hidden items-center justify-end gap-2 border-t border-hairline px-2 pt-3 text-sm text-muted md:flex">
          <Button size="sm" className="btn-blue-filled" onClick={() => setGraphPage((current) => Math.max(1, current - 1))} disabled={graphPage <= 1}>
            Previous graph
          </Button>
          <span className="shrink-0 whitespace-nowrap">Graph page {graphPage} of {graphPageCount}</span>
          <Button size="sm" className="btn-blue-filled" onClick={() => setGraphPage((current) => Math.min(graphPageCount, current + 1))} disabled={graphPage >= graphPageCount}>
            Next graph
          </Button>
        </div>
      )}
      {noCallValues && (
        <p className="hidden px-5 pb-4 text-center text-xs text-muted md:block">
          Placeholder bars show the available classifications. Values will appear when calls are classified.
        </p>
      )}
      </div>
    </Card>
    {detailsOpen && selected && (
      <Drawer full offsetSidebar title={selected.name === "Unclassified" ? "Unclassified calls" : selected.name.replaceAll("_", " ")} onClose={() => setDetailsOpen(false)}>
        {selected.id ? (
          <CampaignClassificationCalls
            campaignId={campaignId}
            classificationId={selected.id}
            classificationName={selected.name}
            totalCalls={bars.find((bar) => bar.id === selected.id)?.calls ?? 0}
            exportCategoryId={selected.id}
            onBack={() => setDetailsOpen(false)}
          />
        ) : (
          <CampaignUnclassifiedCalls campaignId={campaignId} totalCalls={bars.find((bar) => bar.id === null)?.calls ?? 0} exportCategory="unclassified" onBack={() => setDetailsOpen(false)} />
        )}
      </Drawer>
    )}
    </>
  );
}

function CampaignClassificationCalls({
  campaignId,
  classificationId,
  classificationName,
  totalCalls,
  exportCategoryId,
  onBack,
}: {
  campaignId: string;
  classificationId: string;
  classificationName: string;
  totalCalls: number;
  exportCategoryId: string;
  onBack: () => void;
}) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [searchLoading, setSearchLoading] = useState(false);
  const searchFetchStarted = useRef(false);
  const [status, setStatus] = useState("");
  const calls = useCampaignClassificationCalls(campaignId, classificationId, {
    page,
    page_size: pageSize,
    search: search.trim() || undefined,
    status: status || undefined,
  });
  useEffect(() => {
    if (!searchLoading) return;
    if (search.trim() && !calls.isPlaceholderData && (calls.data?.calls.length ?? 0) > 0) {
      searchFetchStarted.current = false;
      setSearchLoading(false);
      return;
    }
    if (calls.isFetching) searchFetchStarted.current = true;
    else if (searchFetchStarted.current) {
      searchFetchStarted.current = false;
      setSearchLoading(false);
    }
  }, [searchLoading, search, calls.data, calls.isPlaceholderData, calls.isFetching]);

  return (
    <ClassificationCallsPanel
      campaignId={campaignId}
      title={classificationName}
      data={calls.data}
      totalCalls={totalCalls}
      loading={calls.isLoading}
      searching={searchLoading}
      error={calls.isError ? calls.error.message : null}
      page={page}
      pageSize={pageSize}
      onPageChange={setPage}
      onPageSizeChange={(value) => { setPageSize(value); setPage(1); }}
      search={search}
      onSearchChange={(value) => {
        searchFetchStarted.current = false;
        setSearchLoading(true);
        setSearch(value);
        setPage(1);
      }}
      status={status}
      onStatusChange={(value) => { setStatus(value); setPage(1); }}
      exportCategoryId={exportCategoryId}
      onBack={onBack}
      onRetry={() => calls.refetch()}
    />
  );
}

function CampaignUnclassifiedCalls({ campaignId, totalCalls, exportCategory, onBack }: { campaignId: string; totalCalls: number; exportCategory: string; onBack: () => void }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [status, setStatus] = useState("");
  const calls = useCampaignUnclassifiedCalls(campaignId, { page, page_size: pageSize, status: status || undefined });

  return (
    <ClassificationCallsPanel
      campaignId={campaignId}
      title="Unclassified calls"
      data={calls.data}
      totalCalls={totalCalls}
      loading={calls.isLoading}
      error={calls.isError ? calls.error.message : null}
      page={page}
      pageSize={pageSize}
      onPageChange={setPage}
      onPageSizeChange={(value) => { setPageSize(value); setPage(1); }}
      status={status}
      onStatusChange={(value) => { setStatus(value); setPage(1); }}
      exportCategory={exportCategory}
      onBack={onBack}
      onRetry={() => calls.refetch()}
    />
  );
}

function ClassificationCallsPanel({
  campaignId,
  title,
  data,
  totalCalls: fallbackTotal,
  loading,
  searching = false,
  error,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  search: controlledSearch,
  onSearchChange,
  status: controlledStatus = "",
  onStatusChange,
  exportCategoryId,
  exportCategory,
  onBack,
  onRetry,
}: {
  campaignId: string;
  title: string;
  data: ClassificationCallsResponse | undefined;
  totalCalls: number;
  loading: boolean;
  searching?: boolean;
  error: string | null;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  search?: string;
  onSearchChange?: (search: string) => void;
  status?: string;
  onStatusChange?: (status: string) => void;
  exportCategoryId?: string;
  exportCategory?: string;
  onBack: () => void;
  onRetry: () => void;
}) {
  const calls = useMemo(() => data?.calls ?? [], [data?.calls]);
  const [localSearch, setLocalSearch] = useState("");
  const search = controlledSearch ?? localSearch;
  const status = controlledStatus;
  const serverSearchEnabled = controlledSearch !== undefined && onSearchChange !== undefined;
  const total = (serverSearchEnabled && search.trim()) || status
    ? data?.total ?? 0
    : Math.max(data?.total ?? 0, fallbackTotal);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const [durationOrder, setDurationOrder] = useState<"normal" | "desc" | "asc">("normal");
  const [selectedCall, setSelectedCall] = useState<ClassificationCall | null>(null);
  const showCallsSkeleton = useSkeletonVisibility(loading);
  const [lastOpenedCallId, setLastOpenedCallId] = useState<string | null>(null);
  const [knownStatuses, setKnownStatuses] = useState<string[]>([]);
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const statusMenuRef = useRef<HTMLDivElement>(null);
  const statusOptionsMenuRef = useRef<HTMLDivElement>(null);
  const [statusMenuAnchor, setStatusMenuAnchor] = useState<{ left: number; top: number } | null>(null);
  useEffect(() => {
    const pageStatuses = calls.map((call) => call.status).filter((value): value is string => Boolean(value));
    if (pageStatuses.length) setKnownStatuses((current) => Array.from(new Set([...current, ...pageStatuses])).sort());
  }, [calls]);
  useEffect(() => {
    if (!statusMenuOpen) return;
    const closeOnOutsideMouseDown = (event: MouseEvent) => {
      if (!statusMenuRef.current?.contains(event.target as Node) && !statusOptionsMenuRef.current?.contains(event.target as Node)) setStatusMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setStatusMenuOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutsideMouseDown);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideMouseDown);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [statusMenuOpen]);
  useEffect(() => {
    if (!statusMenuOpen) {
      setStatusMenuAnchor(null);
      return;
    }
    const updateAnchor = () => {
      const rect = statusMenuRef.current?.getBoundingClientRect();
      if (rect) setStatusMenuAnchor({ left: rect.left, top: rect.bottom + 4 });
    };
    updateAnchor();
    window.addEventListener("resize", updateAnchor);
    window.addEventListener("scroll", updateAnchor, true);
    return () => {
      window.removeEventListener("resize", updateAnchor);
      window.removeEventListener("scroll", updateAnchor, true);
    };
  }, [statusMenuOpen]);
  const visibleCalls = useMemo(() => {
    const term = search.trim().toLowerCase();
    const filtered = (serverSearchEnabled || onStatusChange)
      ? calls
      : calls.filter((call) => !term || [call.name, call.phone, call.status, call.classification]
          .some((value) => value?.toLowerCase().includes(term)));
    const statusFiltered = status ? filtered.filter((call) => call.status === status) : filtered;
    if (durationOrder === "normal") return statusFiltered;
    return statusFiltered.sort((a, b) => {
        const aDuration = a.duration_seconds ?? -1;
        const bDuration = b.duration_seconds ?? -1;
        if (aDuration < 0) return bDuration < 0 ? 0 : 1;
        if (bDuration < 0) return -1;
        return durationOrder === "desc" ? bDuration - aDuration : aDuration - bDuration;
      });
  }, [calls, durationOrder, search, serverSearchEnabled, status, onStatusChange]);
  const statusOptions = knownStatuses;
  const mobileCallItems = visibleCalls.map((call, index) => {
    const rowId = call.call_uuid ?? call.attempt_id ?? `${page}-${index}`;
    return {
      id: rowId,
      avatar: "",
      hideAvatar: true,
      title: call.name || "Unnamed caller",
      subtitle: call.phone || "-",
      badge: call.status ? <StatusBadge status={call.status} /> : undefined,
      keyValue: {
        label: "Duration",
        value: <span className="tnum">{call.duration_seconds != null ? formatDuration(call.duration_seconds) : "-"}</span>,
      },
      details: [
        { label: "Time", value: formatDate(call.classified_at ?? call.ended_at), fullWidth: true },
      ],
      actions: [
        {
          label: "View details",
          onClick: () => {
            setSelectedCall(call);
            setLastOpenedCallId(rowId);
          },
        },
      ],
    };
  });

  return (
    <div className="space-y-4">
      <Button variant="ghost" className="!bg-transparent !shadow-none hover:!bg-transparent" onClick={onBack}>
        <ArrowLeft size={16} aria-hidden /> All classifications
      </Button>

      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-heading">{title}</h2>
            <p className="text-xs text-muted">{total} calls in this classification.</p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <div className="blue-fields w-full sm:max-w-64">
            <SearchInput
              value={search}
              onChange={(value) => {
                if (onSearchChange) onSearchChange(value);
                else {
                  setLocalSearch(value);
                  onPageChange(1);
                }
              }}
              placeholder={serverSearchEnabled ? "Search name or number" : "Search name, number or status"}
              className="w-full"
              loading={searching}
            />
          </div>
          <div ref={statusMenuRef} className="relative inline-block w-full text-left sm:w-auto">
            <button
              type="button"
              aria-label={`Filter calls by status: ${status ? status.replaceAll("_", " ") : "All"}`}
              aria-haspopup="listbox"
              aria-expanded={statusMenuOpen}
              aria-controls="classification-status-filter-menu"
              onClick={(event) => {
                event.stopPropagation();
                setStatusMenuOpen((open) => !open);
              }}
              className="inline-flex h-10 w-full items-center justify-between gap-2 rounded-md border border-gray-300 px-3 text-sm font-normal text-gray-700 hover:border-gray-400 dark:text-white sm:w-44"
            >
              <span>Status: {status ? status.replaceAll("_", " ") : "All"}</span>
              <ChevronDown size={14} aria-hidden="true" />
            </button>
            {statusMenuOpen && statusMenuAnchor && (
              <Portal>
                <div
                  id="classification-status-filter-menu"
                  ref={statusOptionsMenuRef}
                  role="listbox"
                  aria-label="Filter by status"
                  style={{ position: "fixed", left: statusMenuAnchor.left, top: statusMenuAnchor.top }}
                  className="fixed z-[70] max-h-60 min-w-40 overflow-y-auto rounded-md border border-gray-300 bg-white py-1 shadow-md dark:border-blue-700 dark:bg-blue-900"
                >
                  {[{ value: "", label: "All" }, ...statusOptions.map((option) => ({ value: option, label: option.replaceAll("_", " ") }))].map((option) => {
                    const selected = status === option.value;
                    return (
                      <button
                        key={option.value || "all"}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={(event) => {
                          event.stopPropagation();
                          onStatusChange?.(option.value);
                          setStatusMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-4 whitespace-nowrap px-3 py-1.5 text-left text-xs text-gray-700 hover:text-black dark:text-white dark:hover:bg-black dark:hover:text-white ${selected ? "font-medium" : "font-normal"}`}
                      >
                        <span>{option.label}</span>
                        {selected && <Check size={14} aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </Portal>
            )}
          </div>
          <ClassificationExportButton
            campaignId={campaignId}
            categoryId={exportCategoryId}
            category={exportCategory}
            search={search}
            status={status}
          />
          </div>
        </div>
        {error ? (
          <ErrorState message={error} onRetry={onRetry} />
        ) : loading || showCallsSkeleton ? (
          showCallsSkeleton ? <CampaignClassificationSkeleton /> : null
        ) : (
            <div className="blue-fields space-y-3">
            <Table className="blue-table !overflow-visible !rounded-none !border-b-0" headClassNames={["rounded-tl-lg", "", "", "", "rounded-tr-lg"]} head={[
              "Name",
              "Mobile number",
              "Status",
              <SortHead
                key="duration-sort"
                label="Duration"
                active={durationOrder !== "normal"}
                dir={durationOrder === "normal" ? null : durationOrder}
                ariaSort={durationOrder === "normal" ? "none" : durationOrder === "asc" ? "ascending" : "descending"}
                onClick={() => setDurationOrder((order) => order === "normal" ? "desc" : order === "desc" ? "asc" : "normal")}
              />,
              "Time",
            ]} label={`${title} calls`} mobileItems={mobileCallItems}>
              {visibleCalls.length === 0 ? (
                <TableMessage cols={5}>{search.trim() ? "No calls match your search." : "No call records are available."}</TableMessage>
              ) : visibleCalls.map((call, index) => (
                <tr
                  key={call.call_uuid ?? call.attempt_id ?? `${page}-${index}`}
                  tabIndex={0}
                  onClick={() => {
                    setSelectedCall(call);
                    setLastOpenedCallId(call.call_uuid ?? call.attempt_id ?? `${page}-${index}`);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      setSelectedCall(call);
                      setLastOpenedCallId(call.call_uuid ?? call.attempt_id ?? `${page}-${index}`);
                    }
                  }}
                  className={`cursor-pointer align-middle outline-none transition-colors ${
                    lastOpenedCallId === (call.call_uuid ?? call.attempt_id ?? `${page}-${index}`)
                      ? "bg-[var(--primary-tint)] shadow-[inset_3px_0_0_var(--primary-marker)] "
                      : "hover:bg-surface-hover focus-visible:bg-surface-hover focus-visible:shadow-[inset_3px_0_0_var(--primary)] "
                  }`}
                >
                  <td className="px-4 py-3 font-medium text-heading">
                    {call.name || "Unnamed caller"}
                    {lastOpenedCallId === (call.call_uuid ?? call.attempt_id ?? `${page}-${index}`) && (
                      <span className="ml-2 inline-flex rounded-full bg-[var(--primary-tint)] px-2 py-0.5 text-[10px] font-medium text-link">
                        Last opened
                      </span>
                    )}
                  </td>
                  <td className="tnum whitespace-nowrap px-4 py-3 text-body">{call.phone || "-"}</td>
                  <td className="px-4 py-3">{call.status ? <StatusBadge status={call.status} /> : "-"}</td>
                  <td className="tnum whitespace-nowrap px-4 py-3 text-body">
                    {call.duration_seconds != null ? formatDuration(call.duration_seconds) : "-"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-muted">
                    {formatDate(call.classified_at ?? call.ended_at)}
                  </td>
                </tr>
              ))}
            </Table>

            <div className="flex flex-col gap-3 px-1 py-2 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <span aria-live="polite">
                  Showing {total === 0 ? 0 : (page - 1) * pageSize + 1}-{Math.min(page * pageSize, total)} of {total}
                </span>
                <label className="flex items-center gap-2">
                  <span>Rows</span>
                  <select value={pageSize} onChange={(event) => onPageSizeChange(Number(event.target.value))} className="h-9 rounded-md border border-hairline bg-surface px-2 text-sm text-heading">
                    {getPageSizes(total).map((size) => <option key={size} value={size}>{size}</option>)}
                  </select>
                </label>
              </div>
            {total > pageSize && (
              <div className="flex items-center justify-between gap-2 sm:justify-end">
                <div className="flex gap-2">
                  <Button size="sm" className="btn-blue-filled" onClick={() => onPageChange(page - 1)} disabled={page <= 1}>
                    Previous
                  </Button>
                  <span className="inline-flex items-center whitespace-nowrap px-2 font-medium text-heading" aria-live="polite">Page {page} of {pageCount}</span>
                  <Button size="sm" className="btn-blue-filled" onClick={() => onPageChange(page + 1)} disabled={page >= pageCount}>
                    Next
                  </Button>
                </div>
              </div>
            )}
            </div>
          </div>
        )}
      </div>
      {selectedCall && (
        <ClassificationCallDrawer campaignId={campaignId} call={selectedCall} classificationName={title} onClose={() => setSelectedCall(null)} />
      )}
    </div>
  );
}

function ClassificationExportButton({
  campaignId,
  categoryId,
  category,
  search,
  status,
  categories,
}: {
  campaignId: string;
  categoryId?: string;
  category?: string;
  search?: string;
  status?: string;
  categories?: Array<{ id: string | null; name: string }>;
}) {
  const [exporting, setExporting] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState("");

  const handleExport = async () => {
    setExporting(true);
    try {
      const selectedOption = categories?.find((option) => (option.id ?? "unclassified") === selectedCategory);
      const file = await exportCampaignClassificationSheet(campaignId, {
        category_id: categoryId ?? selectedOption?.id ?? undefined,
        category: category ?? (selectedOption?.id === null ? "unclassified" : undefined),
        search,
        status: status || undefined,
      });
      const objectUrl = URL.createObjectURL(file);
      const link = document.createElement("a");
      const categoryLabel = category ?? selectedOption?.name;
      const categorySlug = categoryLabel?.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const statusSlug = status?.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "all";
      link.href = objectUrl;
      link.download = `campaign-${campaignId}-classifications-${categorySlug ?? (categoryId ? "selected" : "all-categories")}-${statusSlug}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      showSuccessNotification("The classification sheet has been downloaded.", { title: "Export complete" });
    } catch (error) {
      showError(error, "The classification sheet could not be exported. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="grid w-full grid-cols-1 gap-3 sm:flex sm:w-auto sm:items-center">
      {categories && (
        <Select
          aria-label="Export classification category"
          value={selectedCategory}
          onChange={(event) => setSelectedCategory(event.target.value)}
          className="h-10 w-full min-w-0 sm:min-w-40 sm:w-auto"
          disabled={exporting}
        >
          <option value="">All categories</option>
          {categories.map((option) => (
            <option key={option.id ?? "unclassified"} value={option.id ?? "unclassified"}>
              {option.name.replaceAll("_", " ")}
            </option>
          ))}
        </Select>
      )}
      <Button size="md" className="btn-blue-filled w-full justify-center whitespace-nowrap sm:w-auto" onClick={() => void handleExport()} disabled={exporting}>
        {exporting ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Download size={15} aria-hidden />}
        {exporting ? "Exporting…" : "Export Excel"}
      </Button>
    </div>
  );
}

function ClassificationCallDrawer({
  campaignId,
  call,
  classificationName,
  onClose,
}: {
  campaignId: string;
  call: ClassificationCall;
  classificationName: string;
  onClose: () => void;
}) {
  const report = useCampaignReport(campaignId);
  const reportCalls = report.data?.calls ?? [];
  const normalizedPhone = (value: string | null | undefined) => value?.replace(/\D/g, "") ?? "";
  const matchedCampaignCall = reportCalls.find((item) => item.call_id === call.call_uuid)
    ?? reportCalls.find((item) => normalizedPhone(item.phone) === normalizedPhone(call.phone)
      && item.lead_name?.trim().toLowerCase() === call.name?.trim().toLowerCase())
    ?? reportCalls.find((item) => normalizedPhone(item.phone) === normalizedPhone(call.phone));
  const detailsCallId = matchedCampaignCall?.call_id ?? null;
  const details = useCampaignCallDetail(campaignId, detailsCallId);
  const callTime = call.classified_at ?? call.ended_at;

  return (
    <Drawer
      wide
      title={call.name || call.phone || "Call details"}
      description={call.phone || undefined}
      onClose={onClose}
    >
      <DetailList
        columns={2}
        mobileTwoColumns
        items={[
          { label: "Name", value: call.name || "Unnamed caller", wide: (call.name?.length ?? 0) > 24 },
          { label: "Mobile number", value: <span className="tnum">{call.phone || "-"}</span>, wide: (call.phone?.length ?? 0) > 18 },
          { label: "Status", value: call.status ? <StatusBadge status={call.status} /> : "-" },
          { label: "Classification", value: call.classification || classificationName, wide: (call.classification?.length ?? classificationName.length) > 24 },
          { label: "Time", value: formatDate(callTime), wide: formatDate(callTime).length > 22 },
          { label: "Classified at", value: formatDate(call.classified_at), wide: formatDate(call.classified_at).length > 22 },
          { label: "Ended at", value: formatDate(call.ended_at), wide: formatDate(call.ended_at).length > 22 },
          { label: "Transfer status", value: call.transfer_status ? humanize(call.transfer_status) : "-", wide: (call.transfer_status?.length ?? 0) > 22 },
          { label: "Call ID", value: <span className="break-all font-mono text-xs">{call.call_uuid || "-"}</span>, wide: true },
        ]}
      />

      <section className="space-y-3">
        <SkeletonBoundary loading={report.isLoading || details.isLoading} skeleton={<CallDetailsSkeleton />}>
        {report.isError ? (
          <ErrorState message={report.error.message} onRetry={() => report.refetch()} />
        ) : details.isError ? (
          <ErrorState message={details.error.message} onRetry={() => details.refetch()} />
        ) : !detailsCallId ? (
          <p className="rounded-md bg-raised p-3 text-sm text-muted">
            Could not match this lead to a campaign call record.
          </p>
        ) : details.data ? (
          <>
            <DetailList
              columns={2}
              mobileTwoColumns
              items={[
                { label: "Attempts", value: <span className="tnum">{details.data.call.attempt_count} of {details.data.call.max_attempts}</span> },
                { label: "Called from", value: <span className="tnum">{details.data.call.caller_number || "-"}</span> },
                { label: "Created", value: formatDateWithSeconds(details.data.call.created_at), wide: formatDateWithSeconds(details.data.call.created_at).length > 22 },
                { label: "Updated", value: formatDateWithSeconds(details.data.call.updated_at), wide: formatDateWithSeconds(details.data.call.updated_at).length > 22 },
                  { label: "Total cost", value: <span className="tnum">₹{formatMoney(details.data.call.total_plivo_cost + details.data.call.total_sarvam_cost, 2)}</span> },
              ]}
            />
            {call.reason && (
              <section className="mt-5 space-y-2">
                <h4 className="eyebrow">Classification reason</h4>
                <p className="whitespace-pre-wrap rounded-md bg-raised p-3 text-sm text-body">{call.reason}</p>
              </section>
            )}
            <div className="space-y-3">
              {details.data.attempts.map((attempt) => <AttemptCard key={attempt.attempt_id} attempt={attempt} showDuration={false} showRecordingUrl mobileTwoColumns />)}
            </div>
            {call.audio && details.data.attempts.every((attempt) => !attempt.recording_url) && (
              <section className="space-y-2">
                <h4 className="eyebrow">Recording</h4>
                <RecordingUrl value={call.audio} />
                <audio controls preload="none" src={call.audio} className="w-full">
                  Your browser does not support audio.
                </audio>
              </section>
            )}
          </>
        ) : null}
        </SkeletonBoundary>
      </section>

    </Drawer>
  );
}

/* -------------------------------- Overview -------------------------------- */

function Overview({
  campaignId,
  maxLiveCalls,
  maxLiveCallsLoading,
  report,
  callsSummary,
  callsLoading,
  loading,
  error,
  onRetry,
  lastSchedule,
}: {
  campaignId: string;
  maxLiveCalls?: number;
  maxLiveCallsLoading: boolean;
  report: CampaignReport | undefined;
  callsSummary?: CampaignCallsSummary;
  callsLoading: boolean;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  lastSchedule: ReturnType<typeof useScheduleCampaign>["data"];
}) {
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  const s = report?.summary;
  const v = (n: React.ReactNode) => (n == null || n === "-" ? 0 : n);
  const pct = (n: number) => (s && s.total_calls ? ` · ${Math.round((n / s.total_calls) * 100)}%` : "");
  const totalCampaignCost = s?.total_cost;
  const c = (n: React.ReactNode) => (n == null || n === "-" ? 0 : n);
  return (
    <>
      <div className="campaign-detail-stat-cards grid auto-rows-fr grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard title="Leads to call" value={v(s?.total_calls)} icon={<PhoneCall />} color="blue" loading={loading} subtext={s ? `${s.queued_calls} still queued` : undefined} />
        <StatCard title="Calls made" value={c(callsSummary?.total_calls_made)} icon={<PhoneCall />} color="pink" loading={callsLoading || callsSummary === undefined} subtext="Across all attempts" />
        <StatCard title="Live calls right now" value={callsSummary?.live_calls ?? 0} icon={<Radio />} color="amber" loading={callsLoading || callsSummary === undefined} subtext="Currently in progress" />
        <StatCard title="Answered" value={v(s?.answered_calls)} icon={<CheckCircle2 />} color="emerald" loading={loading} subtext={s ? `Completed or hung up${pct(s.answered_calls)}` : undefined} />
        <StatCard title="Transferred" value={v(s?.transferred_calls)} icon={<PhoneForwarded />} color="purple" loading={loading} subtext={s ? `To transfer agent${pct(s.transferred_calls)}` : undefined} />
        <StatCard title="Not reached" value={v(s?.failed_calls)} icon={<PhoneOff />} color="red" loading={loading} subtext={s ? `Failed or no answer${pct(s.failed_calls)}` : undefined} />
        <StatCard title="Max live calls" value={maxLiveCalls ?? 0} icon={<Radio />} color="amber" loading={maxLiveCallsLoading} subtext="Campaign concurrency cap" />
        <StatCard title="Talk time" value={v(formatDuration(s?.total_call_seconds))} icon={<Clock />} color="violet" loading={loading} subtext={s ? `${s.total_call_minutes} min total` : undefined} />
        <StatCard title="Total campaign cost" value={v(formatMoney(totalCampaignCost, 2))} icon={<IndianRupee />} color="sky" loading={loading} subtext="AI cost + Plivo billing" />
        <StatCard title="Running for" value={v(formatDuration(s?.total_run_seconds))} icon={<Timer />} color="indigo" loading={loading} subtext="Since the campaign started" />
      </div>

      <DispatchPanel campaignId={campaignId} />

      {lastSchedule && (
        <Card title="Last schedule run" description={formatDate(lastSchedule.scheduled_at)}>
          <DetailList
            columns={3}
            items={[
              { label: "Eligible leads", value: <span className="tnum">{lastSchedule.eligible_leads}</span> },
              { label: "Calls created", value: <span className="tnum">{lastSchedule.created_calls}</span> },
              { label: "Already scheduled", value: <span className="tnum">{lastSchedule.already_scheduled}</span> },
              { label: "Skipped (do not call)", value: <span className="tnum">{lastSchedule.skipped_do_not_call}</span> },
            ]}
          />
        </Card>
      )}
    </>
  );
}

/* --------------------------------- Calls ---------------------------------- */

function CallsCard({
  campaignId,
  calls,
  callRecords,
  pools,
  poolIds,
  loading,
  error,
  onRetry,
}: {
  campaignId: string;
  calls: CampaignCallSummary[] | undefined;
  callRecords: CampaignCallsResponse["calls"] | undefined;
  pools: PlivoPool[] | undefined;
  poolIds: string[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [callerNumberFilter, setCallerNumberFilter] = useState("all");
  const [poolFilter, setPoolFilter] = useState("all");
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" } | null>(null);
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [selectedCallback, setSelectedCallback] = useState<CampaignCallbacksResponse["callbacks"][number] | null>(null);
  const callbacksQuery = useCampaignCallbacks(campaignId, filter === "callbacks");
  const whatsappDeliveriesQuery = useQuery({
    queryKey: ["whatsapp-deliveries", "recent"],
    queryFn: () => listWhatsAppDeliveries({ limit: 500 }),
    enabled: filter === "messages:sent",
    retry: false,
  });
  const list = useMemo(() => calls ?? [], [calls]);
  const whatsappAttemptIds = useMemo(
    () => new Set((whatsappDeliveriesQuery.data ?? []).map((delivery) => delivery.attempt_id).filter((id): id is string => Boolean(id))),
    [whatsappDeliveriesQuery.data],
  );
  const callbackItems = (callbacksQuery.data?.callbacks ?? []).filter((callback) =>
    !search.trim() || `${callback.lead_name ?? ""} ${callback.phone}`.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const router = useRouter();
const pathname = usePathname();
const searchParams = useSearchParams();
const openId = searchParams.get("call"); // popup is open when this is set
const [selectedCallId, setSelectedCallId] = useState<string | null>(null); // "Last opened" highlight

const openCall = (callId: string) => {
  const params = new URLSearchParams(searchParams.toString()); // keeps tab=calls
  params.set("call", callId);
  params.set("api_method", "GET");
  params.set("api_endpoint", `/api/campaigns/${encodeURIComponent(campaignId)}/calls/${encodeURIComponent(callId)}`);
  router.push(`${pathname}?${params.toString()}`, { scroll: false });
};

const closeCall = () => {
  const params = new URLSearchParams(searchParams.toString());
  params.delete("call");
  params.delete("api_method");
  params.delete("api_endpoint");
  router.push(`${pathname}?${params.toString()}`, { scroll: false });
};

const showCallbackCall = (callback: CampaignCallbacksResponse["callbacks"][number]) => {
  const callId = callbackCallId(callback);
  if (callId) {
    setSelectedCallback(null);
    setSelectedCallId(callId);
    openCall(callId);
    return;
  }
  setSelectedCallId(callbackRowKey(callback));
  setSelectedCallback(callback);
};

// Same "last opened" marker the call rows use; a callback with no call id
// (it opens the small callback drawer) is keyed by phone + time instead.
const callbackRowKey = (callback: CampaignCallbacksResponse["callbacks"][number]) =>
  callbackCallId(callback) ?? `callback:${callback.phone}:${callback.callback_at ?? ""}`;

const callbackCallId = (callback: CampaignCallbacksResponse["callbacks"][number]) =>
  callRecords?.find((record) => record.id === callback.call_id)?.id ?? callback.call_id;

const callbackCallOf = (callback: CampaignCallbacksResponse["callbacks"][number]) => {
  const callId = callbackCallId(callback);
  return callId ? list.find((call) => call.call_id === callId) ?? null : null;
};

const sortedCallbackItems = sort
  ? [...callbackItems].sort((a, b) => {
      const value = (callback: CampaignCallbacksResponse["callbacks"][number]) => {
        const call = callbackCallOf(callback);
        if (!call) return 0;
        switch (sort.key) {
          case "talk": return call.total_talk_seconds;
          case "plivo": return call.plivo_cost;
          case "ai": return call.sarvam_cost;
          case "total": return call.plivo_cost + call.sarvam_cost;
        }
      };
      const difference = value(a) - value(b);
      return sort.dir === "asc" ? difference : -difference;
    })
  : callbackItems;
const callbackPageCount = Math.max(1, Math.ceil(sortedCallbackItems.length / pageSize));
const callbackPage = Math.min(page, callbackPageCount);
const callbackPageItems = sortedCallbackItems.slice((callbackPage - 1) * pageSize, callbackPage * pageSize);

  const callRecordsByPhone = useMemo(() => {
    const records = new Map<string, string>();
    for (const record of callRecords ?? []) {
      const number = record.caller_number?.trim();
      const phone = record.phone_e164?.replace(/\D/g, "");
      if (number && phone) records.set(phone, number);
    }
    return records;
  }, [callRecords]);
  const initiationTimesByPhone = useMemo(() => {
    const records = new Map<string, string>();
    for (const record of callRecords ?? []) {
      const phone = record.phone_e164?.replace(/\D/g, "");
      const initiationTime = [...(record.attempt_history ?? [])]
        .sort((a, b) => b.attempt_no - a.attempt_no)
        .map((attempt) => attempt.cdr?.initiation_time)
        .find((value): value is string => typeof value === "string" && value.length > 0);
      if (phone && initiationTime) records.set(phone, initiationTime);
    }
    return records;
  }, [callRecords]);
  const callerNumberOf = (call: CampaignCallSummary) => {
    const reportNumber = call.caller_number ??
      [...(call.attempts ?? [])].reverse().find((attempt) => attempt.caller_number)?.caller_number;
    return reportNumber ?? callRecordsByPhone.get(call.phone.replace(/\D/g, "")) ?? null;
  };
  const initiationTimeOf = (call: CampaignCallSummary) =>
    initiationTimesByPhone.get(call.phone.replace(/\D/g, "")) ?? null;
  const statuses = [...new Set(list.map((c) => c.status))].sort();
  const callRecordsById = useMemo(
    () => new Map((callRecords ?? []).map((record) => [record.id, record])),
    [callRecords],
  );
  const hasWhatsAppMessageInList = (call: CampaignCallSummary) =>
    call.has_whatsapp_messages ||
    (call.attempts ?? []).some((attempt) => whatsappAttemptIds.has(attempt.attempt_id)) ||
    (callRecordsById.get(call.call_id)?.attempt_history ?? []).some((attempt) =>
      Boolean(attempt.whatsapp_messages?.length) || whatsappAttemptIds.has(attempt.id),
    );
  const whatsappDetailIndexQuery = useQuery({
    queryKey: ["campaign-whatsapp-detail-index", campaignId, list.map((call) => call.call_id)],
    enabled: filter === "messages:sent" && list.length > 0,
    staleTime: 0,
    refetchOnMount: "always",
    retry: false,
    queryFn: async () => {
      const unresolvedCalls = list.filter((call) => !hasWhatsAppMessageInList(call));
      const matchingCallIds = new Set<string>();
      const batchSize = 8;
      for (let index = 0; index < unresolvedCalls.length; index += batchSize) {
        const batch = unresolvedCalls.slice(index, index + batchSize);
        await Promise.all(batch.map(async (call) => {
          try {
            const detail = await getCampaignCallDetail(campaignId, call.call_id);
            if (detail.attempts.some((attempt) => attempt.whatsapp_messages?.length)) {
              matchingCallIds.add(call.call_id);
            }
          } catch {
            // A detail lookup failure should not prevent other calls from being checked.
          }
        }));
      }
      return [...matchingCallIds];
    },
  });
  const transferInfo = (call: CampaignCallSummary) => {
    const record = callRecordsById.get(call.call_id);
    const latestAttempt = [...(record?.attempt_history ?? [])]
      .sort((a, b) => b.attempt_no - a.attempt_no)
      .find((attempt) => attempt.transfer_status || attempt.transfer_reason);
    const status = call.transfer_status ?? record?.transfer_status ?? latestAttempt?.transfer_status ?? null;
    const reason = call.transfer_reason ?? record?.transfer_reason ?? latestAttempt?.transfer_reason ?? null;
    const transferred = call.transferred ?? record?.transferred ??
      (call.tag?.toLowerCase() === "call transfer" || record?.tag?.toLowerCase() === "call transfer" || Boolean(status));
    const label = transferred ? "Call Transfer" : call.tag ?? record?.tag ?? (status ? humanize(status) : "-");
    return { status, reason, transferred, label };
  };
  const plivoNumbers = [...new Set(
    [...list.map(callerNumberOf), ...(callRecords ?? []).map((record) => record.caller_number)]
      .filter((number): number is string => Boolean(number?.trim()))
      .map((number) => number.trim()),
  )].sort();
  const assignedPoolIds = new Set(poolIds);
  const poolOptions = (pools ?? []).filter((pool) => assignedPoolIds.has(pool.id)).map((pool) => ({
    id: pool.id,
    name: pool.name,
    numbers: new Set(pool.phone_numbers.map((number) => number.replace(/\D/g, ""))),
  }));
  const selectedPool = poolOptions.find((pool) => pool.id === poolFilter);
  const statusFilter = filter.startsWith("status:") ? filter.slice("status:".length) : null;
  const term = search.trim().toLowerCase();
  const filtered = list.filter(
    (c) =>
      (!statusFilter || c.status === statusFilter) &&
      (filter !== "transfer:yes" || transferInfo(c).transferred) &&
      (filter !== "messages:sent" || hasWhatsAppMessageInList(c) || (whatsappDetailIndexQuery.data ?? []).includes(c.call_id)) &&
      (!selectedPool || selectedPool.numbers.has((callerNumberOf(c) ?? "").replace(/\D/g, ""))) &&
      (callerNumberFilter === "all" || callerNumberOf(c) === callerNumberFilter) &&
      (!term || `${c.lead_name ?? ""} ${c.phone}`.toLowerCase().includes(term)),
  );
  const filteredRowCount = filtered.length;
  const activeSort = sort;
  const sortedCalls = activeSort
    ? [...filtered].sort((a, b) => {
        const value = (call: CampaignCallSummary) => {
          switch (activeSort.key) {
            case "talk":
              return call.total_talk_seconds;
            case "plivo":
              return call.plivo_cost;
            case "ai":
              return call.sarvam_cost;
            case "total":
              return call.plivo_cost + call.sarvam_cost;
          }
        };
        const difference = value(a) - value(b);
        return activeSort.dir === "asc" ? difference : -difference;
      })
    : filtered;
  const pageCount = Math.max(1, Math.ceil(sortedCalls.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pagination = {
    page: currentPage,
    pageCount,
    pageSize,
    total: sortedCalls.length,
    start: (currentPage - 1) * pageSize,
    pageItems: sortedCalls.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    setPage,
  };
  const toggleSort = (key: SortKey) => {
    pagination.setPage(1);
    setSort((current) =>
      current?.key !== key ? { key, dir: "asc" } : current.dir === "asc" ? { key, dir: "desc" } : null,
    );
  };
  const head = CALL_COLUMNS.map((column) => {
    if (!column.sortKey) {
      return (
        <span
          key={column.key}
          className={clsx(
            "inline-flex w-full items-center gap-1 whitespace-nowrap rounded px-3 py-0 text-[11px] font-medium tracking-[0.08em] text-muted",
            column.align === "right" ? "justify-end text-right" : "justify-start text-left",
          )}
        >
          {column.label}
        </span>
      );
    }
    const key = column.sortKey as SortKey;
    return (
      <SortHead
        key={column.key}
        label={column.label}
        align={column.align ?? "left"}
        active={sort?.key === key}
        dir={sort?.key === key ? sort.dir : null}
        ariaSort={sort?.key === key ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
        onClick={() => toggleSort(key)}
      />
    );
  });
  const callbackHead = [
    "Lead",
    "Phone",
    "Callback at",
    "Caller number",
    "Status",
    ...(["talk", "plivo", "ai", "total"] as const).map((key) => {
      const label = key === "talk" ? "Talk time" : key === "plivo" ? "Plivo cost" : key === "ai" ? "AI cost" : "Total cost";
      return (
        <SortHead
          key={key}
          label={label}
          align="right"
          active={sort?.key === key}
          dir={sort?.key === key ? sort.dir : null}
          ariaSort={sort?.key === key ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
          onClick={() => toggleSort(key)}
        />
      );
    }),
  ];
  const [exportingCalls, setExportingCalls] = useState(false);
  const exportFilterLabel = filter === "callbacks"
    ? "callbacks"
    : filter === "messages:sent"
      ? "messages-sent"
      : filter === "transfer:yes"
        ? "transferred"
        : statusFilter ?? "all";
  const exportCalls = async () => {
    setExportingCalls(true);
    try {
      // The backend sheet covers status / transfer filters and one Plivo number. Anything else
      // it can't reproduce (search, number pools, messages sent, callbacks) is exported from the rows on screen.
      const serverCanExport = (filter === "all" || filter === "transfer:yes" || Boolean(statusFilter)) && !selectedPool && !term;
      if (serverCanExport) {
        const response = await exportCampaignCalls(campaignId, {
          status: filter === "transfer:yes" ? "transferred" : statusFilter ?? undefined,
          plivoNumber: callerNumberFilter === "all" ? undefined : callerNumberFilter,
        });
        await downloadResponse(response, `campaign-${campaignId}-calls-${exportFilterLabel}.xlsx`);
      } else if (filter === "callbacks") {
        downloadCsv(`campaign-${campaignId}-callbacks.csv`, [
          ["Lead", "Phone", "Callback at", "Caller number", "Status", "Talk time", "Plivo cost (INR)", "AI cost (INR)", "Total cost (INR)"],
          ...callbackItems.map((callback) => {
            const call = callbackCallOf(callback);
            return [
              callback.lead_name ?? "",
              callback.phone,
              formatCallbackAtIST(callback.callback_at),
              callback.caller_number ?? "",
              callback.last_outcome ? humanize(callback.last_outcome) : "",
              call ? formatDuration(call.total_talk_seconds) : "",
              call ? formatMoney(call.plivo_cost, 2) : "",
              call ? formatMoney(call.sarvam_cost, 2) : "",
              call ? formatMoney(call.plivo_cost + call.sarvam_cost, 2) : "",
            ];
          }),
        ]);
      } else {
        downloadCsv(`campaign-${campaignId}-calls-${exportFilterLabel}.csv`, [
          ["Lead", "Phone", "Status", "Transfer", "Initiation time", "Caller number", "Talk time", "Plivo cost (INR)", "AI cost (INR)", "Total cost (INR)"],
          ...sortedCalls.map((call) => [
            call.lead_name ?? "",
            call.phone,
            humanize(call.status),
            transferInfo(call).label,
            formatInitiationTime(initiationTimeOf(call)),
            callerNumberOf(call) ?? "",
            formatDuration(call.total_talk_seconds),
            formatMoney(call.plivo_cost, 2),
            formatMoney(call.sarvam_cost, 2),
            formatMoney(call.plivo_cost + call.sarvam_cost, 2),
          ]),
        ]);
      }
      showSuccessNotification("The calls file has been downloaded.", { title: "Export complete" });
    } catch (error) {
      showError(error, "The calls could not be exported. Please try again.");
    } finally {
      setExportingCalls(false);
    }
  };
  const exportRowCount = filter === "callbacks" ? callbackItems.length : filteredRowCount;
  const mobileCallItems = pagination.pageItems.map((call) => {
    const totalCost = call.plivo_cost + call.sarvam_cost;
    const avatarSource = call.lead_name?.trim() || call.phone;
    return {
      id: call.call_id,
      avatar: avatarSource.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join(""),
      title: call.lead_name || "Unnamed lead",
      subtitle: call.phone,
      badge: <StatusBadge status={call.status} />,
      keyValue: { label: "Total cost", value: <span className="tnum">₹{formatMoney(totalCost, 2)}</span> },
      details: [
        { label: "Transfer", value: transferInfo(call).label },
        ...(transferInfo(call).status ? [{ label: "Transfer status", value: humanize(transferInfo(call).status!) }] : []),
        ...(transferInfo(call).reason ? [{ label: "Transfer reason", value: transferInfo(call).reason! }] : []),
        { label: "Initiation time", value: formatInitiationTime(initiationTimeOf(call)) },
        { label: "Talk time", value: formatDuration(call.total_talk_seconds) },
        { label: "Plivo cost", value: <span className="tnum">₹{formatMoney(call.plivo_cost, 2)}</span> },
        { label: "AI cost", value: <span className="tnum">₹{formatMoney(call.sarvam_cost, 2)}</span> },
        { label: "Total cost", value: <span className="tnum">₹{formatMoney(totalCost, 2)}</span>, fullWidth: true },
      ],
      actions: [{
        label: "View call",
        onClick: () => {
          setSelectedCallId(call.call_id);
          openCall(call.call_id);
        },
      }],
    };
  });
  return (
    <>
      <NotCalledExportButton campaignId={campaignId} />
      <Card
        flush
        className="blue-fields"
        allowOverflow
        actionsClassName="w-full"
        title="Calls"
        description={filter === "callbacks"
          ? `${callbacksQuery.data?.total_callbacks ?? 0} leads asked for a manual callback. These numbers are not auto-redialled.`
          : `One row per lead. ${filteredRowCount} rows shown (${list.length} total calls). Open a call to see every attempt, its recording and the transcript.`}
        actions={
          list.length > 0 && (
            <div className="grid w-full min-w-0 grid-cols-1 gap-2 md:flex md:w-auto md:flex-wrap md:items-center">
              <SearchInput value={search} onChange={(value) => { setSearch(value); pagination.setPage(1); }} placeholder="Search name or phone" className="w-full md:w-60 [&>input]:min-h-[44px] md:[&>input]:min-h-10" />
              <SelectMenu
                label="Filter campaign calls"
                value={filter}
                onChange={(value) => { setFilter(value); pagination.setPage(1); }}
                options={[
                  { value: "all", label: "All calls" },
                  ...statuses.map((status) => ({ value: `status:${status}`, label: `${humanize(status)} calls` })),
                  { value: "transfer:yes", label: "Call Transfer" },
                  { value: "messages:sent", label: "Messages sent" },
                  { value: "callbacks", label: "Callbacks" },
                ]}
                className="w-full md:hidden"
                showNativeSelect={false}
              />
              <Select
                aria-label="Filter campaign calls"
                value={filter}
                onChange={(e) => { setFilter(e.target.value); pagination.setPage(1); }}
                className="hidden w-full sm:w-48 md:block"
              >
                <option value="all">All calls</option>
                {statuses.map((s) => (
                  <option key={s} value={`status:${s}`}>
                    {humanize(s)} calls
                  </option>
                ))}
                <option value="transfer:yes">Call Transfer</option>
                <option value="messages:sent">Messages sent</option>
                <option value="callbacks">Callbacks</option>
              </Select>
              {poolOptions.length > 0 && <>
                <SelectMenu
                  label="Filter calls by Plivo pool"
                  value={poolFilter}
                  onChange={(value) => { setPoolFilter(value); pagination.setPage(1); }}
                  options={[{ value: "all", label: "All Number Pools" }, ...poolOptions.map((pool) => ({ value: pool.id, label: pool.name }))]}
                  className="w-full md:hidden"
                  showNativeSelect={false}
                />
                <Select
                  aria-label="Filter calls by Plivo pool"
                  value={poolFilter}
                  onChange={(e) => { setPoolFilter(e.target.value); pagination.setPage(1); }}
                  className="hidden w-full sm:w-48 md:block"
                >
                  <option value="all">All Number Pools</option>
                  {poolOptions.map((pool) => (
                    <option key={pool.id} value={pool.id}>{pool.name}</option>
                  ))}
                </Select>
              </>}
              {plivoNumbers.length > 0 && <>
                <SelectMenu
                  label="Filter calls by Plivo number"
                  value={callerNumberFilter}
                  onChange={(value) => { setCallerNumberFilter(value); pagination.setPage(1); }}
                  options={[{ value: "all", label: "All Plivo numbers" }, ...plivoNumbers.map((number) => ({ value: number, label: number }))]}
                  className="w-full md:hidden"
                  showNativeSelect={false}
                />
                <Select
                  aria-label="Filter calls by Plivo number"
                  value={callerNumberFilter}
                  onChange={(e) => { setCallerNumberFilter(e.target.value); pagination.setPage(1); }}
                  className="hidden w-full sm:w-52 md:block"
                >
                  <option value="all">All Plivo numbers</option>
                  {plivoNumbers.map((number) => (
                    <option key={number} value={number}>{number}</option>
                  ))}
                </Select>
              </>}
              <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 md:hidden">
                <SelectMenu
                  label="Sort calls by"
                  value={sort?.key ?? "none"}
                  onChange={(value) => {
                    setSort(value === "none" ? null : { key: value as SortKey, dir: sort?.dir ?? "asc" });
                    pagination.setPage(1);
                  }}
                  options={[
                    { value: "none", label: "Normal" },
                    { value: "talk", label: "Talk time" },
                    { value: "plivo", label: "Plivo cost" },
                    { value: "ai", label: "AI cost" },
                    { value: "total", label: "Total cost" },
                  ]}
                  className="w-full"
                  showNativeSelect={false}
                />
                <button
                  type="button"
                  aria-label={`Sort ${sort?.dir === "desc" ? "ascending" : "descending"}`}
                  onClick={() => {
                    setSort((current) => current ? { ...current, dir: current.dir === "asc" ? "desc" : "asc" } : { key: "total", dir: "asc" });
                    pagination.setPage(1);
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-md border border-hairline-strong bg-surface-input px-3 text-sm font-medium text-heading hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {sort?.dir === "desc" ? <ArrowDown size={16} /> : <ArrowUp size={16} />}
                  {sort?.dir === "desc" ? "Desc" : "Asc"}
                </button>
              </div>
              <Button
                variant="secondary"
                className="btn-blue w-full justify-center md:w-auto"
                onClick={() => void exportCalls()}
                loading={exportingCalls}
                disabled={exportRowCount === 0}
              >
                {!exportingCalls && <Download size={16} aria-hidden />} Export
              </Button>
              <span className="ml-auto whitespace-nowrap text-right text-base font-semibold text-blue-600" aria-live="polite">
                {filter === "callbacks" ? callbackItems.length : filteredRowCount} {((filter === "callbacks" ? callbackItems.length : filteredRowCount) === 1) ? "row" : "rows"}
              </span>
            </div>
          )
        }
      >
        {error ? (
          <div className="p-5">
            <ErrorState message={error} onRetry={onRetry} />
          </div>
        ) : filter === "callbacks" && callbacksQuery.isError ? (
          <div className="p-5"><ErrorState message={(callbacksQuery.error as Error).message} onRetry={() => callbacksQuery.refetch()} /></div>
        ) : filter === "callbacks" && callbacksQuery.isLoading ? (
          <p className="px-4 py-6 text-center text-sm text-muted">Loading callbacks…</p>
        ) : filter === "callbacks" && callbackItems.length === 0 ? (
          <EmptyState title="No callbacks requested" text="Leads who ask for a manual follow-up will appear here." />
        ) : filter !== "callbacks" && !loading && list.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<CalendarClock size={20} />}
              title="No calls yet"
              text="Calls are created from the uploaded leads sheet when the campaign is scheduled."
            />
          </div>
        ) : (
          <div className="space-y-3">
            <Table
              bare
              className={clsx("blue-table campaign-calls-table", filter !== "callbacks" && "campaign-call-summary-table")}
              headRowClassName={filter === "callbacks" ? undefined : "h-12"}
              headClassNames={filter === "callbacks"
                ? callbackHead.map((_, index) => clsx(index >= 5 ? "p-0 text-right" : "px-3 py-2 text-left"))
                : CALL_COLUMNS.map(() => "align-middle py-3")}
              head={filter === "callbacks" ? callbackHead : head}
              columns={filter === "callbacks" ? [
                { label: "Lead", width: "16%" }, { label: "Phone", width: "12%" }, { label: "Callback at", width: "17%" },
                { label: "Caller number", width: "14%" }, { label: "Status", width: "10%" }, { label: "Talk time", width: "8%" },
                { label: "Plivo cost", width: "8%" }, { label: "AI cost", width: "7%" }, { label: "Total cost", width: "8%" },
              ] : CALL_COLUMNS}
              label={filter === "callbacks" ? "Campaign callbacks" : "Campaign calls"}
              loading={filter === "callbacks" ? false : loading}
              skeleton={<TableSkeleton columns={CALL_COLUMNS} rows={6} />}
              mobileItems={filter === "callbacks" ? callbackPageItems.map((callback, index) => {
                const call = callbackCallOf(callback);
                return {
                  id: `${callback.phone}-${callback.callback_at ?? index}`,
                  avatar: (callback.lead_name || callback.phone).split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join(""),
                  title: callback.lead_name || "Unnamed lead",
                  subtitle: callback.phone,
                  badge: callback.last_outcome ? <StatusBadge status={callback.last_outcome} /> : undefined,
                  keyValue: { label: "Callback at", value: formatCallbackAtIST(callback.callback_at) },
                  details: [
                    { label: "Caller number", value: callback.caller_number || "-" },
                    { label: "Talk time", value: call ? formatDuration(call.total_talk_seconds) : "-" },
                    { label: "Plivo cost", value: call ? `₹${formatMoney(call.plivo_cost, 2)}` : "-" },
                    { label: "AI cost", value: call ? `₹${formatMoney(call.sarvam_cost, 2)}` : "-" },
                    { label: "Total cost", value: call ? `₹${formatMoney(call.plivo_cost + call.sarvam_cost, 2)}` : "-" },
                  ],
                  actions: [{ label: "View details", onClick: () => showCallbackCall(callback) }],
                };
              }) : mobileCallItems}
            >
              {filter === "callbacks" ? callbackPageItems.map((callback, index) => {
                const call = callbackCallOf(callback);
                return (
                  <tr
                    key={`${callback.phone}-${callback.callback_at ?? index}`}
                    tabIndex={0}
                    aria-label={`View call details for ${callback.lead_name || callback.phone}`}
                    onClick={() => showCallbackCall(callback)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        showCallbackCall(callback);
                      }
                    }}
                    className={clsx(
                      "cursor-pointer outline-none transition-colors",
                      callbackRowKey(callback) === selectedCallId
                        ? "call-row-selected"
                        : "hover:bg-surface-hover focus-visible:bg-surface-hover focus-visible:shadow-[inset_3px_0_0_var(--primary)]",
                    )}
                  >
                    <td className="px-4 py-3 font-medium text-heading">{callback.lead_name || "Unnamed lead"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-body">{callback.phone}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-body">{formatCallbackAtIST(callback.callback_at)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-body">{callback.caller_number || "-"}</td>
                    <td className="px-4 py-3">{callback.last_outcome ? <StatusBadge status={callback.last_outcome} /> : <span className="text-muted">-</span>}</td>
                    <td className="tnum whitespace-nowrap px-3 py-2 text-right text-body">{call ? formatDuration(call.total_talk_seconds) : "-"}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right text-sm tabular-nums text-body">{call ? formatCallCost(call.plivo_cost) : "-"}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right text-sm tabular-nums text-body">{call ? formatCallCost(call.sarvam_cost) : "-"}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right text-sm font-semibold tabular-nums text-heading">
                      <span className="flex items-center justify-end gap-2">
                        {call ? formatCallCost(call.plivo_cost + call.sarvam_cost) : "-"}
                        <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-muted" />
                      </span>
                    </td>
                  </tr>
                );
              }) : filtered.length === 0 ? (
                <TableMessage cols={CALL_HEAD.length}>
                  {filter === "messages:sent" && whatsappDetailIndexQuery.isLoading
                    ? "Checking call details for WhatsApp messages…"
                    : "No calls match your filters."}
                </TableMessage>
              ) : pagination.pageItems.map((call) => (
                <CallRow
                  key={call.call_id}
                  call={call}
                  initiationTime={initiationTimeOf(call)}
                  selected={call.call_id === selectedCallId}
                  onOpen={() => {
                    setSelectedCallId(call.call_id);
                    openCall(call.call_id);
                  }}
                />
              ))}
            </Table>
          </div>
        )}
      </Card>

      {!error && (
        (filter === "callbacks" && !callbacksQuery.isError && !callbacksQuery.isLoading && callbackItems.length > 0) ||
        (filter !== "callbacks" && (loading || list.length > 0))
      ) && (filter === "callbacks" ? (
        <div className="flex flex-wrap items-center justify-between gap-3 px-1 pb-3 pt-2">
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
            <span className="tnum" aria-live="polite">Showing {callbackItems.length === 0 ? 0 : (callbackPage - 1) * pageSize + 1}-{Math.min(callbackPage * pageSize, callbackItems.length)} of {callbackItems.length}</span>
            <label className="flex items-center gap-2">
              <span>Rows</span>
              <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }} className="h-9 rounded-md border border-hairline bg-surface px-2 text-sm text-heading">
                {getPageSizes(callbackItems.length).map((size) => <option key={size} value={size}>{size}</option>)}
              </select>
            </label>
          </div>
          {callbackItems.length > pageSize && (
            <nav aria-label="Callbacks pagination" className="flex items-center gap-2">
              <button type="button" disabled={callbackPage <= 1} onClick={() => setPage(callbackPage - 1)} className="btn-blue-filled inline-flex min-h-[44px] flex-1 items-center justify-center rounded-md px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50 md:min-h-[36px] md:min-w-[96px] md:flex-none">Previous</button>
              <span className="whitespace-nowrap px-2 text-center text-sm font-medium text-heading" aria-live="polite">Page {callbackPage} of {callbackPageCount}</span>
              <button type="button" disabled={callbackPage >= callbackPageCount} onClick={() => setPage(callbackPage + 1)} className="btn-blue-filled inline-flex min-h-[44px] flex-1 items-center justify-center rounded-md px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50 md:min-h-[36px] md:min-w-[96px] md:flex-none">Next</button>
            </nav>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 px-1 pb-3 pt-2">
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
            <span className="tnum" aria-live="polite">Showing {pagination.total === 0 ? 0 : pagination.start + 1}-{Math.min(pagination.start + pagination.pageSize, pagination.total)} of {pagination.total}</span>
            <label className="flex items-center gap-2">
              <span>Rows</span>
              <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }} className="h-9 rounded-md border border-hairline bg-surface px-2 text-sm text-heading">
                {getPageSizes(pagination.total).map((size) => <option key={size} value={size}>{size}</option>)}
              </select>
            </label>
          </div>
          {pagination.total > pagination.pageSize && (
            <nav aria-label="Calls pagination" className="flex items-center gap-2">
              <button type="button" disabled={pagination.page <= 1} onClick={() => pagination.setPage(pagination.page - 1)} className="btn-blue-filled inline-flex min-h-[44px] flex-1 items-center justify-center rounded-md px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50 md:min-h-[36px] md:min-w-[96px] md:flex-none">Previous</button>
              <span className="whitespace-nowrap px-2 text-center text-sm font-medium text-heading" aria-live="polite">Page {pagination.page} of {pagination.pageCount}</span>
              <button type="button" disabled={pagination.page >= pagination.pageCount} onClick={() => pagination.setPage(pagination.page + 1)} className="btn-blue-filled inline-flex min-h-[44px] flex-1 items-center justify-center rounded-md px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50 md:min-h-[36px] md:min-w-[96px] md:flex-none">Next</button>
            </nav>
          )}
        </div>
      ))}

      {selectedCallback && (
        <Drawer title={selectedCallback.lead_name || "Callback details"} onClose={() => setSelectedCallback(null)}>
          <DetailList items={[
            { label: "Lead name", value: selectedCallback.lead_name || "-" },
            { label: "Phone", value: selectedCallback.phone },
            { label: "Callback at", value: formatCallbackAtIST(selectedCallback.callback_at) },
            { label: "Caller number", value: selectedCallback.caller_number || "-" },
            { label: "Status", value: selectedCallback.status || "-" },
            { label: "Last outcome", value: selectedCallback.last_outcome || "-" },
          ]} />
        </Drawer>
      )}
      {openId && <CallDrawer campaignId={campaignId} callId={openId} onClose={closeCall} />}
    </>
  );
}

function saveBlob(blob: Blob, filename: string) {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

/** Save a file response, using the server's Content-Disposition name when it sends one. */
async function downloadResponse(response: Response, fallbackFilename: string) {
  const blob = await response.blob();
  const disposition = response.headers.get("Content-Disposition") ?? "";
  const encodedFilename = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const plainFilename = disposition.match(/filename="?([^";]+)"?/i)?.[1];
  const filename = encodedFilename
    ? decodeURIComponent(encodedFilename.trim())
    : plainFilename?.trim() || fallbackFilename;
  saveBlob(blob, filename);
}

/** CSV that Excel opens with the right encoding. Cells that would run as formulas are quoted as text. */
function downloadCsv(filename: string, rows: string[][]) {
  const cell = (value: string) => {
    const safe = /^[=@\t\r]/.test(value) || /^[+-][^\d\s]/.test(value) ? `'${value}` : value;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const text = rows.map((row) => row.map(cell).join(",")).join("\r\n");
  saveBlob(new Blob(["\uFEFF", text], { type: "text/csv;charset=utf-8" }), filename);
}

function NotCalledExportButton({ campaignId }: { campaignId: string }) {
  const [includeRetries, setIncludeRetries] = useState(true);
  const [exporting, setExporting] = useState(false);

  const handleDownload = async () => {
    setExporting(true);
    try {
      const response = await exportCampaignNotCalled(campaignId, includeRetries);
      await downloadResponse(response, `campaign-${campaignId}-not-called.xlsx`);
      showSuccessNotification("The not-called leads file has been downloaded.", { title: "Export complete" });
    } catch (error) {
      showError(error, "The not-called leads file could not be downloaded. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-end gap-3">
      <label className="flex items-center gap-2 text-sm text-muted">
        <input type="checkbox" checked={includeRetries} onChange={(event) => setIncludeRetries(event.target.checked)} className="size-4 accent-[var(--accent)]" />
        Include leads awaiting retry
      </label>
      <Button variant="secondary" className="btn-blue" onClick={handleDownload} loading={exporting}>
        {!exporting && <Download size={16} aria-hidden />} Download not-called leads
      </Button>
    </div>
  );
}

function SortHead({
  label,
  align,
  active,
  dir,
  onClick,
}: {
  label: string;
  align?: "left" | "right";
  active: boolean;
  dir: "asc" | "desc" | null;
  ariaSort: "ascending" | "descending" | "none";
  onClick: () => void;
}) {
  const SortIcon = !active ? ArrowDownUp : dir === "asc" ? ArrowUp : ArrowDown;
  const textAlign = align ?? "left";

  return (
    <button
      type="button"
      aria-label={`Sort by ${label}: ${!active ? "normal" : dir === "asc" ? "low to high" : "high to low"}`}
      onClick={onClick}
      className={clsx(
        "inline-flex w-full items-center gap-1 whitespace-nowrap rounded px-3 py-0 text-[11px] font-medium tracking-[0.08em] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        textAlign === "right" ? "justify-end text-right" : "justify-start text-left",
        active ? "text-heading" : "text-muted hover:text-heading",
      )}
    >
      <span>{label}</span>
      <span className={clsx("inline-flex h-4 w-4 shrink-0 items-center justify-center", active ? "text-link" : "text-muted")} aria-hidden>
        <SortIcon size={16} className="h-4 w-4" />
      </span>
    </button>
  );
}

function CallRow({
  call,
  initiationTime,
  selected,
  onOpen,
}: {
  call: CampaignCallSummary;
  initiationTime: string | null;
  selected: boolean;
  onOpen: () => void;
}) {
  const cells: Record<string, ReactNode> = {
    lead: (
      <div className="min-w-0">
        <span className="line-clamp-2 whitespace-normal break-words leading-snug" title={call.lead_name || "Unnamed"}>
          {call.lead_name || <span className="text-faint">Unnamed</span>}
        </span>
      </div>
    ),
    phone: call.phone,
    status: <StatusBadge status={call.status} />,
    calledAt: formatInitiationTime(initiationTime),
    talkTime: formatDuration(call.total_talk_seconds),
    plivoCost: formatCallCost(call.plivo_cost),
    aiCost: formatCallCost(call.sarvam_cost),
    totalCost: (
      <span className="flex items-center justify-end gap-2">
        {formatCallCost(call.plivo_cost + call.sarvam_cost)}
        <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-muted" />
      </span>
    ),
  };
  return (
    <tr
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => e.key === "Enter" && onOpen()}
      className={`campaign-call-row h-16 cursor-pointer items-center outline-none transition-colors ${selected ? "call-row-selected" : "hover:bg-surface-hover focus-visible:bg-surface-hover"}`}
    >
      {CALL_COLUMNS.map((column) => {
        const key = column.key ?? column.label;
        return (
          <td
            key={key}
            className={clsx(
              "min-w-0 px-3 py-2 text-sm",
              column.align === "right" ? "text-right tabular-nums" : "text-left",
              key !== "lead" && "whitespace-nowrap",
              key === "phone" && "font-mono text-xs text-body",
              key === "lead" && "font-medium text-heading",
              key === "totalCost" && "font-semibold text-heading",
              key !== "lead" && key !== "phone" && key !== "totalCost" && "text-body",
            )}
            title={key === "calledAt" ? String(cells[key]) : undefined}
          >
            {cells[key]}
          </td>
        );
      })}
    </tr>
  );
}

function CallDrawer({
  campaignId,
  callId,
  onClose,
}: {
  campaignId: string;
  callId: string;
  onClose: () => void;
}) {
  const details = useCampaignCallDetail(campaignId, callId);
  const postOutcome = usePostCampaignCallOutcome();
  const [outcome, setOutcome] = useState<CallOutcome | "">("");
  const callDetail = details.data?.call;
  const classifications = useCampaignClassifications(campaignId);
  const classificationCalls = useQuery({
    queryKey: ["call-classification-lookup", campaignId, callId, callDetail?.phone, classifications.data?.classifications.map((item) => item.id)],
    enabled: Boolean(classifications.data?.classifications.length),
    queryFn: async () => {
      const categories = classifications.data?.classifications ?? [];
      const matches = await Promise.all(categories.map(async (category) => {
        const result = await getCampaignClassificationCalls(campaignId, category.id, { page: 1, page_size: 100, search: callDetail?.phone ?? undefined });
        const digits = (value: string | null | undefined) => value?.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "") ?? "";
        const targetPhone = digits(callDetail?.phone);
        return result.calls.some((item) => item.call_uuid === callId || (targetPhone && digits(item.phone).endsWith(targetPhone.slice(-10)))) ? category.name : null;
      }));
      return matches.find(Boolean) ?? null;
    },
    staleTime: 60_000,
    retry: false,
  });
  const live = callDetail ? ACTIVE.has(callDetail.status.toLowerCase()) : false;
  const attempts = [...(details.data?.attempts ?? [])].sort((a, b) => b.attempt_no - a.attempt_no);
  const failureReason = callDetail?.failure_reason ?? attempts.find((attempt) => attempt.failure_reason)?.failure_reason;

  const save = () => {
    if (!outcome) return;
    postOutcome.mutate(
      { campaignId, callId, outcome },
      {
        onSuccess: (r) => {
          showSuccessNotification(
            r.retry_scheduled ? `Retry scheduled${r.next_attempt_at ? ` for ${formatDate(r.next_attempt_at)}` : ""}.` : "The call outcome was saved.",
            { title: "Outcome saved" },
          );
          setOutcome("");
        },
      },
    );
  };

  return (
    <Drawer wide title="Call details" onClose={onClose}>
      <SkeletonBoundary loading={details.isLoading} skeleton={<CallDetailsSkeleton />}>
      {details.isError ? (
        <ErrorState message={details.error.message} onRetry={() => details.refetch()} />
      ) : callDetail ? (
        <>
          <DetailList
            columns={3}
            items={[
              { label: "Lead phone", value: <span className="tnum">{callDetail.phone || "-"}</span> },
              { label: "Attempts", value: <span className="tnum">{callDetail.attempt_count} of {callDetail.max_attempts}</span> },
              { label: "Scheduled_At", value: formatDateWithSeconds(callDetail.scheduled_at) },
              { label: "Called from", value: <span className="tnum">{callDetail.caller_number ?? "-"}</span> },
              { label: "Classification", value: callDetail.classification || classificationCalls.data || callDetail.tag || (classificationCalls.isLoading ? "Loading…" : "-" ) },
              ...(callDetail.status.trim().toLowerCase() === "failed" && failureReason
                ? [{ label: "Failure reason", value: failureReason, wide: failureReason.length > 22 }]
                : []),
              { label: "Created", value: formatDateWithSeconds(callDetail.created_at) },
              { label: "Updated", value: formatDateWithSeconds(callDetail.updated_at) },
            ]}
          />

          {live && (
            <section className="rounded-lg border border-gain/30 bg-gain-bg/50 p-4">
              <h4 className="text-sm font-semibold text-heading">Record outcome</h4>
              <p className="mt-0.5 text-xs text-muted">Only possible while the call is live. Some outcomes schedule a retry.</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Select aria-label="Outcome" value={outcome} onChange={(e) => setOutcome(e.target.value as CallOutcome | "")} className="w-48">
                  <option value="">Choose an outcome…</option>
                  {OUTCOMES.map((o) => (
                    <option key={o} value={o}>
                      {humanize(o)}
                    </option>
                  ))}
                </Select>
                <Button className="btn-blue-filled" onClick={save} disabled={!outcome} loading={postOutcome.isPending}>
                  Save outcome
                </Button>
              </div>
            </section>
          )}

          <section className="space-y-3">
            <h4 className="eyebrow">Attempts</h4>
            {attempts.length === 0 ? (
              <p className="rounded-md bg-raised px-4 py-6 text-center text-sm text-muted">Not dialled yet.</p>
            ) : (
              attempts.map((attempt) => <AttemptCard key={attempt.attempt_id} attempt={attempt} />)
            )}
          </section>

        </>
      ) : null}
      </SkeletonBoundary>
    </Drawer>
  );
}

/** Plivo hang-up causes that mean the dialled person never picked up. */
const NOT_ANSWERED_HANGUP = /NO_ANSWER|BUSY|REJECT|NO_USER_RESPONSE|CANCEL|UNALLOCATED|UNREACHABLE|INVALID|FAIL|TIMEOUT/i;

function formatHangupCause(attempt: CampaignCallDetailAttempt): string {
  const cause = displayAttemptText(attempt.plivo.hangup_cause_name);
  if (cause === "Not available") return cause;

  const readSource = (record: Record<string, unknown> | null | undefined) => {
    if (!record) return null;
    const value = record.hangup_source ?? record.hangupSource ?? record.HangupSource;
    return typeof value === "string" && value.trim() ? value.trim() : null;
  };
  const rawSource = attempt.plivo.hangup_source
    ?? readSource(attempt.plivo.cdr)
    ?? readSource(attempt.plivo.callback);

  if (!rawSource || /\(by\s+[^)]+\)$/i.test(cause)) return cause;
  const source = rawSource.replace(/^by\s+/i, "").toLowerCase();
  return `${cause} (by ${source})`;
}

function AttemptCard({
  attempt: a,
  showDuration = true,
  showRecordingUrl = true,
  mobileTwoColumns = false,
}: {
  attempt: CampaignCallDetailAttempt;
  showDuration?: boolean;
  showRecordingUrl?: boolean;
  mobileTwoColumns?: boolean;
}) {
  const [showTranscript, setShowTranscript] = useState(false);
  const transcript = a.transcript ?? [];
  const embeddedWhatsAppMessages = a.whatsapp_messages ?? [];
  const whatsappDeliveriesQuery = useQuery({
    queryKey: ["whatsapp-deliveries", "recent"],
    queryFn: () => listWhatsAppDeliveries({ limit: 500 }),
    enabled: embeddedWhatsAppMessages.length === 0,
    retry: false,
  });
  const whatsappMessages = embeddedWhatsAppMessages.length > 0
    ? embeddedWhatsAppMessages
    : (whatsappDeliveriesQuery.data ?? [])
        .filter((delivery) => delivery.attempt_id === a.attempt_id)
        .map((delivery) => ({
          id: delivery.id,
          message_name: delivery.message_name,
          status: delivery.status,
          sent_at: delivery.sent_at ?? delivery.accepted_at,
          delivered_at: delivery.delivered_at,
          read_at: delivery.read_at,
        }));
  const transferred = ["completed", "success", "answered", "transferred"].includes((a.transfer_status ?? "").toLowerCase());
  const plivoCost = a.plivo.cost_inr;
  const aiCost = a.sarvam?.total_cost_inr ?? 0;
  const combinedCost = plivoCost + aiCost;
  const hangupCause = formatHangupCause(a);

  return (
    <article className="rounded-lg border border-hairline bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="tnum text-sm font-semibold text-heading">Attempt {a.attempt_no}</span>
          <StatusBadge status={a.status} />
          {transferred && <Badge tone="gain">Transferred</Badge>}
        </div>
        <span className="text-xs text-muted">{formatDateWithSeconds(a.ended_at ?? a.submitted_at)}</span>
      </header>

      <div className="space-y-4 p-4">
        <section className="space-y-3">
          <h4 className="eyebrow">WhatsApp messages sent</h4>
          {whatsappMessages.length === 0 ? (
            <p className="rounded-md bg-raised px-4 py-4 text-sm text-muted">
              {whatsappDeliveriesQuery.isLoading
                ? "Loading WhatsApp message details…"
                : whatsappDeliveriesQuery.isError
                  ? "Could not load WhatsApp message details."
                  : "No WhatsApp messages sent for this attempt."}
            </p>
          ) : (
            whatsappMessages.map((message) => (
              <article key={message.id} className="rounded-lg border border-hairline bg-surface p-4">
                <DetailList
                  columns={3}
                  items={[
                    { label: "Message", value: message.message_name || "WhatsApp message", wide: (message.message_name?.length ?? 0) > 24 },
                    { label: "Status", value: message.status ? <StatusBadge status={message.status} /> : "Not available" },
                    { label: "Delivered at", value: formatDateWithSeconds(message.delivered_at), wide: formatDateWithSeconds(message.delivered_at).length > 22 },
                  ]}
                />
              </article>
            ))
          )}
        </section>

        <DetailList
          columns={3}
          mobileTwoColumns={mobileTwoColumns}
          items={[
            { label: "Plivo cost", value: <span className="tnum">₹{formatMoney(plivoCost, 2)}</span> },
            { label: "AI cost", value: <span className="tnum">₹{formatMoney(aiCost, 2)}</span> },
            { label: "Total cost (Plivo + AI)", value: <span className="tnum font-semibold">₹{formatMoney(combinedCost, 2)}</span> },
          ]}
        />
        <DetailList
          columns={3}
          mobileTwoColumns={mobileTwoColumns}
          items={[
            { label: "Caller number", value: <span className="tnum">{displayAttemptText(a.caller_number)}</span>, wide: (a.caller_number?.length ?? 0) > 18 },
            ...(showDuration ? [{ label: "Duration", value: <span className="tnum">{a.duration_seconds ? formatDuration(a.duration_seconds) : "Not available"}</span> }] : []),
            { label: "Submitted", value: formatDateWithSeconds(a.submitted_at), wide: formatDateWithSeconds(a.submitted_at).length > 22 },
            { label: "Ended", value: formatDateWithSeconds(a.ended_at), wide: formatDateWithSeconds(a.ended_at).length > 22 },
            { label: "Hang-up", value: hangupCause, wide: hangupCause.length > 22 },
            { label: "Transfer", value: a.transfer_status ? `${humanize(a.transfer_status)}${a.transfer_reason ? ` - ${a.transfer_reason}` : ""}` : "None", wide: `${a.transfer_status ?? ""}${a.transfer_reason ?? ""}`.length > 22 },
            { label: "Transfer reason", value: displayAttemptText(a.transfer_reason), wide: (a.transfer_reason?.length ?? 0) > 22 },
            { label: "Plivo status", value: a.plivo.status ? humanize(displayAttemptText(a.plivo.status)) : "Not available" },
            { label: "Machine detected", value: a.plivo.machine_detected == null ? "Not available" : String(a.plivo.machine_detected) },
          ]}
        />

        {(a.transfer_attempts?.length ?? 0) > 0 && (
          <section className="space-y-2">
            <h4 className="eyebrow">Representatives dialed</h4>
            <ol className="space-y-2">
              {a.transfer_attempts!.map((hop, i) => {
                const hopStatus = (hop.status ?? "").toLowerCase();
                // Plivo can report a leg as "completed" that was never picked up (e.g. hang-up cause NO_ANSWER),
                // so the hang-up cause decides whether the representative really answered.
                const notReached = NOT_ANSWERED_HANGUP.test(hop.hangup_cause ?? "");
                const answered = hopStatus === "completed" && !notReached;
                const pending = !hop.status || hopStatus === "dialing" || hopStatus === "ringing";
                return (
                  <li key={`${hop.hunt_index}-${hop.dial_leg_uuid ?? i}`} className="rounded-md bg-raised px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-medium text-heading">
                        {i + 1}. {hop.representative_name || "Unknown representative"}
                        {hop.representative_phone && (
                          <span className="tnum ml-2 font-normal text-muted">{hop.representative_phone}</span>
                        )}
                      </span>
                      <Badge tone={answered ? "gain" : pending ? "neutral" : "warn"}>
                        {answered ? "Answered" : notReached ? humanize(hop.hangup_cause!.toLowerCase()) : hop.status ? humanize(hop.status) : "Pending"}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      Dialed {formatDateWithSeconds(hop.dialed_at)}
                      {hop.resolved_at ? ` · Ended ${formatDateWithSeconds(hop.resolved_at)}` : ""}
                      {hop.hangup_cause ? ` · ${hop.hangup_cause}` : ""}
                    </p>
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        <section className="space-y-2">
          <h4 className="eyebrow">Recording</h4>
          {a.recording_url ? (
            <>
              {showRecordingUrl && <RecordingUrl value={a.recording_url} />}
              <audio controls preload="none" src={a.recording_url} className="w-full">
                <a href={a.recording_url}>Download recording</a>
              </audio>
            </>
          ) : (
            <p className="rounded-md bg-raised px-4 py-3 text-sm text-muted">No recording is available for this attempt.</p>
          )}
        </section>

        <section className="space-y-2">
          <h4 className="eyebrow">Transcript</h4>
          {transcript.length > 0 ? (
            <div>
              <button
                type="button"
                aria-expanded={showTranscript}
                onClick={() => setShowTranscript((v) => !v)}
                className="text-sm font-medium text-link underline-offset-2 hover:underline"
              >
                {showTranscript ? "Hide" : "Show"} transcript ({transcript.length} lines)
              </button>
              {showTranscript && (
                <ol className="mt-3 max-h-80 space-y-2 overflow-y-auto rounded-md bg-raised p-3">
                  {transcript.map((line, i) => {
                    const agent = line.role === "assistant";
                    return (
                      <li key={i} className={clsx("flex", agent ? "justify-start" : "justify-end")}>
                        <div
                          className={clsx(
                            "max-w-[85%] rounded-lg px-3 py-2 text-sm",
                            agent ? "bg-surface text-body" : "bg-[var(--primary-tint)] text-link",
                          )}
                        >
                          <span className="mb-0.5 block text-[11px] font-medium uppercase tracking-wide text-muted">
                            {agent ? "Agent" : "Lead"}
                          </span>
                          {line.content ?? Object.values(line).join(" ")}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          ) : (
            <p className="rounded-md bg-raised px-4 py-3 text-sm text-muted">No transcript is available for this attempt.</p>
          )}
        </section>

      </div>
    </article>
  );
}

function RecordingUrl({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <div className="flex items-start gap-1">
      <a href={value} target="_blank" rel="noreferrer" className="break-all text-xs text-black underline-offset-2 hover:underline">{value}</a>
      <span className="relative inline-flex shrink-0">
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1800);
            } catch {
              setCopied(false);
            }
          }}
          aria-label="Copy recording URL"
          className="rounded-full border border-blue-200 bg-blue-50 p-1.5 text-blue-700 shadow-sm transition-colors hover:border-blue-300 hover:bg-blue-100 hover:text-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-300 dark:hover:bg-blue-900"
        >
          <Copy size={15} aria-hidden />
        </button>
        {copied && (
          <span role="status" className="absolute bottom-full right-0 mb-1 whitespace-nowrap rounded bg-gray-900 px-2 py-1 text-[11px] text-white shadow">
            Copied
          </span>
        )}
      </span>
    </div>
  );
}

/* -------------------------------- Settings -------------------------------- */

function SettingsTab({ campaign }: { campaign: Campaign }) {
  const agents = useAgents();
  const representatives = useRepresentatives();
  const plivoPools = usePlivoPools();
  const nameOf = <T extends { id: string; name: string }>(list: T[] | undefined, itemId: string) =>
    list?.find((x) => x.id === itemId)?.name ?? `${itemId.slice(0, 8)}…`;
  const agentName = agents.data?.find((a) => a.id === campaign.agent_id)?.name;

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card flush title="Who and from where" className="h-full lg:col-span-2">
        <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2">
          <InfoTile
            title="Calling agent"
            icon={<Bot />}
            color="blue"
            items={[{ key: campaign.agent_id, name: agentName ?? "Unknown agent", href: `/calling-agent/agents/${campaign.agent_id}` }]}
          />
          <InfoTile
            title="Call transfer agents"
            icon={<PhoneForwarded />}
            color="purple"
            items={campaign.representative_ids.map((id) => ({
              key: id,
              name: nameOf(representatives.data, id),
              href: "/?tab=calling-agent&callingTab=representatives",
            }))}
          />
          <div className="md:col-span-2">
            <PlivoPoolsInfoTile campaign={campaign} availablePools={plivoPools.data} />
          </div>
        </div>
      </Card>

      <Card title="Timing & limits">
        <DetailList
          columns={2}
          mobileTwoColumns
          items={[
            {
              label: "Start",
              value: campaign.start_at
                ? new Date(campaign.start_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" })
                : "-",
              wide: true,
            },
            { label: "Calling hours", value: <span className="tnum">{formatWindow(campaign.window_start, campaign.window_end)}</span> },
            { label: "Call days", value: formatDays(campaign.call_days), wide: formatDays(campaign.call_days).length > 22 },
            { label: "Timezone", value: campaign.timezone, wide: campaign.timezone.length > 22 },
            { label: "Parallel calls", value: <span className="tnum">{campaign.concurrency_limit}</span> },
            ...(campaign.max_live_calls !== undefined ? [{ label: "Max live calls", value: <span className="tnum">{campaign.max_live_calls}</span> }] : []),
            ...(campaign.calls_per_second !== undefined ? [{ label: "New calls / second", value: <span className="tnum">{campaign.calls_per_second}</span> }] : []),
            { label: "Transfer ring time", value: <span className="tnum">{campaign.transfer_timeout_seconds}s</span> },
            { label: "Retries", value: <span className="tnum">{campaign.retry_count} × every {campaign.retry_interval_minutes} min</span> },
            { label: "Retry when", wide: true, value: <ChipList items={campaign.retry_on.map((r) => ({ key: r, label: humanize(r) }))} /> },
          ]}
        />
      </Card>
    </div>
  );
}

const INFO_TILE_COLORS = {
  blue: {
    iconBox: "bg-blue-100 text-blue-700 dark:bg-primary-soft dark:text-primary-soft-text",
    avatar: "bg-blue-100 text-blue-700 dark:bg-primary-soft dark:text-primary-soft-text",
  },
  purple: {
    iconBox: "bg-purple-100 text-purple-700 dark:bg-primary-soft dark:text-primary-soft-text",
    avatar: "bg-purple-100 text-purple-700 dark:bg-primary-soft dark:text-primary-soft-text",
  },
  amber: {
    iconBox: "bg-amber-100 text-amber-700 dark:bg-primary-soft dark:text-primary-soft-text",
    avatar: "bg-amber-100 text-amber-700 dark:bg-primary-soft dark:text-primary-soft-text",
  },
} as const;

function PlivoPoolsInfoTile({
  campaign,
  availablePools,
}: {
  campaign: Campaign;
  availablePools: PlivoPool[] | undefined;
}) {
  const poolIds = [...new Set([
    ...campaign.plivo_pool_ids,
    ...(campaign.pools ?? []).map((pool) => pool.pool_id),
  ])];
  const pools = poolIds.map((id) => {
    const campaignPool = campaign.pools?.find((pool) => pool.pool_id === id);
    const availablePool = availablePools?.find((pool) => pool.id === id);
    const callsByNumber = new Map<string, number>(
      (campaignPool?.numbers ?? []).map((number) => [number.phone_e164, number.calls] as const),
    );
    const poolPhoneNumbers = [...new Set([
      ...(availablePool?.phone_numbers ?? []),
      ...(campaignPool?.numbers.map((number) => number.phone_e164) ?? []),
    ])];
    const mergedNumbers = poolPhoneNumbers.map((phone) => ({
      phone,
      calls: callsByNumber.get(phone) ?? (campaignPool ? 0 : undefined),
    }));
    return {
      id,
      name: campaignPool?.pool_name ?? availablePool?.name ?? `${id.slice(0, 8)}…`,
      numbers: mergedNumbers,
    };
  });
  const poolNumbers = new Set(pools.flatMap((pool) => pool.numbers.map((number) => number.phone)));
  const directNumbers = campaign.direct_numbers ?? [];
  const directNumberSet = new Set(directNumbers.map((number) => number.phone_e164));
  const otherConfiguredNumbers = campaign.plivo_numbers.filter(
    (number) => !poolNumbers.has(number) && !directNumberSet.has(number),
  );

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-hairline bg-raised/30 p-4">
      <div className="flex items-center gap-3">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${INFO_TILE_COLORS.amber.iconBox}`} aria-hidden="true">
          <Phone />
        </span>
        <h3 className="text-xs font-medium uppercase tracking-wide text-muted">Plivo pools</h3>
      </div>

      {pools.length > 0 ? (
        <div className="space-y-2">
          {pools.map((pool) => (
            <details key={pool.id} className="group min-w-0 overflow-hidden rounded-lg border border-hairline bg-surface">
              <summary className="flex cursor-pointer list-none items-center gap-3 px-3 py-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-link [&::-webkit-details-marker]:hidden">
                <ChevronDown size={16} className="shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-heading">{pool.name}</span>
                <span className="shrink-0 text-xs text-muted">{pool.numbers.length} {pool.numbers.length === 1 ? "number" : "numbers"}</span>
              </summary>
              <div className="border-t border-hairline px-3 py-2.5">
                {pool.numbers.length > 0 ? (
                  <PoolNumbersList poolId={pool.id} numbers={pool.numbers} />
                ) : (
                  <p className="text-sm text-muted">No phone numbers in this pool.</p>
                )}
                <Link href={`/number-pool/pools/${pool.id}`} className="mt-3 inline-flex text-xs font-medium text-link underline-offset-2 hover:underline">
                  Open pool
                </Link>
              </div>
            </details>
          ))}
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-hairline-strong px-3 py-2 text-sm text-muted">None assigned</div>
      )}

      {(directNumbers.length > 0 || otherConfiguredNumbers.length > 0) && (
        <div className="space-y-2">
          <h4 className="text-xs font-medium uppercase tracking-wide text-muted">Other configured numbers</h4>
          <div className="flex flex-wrap gap-2">
            {directNumbers.map((number) => (
              <span key={`direct:${number.phone_e164}`} className="inline-flex max-w-full items-center gap-2 rounded-lg border border-hairline bg-surface px-3 py-2 text-sm text-heading">
                <span className="break-all">{number.phone_e164}</span>
                <span className="shrink-0 text-xs text-muted">{number.calls} {number.calls === 1 ? "call" : "calls"}</span>
              </span>
            ))}
            {otherConfiguredNumbers.map((number) => (
              <span key={`configured:${number}`} className="max-w-full break-all rounded-lg border border-hairline bg-surface px-3 py-2 text-sm text-heading">{number}</span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function PoolNumbersList({
  poolId,
  numbers,
}: {
  poolId: string;
  numbers: Array<{ phone: string; calls: number | undefined }>;
}) {
  const [visibleCount, setVisibleCount] = useState(30);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = scrollAreaRef.current;
    const sentinel = sentinelRef.current;
    if (!root || !sentinel || visibleCount >= numbers.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((count) => Math.min(count + 30, numbers.length));
        }
      },
      { root, rootMargin: "80px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [numbers.length, visibleCount]);

  return (
    <div
      ref={scrollAreaRef}
      className="max-h-64 overflow-y-auto overscroll-contain pr-2"
      aria-label={`Numbers in pool ${poolId}`}
    >
      <ul className="divide-y divide-hairline">
        {numbers.slice(0, visibleCount).map((number) => (
          <li key={`${poolId}:${number.phone}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 first:pt-0 last:pb-0">
            <span className="break-all text-sm text-heading">{number.phone}</span>
            <span className="shrink-0 text-xs text-muted">
              {number.calls === undefined ? "Call count unavailable" : `${number.calls} ${number.calls === 1 ? "call" : "calls"}`}
            </span>
          </li>
        ))}
      </ul>
      {visibleCount < numbers.length && <div ref={sentinelRef} className="h-1" aria-hidden="true" />}
    </div>
  );
}

type InfoTileColor = keyof typeof INFO_TILE_COLORS;
type InfoTileItem = { key: string; name: string; href?: string };

function InfoTile({
  title,
  icon,
  color,
  items,
  extraItems = [],
  extraLabel,
}: {
  title: string;
  icon: React.ReactNode;
  color: InfoTileColor;
  items: InfoTileItem[];
  extraItems?: InfoTileItem[];
  extraLabel?: string;
}) {
  const colors = INFO_TILE_COLORS[color];
  const renderItems = (values: InfoTileItem[]) => values.map((item) => {
    const content = (
      <>
        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold uppercase ${colors.avatar}`} aria-hidden="true">
          {item.name.charAt(0) || "?"}
        </span>
        <span className="min-w-0 truncate">{item.name}</span>
      </>
    );
    const className = "inline-flex max-w-full items-center gap-2 rounded-lg border border-hairline bg-surface px-3 py-2 text-sm font-medium text-heading";
    return item.href ? (
      <Link key={item.key} href={item.href} className={`${className} hover:border-[var(--link-color)] hover:text-link`}>
        {content}
      </Link>
    ) : (
      <span key={item.key} className={className}>{content}</span>
    );
  });

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-hairline bg-raised/30 p-4">
      <div className="flex items-center gap-3">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${colors.iconBox}`} aria-hidden="true">
          {icon}
        </span>
        <h3 className="text-xs font-medium uppercase tracking-wide text-muted">{title}</h3>
      </div>
      {items.length ? (
        <div className="flex flex-wrap gap-2">{renderItems(items)}</div>
      ) : (
        <div className="rounded-lg border border-dashed border-hairline-strong px-3 py-2 text-sm text-muted">None assigned</div>
      )}
      {extraItems.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-medium uppercase tracking-wide text-muted">{extraLabel}</h4>
          <div className="flex flex-wrap gap-2">{renderItems(extraItems)}</div>
        </div>
      )}
    </section>
  );
}
