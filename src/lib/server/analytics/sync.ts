import { FieldValue, type DocumentReference } from "firebase-admin/firestore";
import { shiftDate } from "@/lib/social/insights";
import {
  ANALYTICS_RANGES,
  ANALYTICS_SOURCES,
  ANALYTICS_SOURCE_LABELS,
  type AnalyticsSource,
} from "@/types/analytics";
import { adminDb } from "../firebaseAdmin";
import { fetchClarity } from "./clarity";
import { playConfig, webSourceConfig } from "./config";
import { fetchGa4Breakdowns, fetchGa4Daily } from "./ga4";
import { fetchPlayReports, fetchReviews, fetchVitals, type PlayDailyPatch } from "./playStore";

/** History loaded on the first sync (covers the previous period of a 90-day view). */
const FIRST_SYNC_DAYS = 180;
/** GA4 revises the last ~48h; re-read a little more than that each day. */
const GA4_ROLLING_DAYS = 10;
/** Play reports arrive late and get revised; re-read about a month. */
const PLAY_ROLLING_DAYS = 40;
const VITALS_MAX_DAYS = 90;
/** Clarity allows ~10 export calls per project per day. */
const CLARITY_MIN_GAP_MS = 2 * 3600 * 1000;

export interface SourceSyncResult {
  source: AnalyticsSource;
  status: "ok" | "partial" | "error" | "skipped";
  message?: string;
  warnings?: string[];
}

interface Write {
  ref: DocumentReference;
  data: Record<string, unknown>;
  merge: boolean;
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function errorText(err: unknown): string {
  return (err instanceof Error ? err.message : String(err)).slice(0, 300);
}

function timestampMs(value: unknown): number | null {
  if (value && typeof value === "object" && "toMillis" in value && typeof value.toMillis === "function") {
    return (value as { toMillis: () => number }).toMillis();
  }
  return null;
}

async function commit(writes: Write[]) {
  const db = adminDb();
  for (let i = 0; i < writes.length; i += 400) {
    const batch = db.batch();
    for (const w of writes.slice(i, i + 400)) {
      if (w.merge) batch.set(w.ref, w.data, { merge: true });
      else batch.set(w.ref, w.data);
    }
    await batch.commit();
  }
}

async function syncWebSource(source: "website" | "app"): Promise<SourceSyncResult> {
  const cfg = webSourceConfig(source);
  if (!cfg.ga4PropertyId && !cfg.clarityToken) return { source, status: "skipped" };

  const db = adminDb();
  const sourceRef = db.collection("analyticsSources").doc(source);
  const existing = (await sourceRef.get()).data() ?? {};
  const yesterday = shiftDate(todayUtc(), -1);
  const days = existing.lastSyncAt ? GA4_ROLLING_DAYS : FIRST_SYNC_DAYS;
  const writes: Write[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  const sourceUpdate: Record<string, unknown> = { source, ga4PropertyId: cfg.ga4PropertyId };
  let attempted = 0;

  if (cfg.ga4PropertyId) {
    attempted += 1;
    try {
      const rows = await fetchGa4Daily(
        cfg.ga4PropertyId,
        { startDate: shiftDate(yesterday, -(days - 1)), endDate: yesterday },
        source === "app"
      );
      for (const row of rows) {
        writes.push({
          ref: db.collection("analyticsDaily").doc(`${source}_${row.date}`),
          data: { source, ...row, updatedAt: FieldValue.serverTimestamp() },
          merge: true,
        });
      }
      for (const range of ANALYTICS_RANGES) {
        const startDate = shiftDate(yesterday, -(range - 1));
        const prevEnd = shiftDate(startDate, -1);
        const breakdown = await fetchGa4Breakdowns(
          source,
          cfg.ga4PropertyId,
          range,
          { startDate, endDate: yesterday },
          { startDate: shiftDate(prevEnd, -(range - 1)), endDate: prevEnd }
        );
        writes.push({
          ref: db.collection("analyticsBreakdowns").doc(`${source}_${range}`),
          data: { ...breakdown, updatedAt: FieldValue.serverTimestamp() },
          merge: false,
        });
      }
    } catch (err) {
      errors.push(`Google Analytics: ${errorText(err)}`);
    }
  } else {
    warnings.push("Google Analytics is not set up for this source yet.");
  }

  if (cfg.clarityToken) {
    const last = timestampMs(existing.clarityFetchedAt);
    if (last === null || Date.now() - last > CLARITY_MIN_GAP_MS) {
      attempted += 1;
      try {
        const snapshot = await fetchClarity(cfg.clarityToken);
        // The snapshot covers the 24 hours before now; file it under that window's midpoint.
        const date = new Date(Date.now() - 12 * 3600 * 1000).toISOString().slice(0, 10);
        writes.push({
          ref: db.collection("analyticsDaily").doc(`${source}_${date}`),
          data: { source, date, clarity: snapshot, updatedAt: FieldValue.serverTimestamp() },
          merge: true,
        });
        sourceUpdate.clarityLatest = snapshot;
        sourceUpdate.clarityFetchedAt = FieldValue.serverTimestamp();
      } catch (err) {
        errors.push(`Clarity: ${errorText(err)}`);
      }
    }
  }

  return finish(source, sourceRef, sourceUpdate, writes, errors, warnings, attempted);
}

async function syncPlayStore(): Promise<SourceSyncResult> {
  const source: AnalyticsSource = "playstore";
  const cfg = playConfig();
  if (!cfg.packageName) return { source, status: "skipped" };
  const pkg = cfg.packageName;

  const db = adminDb();
  const sourceRef = db.collection("analyticsSources").doc(source);
  const existing = (await sourceRef.get()).data() ?? {};
  const yesterday = shiftDate(todayUtc(), -1);
  const days = existing.lastSyncAt ? PLAY_ROLLING_DAYS : FIRST_SYNC_DAYS;
  const startDate = shiftDate(yesterday, -(days - 1));
  const writes: Write[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  const merged = new Map<string, PlayDailyPatch>();
  const add = (date: string, patch: PlayDailyPatch) => merged.set(date, { ...(merged.get(date) ?? {}), ...patch });
  let attempted = 2;

  if (cfg.reportsBucket) {
    attempted += 1;
    try {
      const reports = await fetchPlayReports(cfg.reportsBucket, pkg, { startDate, endDate: yesterday });
      for (const [d, p] of reports.days) add(d, p);
      warnings.push(...reports.warnings);
    } catch (err) {
      errors.push(`Play reports bucket: ${errorText(err)}`);
    }
  } else {
    warnings.push("PLAY_REPORTS_BUCKET is not set, so installs, ratings and store listing stats are skipped.");
  }

  try {
    const vitalsStart = days > VITALS_MAX_DAYS ? shiftDate(yesterday, -(VITALS_MAX_DAYS - 1)) : startDate;
    for (const [d, p] of await fetchVitals(pkg, vitalsStart)) add(d, p);
  } catch (err) {
    errors.push(`Android vitals: ${errorText(err)}`);
  }

  try {
    for (const review of await fetchReviews(pkg)) {
      writes.push({
        ref: db.collection("playReviews").doc(review.reviewId.replace(/[^A-Za-z0-9_:-]/g, "_")),
        data: { ...review, updatedAt: FieldValue.serverTimestamp() },
        merge: true,
      });
    }
  } catch (err) {
    errors.push(`Play reviews: ${errorText(err)}`);
  }

  for (const [date, patch] of merged) {
    writes.push({
      ref: db.collection("analyticsDaily").doc(`${source}_${date}`),
      data: { source, date, ...patch, updatedAt: FieldValue.serverTimestamp() },
      merge: true,
    });
  }

  return finish(source, sourceRef, { source, packageName: pkg }, writes, errors, warnings, attempted);
}

async function finish(
  source: AnalyticsSource,
  sourceRef: DocumentReference,
  sourceUpdate: Record<string, unknown>,
  writes: Write[],
  errors: string[],
  warnings: string[],
  attempted: number
): Promise<SourceSyncResult> {
  const allFailed = attempted > 0 && errors.length >= attempted;
  const status: SourceSyncResult["status"] = allFailed ? "error" : errors.length ? "partial" : "ok";
  const message = errors.join(" · ").slice(0, 900) || undefined;

  await commit(writes);
  await sourceRef.set(
    {
      ...sourceUpdate,
      ...(allFailed ? {} : { lastSyncAt: FieldValue.serverTimestamp() }),
      lastSyncAttemptAt: FieldValue.serverTimestamp(),
      lastSyncStatus: status,
      lastError: message ?? null,
      warnings: warnings.slice(0, 10),
    },
    { merge: true }
  );
  if (message) console.error(`[analytics-sync] ${ANALYTICS_SOURCE_LABELS[source]}:`, message);
  return { source, status, message, warnings };
}

export async function syncAnalyticsSource(source: AnalyticsSource): Promise<SourceSyncResult> {
  try {
    return source === "playstore" ? await syncPlayStore() : await syncWebSource(source);
  } catch (err) {
    const message = errorText(err);
    console.error(`[analytics-sync] ${ANALYTICS_SOURCE_LABELS[source]} failed:`, message);
    return { source, status: "error", message };
  }
}

export async function syncAllAnalytics(sources: AnalyticsSource[] = ANALYTICS_SOURCES) {
  const results: SourceSyncResult[] = [];
  for (const s of sources) results.push(await syncAnalyticsSource(s));
  return results;
}
