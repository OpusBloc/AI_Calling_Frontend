// src/lib/api.ts
import { showError } from "@/lib/toast";
import { clearToken, getToken, getUserIdFromToken, isTokenExpired, onAuthChange } from "@/lib/auth";
import type {
  Campaign,
  CampaignCreate,
  CampaignScheduleResult,
  CallOutcome,
  CallOutcomeResult,
  CampaignCallDetail,
  CampaignCallsResponse,
  CampaignCallsCostResponse,
  CampaignCallbacksResponse,
  // ScheduledCampaignCall,
  CampaignUpdate,
  CallCost,
  CallCostSummary,
  CampaignReport,
  DispatchStatus,
  DispatchControlResponse,
  Paged,
  CreatePlivoPoolBody,
  PatchPlivoPoolBody,
  PlivoNumber,
  PlivoNumberCandidate,
  PlivoNumberCallStat,
  PlivoNumberUpdate,
  PlivoPool,
} from "@/types/types";

/**
 * Error carrying the backend's HTTP status and `detail` message
 */
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public detail?: unknown,
  ) {
    super(message);
  }
}

const detailMessage = (detail: unknown, status: number): string => {
  if (typeof detail === "string") return detail;
  // FastAPI validation errors: [{ loc, msg }]
  if (Array.isArray(detail)) {
    return detail
      .map((d) => [d?.loc?.slice(1).join("."), d?.msg].filter(Boolean).join(": "))
      .join("; ");
  }
  // Proxied provider errors: { message, request_id }
  if (detail && typeof detail === "object" && typeof (detail as { message?: unknown }).message === "string") {
    return (detail as { message: string }).message;
  }
  return `Request failed (${status})`;
};

// Requests go straight to the backend (it must allow this origin via CORS)
export const API_BASE = `${(process.env.NEXT_PUBLIC_BACKEND_URL ?? "").replace(/\/+$/, "")}/api`;

export type UserFeatureAccess = {
  user_id?: string;
  role?: string;
  features?: Record<string, Record<string, unknown> | undefined>;
};

export const getMyFeatureAccess = () =>
  api<UserFeatureAccess>("/auth/me/features");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * fetch() that retries GETs when the request never reached the server
 * (ERR_NETWORK_CHANGED, wifi/VPN switch, brief offline). Writes are not retried
 * because the server may already have applied them.
 */
async function fetchWithNetworkRetry(url: string, init: RequestInit, retryable: boolean): Promise<Response> {
  const delays = retryable ? [500, 1500] : [];
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetch(url, init);
    } catch (err) {
      if (attempt >= delays.length) throw err;
      await sleep(delays[attempt]);
    }
  }
}

// Several queries can 401 at once - clear the session and notify only once
let sessionEnded = false;
const endSession = () => {
  if (sessionEnded) return;
  sessionEnded = true;
  clearToken();
  showError(new ApiError("Session expired", 401), "Please sign in again.");
};
// Re-arm after the next sign-in
onAuthChange(() => {
  if (getToken()) sessionEnded = false;
});

/**
 * Call the backend with the saved JWT
 */
export async function api<T>(
  path: string,
  {
    method = "GET",
    body,
    responseType = "json",
    notifyError = true,
  }: {
    method?: string;
    body?: unknown;
    responseType?: "json" | "blob" | "response";
    notifyError?: boolean;
  } = {},
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;

  // FormData goes as multipart (the browser sets the boundary header itself)
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) {
    headers["Content-Type"] = "application/json";
  }

  // Token already past its `exp` - don't send it, end the session once
  if (token && isTokenExpired(token)) {
    endSession();
    throw new ApiError("Session expired", 401);
  }

  const init: RequestInit = {
    method,
    headers,
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  };

  let res: Response;
  try {
    res = await fetchWithNetworkRetry(`${API_BASE}${path}`, init, method.toUpperCase() === "GET");
  } catch (error) {
    // Transient blips (ERR_NETWORK_CHANGED etc.) are retried first; only a persistent failure gets here
    if (notifyError) {
      showError(error, "Couldn't reach the server. Check your connection and try again.");
    }
    throw new ApiError("Couldn't reach the server.", 0);
  }

  // Session no longer valid - AuthGuard sends the user to login
  if (res.status === 401 && token) {
    endSession();
    throw new ApiError("Session expired", 401);
  }

  if (!res.ok) {
    const data = await res.json().catch(() => null);
    // Every failed endpoint call surfaces as a notification; callers still get the error
    const error = new ApiError(detailMessage(data?.detail, res.status), res.status, data?.detail);
    if (notifyError) showError(error, "The request failed. Please try again.");
    throw error;
  }
  if (responseType === "response") return res as T;
  if (res.status === 204) return undefined as T;
  if (responseType === "blob") return (await res.blob()) as T;

  const data = await res.json().catch(() => null);
  return data as T;
}

// Number Pool endpoints
const withPoolUserId = (path: string) => {
  const userId = getUserIdFromToken();
  if (!userId) return path;
  const separator = path.includes("?") ? "&" : "?";
  return `${path}${separator}user_id=${encodeURIComponent(userId)}`;
};

export const getPlivoNumbers = () => api<PlivoNumber[]>("/plivo-numbers");
export const getPlivoNumberCallStats = () => api<PlivoNumberCallStat[]>("/plivo-numbers/call-stats");

export const syncPlivoNumbers = () =>
  api<Record<string, unknown>>("/plivo-numbers/sync", { method: "POST" });

export const patchPlivoNumber = (phoneE164: string, body: PlivoNumberUpdate) =>
  api<PlivoNumber>(`/plivo-numbers/${encodeURIComponent(phoneE164)}`, { method: "PATCH", body });

export const getPlivoPools = () => api<PlivoPool[]>(withPoolUserId("/plivo-pools"));

export const getPlivoPool = (id: string) => api<PlivoPool>(withPoolUserId(`/plivo-pools/${encodeURIComponent(id)}`));

export const createPlivoPool = (body: CreatePlivoPoolBody) =>
  api<PlivoPool>(withPoolUserId("/plivo-pools"), { method: "POST", body });

export const patchPlivoPool = (id: string, body: PatchPlivoPoolBody) =>
  api<PlivoPool>(withPoolUserId(`/plivo-pools/${encodeURIComponent(id)}`), { method: "PATCH", body });

export const deletePlivoPool = (id: string) =>
  api<void>(withPoolUserId(`/plivo-pools/${encodeURIComponent(id)}`), { method: "DELETE" });

export const getAvailablePlivoNumbers = (id: string) =>
  api<PlivoNumberCandidate[]>(withPoolUserId(`/plivo-pools/${encodeURIComponent(id)}/available-numbers`));

// Campaign endpoints
export const getCampaigns = async (): Promise<Campaign[]> => {
  const data = await api<Campaign[] | null>("/campaigns");
  if (!Array.isArray(data)) return [];
  return data.map((campaign) => ({
    ...campaign,
    representative_ids: campaign.representative_ids ?? [],
    lead_pool_ids: campaign.lead_pool_ids ?? [],
    plivo_numbers: campaign.plivo_numbers ?? [],
    plivo_pool_ids: campaign.plivo_pool_ids ?? [],
    retry_on: campaign.retry_on ?? [],
  }));
};

export const getCampaignIds = () => api<string[]>("/campaigns/ids");

export interface LiveCallsAllocation {
  allocation: number;
  reserved: number;
  remaining: number;
  account_cap: number;
  campaigns: Array<{ id: string; name: string; status: string; max_live_calls: number }>;
}

export const getLiveCallsAllocation = () => api<LiveCallsAllocation>("/campaigns/live-calls");

export const getCampaign = (id: string) =>
  api<Campaign>(`/campaigns/${encodeURIComponent(id)}`);

export const scheduleCampaign = (id: string) =>
  api<CampaignScheduleResult>(`/campaigns/${encodeURIComponent(id)}/schedule`, { method: "POST" });

// export const getCampaignCalls = (id: string) =>
//   api<ScheduledCampaignCall[]>(`/campaigns/${encodeURIComponent(id)}/calls`);

export const getCampaignCalls = (id: string) =>
  api<CampaignCallsResponse>(`/campaigns/${encodeURIComponent(id)}/calls`);

export const exportCampaignNotCalled = (id: string, includeRetries = true) =>
  api<Response>(
    `/campaigns/${encodeURIComponent(id)}/not-called/export${includeRetries ? "" : "?include_retries=false"}`,
    { responseType: "response", notifyError: false },
  );

/** Campaign cost for the whole campaign and for each Indian calendar day calls were dialed on (oldest first). */
export const getCampaignCallsCost = (id: string, plivoNumber?: string) =>
  api<CampaignCallsCostResponse>(
    `/campaigns/${encodeURIComponent(id)}/calls-cost${plivoNumber ? `?plivo_number=${encodeURIComponent(plivoNumber)}` : ""}`,
  );

/** .xlsx of the campaign's calls. `status` is one or more comma-separated call statuses, or "transferred"; empty = every call. */
export const exportCampaignCalls = (id: string, filters: { status?: string; plivoNumber?: string } = {}) => {
  const query = new URLSearchParams();
  if (filters.status) query.set("status", filters.status);
  if (filters.plivoNumber) query.set("plivo_number", filters.plivoNumber);
  const qs = query.toString();
  return api<Response>(
    `/campaigns/${encodeURIComponent(id)}/calls/export${qs ? `?${qs}` : ""}`,
    { responseType: "response", notifyError: false },
  );
};

export const getCampaignCallbacks = (id: string) =>
  api<CampaignCallbacksResponse>(`/campaigns/${encodeURIComponent(id)}/callbacks`);

export const postCampaignCallOutcome = (campaignId: string, callId: string, outcome: CallOutcome) =>
  api<CallOutcomeResult>(`/campaigns/${encodeURIComponent(campaignId)}/calls/${encodeURIComponent(callId)}/outcome`, {
    method: "POST",
    body: { outcome },
  });

/** Multipart: campaign fields plus exactly one uploaded leads file or remote file URL. */
export const createCampaign = (
  body: CampaignCreate,
  source: { file: File } | { fileUrl: string },
) => {
  const form = new FormData();
  if ("file" in source) form.append("file", source.file);
  else form.append("file_url", source.fileUrl);
  form.append("payload", JSON.stringify(body));
  return api<Campaign>("/campaigns", { method: "POST", body: form });
};

export const updateCampaign = (id: string, body: CampaignUpdate) =>
  api<Campaign>(`/campaigns/${encodeURIComponent(id)}`, { method: "PATCH", body });

export const deleteCampaign = (id: string) =>
  api<void>(`/campaigns/${encodeURIComponent(id)}`, { method: "DELETE" });

// Dispatch is per campaign: on = the campaign is scheduled/running, off = paused
export const getCampaignDispatch = (campaignId: string) =>
  api<DispatchStatus>(`/dispatch/campaigns/${encodeURIComponent(campaignId)}/status`);
export const setCampaignDispatch = (campaignId: string, enabled: boolean) =>
  api<DispatchControlResponse>(`/dispatch/campaigns/${encodeURIComponent(campaignId)}/control`, {
    method: "PATCH",
    body: { enabled },
  });

/** Campaign totals plus compact per-call cost and attempt summaries */
export const getCampaignReport = (id: string) =>
  api<CampaignReport>(`/campaigns/${encodeURIComponent(id)}/report`);

export const getCampaignCallDetail = (campaignId: string, callId: string) =>
  api<CampaignCallDetail>(
    `/campaigns/${encodeURIComponent(campaignId)}/calls/${encodeURIComponent(callId)}`,
  );

// AI usage cost (INR)
export const getCallCostSummary = (days?: number) =>
  api<CallCostSummary>(`/call-costs/summary${days ? `?days=${days}` : ""}`);
export const getCallCosts = (page = 1, pageSize = 10) =>
  api<Paged<CallCost>>(`/call-costs?page=${page}&page_size=${pageSize}`);

/* ----------------------------- Classifications ---------------------------- */

export {
  type Classification,
  type ClassificationSummary,
  type ClassificationInput,
  type ClassificationCall,
  type ClassificationCallsResponse,
  type ClassificationCallsParams,
  getClassifications,
  getClassification,
  getClassificationCalls,
  getUnclassifiedCalls,
  createClassification,
  updateClassification,
  deleteClassification,
  getCampaignClassifications,
  getCampaignClassificationCalls,
  getCampaignUnclassifiedCalls,
  type WhatsAppMessage,
  listWhatsAppMessages,
  type WhatsAppMessageInput,
  getWhatsAppMessage,
  createWhatsAppMessage,
  updateWhatsAppMessage,
  deleteWhatsAppMessage,
} from "@/lib/callingAgentApi";
