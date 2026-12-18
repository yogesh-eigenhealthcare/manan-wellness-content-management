import type { BreakdownRow } from "./analytics";

/** The three readiness scores shown on the SEO & AI Search page. */
export type SeoPillar = "seo" | "aeo" | "geo";

export const SEO_PILLARS: SeoPillar[] = ["seo", "aeo", "geo"];

export const SEO_PILLAR_LABELS: Record<SeoPillar, { name: string; long: string; blurb: string }> = {
  seo: {
    name: "SEO",
    long: "Search engine optimisation",
    blurb: "Can Google find, understand and rank our pages?",
  },
  aeo: {
    name: "AEO",
    long: "Answer engine optimisation",
    blurb: "Will snippets, AI Overviews and voice assistants use our pages as the answer?",
  },
  geo: {
    name: "GEO",
    long: "Generative engine optimisation",
    blurb: "Can ChatGPT, Gemini, Perplexity and Claude read, trust and cite us?",
  },
};

export type SeoCategory =
  | "meta"
  | "structure"
  | "quality"
  | "links"
  | "server"
  | "speed"
  | "schema"
  | "answers"
  | "trust"
  | "access"
  | "entity"
  | "citability";

export const SEO_CATEGORY_LABELS: Record<SeoCategory, string> = {
  meta: "Meta data",
  structure: "Page structure",
  quality: "Page quality",
  links: "Links",
  server: "Server",
  speed: "Speed (Lighthouse)",
  schema: "Structured data",
  answers: "Answer format",
  trust: "Trust & expertise",
  access: "AI crawler access",
  entity: "Brand entity",
  citability: "Citability",
};

export const PILLAR_CATEGORIES: Record<SeoPillar, SeoCategory[]> = {
  seo: ["meta", "structure", "quality", "links", "server", "speed"],
  aeo: ["schema", "answers", "trust"],
  geo: ["access", "entity", "citability"],
};

export type CheckStatus = "pass" | "warn" | "fail" | "na";

export interface SeoCheck {
  id: string;
  pillar: SeoPillar;
  category: SeoCategory;
  title: string;
  status: CheckStatus;
  /** 1 (minor) – 3 (important). */
  weight: number;
  /** What was found, e.g. "Title is 72 characters". */
  detail: string;
  /** How to fix it (shown when not passing). */
  fix: string;
}

export type SeoPageType = "home" | "article" | "listing" | "page" | "contact" | "legal";

export interface PageSpeedResult {
  strategy: "mobile";
  /** Lighthouse category scores, 0–100. */
  performance: number | null;
  seo: number | null;
  accessibility: number | null;
  bestPractices: number | null;
  /** Lab metrics from the Lighthouse run. */
  lcpMs: number | null;
  cls: number | null;
  tbtMs: number | null;
  fcpMs: number | null;
  /** Real-user (Chrome UX Report) 75th percentiles, when Google has enough traffic. */
  field: { lcpMs: number | null; inpMs: number | null; cls: number | null; category: string | null } | null;
  fetchedAt: string;
}

export interface SeoPage {
  id: string;
  url: string;
  path: string;
  pageType: SeoPageType;
  httpStatus: number | null;
  finalUrl: string | null;
  responseMs: number | null;
  title: string | null;
  description: string | null;
  h1: string[];
  canonical: string | null;
  wordCount: number;
  schemaTypes: string[];
  ogImage: string | null;
  imagesTotal: number;
  imagesMissingAlt: number;
  questionHeadings: number;
  brokenLinks: { url: string; status: number | null }[];
  lastmod: string | null;
  scores: Record<SeoPillar, number | null>;
  checks: SeoCheck[];
  pagespeed: PageSpeedResult | null;
  auditDate: string;
}

export interface SeoTodo {
  checkId: string;
  pillar: SeoPillar;
  category: SeoCategory;
  title: string;
  status: "fail" | "warn";
  fix: string;
  /** Example detail from the first affected page (or the site check). */
  detail: string;
  /** Affected page paths; empty for site-wide checks. */
  pages: string[];
  siteWide: boolean;
  impact: number;
}

export interface AiCrawlerAccess {
  bot: string;
  owner: string;
  purpose: "search" | "training";
  allowedByRobots: boolean;
  /** HTTP status when the homepage was fetched with this bot's user agent (null = not tested / failed). */
  httpStatus: number | null;
}

export interface SeoAudit {
  date: string;
  siteUrl: string;
  pageCount: number;
  scores: { overall: number | null } & Record<SeoPillar, number | null>;
  categories: Partial<Record<SeoCategory, number | null>>;
  counts: { pass: number; warn: number; fail: number };
  siteChecks: SeoCheck[];
  todos: SeoTodo[];
  aiCrawlers: AiCrawlerAccess[];
  llmsTxt: { found: boolean; bytes: number; links: number };
  pagespeedPages: number;
  durationMs: number;
}

export interface SearchMetrics {
  clicks: number;
  impressions: number;
  /** 0–1 */
  ctr: number;
  position: number | null;
}

export interface SearchDaily extends SearchMetrics {
  date: string;
}

export interface SearchRow extends SearchMetrics {
  key: string;
}

export interface AiReferrals {
  totals: { current: { sessions: number; users: number }; previous: { sessions: number; users: number } } | null;
  /** Sessions grouped by AI assistant (ChatGPT, Perplexity, …). */
  engines: BreakdownRow[];
  landingPages: BreakdownRow[];
}

export type SeoRangeDays = 7 | 30 | 90;
export const SEO_RANGES: SeoRangeDays[] = [7, 30, 90];

export interface SeoSearchRange {
  rangeDays: SeoRangeDays;
  startDate: string;
  endDate: string;
  totals: { current: SearchMetrics; previous: SearchMetrics } | null;
  topQueries: SearchRow[];
  topPages: SearchRow[];
  questionQueries: SearchRow[];
  devices: SearchRow[];
  /** Null when Google Analytics is not connected. */
  aiReferrals: AiReferrals | null;
}

export interface SeoStatus {
  siteUrl: string;
  searchConsoleSite?: string | null;
  lastAuditAt?: unknown;
  lastAuditAttemptAt?: unknown;
  lastAuditStatus?: "ok" | "partial" | "error";
  lastAuditError?: string | null;
  auditWarnings?: string[];
  lastSearchSyncAt?: unknown;
  lastSearchAttemptAt?: unknown;
  lastSearchStatus?: "ok" | "partial" | "error";
  lastSearchError?: string | null;
  searchWarnings?: string[];
}
