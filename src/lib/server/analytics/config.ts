import type { AnalyticsSource } from "@/types/analytics";

function read(name: string): string | null {
  return process.env[name]?.trim() || null;
}

export interface WebSourceConfig {
  /** Numeric GA4 property id (not the G-… measurement id). */
  ga4PropertyId: string | null;
  clarityToken: string | null;
}

export interface PlayConfig {
  packageName: string | null;
  /** Bucket name of Play Console's bulk reports (pubsite_prod_rev_…). */
  reportsBucket: string | null;
}

/** Accepts "pubsite_prod_rev_123", "gs://pubsite_prod_rev_123" or "gs://pubsite_prod_rev_123/stats/…". */
export function normalizeBucket(value: string | null): string | null {
  if (!value) return null;
  const name = value.replace(/^gs:\/\//, "").split("/")[0].trim();
  return name || null;
}

/** Accepts "123456789" or "properties/123456789". */
export function normalizePropertyId(value: string | null): string | null {
  if (!value) return null;
  const id = value.replace(/^properties\//, "").trim();
  return /^\d+$/.test(id) ? id : null;
}

export function webSourceConfig(source: "website" | "app"): WebSourceConfig {
  return source === "website"
    ? {
        ga4PropertyId: normalizePropertyId(read("GA4_WEBSITE_PROPERTY_ID")),
        clarityToken: read("CLARITY_WEBSITE_API_TOKEN"),
      }
    : {
        ga4PropertyId: normalizePropertyId(read("GA4_APP_PROPERTY_ID")),
        clarityToken: read("CLARITY_APP_API_TOKEN"),
      };
}

export function playConfig(): PlayConfig {
  return {
    packageName: read("PLAY_PACKAGE_NAME"),
    reportsBucket: normalizeBucket(read("PLAY_REPORTS_BUCKET")),
  };
}

export interface SourceSetup {
  source: AnalyticsSource;
  configured: boolean;
  /** Settings that are not set yet, with what they unlock. */
  missing: string[];
}

export function sourceSetup(source: AnalyticsSource): SourceSetup {
  if (source === "playstore") {
    const c = playConfig();
    const missing: string[] = [];
    if (!c.packageName) missing.push("PLAY_PACKAGE_NAME");
    if (!c.reportsBucket) missing.push("PLAY_REPORTS_BUCKET (installs, ratings, store listing)");
    return { source, configured: Boolean(c.packageName), missing };
  }
  const c = webSourceConfig(source);
  const prefix = source === "website" ? "WEBSITE" : "APP";
  const missing: string[] = [];
  if (!c.ga4PropertyId) missing.push(`GA4_${prefix}_PROPERTY_ID`);
  if (!c.clarityToken) missing.push(`CLARITY_${prefix}_API_TOKEN`);
  return { source, configured: Boolean(c.ga4PropertyId || c.clarityToken), missing };
}
