// src/lib/callingAgentApi.ts
import { api } from "@/lib/api";

/* --------------------------------- Agents --------------------------------- */

/** Text parts of an agent, in prompt order. All but `extra` are required. */
/** Languages an agent can speak (Sarvam TTS) */
export const AGENT_LANGUAGES: Record<string, string> = {
  "en-IN": "English",
  "hi-IN": "Hindi",
  "te-IN": "Telugu",
  "ta-IN": "Tamil",
  "kn-IN": "Kannada",
  "ml-IN": "Malayalam",
  "mr-IN": "Marathi",
  "gu-IN": "Gujarati",
  "bn-IN": "Bengali",
  "pa-IN": "Punjabi",
  "od-IN": "Odia",
};

export const AGENT_PARTS = ["intro", "rules", "knowledge", "ending", "extra"] as const;
export type AgentPart = (typeof AGENT_PARTS)[number];

export interface WhatsAppMessage {
  id: string;
  name: string;
  content: string;
  template_id: string;
  status?: string | null;
  owner_user_id?: string | null;
  submitted_by_email?: string | null;
  admin_note?: string | null;
  created_at: string;
  updated_at: string;
}

export interface WhatsAppMessageInput {
  name: string;     
  content: string;
  template_id: string;
}

export interface WhatsAppDelivery {
  id: string;
  whatsapp_message_id: string | null;
  template_id: string;
  message_name: string;
  recipient: string;
  attempt_id: string | null;
  twilio_message_sid: string | null;
  status: string;
  error_code: string | null;
  error_message: string | null;
  accepted_at: string | null;
  sent_at: string | null;
  delivered_at: string | null;
  read_at: string | null;
  failed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Agent {
  id: string;
  name: string;
  greeting: string | null;
  /** Stock Sarvam voice id; null uses the system default voice */
  voice: string | null;
  /** Language the agent starts in (e.g. en-IN); null uses the system language */
  primary_language: string | null;
  /** Only other language the agent may switch to */
  secondary_language: string | null;
  llm_provider?: string | null;
  llm_model?: string | null;
  stt_provider?: string | null;
  stt_model?: string | null;
  tts_provider?: string | null;
  tts_model?: string | null;
  pace?: number | null;
  plivo_tts_sample_rate?: number | null;
  silence_check_seconds?: number | null;
  silence_prompt?: string | null;
  silence_hangup_seconds?: number | null;
  second_line_yes?: string | null;
  second_line_no?: string | null;
  interruption_min_words?: number | null;
  whatsapp_message_ids?: string[] | null;
  whatsapp_messages?: WhatsAppMessage[] | null;
  intro: string;
  rules: string;
  knowledge: string;
  ending: string;
  extra: string | null;
  classifications?: Array<{
    id: string;
    name: string;
    description: string;
  }> | null;
  created_at: string;
  updated_at: string;
}



export const listAgents = () => api<Agent[]>("/agents");
export const getAgent = (id: string) => api<Agent>(`/agents/${id}`);
export interface AgentModelOptions {
  llm_provider: string[];
  llm_model: Record<string, string[]>;
  stt_provider: string[];
  stt_model: Record<string, string[]>;
  tts_provider?: string[];
  tts_model?: Record<string, string[]>;
}
export const getAgentModelOptions = () => api<AgentModelOptions>("/agents/options");
/** Multipart: `name`, `greeting`, `voice`, and per part either `<part>_file` or `<part>_text` */
export const createAgent = (form: FormData) => api<Agent>("/agents", { method: "POST", body: form });
/** Multipart, any subset of the create fields; parts not sent stay unchanged */
export const updateAgent = (id: string, form: FormData) =>
  api<Agent>(`/agents/${id}`, { method: "PATCH", body: form });
export const deleteAgent = (id: string) => api<void>(`/agents/${id}`, { method: "DELETE" });

/* --------------------------------- Voices --------------------------------- */

/** One stock Sarvam voice from the uploaded voice list (CSV/Excel) */
export interface CatalogVoice {
  voice_id: string;
  speaker: string;
  language_code: string;
  lang_tag?: string | null;
  style?: string | null;
  gender?: string | null;
}

export interface VoiceCatalogResponse {
  total: number;
  voices: CatalogVoice[];
}

export interface PlivoVoice {
  voice_id: string;
  name: string;
  gender: string | null;
  languages: string[];
}

/** List Plivo voices available for a language such as `en-IN`. */
export const listPlivoVoices = async (language?: string): Promise<PlivoVoice[]> => {
  const query = new URLSearchParams();
  if (language) query.set("language", language);
  const queryString = query.toString();
  const result = await api<unknown>(`/voices/plivo${queryString ? `?${queryString}` : ""}`);
  const root = typeof result === "object" && result !== null ? result as Record<string, unknown> : {};
  const data = root.data ?? result;
  const payload = typeof data === "object" && data !== null ? data as Record<string, unknown> : {};
  const rows = Array.isArray(data) ? data : payload.voices ?? payload.items ?? [];

  return (Array.isArray(rows) ? rows : []).flatMap((item): PlivoVoice[] => {
    if (typeof item !== "object" || item === null) return [];
    const row = item as Record<string, unknown>;
    const voiceId = typeof row.voice_id === "string" ? row.voice_id : "";
    if (!voiceId) return [];
    const rawLanguages = Array.isArray(row.languages) ? row.languages : [];
    return [{
      voice_id: voiceId,
      name: typeof row.name === "string" && row.name ? row.name : voiceId,
      gender: typeof row.gender === "string" ? row.gender : null,
      languages: rawLanguages.filter((value): value is string => typeof value === "string"),
    }];
  });
};

/** Generate a WAV preview with a Plivo stock voice. */
export const speakPlivoVoice = (body: {
  voice_id: string;
  text: string;
  language?: string;
  pace?: number;
  plivo_tts_sample_rate?: number;
}): Promise<{ audio: Blob; sampleRate: number }> =>
  api<Response>("/voices/plivo/speak", { method: "POST", body, responseType: "response" }).then(async (response) => {
    const audio = await response.blob();
    const responseRate = Number(response.headers.get("X-Audio-Sample-Rate"));
    if (Number.isInteger(responseRate) && responseRate > 0) {
      return { audio, sampleRate: responseRate };
    }

    const header = await audio.slice(0, 64).arrayBuffer();
    const bytes = new DataView(header);
    if (bytes.getUint32(0, true) !== 0x46464952 || bytes.getUint32(8, true) !== 0x45564157) {
      throw new Error("The Plivo preview did not return a valid WAV file.");
    }
    let offset = 12;
    while (offset + 8 <= bytes.byteLength) {
      const chunkId = bytes.getUint32(offset, true);
      const chunkSize = bytes.getUint32(offset + 4, true);
      if (chunkId === 0x20746d66 && chunkSize >= 16 && offset + 16 <= bytes.byteLength) {
        return { audio, sampleRate: bytes.getUint32(offset + 12, true) };
      }
      offset += 8 + chunkSize + (chunkSize % 2);
    }
    throw new Error("The Plivo preview WAV is missing its sample rate.");
  });

export interface VoiceSample {
  id: string;
  text: string;
  speaker: string;
  target_language_code: string;
  model: string;
  pace: number;
  speech_sample_rate: number;
  output_audio_codec: string;
  size_bytes: number;
  created_at: string;
  audio_url: string;
}

export interface VoiceSamplesResponse {
  total: number;
  samples: VoiceSample[];
}

export const listVoiceCatalog = () => api<VoiceCatalogResponse>("/voices/catalog");
/** Multipart `file` (.csv/.xlsx); replaces the whole list */
export const uploadVoiceCatalog = (form: FormData) => api<unknown>("/voices/catalog", { method: "POST", body: form });
/** Delete every stock voice from the catalog. */
export const deleteVoiceCatalog = () => api<void>("/voices/catalog", { method: "DELETE" });
/** Delete one stock voice from the catalog. */
export const deleteVoiceCatalogEntry = (voiceId: string) =>
  api<void>(`/voices/catalog/${encodeURIComponent(voiceId)}`, { method: "DELETE" });

export interface SpeakInput {
  text: string;
  /** Stock voice id */
  speaker: string;
  target_language_code: string;
  model?: string;
  pace?: number;
  speech_sample_rate?: number;
  output_audio_codec?: "mp3" | "wav";
}
/** Speak `text` with a stock voice; the stored sample's audio is at /voices/speak/{id}/audio */
export const speakSample = (body: SpeakInput) => api<{ id: string }>("/voices/speak", { method: "POST", body });
/** List saved speech previews, newest first. */
export const listSpeakSamples = (params: { speaker?: string; limit?: number; offset?: number; page?: number } = {}) => {
  const query = new URLSearchParams();
  if (params.speaker) query.set("speaker", params.speaker);
  if (params.limit !== undefined) query.set("limit", String(params.limit));
  if (params.offset !== undefined) query.set("offset", String(params.offset));
  if (params.page !== undefined) query.set("page", String(params.page));
  const queryString = query.toString();
  const suffix = queryString ? `?${queryString}` : "";
  return api<VoiceSamplesResponse>(`/voices/speak${suffix}`);
};
/** Get metadata for one saved speech preview. */
export const getSpeakSample = (sampleId: string) =>
  api<VoiceSample>(`/voices/speak/${encodeURIComponent(sampleId)}`);
/** Delete one saved speech preview. */
export const deleteSpeakSample = (sampleId: string) =>
  api<void>(`/voices/speak/${encodeURIComponent(sampleId)}`, { method: "DELETE" });
export const getSpeakAudio = (id: string) =>
  api<Blob>(`/voices/speak/${encodeURIComponent(id)}/audio`, { responseType: "blob" });

/* -------------------------- Background audio ----------------------------- */

export interface BackgroundAudioSettings {
  enabled: boolean;
  volume: number;
  source: string;
  active_id: string | null;
  active_name: string | null;
  updated_at: string | null;
  preview_url: string | null;
}

export const getBackgroundAudioSettings = (agentId?: string) => {
  const query = agentId ? `?agent_id=${encodeURIComponent(agentId)}` : "";
  return api<BackgroundAudioSettings>(`/background-audio/settings${query}`, { notifyError: false });
};

export const updateBackgroundAudioSettings = (body: {
  enabled: boolean;
  volume: number;
  agent_id?: string;
}) => api<BackgroundAudioSettings>("/background-audio/settings", { method: "PUT", body, notifyError: false });

export const postBackgroundAudioSettings = (body: {
  enabled: boolean;
  volume: number;
  agent_id?: string;
}) => api<BackgroundAudioSettings>("/background-audio/settings", { method: "POST", body, notifyError: false });

export interface BackgroundAudio {
  id: string;
  name: string;
  volume: number;
  active: boolean;
  duration_seconds: number;
  size_bytes: number;
  source_filename: string;
  created_at: string;
  updated_at: string;
  audio_url: string;
}

const backgroundAudioList = (value: unknown): BackgroundAudio[] => {
  if (Array.isArray(value)) return value as BackgroundAudio[];
  if (!value || typeof value !== "object") return [];

  const record = value as Record<string, unknown>;
  for (const key of ["items", "audios", "background_audio", "background_audios", "backgroundAudio", "tracks", "audio_files", "clips", "results", "data", "records"]) {
    if (key in record) {
      const list = backgroundAudioList(record[key]);
      if (list.length || Array.isArray(record[key])) return list;
    }
  }
  for (const child of Object.values(record)) {
    const list = backgroundAudioList(child);
    if (list.length) return list;
  }
  return [];
};

export const listBackgroundAudios = async (): Promise<BackgroundAudio[]> =>
  backgroundAudioList(await api<unknown>("/background-audio", { notifyError: false }));

export const createBackgroundAudio = (body: FormData) =>
  api<BackgroundAudio>("/background-audio", { method: "POST", body, notifyError: false });

export const getBackgroundAudioPreview = (params: {
  agentId?: string;
  volume?: number;
  audioId?: string;
  text?: string;
  speaker?: string;
  language?: string;
} = {}) => {
  const query = new URLSearchParams();
  if (params.agentId) query.set("agent_id", params.agentId);
  if (params.volume !== undefined) query.set("volume", String(params.volume));
  if (params.audioId) query.set("audio_id", params.audioId);
  if (params.text) query.set("text", params.text);
  if (params.speaker) query.set("speaker", params.speaker);
  if (params.language) query.set("language", params.language);
  const queryString = query.toString();
  const suffix = queryString ? `?${queryString}` : "";
  return api<Blob>(`/background-audio/preview${suffix}`, { responseType: "blob", notifyError: false });
};

export const getBackgroundAudio = (id: string) =>
  api<BackgroundAudio>(`/background-audio/${encodeURIComponent(id)}`, { notifyError: false });

export const updateBackgroundAudio = (id: string, body: FormData) =>
  api<BackgroundAudio>(`/background-audio/${encodeURIComponent(id)}`, { method: "PATCH", body, notifyError: false });

export const deleteBackgroundAudio = (id: string) =>
  api<void>(`/background-audio/${encodeURIComponent(id)}`, { method: "DELETE", notifyError: false });

export const getBackgroundAudioFile = (id: string) =>
  api<Blob>(`/background-audio/${encodeURIComponent(id)}/audio`, { responseType: "blob", notifyError: false });

export interface TestCallInput {
  /** Digits, optionally starting with "+" */
  phone: string;
  /** Customer name the agent may use */
  name?: string;
  /** Plivo number to call from; omitted = picked automatically */
  from_number?: string;
  /** Transfer agent to ring; omitted = every active one */
  representative_id?: string;
}

export interface TestCallResult {
  status: "calling";
  to: string;
  from: string;
  agent_id: string;
  representative_id: string | null;
  request_uuid: string | null;
}

/** Choices for the test call's "call from" and "transfer to" dropdowns */
export interface TestCallNumber {
  phone_e164: string;
  alias: string | null;
}
export interface TestCallRepresentative {
  id: string;
  name: string;
  phone_e164: string;
}
export const listTestCallNumbers = () => api<TestCallNumber[]>("/agents/test-call/plivo-numbers");
export const listTestCallRepresentatives = () => api<TestCallRepresentative[]>("/agents/test-call/representatives");

/** Ring `phone` right now with this agent */
export const testCallAgent = (id: string, body: TestCallInput) =>
  api<TestCallResult>(`/agents/${id}/test-call`, { method: "POST", body });

/** Test-call records, transcripts, recordings, and timestamps for one agent. */
export const getAgentTestCalls = (id: string) =>
  api<unknown>(`/agents/${encodeURIComponent(id)}/test-calls`);

/* ----------------------------- Representatives ---------------------------- */

export interface Representative {
  id: string;
  name: string;
  phone_e164: string;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export type RepresentativeInput = Pick<Representative, "name" | "phone_e164" | "active">;

export const listRepresentatives = () => api<Representative[]>("/representatives");
export const getRepresentative = (id: string) => api<Representative>(`/representatives/${id}`);
export const createRepresentative = (body: RepresentativeInput) =>
  api<Representative>("/representatives", { method: "POST", body });
export const updateRepresentative = (id: string, body: Partial<RepresentativeInput>) =>
  api<Representative>(`/representatives/${id}`, { method: "PATCH", body });
export const deleteRepresentative = (id: string) =>
  api<void>(`/representatives/${id}`, { method: "DELETE" });


/* ----------------------------- Classifications ---------------------------- */

export interface Classification {
  id: string;
  agent_id: string;
  name: string;
  description: string;
  /** Calls currently in this classification */
  calls: number;
  created_at: string;
  updated_at: string;
}

export interface ClassificationSummary {
  agent_id: string;
  campaign_id: string | null;
  total_calls: number;
  unclassified_calls: number;
  classifications: Classification[];
}

export type ClassificationInput = { name: string; description: string };

export interface ClassificationCall {
  call_uuid: string | null;
  attempt_id: string | null;
  campaign_id: string | null;
  classification_id: string | null;
  classification: string | null;
  reason: string | null;
  phone: string | null;
  name: string | null;
  duration_seconds: number | null;
  ended_at: string | null;
  status: string | null;
  hangup_cause: string | null;
  transfer_status: string | null;
  audio: string | null;
  transcript: unknown;
  classified_at: string | null;
}

export interface ClassificationCallsResponse {
  total: number;
  page: number;
  page_size: number;
  campaign_id: string | null;
  calls: ClassificationCall[];
}

export interface ClassificationCallsParams {
  campaign_id?: string;
  page?: number;
  page_size?: number;
}

export const getClassifications = (agentId: string, campaignId?: string) =>
  api<ClassificationSummary>(
    `/agents/${agentId}/classifications${campaignId ? `?campaign_id=${encodeURIComponent(campaignId)}` : ""}`,
  );

export const getClassification = (agentId: string, classificationId: string) =>
  api<Classification>(`/agents/${agentId}/classifications/${classificationId}`);

export const getClassificationCalls = (
  agentId: string,
  classificationId: string,
  params?: ClassificationCallsParams,
) => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.page_size) query.set("page_size", String(params.page_size));
  if (params?.campaign_id) query.set("campaign_id", params.campaign_id);
  const qs = query.toString();
  return api<ClassificationCallsResponse>(
    `/agents/${agentId}/classifications/${classificationId}/calls${qs ? `?${qs}` : ""}`,
  );
};

export const getUnclassifiedCalls = (
  agentId: string,
  params?: ClassificationCallsParams,
) => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.page_size) query.set("page_size", String(params.page_size));
  if (params?.campaign_id) query.set("campaign_id", params.campaign_id);
  const qs = query.toString();
  return api<ClassificationCallsResponse>(
    `/agents/${agentId}/classifications/unclassified/calls${qs ? `?${qs}` : ""}`,
  );
};

export const createClassification = (agentId: string, body: ClassificationInput) =>
  api<Classification>(`/agents/${agentId}/classifications`, { method: "POST", body });

export const updateClassification = (agentId: string, id: string, body: Partial<ClassificationInput>) =>
  api<Classification>(`/agents/${agentId}/classifications/${id}`, { method: "PATCH", body });

export const deleteClassification = (agentId: string, id: string) =>
  api<void>(`/agents/${agentId}/classifications/${id}`, { method: "DELETE" });

export const getCampaignClassifications = (campaignId: string) =>
  api<ClassificationSummary>(`/campaigns/${campaignId}/classifications`);

export const getCampaignClassificationCalls = (
  campaignId: string,
  classificationId: string,
  params?: { page?: number; page_size?: number; search?: string; status?: string },
) => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.page_size) query.set("page_size", String(params.page_size));
  if (params?.search?.trim()) query.set("search", params.search.trim());
  if (params?.status) query.set("status", params.status);
  const qs = query.toString();
  return api<ClassificationCallsResponse>(
    `/campaigns/${campaignId}/classifications/${classificationId}/calls${qs ? `?${qs}` : ""}`,
  );
};

/** Download campaign leads with their classification and call details as an XLSX. */
export const exportCampaignClassificationSheet = (
  campaignId: string,
  params?: { category_id?: string; category?: string; search?: string; status?: string },
) => {
  const query = new URLSearchParams();
  if (params?.category_id) query.set("category_id", params.category_id);
  if (params?.category) query.set("category", params.category);
  if (params?.search?.trim()) query.set("search", params.search.trim());
  if (params?.status) query.set("status", params.status);
  const qs = query.toString();
  return api<Blob>(
    `/campaigns/${campaignId}/classifications/export${qs ? `?${qs}` : ""}`,
    { responseType: "blob" },
  );
};

export const getCampaignUnclassifiedCalls = (
  campaignId: string,
  params?: { page?: number; page_size?: number; status?: string },
) => {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.page_size) query.set("page_size", String(params.page_size));
  if (params?.status) query.set("status", params.status);
  const qs = query.toString();
  return api<ClassificationCallsResponse>(
    `/campaigns/${campaignId}/classifications/unclassified/calls${qs ? `?${qs}` : ""}`,
  );
};

// ----------------------------------------whatsapp messages-------------------------------------

export const listWhatsAppMessages = () =>
  api<WhatsAppMessage[]>("/whatsapp-messages");
export const listWhatsAppDeliveries = (params: { limit?: number; messageId?: string } = {}) => {
  const query = new URLSearchParams();
  if (params.limit !== undefined) query.set("limit", String(params.limit));
  const queryString = query.toString();
  const suffix = queryString ? `?${queryString}` : "";
  const path = params.messageId
    ? `/whatsapp-messages/${encodeURIComponent(params.messageId)}/deliveries${suffix}`
    : `/whatsapp-messages/deliveries${suffix}`;
  return api<WhatsAppDelivery[]>(path);
};
export const getWhatsAppDelivery = (id: string) =>
  api<WhatsAppDelivery>(`/whatsapp-messages/deliveries/${encodeURIComponent(id)}`);

export const listClassifications = (agentId: string, campaignId?: string) =>
  api(`/agents/${encodeURIComponent(agentId)}/classifications${campaignId ? `?campaign_id=${encodeURIComponent(campaignId)}` : ""}`);

export const getWhatsAppMessage = (id: string) =>
  api<WhatsAppMessage>(`/whatsapp-messages/${encodeURIComponent(id)}`);
export const createWhatsAppMessage = (body: WhatsAppMessageInput) =>
  api<WhatsAppMessage>("/whatsapp-messages", { method: "POST", body });
export const updateWhatsAppMessage = (id: string, body: Partial<WhatsAppMessageInput>) =>
  api<WhatsAppMessage>(`/whatsapp-messages/${encodeURIComponent(id)}`, { method: "PATCH", body });
export const deleteWhatsAppMessage = (id: string) =>
  api<void>(`/whatsapp-messages/${encodeURIComponent(id)}`, { method: "DELETE" });
