import { webSourceConfig } from "../analytics/config";

function read(name: string): string | null {
  return process.env[name]?.trim() || null;
}

export interface SeoConfig {
  /** Site origin without trailing slash, e.g. https://mananwellness.com */
  siteUrl: string;
  pagespeedKey: string | null;
  /** Optional override, e.g. "sc-domain:mananwellness.com". Auto-detected when empty. */
  searchConsoleSite: string | null;
  /** GA4 property of the website, used for visits from AI assistants. */
  ga4PropertyId: string | null;
  brandName: string;
}

export function seoConfig(): SeoConfig {
  const site = (read("SEO_SITE_URL") ?? "https://mananwellness.com").replace(/\/+$/, "");
  return {
    siteUrl: site,
    pagespeedKey: read("PAGESPEED_API_KEY"),
    searchConsoleSite: read("SEARCH_CONSOLE_SITE"),
    ga4PropertyId: webSourceConfig("website").ga4PropertyId,
    brandName: read("SEO_BRAND_NAME") ?? "Manan Wellness",
  };
}

export function seoSetup(): { siteUrl: string; missing: string[] } {
  const c = seoConfig();
  const missing: string[] = [];
  if (!c.pagespeedKey) missing.push("PAGESPEED_API_KEY (Lighthouse speed and SEO scores)");
  if (!c.ga4PropertyId) missing.push("GA4_WEBSITE_PROPERTY_ID (visits from AI assistants)");
  return { siteUrl: c.siteUrl, missing };
}
