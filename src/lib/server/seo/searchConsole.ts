import type { SearchDaily, SearchMetrics, SearchRow } from "@/types/seo";
import { googleJson } from "../analytics/google";
import { toNumber } from "../social/http";

const BASE = "https://searchconsole.googleapis.com/webmasters/v3";

interface SiteEntry {
  siteUrl?: string;
  permissionLevel?: string;
}

interface QueryResponse {
  rows?: { keys?: string[]; clicks?: number; impressions?: number; ctr?: number; position?: number }[];
}

/**
 * Picks the Search Console property for the site from those the service account
 * can see. Prefers the domain property (covers http/https/www).
 */
export function pickSite(entries: SiteEntry[], siteUrl: string): string | null {
  const host = new URL(siteUrl).hostname.replace(/^www\./, "");
  const usable = entries
    .filter((e) => e.siteUrl && e.permissionLevel !== "siteUnverifiedUser")
    .map((e) => e.siteUrl as string);
  const candidates = [
    `sc-domain:${host}`,
    `https://${host}/`,
    `https://www.${host}/`,
    `http://${host}/`,
    `http://www.${host}/`,
  ];
  return candidates.find((c) => usable.includes(c)) ?? null;
}

export async function findSearchConsoleSite(siteUrl: string, override: string | null): Promise<string> {
  if (override) return override;
  const body = await googleJson<{ siteEntry?: SiteEntry[] }>("Search Console", `${BASE}/sites`);
  const site = pickSite(body.siteEntry ?? [], siteUrl);
  if (!site) {
    const seen = (body.siteEntry ?? []).map((e) => e.siteUrl).filter(Boolean);
    throw new Error(
      seen.length
        ? `The service account can see ${seen.join(", ")} but not ${siteUrl}. Add it as a user on the ${siteUrl} property.`
        : `The service account has no Search Console access yet. Add it under Settings → Users and permissions for ${siteUrl} (it can take a few minutes to apply).`
    );
  }
  return site;
}

export function toSearchRows(res: QueryResponse): SearchRow[] {
  return (res.rows ?? []).map((r) => ({
    key: r.keys?.[0] ?? "",
    clicks: toNumber(r.clicks) ?? 0,
    impressions: toNumber(r.impressions) ?? 0,
    ctr: toNumber(r.ctr) ?? 0,
    position: toNumber(r.position),
  }));
}

export function toMetrics(res: QueryResponse): SearchMetrics {
  const r = res.rows?.[0];
  return {
    clicks: toNumber(r?.clicks) ?? 0,
    impressions: toNumber(r?.impressions) ?? 0,
    ctr: toNumber(r?.ctr) ?? 0,
    position: toNumber(r?.position),
  };
}

async function query(site: string, body: Record<string, unknown>): Promise<QueryResponse> {
  return googleJson<QueryResponse>(
    "Search Console",
    `${BASE}/sites/${encodeURIComponent(site)}/searchAnalytics/query`,
    { method: "POST", body: JSON.stringify(body) }
  );
}

type Window = { startDate: string; endDate: string };

export async function fetchSearchDaily(site: string, window: Window): Promise<SearchDaily[]> {
  const res = await query(site, { ...window, dimensions: ["date"], rowLimit: 1000 });
  return toSearchRows(res)
    .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.key))
    .map(({ key, ...m }) => ({ date: key, ...m }));
}

/** Searches phrased as questions (RE2 regex, Search Console lower-cases queries). */
export const QUESTION_QUERY_REGEX =
  "^(what|how|why|when|where|who|which|can|could|is|are|do|does|should|will|kya|kaise|kyun)\\b|\\?";

export async function fetchSearchRange(site: string, window: Window, previous: Window) {
  const top = (dimension: string, rowLimit: number, extra: Record<string, unknown> = {}) =>
    query(site, { ...window, dimensions: [dimension], rowLimit, ...extra }).then(toSearchRows);

  const [current, prev, topQueries, topPages, questionQueries, devices] = await Promise.all([
    query(site, { ...window }).then(toMetrics),
    query(site, { ...previous }).then(toMetrics),
    top("query", 25),
    top("page", 25),
    top("query", 25, {
      dimensionFilterGroups: [
        { filters: [{ dimension: "query", operator: "includingRegex", expression: QUESTION_QUERY_REGEX }] },
      ],
    }),
    top("device", 5),
  ]);
  return { totals: { current, previous: prev }, topQueries, topPages, questionQueries, devices };
}
