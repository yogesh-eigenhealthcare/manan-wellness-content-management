import type { SocialDaily, SocialPlatform, SocialPost } from "@/types/social";

export interface StoredTokens {
  accessToken: string;
  refreshToken: string | null;
  /** Epoch ms when the access token expires; null = does not expire. */
  expiresAt: number | null;
  /** Platform-specific ids chosen at connect time (page id, IG user id, org URN). */
  extra: Record<string, string>;
}

export interface AccountInfo {
  accountId: string;
  name: string;
  handle: string | null;
  profileUrl: string | null;
  avatarUrl: string | null;
  followers: number | null;
  /** Lifetime total views, when the platform exposes it publicly. */
  lifetimeViews?: number | null;
}

export type DailyRow = Omit<SocialDaily, "followers">;
export type PostRow = Omit<SocialPost, "contentItemId">;

export interface DateWindow {
  /** Inclusive YYYY-MM-DD. */
  startDate: string;
  /** Inclusive YYYY-MM-DD. */
  endDate: string;
}

export interface PlatformAdapter {
  platform: SocialPlatform;
  /** Environment variables that must be set before this platform can connect. */
  requiredEnv: string[];
  authorizeUrl(params: { state: string; redirectUri: string }): string;
  exchangeCode(params: { code: string; redirectUri: string }): Promise<StoredTokens>;
  /** Returns new tokens when they were refreshed, otherwise null. */
  refreshIfNeeded(tokens: StoredTokens): Promise<StoredTokens | null>;
  fetchAccount(tokens: StoredTokens): Promise<AccountInfo>;
  fetchDaily(tokens: StoredTokens, window: DateWindow): Promise<DailyRow[]>;
  fetchPosts(tokens: StoredTokens, limit: number): Promise<PostRow[]>;
}

export function env(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is not set on the server.`);
  return value;
}

export function missingEnv(adapter: PlatformAdapter): string[] {
  return adapter.requiredEnv.filter((name) => !process.env[name]?.trim());
}
