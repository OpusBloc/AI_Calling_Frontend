import type { components } from "./api";

export type Weekday =
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday"
  | "sunday";

export type Campaign = components["schemas"]["CampaignResponse"] & {
  /** Weekdays calls may go out on; empty = every day */
  call_days?: Weekday[];
  ended_at?: string | null;
  concurrent_calls?: number | null;
  /** Safety ceiling on simultaneous live calls (newer backend; not in api.d.ts yet) */
  max_live_calls?: number;
  /** Max new calls started per second */
  calls_per_second?: number;
  /** Maximum duration of an individual call, in seconds */
  max_call_seconds?: number;
  /** Numbers assigned through Plivo pools on the campaign detail response */
  pools?: Array<{
    pool_id: string;
    pool_name: string;
    numbers: Array<{ phone_e164: string; calls: number }>;
  }>;
  /** Direct caller numbers and their call totals */
  direct_numbers?: Array<{ phone_e164: string; calls: number }>;
};
/** Leads now come from an uploaded sheet, so there are no lead pools on create */
export type CampaignCreate = Omit<
  components["schemas"]["CampaignCreate"],
  "lead_pool_ids"
> & {
  max_live_calls?: number;
  calls_per_second?: number;
  max_call_seconds?: number;
  call_days?: Weekday[];
};
export type CampaignUpdate = components["schemas"]["CampaignUpdate"] & {
  max_live_calls?: number | null;
  calls_per_second?: number | null;
  max_call_seconds?: number | null;
  call_days?: Weekday[] | null;
};
export type CampaignScheduleResult = components["schemas"]["ScheduleResult"];


/** Reasons a call is retried; the backend may add more, so keep it open-ended */
export type RetryReason = "no_answer" | (string & {});

/** One dial of a call, with Plivo's billing/CDR and the conversation */
export interface CallAttempt {
  id: string;
  attempt_no: number;
  status: string;

  plivo_request_uuid?: string | null;
  plivo_call_uuid?: string | null;
  plivo_status?: string | null;

  submitted_at?: string | null;
  ended_at?: string | null;
  duration_seconds?: number | null;

  total_amount?: string | null;
  total_rate?: string | null;
  currency?: string | null;

  hangup_cause_code?: number | null;
  hangup_cause_name?: string | null;
  hangup_source?: string | null;

  recording_url?: string | null;

  // New API attributes
  cdr?: Record<string, unknown> | null;
  hangup_response?: Record<string, unknown> | null;

  transcript?: Array<Record<string, string>>;

  transfer_status?: string | null;
  transfer_reason?: string | null;

  whatsapp_messages?: SentWhatsAppMessage[];
}

export interface SentWhatsAppMessage {
  id: string;
  message_name: string | null;
  status: string | null;
  sent_at: string | null;
  delivered_at: string | null;
  read_at: string | null;
}

export type ScheduledCampaignCall = Omit<
  components["schemas"]["ScheduledCallResponse"],
  "attempt_history"
> & {
  attempt_history?: CallAttempt[];
  tag?: string | null;
  transferred?: boolean;
  transfer_status?: string | null;
  transfer_reason?: string | null;

  // New API attributes (GET /campaigns/{id}/calls -> calls[])
  lead_id?: string | null;
  lead_name?: string | null;
  phone_e164?: string;
  caller_number?: string | null;
  last_outcome?: string | null;
  dispatch_status?: string | null;
  scheduled_at?: string | null;
  /** Number of attempts made so far */
  attempts?: number;
  retry_count?: number;
  retry_on?: RetryReason[];
  retry_interval_minutes?: number;
  created_at?: string;
  plivo_request_ids?: string[];
  hangup_responses?: Record<string, unknown> | null;
};

/** GET /campaigns/{id}/report -> calls[] (one row per lead) */
export interface CampaignCallSummary {
  call_id: string;
  lead_name: string | null;
  phone: string;
  /** Plivo number used to call this lead, when included by the report API. */
  caller_number?: string | null;
  status: string;
  tag?: string | null;
  transferred?: boolean;
  transfer_status?: string | null;
  transfer_reason?: string | null;
  total_talk_seconds: number;
  plivo_cost: number;
  sarvam_cost: number;
  has_whatsapp_messages: boolean;
  attempts: Array<{
    attempt_id: string;
    attempt_no: number;
    caller_number?: string | null;
    plivo_call_uuid: string | null;
    status: string;
    duration_seconds: number;
    plivo_cost: number;
    sarvam_cost: number;
  }>;
}

/** GET /campaigns/{id}/calls -> summary.ai_costs */
export interface AiCostsSummary {
  attempts_with_costs?: number;
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  stt_cost_inr?: number;
  tts_cost_inr?: number;
  subtotal_cost_inr?: number;
  tax_cost_inr?: number;
  total_cost_inr_including_tax?: number;
  llm_cost_by_provider?: Record<
    string,
    { currency?: string; amount?: number; basis?: string }
  >;
}

/** GET /campaigns/{id}/calls -> summary */
export interface CampaignCallsSummary {
  total_call_records: number;
  total_calls_made: number;
  live_calls: number;
  queued_calls: number;
  failed_calls: number;
  answered_calls: number;
  billed_seconds?: number;
  billed_minutes?: number;
  total_talk_seconds: number;
  total_talk_minutes: number;
  total_plivo_cost_inr: number;
  ai_costs: AiCostsSummary;
}

/** GET /campaigns/{id}/calls */
export interface CampaignCallsResponse {
  summary: CampaignCallsSummary;
  calls: ScheduledCampaignCall[];
}

/** GET /campaigns/{id}/callbacks */
export interface CampaignCallbacksResponse {
  total_callbacks: number;
  callbacks: Array<{
    call_id?: string | null;
    phone: string;
    lead_name: string | null;
    callback_at: string | null;
    caller_number: string | null;
    status: string;
    last_outcome?: string | null;
  }>;
}

/** GET /campaigns/{id}/report */
export interface CampaignReport {
  campaign: {
    id: string;
    name: string;
    status: string;
    start_at: string;
    created_at: string;
  };
  summary: {
    total_calls: number;
    live_calls: number;
    queued_calls: number;
    failed_calls: number;
    answered_calls: number;
    transferred_calls: number;
    total_call_seconds: number;
    total_billing: number | string;
    total_cost?: number;
    cost_breakdown?: {
      parts?: {
        stt?: number;
        llm?: number;
        tts?: number;
        sarvam_gst?: number;
        telephony?: number;
        noise_cancellation?: number;
      };
      usage?: {
        billed_seconds?: number;
        billed_minutes?: number;
        attempts?: number;
        connected_calls?: number;
        calls_costed?: number;
        talk_seconds?: number;
        talk_minutes?: number;
        stt_seconds?: number;
        tts_chars?: number;
        prompt_tokens?: number;
        cached_tokens?: number;
        completion_tokens?: number;
      };
    };
    total_run_seconds: number;
    total_run_minutes: number;
    total_call_minutes: number;
  };
  calls: CampaignCallSummary[];
}

export interface CampaignCallDetailAttempt {
  attempt_id: string;
  attempt_no: number;
  caller_number: string | null;
  status: string;
  plivo_call_uuid: string | null;
  plivo_request_uuid: string | null;
  submitted_at: string | null;
  ended_at: string | null;
  duration_seconds: number;
  last_error: string | null;
  failure_reason?: string | null;
  plivo: {
    status: string | null;
    cost_inr: number;
    total_amount_usd: string | null;
    total_rate_usd: string | null;
    hangup_cause_code: number | null;
    hangup_cause_name: string | null;
    hangup_source: string | null;
    machine_detected: boolean | null;
    callback: Record<string, unknown> | null;
    cdr: Record<string, unknown> | null;
  };
  sarvam: {
    total_cost_inr: number;
    subtotal_cost: number | null;
    gst_cost: number | null;
    stt_cost: number | null;
    llm_cost: number | null;
    tts_cost: number | null;
    stt_seconds: number | null;
    prompt_tokens: number | null;
    completion_tokens: number | null;
    cached_tokens: number | null;
    turns: number | null;
    tts_chars: number | null;
    total_chars: number | null;
  } | null;
  usage?: {
    prompt_tokens?: number | null;
    cached_tokens?: number | null;
    completion_tokens?: number | null;
    tts_chars?: number | null;
    stt_seconds?: number | null;
    llm_models?: string[];
  } | null;
  recording_url: string | null;
  transfer_status: string | null;
  transfer_reason: string | null;
  /** Representatives dialed during the transfer hunt, oldest hop first. */
  transfer_attempts?: TransferHuntAttempt[];
  transcript: Array<Record<string, string>>;
  whatsapp_messages: SentWhatsAppMessage[];
}

export interface TransferHuntAttempt {
  hunt_index: number;
  representative_id: string | null;
  representative_name: string | null;
  representative_phone: string | null;
  /** Plivo DialStatus for this one representative (completed = picked up). */
  status: string | null;
  hangup_cause: string | null;
  dial_leg_uuid: string | null;
  dialed_at: string | null;
  resolved_at: string | null;
}

export interface CampaignCallDetail {
  call: {
    call_id: string;
    campaign_id: string;
    lead_name: string | null;
    phone: string;
    caller_number: string | null;
    status: string;
    last_outcome: string | null;
    failure_reason?: string | null;
    classification?: string | null;
    tag?: string | null;
    attempt_count: number;
    max_attempts: number;
    scheduled_at: string | null;
    callback_at: string | null;
    created_at: string;
    updated_at: string;
    total_talk_seconds: number;
    total_plivo_cost: number;
    total_sarvam_cost: number;
    billing_currency: string;
  };
  attempts: CampaignCallDetailAttempt[];
}

/** One cost breakdown from GET /campaigns/{id}/calls-cost (all amounts INR). */
export interface CampaignCostBreakdown {
  currency: string;
  total_cost: number;
  parts: {
    stt: number;
    llm: number;
    tts: number;
    sarvam_gst: number;
    telephony: number;
    noise_cancellation: number;
  };
  usage: {
    leads: number;
    attempts: number;
    connected_calls: number;
    talk_seconds: number;
    talk_minutes: number;
    billed_seconds: number;
    billed_minutes: number;
  };
}

export interface CampaignCallsCostResponse {
  overall: CampaignCostBreakdown;
  /** One entry per Indian calendar day (YYYY-MM-DD), oldest first. */
  by_day: Array<CampaignCostBreakdown & { date: string }>;
}

/** Dispatch is per campaign: on while the campaign is scheduled or running */
export interface DispatchStatus {
  campaign_id: string;
  enabled: boolean;
  status: string;
  ready_outbox: number;
  queued_calls: number;
  active_calls: number;
  uncertain_attempts: number;
  live_calls_enabled: boolean;
  redis_connected: boolean;
  updated_at: string;
}

export interface DispatchControlResponse {
  campaign_id: string;
  enabled: boolean;
  status: string;
  updated_at: string;
  live_calls_enabled: boolean;
}

/** AI usage cost (Sarvam STT/LLM/TTS) in INR - GET /call-costs/summary */
export interface CallCostSummary {
  calls: number;
  calls_by_type?: {
    total: number;
    campaign: number;
    test: number;
  };
  seconds: number;
  turns?: number;
  user_turns?: number;
  bot_turns?: number;
  customer_chars?: number;
  agent_chars?: number;
  tts_chars_reported?: number;
  tts_requests?: number;
  total_chars: number;
  tts_chars: number;
  stt_seconds: number;
  stt_reported_seconds?: number;
  stream_seconds?: number;
  prompt_tokens: number;
  completion_tokens: number;
  stt_cost: number;
  llm_cost: number;
  tts_cost: number;
  subtotal_cost?: number;
  gst_cost?: number;
  total_cost: number;
  sarvam_llm_cost?: number;
  sarvam_cost?: number;
  claude_cost_usd?: number;
  plivo_cost_usd?: number;
  plivo_cost_inr?: number;
  plivo_billed_attempts?: number;
  grand_total?: { INR: number; USD: number };
  sarvam_llm_calls?: number;
  claude_llm_calls?: number;
  estimated_calls?: number;
  by_provider?: {
    sarvam?: { currency: string; calls: number; llm_cost: number; stt_cost: number; tts_cost: number; total_cost: number };
    claude?: { currency: string; calls: number; llm_cost: number; total_cost: number };
    plivo?: { currency: string; attempts: number; total_cost_usd: number; total_cost_inr: number };
    ai_models_total?: { INR: number; USD: number };
  };
  by_day?: Array<{
    day: string;
    calls: number;
    seconds: number;
    sarvam_cost: number;
    claude_cost_usd: number;
    plivo_billed_attempts: number;
    plivo_cost_usd: number;
    plivo_cost_inr: number;
    grand_total: { INR: number; USD: number };
  }>;
  average_per_call: {
    seconds: number;
    total_chars: number;
    tts_chars: number;
    stt_cost: number;
    llm_cost: number;
    tts_cost: number;
    total_cost: number;
    subtotal_cost?: number;
    gst_cost?: number;
    sarvam_cost?: number;
    claude_cost_usd?: number;
  };
  days: number | null;
  rates: {
    currency: string;
    llm_model: string;
    tts_model: string;
    stt_model: string;
    [key: string]: unknown;
  };
}

/** One call's AI cost - GET /call-costs */
export interface CallCost {
  call_uuid: string;
  /** Campaign dispatch attempt this cost belongs to; null for test calls */
  attempt_id: string | null;
  agent_id: string | null;
  agent_name: string | null;
  started_at: string | null;
  ended_at: string | null;
  duration_seconds: number;
  turns: number;
  total_chars: number;
  stt_cost: number;
  llm_cost: number;
  tts_cost: number;
  total_cost: number;
  created_at: string;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}
export type CallOutcome = components["schemas"]["CallOutcome"];
export type CallOutcomeResult = components["schemas"]["CallOutcomeResult"];

/**
 * GET /api/plivo-numbers -> PlivoNumber[]
 * GET /api/plivo-pools -> PlivoPool[]
 */
export interface PlivoNumber {
  phone_e164: string;
  owner_user_id?: string | null;
  alias: string | null;
  active: boolean;
  number_type: string;
  country: string | null;
  region: string | null;
  voice_enabled: boolean;
  sms_enabled: boolean;
  added_on: string | null;
  synced_at: string;
  plivo_pool_id?: string | null;
  daily_attempt_limit: number;
  max_concurrent_calls: number;
  health_status: PlivoHealthStatus;
  health_checked_at?: string | null;
}

export interface PlivoNumberCallStat {
  phone_e164: string;
  total_calls: number;
}

export interface PlivoPool {
  id: string;
  name: string;
  status: "active" | "in_progress" | "completed" | "paused";
  pool_size: number;
  concurrency_limit: number;
  phone_numbers: string[];
  // Optional extension: the checked-in API schema does not currently include it.
  description?: string | null;
  created_at: string;
  updated_at: string;
}

export type PlivoNumberUpdate = components["schemas"]["PlivoNumberUpdate"];
export type PlivoNumberCandidate = components["schemas"]["PlivoNumberCandidate"];
export type PlivoHealthStatus = components["schemas"]["PlivoHealthStatus"];

export interface CreatePlivoPoolBody {
  name: string;
  status: PlivoPool["status"];
  concurrency_limit: number;
  phone_numbers: string[];
}

export type PatchPlivoPoolBody = Partial<CreatePlivoPoolBody>;
