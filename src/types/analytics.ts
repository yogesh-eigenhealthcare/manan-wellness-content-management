/**
 * Website & app analytics: Google Analytics 4 (both sites), Microsoft Clarity
 * (both sites) and Google Play Console (Android app). All documents are
 * written by the server sync and readable by every signed-in team member.
 */

export type AnalyticsSource = "website" | "app" | "playstore";

export const ANALYTICS_SOURCES: AnalyticsSource[] = ["website", "app", "playstore"];

export const ANALYTICS_SOURCE_LABELS: Record<AnalyticsSource, string> = {
  website: "mananwellness.com",
  app: "Manan app (web + Android)",
  playstore: "Play Store",
};

export function isAnalyticsSource(value: unknown): value is AnalyticsSource {
  return typeof value === "string" && (ANALYTICS_SOURCES as string[]).includes(value);
}

export type AnalyticsRangeDays = 7 | 30 | 90;

export const ANALYTICS_RANGES: AnalyticsRangeDays[] = [7, 30, 90];

export const ANALYTICS_RANGE_OPTIONS: { value: AnalyticsRangeDays; label: string }[] = [
  { value: 7, label: "Last 7 days" },
  { value: 30, label: "Last 30 days" },
  { value: 90, label: "Last 90 days" },
];

/** Public identifiers, used for "Open in …" links only. */
export const ANALYTICS_PUBLIC_IDS = {
  website: { url: "https://mananwellness.com", measurementId: "G-EYJWSJ1GBT", clarityProjectId: "yuh1lyn7g8" },
  app: { url: "https://app.mananwellness.com", measurementId: "G-Z0ZDT0JX5M", clarityProjectId: "yuh04t5jms" },
} as const;

/** Behaviour snapshot from Clarity's export API (covers the 24 hours before the sync). */
export interface ClaritySnapshot {
  sessions: number | null;
  botSessions: number | null;
  distinctUsers: number | null;
  pagesPerSession: number | null;
  /** Average scroll depth, percent. */
  scrollDepth: number | null;
  /** Average active engagement time per session, seconds. */
  activeTimeSec: number | null;
  /** Share of sessions with each frustration signal, percent. */
  rageClickPct: number | null;
  deadClickPct: number | null;
  quickbackPct: number | null;
  excessiveScrollPct: number | null;
  scriptErrorPct: number | null;
  errorClickPct: number | null;
}

export interface Ga4PlatformMetrics {
  activeUsers: number | null;
  sessions: number | null;
  pageViews: number | null;
}

export interface Ga4DailyMetrics {
  activeUsers: number | null;
  newUsers: number | null;
  sessions: number | null;
  pageViews: number | null;
  engagedSessions: number | null;
  /** Total user engagement time, seconds. */
  engagementSeconds: number | null;
  keyEvents: number | null;
}

export interface PlayDailyMetrics {
  deviceInstalls: number | null;
  deviceUninstalls: number | null;
  userInstalls: number | null;
  userUninstalls: number | null;
  /** Devices with the app installed on this day ("installed audience"). */
  activeDevices: number | null;
  storeVisitors: number | null;
  storeAcquisitions: number | null;
  /** Store visitors / acquisitions per traffic source (e.g. "Google Play search"). */
  storeBySource: Record<string, { visitors: number | null; acquisitions: number | null }> | null;
  dailyRating: number | null;
  totalRating: number | null;
  /** User-perceived crash / ANR rate as a fraction (0.01 = 1%). */
  crashRate: number | null;
  anrRate: number | null;
}

/**
 * analyticsDaily/{source}_{YYYY-MM-DD}. GA4 sources carry Ga4DailyMetrics
 * (+ platforms for the app, + clarity); the Play Store carries PlayDailyMetrics.
 * A missing or null field means "not reported", not zero.
 */
export interface AnalyticsDaily extends Partial<Ga4DailyMetrics>, Partial<PlayDailyMetrics> {
  source: AnalyticsSource;
  date: string;
  /** App only: split by GA4 platform ("web", "android", "ios"). */
  platforms?: Record<string, Ga4PlatformMetrics>;
  clarity?: ClaritySnapshot;
}

export interface BreakdownRow {
  key: string;
  /** Primary metric of the list (views, sessions or event count). */
  value: number;
  users: number | null;
}

/** analyticsBreakdowns/{source}_{rangeDays}: GA4 top lists for one range. */
export interface AnalyticsBreakdown {
  source: AnalyticsSource;
  rangeDays: AnalyticsRangeDays;
  startDate: string;
  endDate: string;
  /** value = views */
  topPages: BreakdownRow[];
  /** value = sessions */
  channels: BreakdownRow[];
  /** value = sessions */
  countries: BreakdownRow[];
  /** value = sessions */
  devices: BreakdownRow[];
  /** value = event count */
  events: BreakdownRow[];
  /** Exact range totals (unique users are not additive across days). */
  totals: { current: Ga4DailyMetrics; previous: Ga4DailyMetrics } | null;
}

/** analyticsSources/{source}: sync status. */
export interface AnalyticsSourceStatus {
  source: AnalyticsSource;
  lastSyncAt: unknown | null;
  lastSyncStatus: "ok" | "partial" | "error";
  lastError: string | null;
  /** Non-fatal problems from the last sync (e.g. one report not available yet). */
  warnings: string[];
  ga4PropertyId?: string | null;
  clarityLatest?: ClaritySnapshot | null;
  clarityFetchedAt?: unknown | null;
  packageName?: string | null;
}

/** playReviews/{reviewId}: Play Store reviews (the API only returns the last 7 days, so they are kept). */
export interface PlayReview {
  reviewId: string;
  author: string;
  rating: number | null;
  text: string;
  /** ISO timestamp of the latest edit. */
  lastModified: string;
  appVersion: string | null;
  device: string | null;
  language: string | null;
  replyText: string | null;
  replyAt: string | null;
}
