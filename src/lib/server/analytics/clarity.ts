import type { ClaritySnapshot } from "@/types/analytics";
import { requestJson, toNumber } from "../social/http";

const URL = "https://www.clarity.ms/export-data/api/v1/project-live-insights?numOfDays=1";

interface ClarityMetric {
  metricName?: string;
  information?: Record<string, unknown>[];
}

function first(metrics: ClarityMetric[], name: string): Record<string, unknown> | null {
  const wanted = name.toLowerCase();
  const metric = metrics.find((m) => (m.metricName ?? "").replace(/\s+/g, "").toLowerCase() === wanted);
  return metric?.information?.[0] ?? null;
}

function num(info: Record<string, unknown> | null, ...keys: string[]): number | null {
  if (!info) return null;
  for (const key of keys) {
    const v = toNumber(info[key]);
    if (v !== null) return v;
  }
  return null;
}

function round(v: number | null, digits = 1): number | null {
  if (v === null) return null;
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

/** Parses Clarity's project-live-insights response (one entry per metric, no extra dimensions). */
export function parseClarity(body: unknown): ClaritySnapshot {
  const metrics = Array.isArray(body) ? (body as ClarityMetric[]) : [];
  const traffic = first(metrics, "Traffic");
  const engagement = first(metrics, "EngagementTime");
  const sessions = num(traffic, "totalSessionCount");
  const activeTotal = num(engagement, "activeTime");
  const pct = (name: string) => round(num(first(metrics, name), "sessionsWithMetricPercentage"));
  return {
    sessions,
    botSessions: num(traffic, "totalBotSessionCount"),
    distinctUsers: num(traffic, "distinctUserCount"),
    pagesPerSession: round(num(traffic, "pagesPerSessionPercentage", "pagesPerSession"), 2),
    scrollDepth: round(num(first(metrics, "ScrollDepth"), "averageScrollDepth")),
    // Clarity reports total active seconds across all sessions; show the per-session average.
    activeTimeSec: activeTotal !== null && sessions ? round(activeTotal / sessions, 0) : null,
    rageClickPct: pct("RageClickCount"),
    deadClickPct: pct("DeadClickCount"),
    quickbackPct: pct("QuickbackClick"),
    excessiveScrollPct: pct("ExcessiveScroll"),
    scriptErrorPct: pct("ScriptErrorCount"),
    errorClickPct: pct("ErrorClickCount"),
  };
}

/** Last 24 hours of behaviour metrics. Clarity allows only ~10 calls per project per day. */
export async function fetchClarity(token: string): Promise<ClaritySnapshot> {
  const body = await requestJson<unknown>("Clarity", URL, {
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  });
  return parseClarity(body);
}
