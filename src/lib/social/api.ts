"use client";

import { auth } from "@/lib/firebase";
import type { SocialPlatform } from "@/types/social";

async function authedFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in required.");
  const token = await user.getIdToken();
  const res = await fetch(path, {
    ...init,
    headers: {
      ...(init.headers ?? {}),
      Authorization: `Bearer ${token}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
  });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status}).`);
  return body;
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
  platforms: { platform: SocialPlatform; missing: string[]; redirectUri: string }[];
}

export function fetchSocialSetupStatus() {
  return authedFetch<SocialSetupStatus>("/api/social/status");
}
