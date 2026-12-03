import type { CostTrendPoint } from "@/components/CostSplit";

export const COSTS_PLACEHOLDER_TOTAL = 1000;

export const COSTS_PLACEHOLDER_PARTS = [
  { key: "stt", label: "Speech-to-text", value: 38, color: "var(--series-1)" },
  { key: "llm", label: "AI model", value: 26, color: "var(--series-2)" },
  { key: "tts", label: "Text-to-speech", value: 26, color: "var(--series-3)" },
  { key: "gst", label: "GST", value: 7, color: "var(--series-4, var(--accent))" },
  { key: "plivo", label: "Plivo billing", value: 3, color: "var(--series-5, var(--accent))" },
];

export const COSTS_PLACEHOLDER_TREND: CostTrendPoint[] = [
  { date: "Nov 25", cost: 12 },
  { date: "Nov 26", cost: 18 },
  { date: "Nov 27", cost: 15 },
  { date: "Nov 28", cost: 26 },
  { date: "Nov 29", cost: 22 },
  { date: "Nov 30", cost: 34 },
  { date: "Dec 1", cost: 42 },
];
