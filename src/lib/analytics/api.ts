"use client";

import { authedFetch } from "@/lib/social/api";
import type { AnalyticsSource } from "@/types/analytics";

export interface AnalyticsSyncResult {
  source: AnalyticsSource;
  status: "ok" | "partial" | "error" | "skipped";
  message?: string;
  warnings?: string[];
}

export function syncAnalyticsNow(source?: AnalyticsSource) {
  return authedFetch<{ results: AnalyticsSyncResult[] }>("/api/analytics/sync", {
    method: "POST",
    body: JSON.stringify(source ? { source } : {}),
  });
}

export interface AnalyticsSetupStatus {
  serviceAccountEmail: string | null;
  sources: { source: AnalyticsSource; configured: boolean; missing: string[] }[];
}

export function fetchAnalyticsSetupStatus() {
  return authedFetch<AnalyticsSetupStatus>("/api/analytics/status");
}
