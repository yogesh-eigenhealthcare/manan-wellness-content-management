import type { PlayDailyMetrics, PlayReview } from "@/types/analytics";
import { toNumber } from "../social/http";
import { cellDate, cellNumber, csvRecords, decodeReport } from "./csv";
import { downloadGcsObject, googleJson } from "./google";

export type PlayDailyPatch = Partial<PlayDailyMetrics>;

function merge(target: Map<string, PlayDailyPatch>, date: string, patch: PlayDailyPatch) {
  target.set(date, { ...(target.get(date) ?? {}), ...patch });
}

/** stats/installs/installs_{pkg}_{YYYYMM}_overview.csv */
export function parseInstalls(text: string): Map<string, PlayDailyPatch> {
  const out = new Map<string, PlayDailyPatch>();
  for (const r of csvRecords(text)) {
    const date = cellDate(r.date);
    if (!date) continue;
    merge(out, date, {
      deviceInstalls: cellNumber(r.dailydeviceinstalls),
      deviceUninstalls: cellNumber(r.dailydeviceuninstalls),
      userInstalls: cellNumber(r.dailyuserinstalls),
      userUninstalls: cellNumber(r.dailyuseruninstalls),
      activeDevices: cellNumber(r.activedeviceinstalls),
    });
  }
  return out;
}

/** stats/ratings/ratings_{pkg}_{YYYYMM}_overview.csv */
export function parseRatings(text: string): Map<string, PlayDailyPatch> {
  const out = new Map<string, PlayDailyPatch>();
  for (const r of csvRecords(text)) {
    const date = cellDate(r.date);
    if (!date) continue;
    merge(out, date, {
      dailyRating: cellNumber(r.dailyaveragerating),
      totalRating: cellNumber(r.totalaveragerating),
    });
  }
  return out;
}

/**
 * stats/store_performance/store_performance_{pkg}_{YYYYMM}_traffic_source.csv
 * One row per date × traffic source; totals are the sum over sources.
 */
export function parseStorePerformance(text: string): Map<string, PlayDailyPatch> {
  const out = new Map<string, PlayDailyPatch>();
  for (const r of csvRecords(text)) {
    const date = cellDate(r.date);
    if (!date) continue;
    const visitors = cellNumber(r.storelistingvisitors);
    const acquisitions = cellNumber(r.storelistingacquisitions);
    const sourceName = (r.trafficsource || r.countryregion || r.country || "Other").slice(0, 80);
    const prev = out.get(date) ?? {};
    const bySource = { ...(prev.storeBySource ?? {}) };
    const existing = bySource[sourceName] ?? { visitors: null, acquisitions: null };
    bySource[sourceName] = {
      visitors: visitors === null ? existing.visitors : (existing.visitors ?? 0) + visitors,
      acquisitions: acquisitions === null ? existing.acquisitions : (existing.acquisitions ?? 0) + acquisitions,
    };
    out.set(date, {
      ...prev,
      storeVisitors: visitors === null ? prev.storeVisitors ?? null : (prev.storeVisitors ?? 0) + visitors,
      storeAcquisitions:
        acquisitions === null ? prev.storeAcquisitions ?? null : (prev.storeAcquisitions ?? 0) + acquisitions,
      // Only the traffic-source file splits by source; the country fallback does not.
      storeBySource: r.trafficsource ? bySource : prev.storeBySource ?? null,
    });
  }
  return out;
}

/** YYYYMM strings covering an inclusive date window. */
export function monthsBetween(startDate: string, endDate: string): string[] {
  const out: string[] = [];
  let y = Number(startDate.slice(0, 4));
  let m = Number(startDate.slice(5, 7));
  const endY = Number(endDate.slice(0, 4));
  const endM = Number(endDate.slice(5, 7));
  while (y < endY || (y === endY && m <= endM)) {
    out.push(`${y}${String(m).padStart(2, "0")}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

async function readReport(bucket: string, path: string): Promise<string | null> {
  const bytes = await downloadGcsObject(bucket, path);
  return bytes ? decodeReport(bytes) : null;
}

/** Installs, ratings and store listing stats from Play Console's bulk report bucket. */
export async function fetchPlayReports(
  bucket: string,
  pkg: string,
  window: { startDate: string; endDate: string }
): Promise<{ days: Map<string, PlayDailyPatch>; warnings: string[] }> {
  const days = new Map<string, PlayDailyPatch>();
  const warnings: string[] = [];
  const found = { installs: false, ratings: false, store: false };

  for (const month of monthsBetween(window.startDate, window.endDate)) {
    const sets: [keyof typeof found, string[], (t: string) => Map<string, PlayDailyPatch>][] = [
      ["installs", [`stats/installs/installs_${pkg}_${month}_overview.csv`], parseInstalls],
      ["ratings", [`stats/ratings/ratings_${pkg}_${month}_overview.csv`], parseRatings],
      [
        "store",
        [
          `stats/store_performance/store_performance_${pkg}_${month}_traffic_source.csv`,
          `stats/store_performance/store_performance_${pkg}_${month}_country.csv`,
        ],
        parseStorePerformance,
      ],
    ];
    for (const [kind, paths, parse] of sets) {
      for (const path of paths) {
        const text = await readReport(bucket, path);
        if (text === null) continue;
        found[kind] = true;
        for (const [date, patch] of parse(text)) {
          if (date >= window.startDate && date <= window.endDate) merge(days, date, patch);
        }
        break;
      }
    }
  }
  if (!found.installs) warnings.push("No installs report found in the Play reports bucket yet.");
  if (!found.ratings) warnings.push("No ratings report found in the Play reports bucket yet.");
  if (!found.store) warnings.push("No store listing report found in the Play reports bucket yet.");
  return { days, warnings };
}

// ---------------------------------------------------------------------------
// Android vitals (Play Developer Reporting API)
// ---------------------------------------------------------------------------

const REPORTING = "https://playdeveloperreporting.googleapis.com/v1beta1";
const VITALS_TZ = { id: "America/Los_Angeles" };

interface DateTimeParts {
  year?: number;
  month?: number;
  day?: number;
}

interface MetricSet {
  freshnessInfo?: {
    freshnesses?: { aggregationPeriod?: string; latestEndTime?: DateTimeParts }[];
  };
}

interface MetricRows {
  rows?: {
    startTime?: DateTimeParts;
    metrics?: { metric?: string; decimalValue?: { value?: string } }[];
  }[];
  nextPageToken?: string;
}

function partsToDate(p: DateTimeParts | undefined): string | null {
  if (!p?.year || !p.month || !p.day) return null;
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

function dateToParts(date: string) {
  return {
    year: Number(date.slice(0, 4)),
    month: Number(date.slice(5, 7)),
    day: Number(date.slice(8, 10)),
    timeZone: VITALS_TZ,
  };
}

export function parseVitalRows(body: MetricRows, metric: string): Map<string, number | null> {
  const out = new Map<string, number | null>();
  for (const row of body.rows ?? []) {
    const date = partsToDate(row.startTime);
    if (!date) continue;
    const m = row.metrics?.find((x) => x.metric === metric);
    out.set(date, toNumber(m?.decimalValue?.value));
  }
  return out;
}

async function queryVital(
  pkg: string,
  metricSet: "crashRateMetricSet" | "anrRateMetricSet",
  metric: "crashRate" | "anrRate",
  startDate: string
): Promise<Map<string, number | null>> {
  const base = `${REPORTING}/apps/${encodeURIComponent(pkg)}/${metricSet}`;
  const info = await googleJson<MetricSet>("Play vitals", base);
  const latest = info.freshnessInfo?.freshnesses?.find((f) => f.aggregationPeriod === "DAILY")?.latestEndTime;
  const endDate = partsToDate(latest);
  const out = new Map<string, number | null>();
  if (!endDate || endDate <= startDate) return out;

  let pageToken: string | undefined;
  do {
    const body = await googleJson<MetricRows>("Play vitals", `${base}:query`, {
      method: "POST",
      body: JSON.stringify({
        timelineSpec: {
          aggregationPeriod: "DAILY",
          startTime: dateToParts(startDate),
          endTime: dateToParts(endDate),
        },
        metrics: [metric],
        pageSize: 1000,
        ...(pageToken ? { pageToken } : {}),
      }),
    });
    for (const [d, v] of parseVitalRows(body, metric)) out.set(d, v);
    pageToken = body.nextPageToken || undefined;
  } while (pageToken);
  return out;
}

/** Daily user-perceived crash and ANR rates (fractions). */
export async function fetchVitals(pkg: string, startDate: string): Promise<Map<string, PlayDailyPatch>> {
  const [crash, anr] = await Promise.all([
    queryVital(pkg, "crashRateMetricSet", "crashRate", startDate),
    queryVital(pkg, "anrRateMetricSet", "anrRate", startDate),
  ]);
  const out = new Map<string, PlayDailyPatch>();
  for (const [d, v] of crash) merge(out, d, { crashRate: v });
  for (const [d, v] of anr) merge(out, d, { anrRate: v });
  return out;
}

// ---------------------------------------------------------------------------
// Reviews (Android Publisher API — only the last 7 days are returned)
// ---------------------------------------------------------------------------

interface ApiReview {
  reviewId?: string;
  authorName?: string;
  comments?: {
    userComment?: {
      text?: string;
      lastModified?: { seconds?: string };
      starRating?: number;
      reviewerLanguage?: string;
      device?: string;
      appVersionName?: string;
    };
    developerComment?: { text?: string; lastModified?: { seconds?: string } };
  }[];
}

function secondsToIso(s: string | undefined): string | null {
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? new Date(n * 1000).toISOString() : null;
}

export function parseReviews(body: { reviews?: ApiReview[] }): PlayReview[] {
  const out: PlayReview[] = [];
  for (const r of body.reviews ?? []) {
    const user = r.comments?.find((c) => c.userComment)?.userComment;
    const dev = r.comments?.find((c) => c.developerComment)?.developerComment;
    if (!r.reviewId || !user) continue;
    out.push({
      reviewId: r.reviewId,
      author: (r.authorName || "Play user").slice(0, 100),
      rating: typeof user.starRating === "number" ? user.starRating : null,
      text: (user.text ?? "").trim().slice(0, 4000),
      lastModified: secondsToIso(user.lastModified?.seconds) ?? new Date(0).toISOString(),
      appVersion: user.appVersionName ?? null,
      device: user.device ?? null,
      language: user.reviewerLanguage ?? null,
      replyText: dev?.text?.trim().slice(0, 4000) ?? null,
      replyAt: secondsToIso(dev?.lastModified?.seconds),
    });
  }
  return out;
}

export async function fetchReviews(pkg: string): Promise<PlayReview[]> {
  const body = await googleJson<{ reviews?: ApiReview[] }>(
    "Play reviews",
    `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(
      pkg
    )}/reviews?maxResults=100`
  );
  return parseReviews(body);
}
