"use client";

import { auth } from "@/lib/firebase";
import type { SocialPlatform } from "@/types/social";

async function authedRequest(path: string, init: RequestInit): Promise<Response> {
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in required.");
  const token = await user.getIdToken();
  return fetch(path, {
    ...init,
    headers: {
      ...(init.headers ?? {}),
      Authorization: `Bearer ${token}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
  });
}

export async function authedFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await authedRequest(path, init);
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status}).`);
  return body;
}

/** Like `authedFetch`, for file downloads. Errors still arrive as JSON. */
export async function authedFetchBlob(path: string, init: RequestInit = {}): Promise<Blob> {
  const res = await authedRequest(path, init);
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `Request failed (${res.status}).`);
  }
  return res.blob();
}

/** Starts the OAuth flow by sending the browser to the platform's consent screen. */
export async function startSocialConnect(platform: SocialPlatform): Promise<void> {
  const { url } = await authedFetch<{ url: string }>(`/api/social/connect/${platform}`, {
    method: "POST",
  });
  window.location.assign(url);
}

export function disconnectSocial(platform: SocialPlatform) {
  return authedFetch<{ ok: true }>(`/api/social/accounts/${platform}`, { method: "DELETE" });
}

/** Connects YouTube by public channel ID / @handle / link (no channel sign-in). */
export function connectYouTubeByChannel(channel: string) {
  return authedFetch<{ ok: true; name: string; result?: SyncResult }>("/api/social/youtube-channel", {
    method: "POST",
    body: JSON.stringify({ channel }),
  });
}

export interface SyncResult {
  platform: SocialPlatform;
  status: "ok" | "error" | "skipped";
  message?: string;
}

export function syncSocialNow(platform?: SocialPlatform) {
  return authedFetch<{ results: SyncResult[] }>("/api/social/sync", {
    method: "POST",
    body: JSON.stringify(platform ? { platform } : {}),
  });
}

export interface SocialSetupStatus {
  common: string[];
  /** True when YOUTUBE_API_KEY is set, so YouTube can be added by channel ID. */
  youtubeApiKey: boolean;
  platforms: { platform: SocialPlatform; missing: string[]; redirectUri: string }[];
}

export function fetchSocialSetupStatus() {
  return authedFetch<SocialSetupStatus>("/api/social/status");
}
