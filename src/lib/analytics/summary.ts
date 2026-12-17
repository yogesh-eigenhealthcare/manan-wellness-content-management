import { dateRange, kpi, shiftDate, sumNullable, type KpiValue } from "@/lib/social/insights";
import type {
  AnalyticsBreakdown,
  AnalyticsDaily,
  AnalyticsSource,
  ClaritySnapshot,
  Ga4DailyMetrics,
} from "@/types/analytics";

export interface TrendPoint {
  date: string;
  values: Record<string, number | null>;
}

function inRange(date: string, start: string, end: string) {
  return date >= start && date <= end;
}

function ratio(num: number | null, den: number | null, scale = 1, digits = 1): number | null {
  if (num === null || den === null || den <= 0) return null;
  const f = 10 ** digits;
  return Math.round((num / den) * scale * f) / f;
}

function average(values: (number | null | undefined)[]): number | null {
  const nums = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (nums.length === 0) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function sumMetrics(rows: AnalyticsDaily[]): Ga4DailyMetrics {
  return {
    activeUsers: sumNullable(rows.map((r) => r.activeUsers)),
    newUsers: sumNullable(rows.map((r) => r.newUsers)),
    sessions: sumNullable(rows.map((r) => r.sessions)),
    pageViews: sumNullable(rows.map((r) => r.pageViews)),
    engagedSessions: sumNullable(rows.map((r) => r.engagedSessions)),
    engagementSeconds: sumNullable(rows.map((r) => r.engagementSeconds)),
    keyEvents: sumNullable(rows.map((r) => r.keyEvents)),
  };
}

export interface WebSummary {
  rangeStart: string;
  rangeEnd: string;
  /** True when user counts come from GA4 range totals (exact), not a sum of daily users. */
  exactUsers: boolean;
  users: KpiValue;
  newUsers: KpiValue;
  sessions: KpiValue;
  pageViews: KpiValue;
  /** Engaged sessions ÷ sessions, percent. */
  engagementRate: KpiValue;
  /** Engagement time per active user, seconds. */
  avgEngagementSec: KpiValue;
  keyEvents: KpiValue;
  series: TrendPoint[];
  /** App only: GA4 platforms seen in range, most users first. */
  platforms: { key: string; users: number; sessions: number }[];
  /** Range averages of the daily Clarity snapshots. */
  clarity: (Partial<ClaritySnapshot> & { days: number }) | null;
  hasData: boolean;
}

export function summarizeWeb(input: {
  source: AnalyticsSource;
  daily: AnalyticsDaily[];
  breakdown: AnalyticsBreakdown | null;
  rangeDays: number;
  endDate: string;
}): WebSummary {
  const { source, rangeDays, endDate } = input;
  const rangeStart = shiftDate(endDate, -(rangeDays - 1));
  const prevEnd = shiftDate(rangeStart, -1);
  const prevStart = shiftDate(prevEnd, -(rangeDays - 1));
  const rows = input.daily.filter((d) => d.source === source);
  const curRows = rows.filter((d) => inRange(d.date, rangeStart, endDate));
  const prevRows = rows.filter((d) => inRange(d.date, prevStart, prevEnd));

  const totals = input.breakdown?.totals ?? null;
  const cur = totals?.current ?? sumMetrics(curRows);
  const prev = totals?.previous ?? sumMetrics(prevRows);

  const byDate = new Map(rows.map((r) => [r.date, r]));
  const platformTotals = new Map<string, { users: number; sessions: number }>();
  for (const r of curRows) {
    for (const [key, m] of Object.entries(r.platforms ?? {})) {
      const t = platformTotals.get(key) ?? { users: 0, sessions: 0 };
      t.users += m.activeUsers ?? 0;
      t.sessions += m.sessions ?? 0;
      platformTotals.set(key, t);
    }
  }
  const platforms = Array.from(platformTotals.entries())
    .map(([key, t]) => ({ key, ...t }))
    .sort((a, b) => b.users - a.users);

  const series: TrendPoint[] = dateRange(endDate, rangeDays).map((date) => {
    const r = byDate.get(date);
    const values: Record<string, number | null> = {
      users: r?.activeUsers ?? null,
      sessions: r?.sessions ?? null,
    };
    for (const p of platforms) values[`platform:${p.key}`] = r?.platforms?.[p.key]?.activeUsers ?? null;
    return { date, values };
  });

  const claritySnaps = curRows.map((r) => r.clarity).filter((c): c is ClaritySnapshot => Boolean(c));
  const clarity = claritySnaps.length
    ? {
        days: claritySnaps.length,
        sessions: sumNullable(claritySnaps.map((c) => c.sessions)),
        scrollDepth: average(claritySnaps.map((c) => c.scrollDepth)),
        activeTimeSec: average(claritySnaps.map((c) => c.activeTimeSec)),
        rageClickPct: average(claritySnaps.map((c) => c.rageClickPct)),
        deadClickPct: average(claritySnaps.map((c) => c.deadClickPct)),
        quickbackPct: average(claritySnaps.map((c) => c.quickbackPct)),
        scriptErrorPct: average(claritySnaps.map((c) => c.scriptErrorPct)),
      }
    : null;

  return {
    rangeStart,
    rangeEnd: endDate,
    exactUsers: Boolean(totals),
    users: kpi(cur.activeUsers, prev.activeUsers),
    newUsers: kpi(cur.newUsers, prev.newUsers),
    sessions: kpi(cur.sessions, prev.sessions),
    pageViews: kpi(cur.pageViews, prev.pageViews),
    engagementRate: kpi(ratio(cur.engagedSessions, cur.sessions, 100), ratio(prev.engagedSessions, prev.sessions, 100)),
    avgEngagementSec: kpi(
      ratio(cur.engagementSeconds, cur.activeUsers, 1, 0),
      ratio(prev.engagementSeconds, prev.activeUsers, 1, 0)
    ),
    keyEvents: kpi(cur.keyEvents, prev.keyEvents),
    series,
    platforms,
    clarity,
    hasData: curRows.length > 0 || prevRows.length > 0 || Boolean(totals),
  };
}

export interface PlaySummary {
  rangeStart: string;
  rangeEnd: string;
  installs: KpiValue;
  uninstalls: KpiValue;
  /** Installed audience on the latest reported day vs the day before the range. */
  installedAudience: KpiValue;
  storeVisitors: KpiValue;
  storeAcquisitions: KpiValue;
  /** Acquisitions ÷ visitors, percent. */
  storeConversion: KpiValue;
  rating: number | null;
  /** Average daily user-perceived crash / ANR rate, percent. */
  crashRatePct: KpiValue;
  anrRatePct: KpiValue;
  installSeries: TrendPoint[];
  audienceSeries: TrendPoint[];
  storeSeries: TrendPoint[];
  bySource: { key: string; visitors: number; acquisitions: number; conversionPct: number | null }[];
  /** Latest date with any Play data (reports arrive a few days late). */
  latestDate: string | null;
  hasData: boolean;
}

function installsOf(r: AnalyticsDaily): number | null {
  return r.userInstalls ?? r.deviceInstalls ?? null;
}

function uninstallsOf(r: AnalyticsDaily): number | null {
  return r.userUninstalls ?? r.deviceUninstalls ?? null;
}

function lastValue(rows: AnalyticsDaily[], pick: (r: AnalyticsDaily) => number | null | undefined): number | null {
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const v = pick(rows[i]);
    if (typeof v === "number") return v;
  }
  return null;
}

export function summarizePlay(input: { daily: AnalyticsDaily[]; rangeDays: number; endDate: string }): PlaySummary {
  const { rangeDays, endDate } = input;
  const rangeStart = shiftDate(endDate, -(rangeDays - 1));
  const prevEnd = shiftDate(rangeStart, -1);
  const prevStart = shiftDate(prevEnd, -(rangeDays - 1));
  const rows = input.daily
    .filter((d) => d.source === "playstore")
    .sort((a, b) => a.date.localeCompare(b.date));
  const cur = rows.filter((d) => inRange(d.date, rangeStart, endDate));
  const prev = rows.filter((d) => inRange(d.date, prevStart, prevEnd));

  const visitorsCur = sumNullable(cur.map((r) => r.storeVisitors));
  const visitorsPrev = sumNullable(prev.map((r) => r.storeVisitors));
  const acqCur = sumNullable(cur.map((r) => r.storeAcquisitions));
  const acqPrev = sumNullable(prev.map((r) => r.storeAcquisitions));
  const pct = (v: number | null) => (v === null ? null : Math.round(v * 100 * 100) / 100);

  const sources = new Map<string, { visitors: number; acquisitions: number }>();
  for (const r of cur) {
    for (const [key, v] of Object.entries(r.storeBySource ?? {})) {
      const t = sources.get(key) ?? { visitors: 0, acquisitions: 0 };
      t.visitors += v.visitors ?? 0;
      t.acquisitions += v.acquisitions ?? 0;
      sources.set(key, t);
    }
  }

  const byDate = new Map(rows.map((r) => [r.date, r]));
  const dates = dateRange(endDate, rangeDays);
  const point = (date: string, pick: Record<string, (r: AnalyticsDaily) => number | null | undefined>) => {
    const r = byDate.get(date);
    const values: Record<string, number | null> = {};
    for (const [k, f] of Object.entries(pick)) values[k] = r ? f(r) ?? null : null;
    return { date, values };
  };

  const latestDate = rows.length ? rows[rows.length - 1].date : null;

  return {
    rangeStart,
    rangeEnd: endDate,
    installs: kpi(sumNullable(cur.map(installsOf)), sumNullable(prev.map(installsOf))),
    uninstalls: kpi(sumNullable(cur.map(uninstallsOf)), sumNullable(prev.map(uninstallsOf))),
    installedAudience: kpi(
      lastValue(cur, (r) => r.activeDevices),
      lastValue(prev, (r) => r.activeDevices)
    ),
    storeVisitors: kpi(visitorsCur, visitorsPrev),
    storeAcquisitions: kpi(acqCur, acqPrev),
    storeConversion: kpi(ratio(acqCur, visitorsCur, 100), ratio(acqPrev, visitorsPrev, 100)),
    rating: lastValue(rows, (r) => r.totalRating),
    crashRatePct: kpi(pct(average(cur.map((r) => r.crashRate))), pct(average(prev.map((r) => r.crashRate)))),
    anrRatePct: kpi(pct(average(cur.map((r) => r.anrRate))), pct(average(prev.map((r) => r.anrRate)))),
    installSeries: dates.map((d) => point(d, { installs: installsOf, uninstalls: uninstallsOf })),
    audienceSeries: dates.map((d) => point(d, { activeDevices: (r) => r.activeDevices })),
    storeSeries: dates.map((d) =>
      point(d, { visitors: (r) => r.storeVisitors, acquisitions: (r) => r.storeAcquisitions })
    ),
    bySource: Array.from(sources.entries())
      .map(([key, t]) => ({ key, ...t, conversionPct: ratio(t.acquisitions, t.visitors, 100) }))
      .sort((a, b) => b.visitors - a.visitors),
    latestDate,
    hasData: rows.length > 0,
  };
}

export function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return "–";
  const s = Math.round(seconds);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return rest ? `${m}m ${rest}s` : `${m}m`;
}
