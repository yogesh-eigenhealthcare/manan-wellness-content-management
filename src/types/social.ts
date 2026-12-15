export type SocialPlatform = "youtube" | "instagram" | "facebook" | "linkedin";

export const SOCIAL_PLATFORMS: SocialPlatform[] = [
  "youtube",
  "instagram",
  "facebook",
  "linkedin",
];

export const SOCIAL_PLATFORM_LABELS: Record<SocialPlatform, string> = {
  youtube: "YouTube",
  instagram: "Instagram",
  facebook: "Facebook",
  linkedin: "LinkedIn",
};

export function isSocialPlatform(value: unknown): value is SocialPlatform {
  return (
    typeof value === "string" &&
    (SOCIAL_PLATFORMS as string[]).includes(value)
  );
}

/** socialAccounts/{platform} — readable by every signed-in team member. */
export interface SocialAccount {
  platform: SocialPlatform;
  accountId: string;
  name: string;
  handle: string | null;
  profileUrl: string | null;
  avatarUrl: string | null;
  followers: number | null;
  connectedByUid: string;
  connectedByName: string;
  connectedAt: unknown;
  lastSyncAt: unknown | null;
  lastSyncStatus: "ok" | "error" | "pending";
  lastError: string | null;
  /** "oauth" = signed-in analytics; "channelId" = public stats via API key. */
  connectionMode?: "oauth" | "channelId";
  /** Lifetime total views (YouTube), from the latest sync. */
  lifetimeViews?: number | null;
}

/**
 * Daily metric snapshot, one doc per platform per day:
 * socialDaily/{platform}_{YYYY-MM-DD}. A null value means the platform
 * does not report that metric (not zero).
 */
export interface SocialDailyMetrics {
  views: number | null;
  reach: number | null;
  engagements: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  newFollowers: number | null;
  watchMinutes: number | null;
  /** Total followers on this date (only recorded on days a sync ran). */
  followers: number | null;
}

export interface SocialDaily extends SocialDailyMetrics {
  platform: SocialPlatform;
  date: string;
  /**
   * Public-stats mode only: lifetime view and subscriber totals at the first
   * sync of this date, used to work out the previous day's change.
   */
  lifetimeViews?: number | null;
  snapshotSubscribers?: number | null;
  /** True when views/newFollowers were derived from snapshots, not reported. */
  derived?: boolean;
}

/** socialPosts/{platform}_{postId} */
export interface SocialPost {
  platform: SocialPlatform;
  postId: string;
  url: string | null;
  title: string;
  thumbnailUrl: string | null;
  publishedAt: string;
  mediaType: string | null;
  views: number | null;
  reach: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  engagements: number | null;
  contentItemId: string | null;
}

export const EMPTY_DAILY_METRICS: SocialDailyMetrics = {
  views: null,
  reach: null,
  engagements: null,
  likes: null,
  comments: null,
  shares: null,
  saves: null,
  newFollowers: null,
  watchMinutes: null,
  followers: null,
};
