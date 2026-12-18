import { FieldValue } from "firebase-admin/firestore";
import { shiftDate } from "@/lib/social/insights";
import { SEO_RANGES, type PageSpeedResult, type SeoPage } from "@/types/seo";
import { adminDb } from "../firebaseAdmin";
import { fetchAiReferrals } from "./aiReferrals";
import { runAudit } from "./audit";
import { seoConfig } from "./config";
import { fetchSearchDaily, fetchSearchRange, findSearchConsoleSite } from "./searchConsole";

/** Search Console data is complete ~2–3 days after the fact. */
const SEARCH_LAG_DAYS = 3;
const FIRST_SYNC_DAYS = 180;
const ROLLING_DAYS = 10;
/** The scheduled audit runs about once a week (pages rarely change daily). */
const AUDIT_EVERY_MS = 6.5 * 86_400_000;
/** Leave time for Firestore writes inside Vercel's 300 s limit. */
const TIME_BUDGET_MS = 270_000;

export type SeoPart = "audit" | "search";

export interface SeoPartResult {
  part: SeoPart;
  status: "ok" | "partial" | "error" | "skipped";
  message?: string;
  warnings?: string[];
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function errorText(err: unknown): string {
  return (err instanceof Error ? err.message : String(err)).slice(0, 400);
}

function timestampMs(value: unknown): number | null {
  if (value && typeof value === "object" && "toMillis" in value && typeof value.toMillis === "function") {
    return (value as { toMillis: () => number }).toMillis();
  }
  return null;
}

const statusRef = () => adminDb().collection("seoStatus").doc("website");

async function syncSearch(existing: Record<string, unknown>): Promise<SeoPartResult> {
  const cfg = seoConfig();
  const db = adminDb();
  const errors: string[] = [];
  const warnings: string[] = [];
  const update: Record<string, unknown> = { siteUrl: cfg.siteUrl };
  const end = shiftDate(todayUtc(), -SEARCH_LAG_DAYS);
  let attempted = 0;
  const batch = db.batch();
  // Range docs hold both Search Console and AI-referral data; merge so one failing doesn't wipe the other.
  const rangeDocs = new Map<number, Record<string, unknown>>();
  const rangeDoc = (days: number) => {
    const d = rangeDocs.get(days) ?? {};
    rangeDocs.set(days, d);
    return d;
  };

  attempted += 1;
  try {
    const site = await findSearchConsoleSite(cfg.siteUrl, cfg.searchConsoleSite);
    update.searchConsoleSite = site;
    const days = existing.lastSearchSyncAt ? ROLLING_DAYS : FIRST_SYNC_DAYS;
    for (const row of await fetchSearchDaily(site, { startDate: shiftDate(end, -(days - 1)), endDate: end })) {
      batch.set(db.collection("seoSearchDaily").doc(row.date), { ...row, updatedAt: FieldValue.serverTimestamp() });
    }
    for (const range of SEO_RANGES) {
      const startDate = shiftDate(end, -(range - 1));
      const prevEnd = shiftDate(startDate, -1);
      const data = await fetchSearchRange(
        site,
        { startDate, endDate: end },
        { startDate: shiftDate(prevEnd, -(range - 1)), endDate: prevEnd }
      );
      Object.assign(rangeDoc(range), { rangeDays: range, startDate, endDate: end, ...data });
    }
  } catch (err) {
    errors.push(`Search Console: ${errorText(err)}`);
  }

  if (cfg.ga4PropertyId) {
    attempted += 1;
    try {
      // GA4 data is complete for yesterday.
      const gaEnd = shiftDate(todayUtc(), -1);
      for (const range of SEO_RANGES) {
        const startDate = shiftDate(gaEnd, -(range - 1));
        const prevEnd = shiftDate(startDate, -1);
        const ai = await fetchAiReferrals(
          cfg.ga4PropertyId,
          { startDate, endDate: gaEnd },
          { startDate: shiftDate(prevEnd, -(range - 1)), endDate: prevEnd }
        );
        Object.assign(rangeDoc(range), { rangeDays: range, aiReferrals: ai, aiStartDate: startDate, aiEndDate: gaEnd });
      }
    } catch (err) {
      errors.push(`Google Analytics (AI visits): ${errorText(err)}`);
    }
  } else {
    warnings.push("GA4_WEBSITE_PROPERTY_ID is not set, so visits from AI assistants are skipped.");
  }

  for (const [range, data] of rangeDocs) {
    batch.set(db.collection("seoSearch").doc(String(range)), { ...data, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  }
  await batch.commit();

  const allFailed = errors.length >= attempted;
  const status: SeoPartResult["status"] = allFailed ? "error" : errors.length ? "partial" : "ok";
  const message = errors.join(" · ") || undefined;
  await statusRef().set(
    {
      ...update,
      ...(allFailed ? {} : { lastSearchSyncAt: FieldValue.serverTimestamp() }),
      lastSearchAttemptAt: FieldValue.serverTimestamp(),
      lastSearchStatus: status,
      lastSearchError: message ?? null,
      searchWarnings: warnings,
    },
    { merge: true }
  );
  if (message) console.error("[seo-sync] search:", message);
  return { part: "search", status, message, warnings };
}

async function syncAudit(deadline: number): Promise<SeoPartResult> {
  const cfg = seoConfig();
  const db = adminDb();
  const today = todayUtc();
  try {
    const existingPages = await db.collection("seoPages").get();
    const previousPagespeed = new Map<string, PageSpeedResult>();
    for (const d of existingPages.docs) {
      const ps = (d.data() as Partial<SeoPage>).pagespeed;
      if (ps?.fetchedAt) previousPagespeed.set(d.id, ps);
    }

    const { audit, pages, warnings } = await runAudit(cfg, { deadline, previousPagespeed, today });

    const batch = db.batch();
    const keep = new Set(pages.map((p) => p.id));
    for (const p of pages) batch.set(db.collection("seoPages").doc(p.id), { ...p, updatedAt: FieldValue.serverTimestamp() });
    // Pages that left the sitemap.
    for (const d of existingPages.docs) if (!keep.has(d.id)) batch.delete(d.ref);
    batch.set(db.collection("seoAudits").doc(today), { ...audit, createdAt: FieldValue.serverTimestamp() });
    await batch.commit();

    const status: SeoPartResult["status"] = warnings.some((w) => w.startsWith("PageSpeed failed")) ? "partial" : "ok";
    await statusRef().set(
      {
        siteUrl: cfg.siteUrl,
        lastAuditAt: FieldValue.serverTimestamp(),
        lastAuditAttemptAt: FieldValue.serverTimestamp(),
        lastAuditStatus: status,
        lastAuditError: status === "partial" ? warnings.find((w) => w.startsWith("PageSpeed failed")) ?? null : null,
        auditWarnings: warnings.slice(0, 10),
      },
      { merge: true }
    );
    return { part: "audit", status, warnings };
  } catch (err) {
    const message = errorText(err);
    console.error("[seo-sync] audit:", message);
    await statusRef().set(
      {
        siteUrl: cfg.siteUrl,
        lastAuditAttemptAt: FieldValue.serverTimestamp(),
        lastAuditStatus: "error",
        lastAuditError: message,
      },
      { merge: true }
    );
    return { part: "audit", status: "error", message };
  }
}

/**
 * Search Console + AI visits run every time; the site audit runs when asked
 * or (for the daily cron) when the last one is about a week old.
 */
export async function syncSeo(parts: SeoPart[] | "scheduled"): Promise<SeoPartResult[]> {
  const started = Date.now();
  const existing = (await statusRef().get()).data() ?? {};
  const results: SeoPartResult[] = [];

  const wantSearch = parts === "scheduled" || parts.includes("search");
  let wantAudit = parts !== "scheduled" && parts.includes("audit");
  if (parts === "scheduled") {
    const last = timestampMs(existing.lastAuditAt);
    wantAudit = last === null || Date.now() - last > AUDIT_EVERY_MS;
  }

  if (wantSearch) results.push(await syncSearch(existing));
  else results.push({ part: "search", status: "skipped" });

  if (wantAudit) results.push(await syncAudit(started + TIME_BUDGET_MS));
  else results.push({ part: "audit", status: "skipped" });

  return results;
}
