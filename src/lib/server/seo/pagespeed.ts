import type { PageSpeedResult } from "@/types/seo";
import { requestJson, toNumber } from "../social/http";

const ENDPOINT = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed";

interface PsiResponse {
  lighthouseResult?: {
    categories?: Record<string, { score?: number | null }>;
    audits?: Record<string, { numericValue?: number }>;
  };
  loadingExperience?: {
    overall_category?: string;
    metrics?: Record<string, { percentile?: number }>;
  };
}

function score(value: number | null | undefined): number | null {
  return typeof value === "number" ? Math.round(value * 100) : null;
}

function audit(json: PsiResponse, id: string): number | null {
  return toNumber(json.lighthouseResult?.audits?.[id]?.numericValue);
}

export function parsePageSpeed(json: PsiResponse, fetchedAt: string): PageSpeedResult {
  const cats = json.lighthouseResult?.categories ?? {};
  const metrics = json.loadingExperience?.metrics;
  const field = metrics
    ? {
        lcpMs: toNumber(metrics.LARGEST_CONTENTFUL_PAINT_MS?.percentile),
        inpMs: toNumber(metrics.INTERACTION_TO_NEXT_PAINT?.percentile),
        // CrUX reports CLS × 100.
        cls: (() => {
          const v = toNumber(metrics.CUMULATIVE_LAYOUT_SHIFT_SCORE?.percentile);
          return v === null ? null : v / 100;
        })(),
        category: json.loadingExperience?.overall_category ?? null,
      }
    : null;
  return {
    strategy: "mobile",
    performance: score(cats.performance?.score),
    seo: score(cats.seo?.score),
    accessibility: score(cats.accessibility?.score),
    bestPractices: score(cats["best-practices"]?.score),
    lcpMs: audit(json, "largest-contentful-paint"),
    cls: audit(json, "cumulative-layout-shift"),
    tbtMs: audit(json, "total-blocking-time"),
    fcpMs: audit(json, "first-contentful-paint"),
    field: field && (field.lcpMs !== null || field.inpMs !== null || field.cls !== null) ? field : null,
    fetchedAt,
  };
}

/** Runs Google's Lighthouse for one URL on a simulated mobile device (takes ~10–30 s). */
export async function fetchPageSpeed(url: string, apiKey: string | null, timeoutMs: number): Promise<PageSpeedResult> {
  const params = new URLSearchParams({ url, strategy: "mobile" });
  for (const c of ["performance", "seo", "accessibility", "best-practices"]) params.append("category", c);
  if (apiKey) params.set("key", apiKey);
  const json = await requestJson<PsiResponse>("PageSpeed Insights", `${ENDPOINT}?${params}`, {
    signal: AbortSignal.timeout(timeoutMs),
  });
  return parsePageSpeed(json, new Date().toISOString());
}
