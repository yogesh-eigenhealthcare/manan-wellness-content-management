"use client";

import { authedFetch } from "@/lib/social/api";

export interface SeoSyncResult {
  part: "audit" | "search";
  status: "ok" | "partial" | "error" | "skipped";
  message?: string;
  warnings?: string[];
}

export function runSeoSync(part: "audit" | "search" | "all") {
  return authedFetch<{ results: SeoSyncResult[] }>("/api/seo/sync", {
    method: "POST",
    body: JSON.stringify({ part }),
  });
}

export interface SeoSetupStatus {
  serviceAccountEmail: string | null;
  siteUrl: string;
  missing: string[];
}

export function fetchSeoSetupStatus() {
  return authedFetch<SeoSetupStatus>("/api/seo/status");
}
