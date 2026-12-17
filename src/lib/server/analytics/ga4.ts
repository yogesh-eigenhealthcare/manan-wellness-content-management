import type {
  AnalyticsBreakdown,
  AnalyticsRangeDays,
  AnalyticsSource,
  BreakdownRow,
  Ga4DailyMetrics,
  Ga4PlatformMetrics,
} from "@/types/analytics";
import { toNumber } from "../social/http";
import { googleJson } from "./google";

const BASE = "https://analyticsdata.googleapis.com/v1beta";

export interface Ga4Report {
  dimensionHeaders?: { name: string }[];
  metricHeaders?: { name: string }[];
  rows?: {
    dimensionValues?: { value?: string }[];
    metricValues?: { value?: string }[];
  }[];
}

export interface Ga4Row {
  dims: string[];
  metrics: Record<string, number | null>;
}

/** Flattens a GA4 report into dimension values + metrics by name. */
export function reportRows(report: Ga4Report | undefined): Ga4Row[] {
  if (!report) return [];
  const metricNames = (report.metricHeaders ?? []).map((m) => m.name);
  return (report.rows ?? []).map((row) => {
    const metrics: Record<string, number | null> = {};
    metricNames.forEach((name, i) => {
      metrics[name] = toNumber(row.metricValues?.[i]?.value);
    });
    return { dims: (row.dimensionValues ?? []).map((d) => d.value ?? ""), metrics };
  });
}

/** GA4 "date" dimension (YYYYMMDD) to YYYY-MM-DD. */
export function ga4Date(value: string): string | null {
  const m = value.match(/^(\d{4})(\d{2})(\d{2})$/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

const DAILY_METRICS = [
  "activeUsers",
  "newUsers",
  "sessions",
  "screenPageViews",
  "engagedSessions",
  "userEngagementDuration",
  "keyEvents",
];

const PLATFORM_METRICS = ["activeUsers", "sessions", "screenPageViews"];

export interface Ga4DailyRow extends Ga4DailyMetrics {
  date: string;
  platforms?: Record<string, Ga4PlatformMetrics>;
}

/** Combines the per-day totals report with the optional per-platform report. */
export function buildDailyRows(totals: Ga4Report | undefined, byPlatform?: Ga4Report): Ga4DailyRow[] {
  const out = new Map<string, Ga4DailyRow>();
  for (const row of reportRows(totals)) {
    const date = ga4Date(row.dims[0] ?? "");
    if (!date) continue;
    const m = row.metrics;
    out.set(date, {
      date,
      activeUsers: m.activeUsers ?? null,
      newUsers: m.newUsers ?? null,
      sessions: m.sessions ?? null,
      pageViews: m.screenPageViews ?? null,
      engagedSessions: m.engagedSessions ?? null,
      engagementSeconds: m.userEngagementDuration ?? null,
      keyEvents: m.keyEvents ?? null,
    });
  }
  if (byPlatform) {
    for (const row of reportRows(byPlatform)) {
      const date = ga4Date(row.dims[0] ?? "");
      const platform = (row.dims[1] ?? "").toLowerCase().replace(/[^a-z0-9_-]/g, "_") || "unknown";
      const target = date ? out.get(date) : undefined;
      if (!target) continue;
      target.platforms = {
        ...(target.platforms ?? {}),
        [platform]: {
          activeUsers: row.metrics.activeUsers ?? null,
          sessions: row.metrics.sessions ?? null,
          pageViews: row.metrics.screenPageViews ?? null,
        },
      };
    }
  }
  return Array.from(out.values()).sort((a, b) => a.date.localeCompare(b.date));
}

async function batchRun(propertyId: string, requests: unknown[]): Promise<Ga4Report[]> {
  const body = await googleJson<{ reports?: Ga4Report[] }>(
    "Google Analytics",
    `${BASE}/properties/${propertyId}:batchRunReports`,
    { method: "POST", body: JSON.stringify({ requests }) }
  );
  return body.reports ?? [];
}

/** Daily totals (and per-platform split for the app) for an inclusive date window. */
export async function fetchGa4Daily(
  propertyId: string,
  window: { startDate: string; endDate: string },
  withPlatforms: boolean
): Promise<Ga4DailyRow[]> {
  const dateRanges = [window];
  const requests: unknown[] = [
    {
      dateRanges,
      dimensions: [{ name: "date" }],
      metrics: DAILY_METRICS.map((name) => ({ name })),
      limit: 1000,
    },
  ];
  if (withPlatforms) {
    requests.push({
      dateRanges,
      dimensions: [{ name: "date" }, { name: "platform" }],
      metrics: PLATFORM_METRICS.map((name) => ({ name })),
      limit: 5000,
    });
  }
  const [totals, platforms] = await batchRun(propertyId, requests);
  return buildDailyRows(totals, withPlatforms ? platforms : undefined);
}

function topList(
  dimension: string,
  valueMetric: string,
  usersMetric: string,
  dateRanges: unknown[],
  limit: number
) {
  return {
    dateRanges,
    dimensions: [{ name: dimension }],
    metrics: [{ name: valueMetric }, { name: usersMetric }],
    orderBys: [{ metric: { metricName: valueMetric }, desc: true }],
    limit,
  };
}

export function toBreakdownRows(report: Ga4Report | undefined, valueMetric: string, usersMetric: string): BreakdownRow[] {
  return reportRows(report)
    .map((r) => ({
      key: r.dims[0] || "(not set)",
      value: r.metrics[valueMetric] ?? 0,
      users: r.metrics[usersMetric] ?? null,
    }))
    .filter((r) => r.value > 0);
}

function toMetrics(m: Record<string, number | null> | undefined): Ga4DailyMetrics {
  return {
    activeUsers: m?.activeUsers ?? null,
    newUsers: m?.newUsers ?? null,
    sessions: m?.sessions ?? null,
    pageViews: m?.screenPageViews ?? null,
    engagedSessions: m?.engagedSessions ?? null,
    engagementSeconds: m?.userEngagementDuration ?? null,
    keyEvents: m?.keyEvents ?? null,
  };
}

/** Totals report run with two named date ranges ("current", "previous"). */
export function parseTotals(report: Ga4Report | undefined): AnalyticsBreakdown["totals"] {
  const rows = reportRows(report);
  if (rows.length === 0) return null;
  const find = (name: string) => rows.find((r) => r.dims[0] === name)?.metrics;
  return { current: toMetrics(find("current")), previous: toMetrics(find("previous")) };
}

async function fetchTotals(
  propertyId: string,
  window: { startDate: string; endDate: string },
  previous: { startDate: string; endDate: string }
): Promise<AnalyticsBreakdown["totals"]> {
  const report = await googleJson<Ga4Report>("Google Analytics", `${BASE}/properties/${propertyId}:runReport`, {
    method: "POST",
    body: JSON.stringify({
      dateRanges: [
        { ...window, name: "current" },
        { ...previous, name: "previous" },
      ],
      metrics: DAILY_METRICS.map((name) => ({ name })),
    }),
  });
  return parseTotals(report);
}

/** Top pages, channels, countries, devices and events for the N days ending yesterday. */
export async function fetchGa4Breakdowns(
  source: AnalyticsSource,
  propertyId: string,
  rangeDays: AnalyticsRangeDays,
  window: { startDate: string; endDate: string },
  previous: { startDate: string; endDate: string }
): Promise<AnalyticsBreakdown> {
  const dateRanges = [window];
  const [[pages, channels, countries, devices, events], totals] = await Promise.all([
    batchRun(propertyId, [
      topList("unifiedPagePathScreen", "screenPageViews", "activeUsers", dateRanges, 10),
      topList("sessionDefaultChannelGroup", "sessions", "activeUsers", dateRanges, 10),
      topList("country", "sessions", "activeUsers", dateRanges, 10),
      topList("deviceCategory", "sessions", "activeUsers", dateRanges, 5),
      topList("eventName", "eventCount", "totalUsers", dateRanges, 12),
    ]),
    fetchTotals(propertyId, window, previous),
  ]);
  return {
    source,
    rangeDays,
    startDate: window.startDate,
    endDate: window.endDate,
    topPages: toBreakdownRows(pages, "screenPageViews", "activeUsers"),
    channels: toBreakdownRows(channels, "sessions", "activeUsers"),
    countries: toBreakdownRows(countries, "sessions", "activeUsers"),
    devices: toBreakdownRows(devices, "sessions", "activeUsers"),
    events: toBreakdownRows(events, "eventCount", "totalUsers"),
    totals,
  };
}
