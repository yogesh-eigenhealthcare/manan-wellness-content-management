import type { BreakdownRow } from "@/types/analytics";
import type { AiReferrals } from "@/types/seo";
import { reportRows, type Ga4Report } from "../analytics/ga4";
import { googleJson } from "../analytics/google";

/** GA4 session sources that are AI assistants (matched case-insensitively). */
const AI_SOURCE_REGEX =
  "chatgpt|openai|perplexity|gemini|bard\\.google|copilot|claude|anthropic|deepseek|meta\\.ai|grok|poe\\.com|you\\.com|phind|mistral";

const ENGINES: [RegExp, string][] = [
  [/chatgpt|openai/i, "ChatGPT"],
  [/perplexity/i, "Perplexity"],
  [/gemini|bard/i, "Gemini"],
  [/copilot/i, "Copilot"],
  [/claude|anthropic/i, "Claude"],
  [/deepseek/i, "DeepSeek"],
  [/meta\.ai/i, "Meta AI"],
  [/grok/i, "Grok"],
];

export function aiEngine(source: string): string {
  return ENGINES.find(([re]) => re.test(source))?.[1] ?? source;
}

const sourceFilter = {
  filter: {
    fieldName: "sessionSource",
    stringFilter: { matchType: "PARTIAL_REGEXP", value: AI_SOURCE_REGEX, caseSensitive: false },
  },
};

/** Groups a [sessionSource, dateRange?] report into per-engine rows for one named range. */
export function engineRows(report: Ga4Report | undefined, rangeName: string | null): BreakdownRow[] {
  const byEngine = new Map<string, BreakdownRow>();
  for (const row of reportRows(report)) {
    if (rangeName && row.dims[1] !== rangeName) continue;
    const key = aiEngine(row.dims[0] ?? "");
    const prev = byEngine.get(key) ?? { key, value: 0, users: 0 };
    prev.value += row.metrics.sessions ?? 0;
    prev.users = (prev.users ?? 0) + (row.metrics.totalUsers ?? 0);
    byEngine.set(key, prev);
  }
  return Array.from(byEngine.values())
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value);
}

function sumRows(rows: BreakdownRow[]) {
  return {
    sessions: rows.reduce((s, r) => s + r.value, 0),
    users: rows.reduce((s, r) => s + (r.users ?? 0), 0),
  };
}

type Window = { startDate: string; endDate: string };

/** Visits that arrived from AI assistants (ChatGPT, Perplexity, Gemini, …) per GA4. */
export async function fetchAiReferrals(propertyId: string, window: Window, previous: Window): Promise<AiReferrals> {
  const body = await googleJson<{ reports?: Ga4Report[] }>(
    "Google Analytics",
    `https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}:batchRunReports`,
    {
      method: "POST",
      body: JSON.stringify({
        requests: [
          {
            dateRanges: [
              { ...window, name: "current" },
              { ...previous, name: "previous" },
            ],
            dimensions: [{ name: "sessionSource" }],
            metrics: [{ name: "sessions" }, { name: "totalUsers" }],
            dimensionFilter: sourceFilter,
            limit: 200,
          },
          {
            dateRanges: [window],
            dimensions: [{ name: "landingPage" }],
            metrics: [{ name: "sessions" }, { name: "totalUsers" }],
            dimensionFilter: sourceFilter,
            orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
            limit: 10,
          },
        ],
      }),
    }
  );
  const [bySource, landing] = body.reports ?? [];
  const current = engineRows(bySource, "current");
  const prev = engineRows(bySource, "previous");
  const landingPages = reportRows(landing)
    .map((r) => ({ key: r.dims[0] || "(not set)", value: r.metrics.sessions ?? 0, users: r.metrics.totalUsers ?? null }))
    .filter((r) => r.value > 0);
  return {
    totals: { current: sumRows(current), previous: sumRows(prev) },
    engines: current,
    landingPages,
  };
}
