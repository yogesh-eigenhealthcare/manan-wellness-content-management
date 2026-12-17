"use client";

import React, { useEffect, useState } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import { Check, Copy, RefreshCw } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { fetchAnalyticsSetupStatus, syncAnalyticsNow, type AnalyticsSetupStatus } from "@/lib/analytics/api";
import { formatDateTime } from "@/lib/date";
import { db } from "@/lib/firebase";
import {
  ANALYTICS_SOURCES,
  ANALYTICS_SOURCE_LABELS,
  type AnalyticsSource,
  type AnalyticsSourceStatus,
} from "@/types/analytics";

const WHAT_TO_GRANT: Record<AnalyticsSource, string> = {
  website:
    "Google Analytics → Admin → Property access management → add the service account as Viewer. Clarity → Settings → Data Export → generate an API token.",
  app: "Same as the website, on the Firebase-linked GA4 property (G-Z0ZDT0JX5M) and the app's Clarity project.",
  playstore:
    "Play Console → Users and permissions → invite the service account with “View app information and download bulk reports”. Copy the reports bucket from Download reports → Statistics.",
};

export function AnalyticsSourcesSection() {
  const { isManager, user } = useAuth();
  const [statuses, setStatuses] = useState<AnalyticsSourceStatus[]>([]);
  const [setup, setSetup] = useState<AnalyticsSetupStatus | null>(null);
  const [busy, setBusy] = useState<AnalyticsSource | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!user) return;
    return onSnapshot(
      collection(db, "analyticsSources"),
      (snap) => setStatuses(snap.docs.map((d) => ({ source: d.id, ...d.data() }) as AnalyticsSourceStatus)),
      (err) => console.error("Failed to load analytics sources:", err)
    );
  }, [user]);

  useEffect(() => {
    if (!isManager) return;
    fetchAnalyticsSetupStatus()
      .then(setSetup)
      .catch(() => setSetup(null));
  }, [isManager]);

  const sync = async (source: AnalyticsSource) => {
    setBusy(source);
    setMsg(null);
    try {
      const { results } = await syncAnalyticsNow(source);
      const r = results[0];
      setMsg(
        r?.status === "ok"
          ? { tone: "ok", text: `${ANALYTICS_SOURCE_LABELS[source]} synced.` }
          : r?.status === "skipped"
            ? { tone: "error", text: `${ANALYTICS_SOURCE_LABELS[source]} is not configured on the server yet.` }
            : { tone: "error", text: `${ANALYTICS_SOURCE_LABELS[source]}: ${r?.message ?? "sync failed"}` }
      );
    } catch (err) {
      setMsg({ tone: "error", text: err instanceof Error ? err.message : "Sync failed." });
    } finally {
      setBusy(null);
    }
  };

  const copyEmail = async () => {
    if (!setup?.serviceAccountEmail) return;
    await navigator.clipboard.writeText(setup.serviceAccountEmail);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <section id="analytics-sources" className="studio-surface space-y-4 rounded-2xl border p-5">
      <div>
        <h2 className="text-base font-semibold text-[var(--text-primary)]">Website & app analytics</h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Feeds the Website & App Analytics page from Google Analytics, Microsoft Clarity and Play Console. Numbers
          sync once a day.
        </p>
      </div>

      {msg ? (
        <p
          role={msg.tone === "error" ? "alert" : "status"}
          className="studio-raised rounded-xl border px-4 py-3 text-xs"
          style={{ color: msg.tone === "error" ? "var(--danger)" : "var(--accent-text)" }}
        >
          {msg.text}
        </p>
      ) : null}

      {isManager && setup ? (
        <div className="studio-raised flex flex-wrap items-center gap-2 rounded-xl border px-4 py-3 text-xs text-[var(--text-secondary)]">
          <span>Grant read access to this service account:</span>
          {setup.serviceAccountEmail ? (
            <>
              <code className="font-mono-meta break-all text-[var(--text-primary)]">{setup.serviceAccountEmail}</code>
              <button
                type="button"
                onClick={() => void copyEmail()}
                className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                aria-label="Copy service account email"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />}
              </button>
            </>
          ) : (
            <span className="text-[var(--danger)]">No service account found. Set FIREBASE_SERVICE_ACCOUNT_KEY.</span>
          )}
        </div>
      ) : null}

      <ul className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)]">
        {ANALYTICS_SOURCES.map((source) => {
          const st = statuses.find((s) => s.source === source);
          const sourceSetup = setup?.sources.find((s) => s.source === source);
          return (
            <li key={source} className="space-y-2 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[var(--text-primary)]">{ANALYTICS_SOURCE_LABELS[source]}</div>
                  <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {st?.lastSyncAt
                      ? `Last synced ${formatDateTime(st.lastSyncAt)}${
                          st.lastSyncStatus === "partial" ? " (with problems)" : ""
                        }`
                      : st?.lastSyncStatus === "error"
                        ? "Sync failing"
                        : "Not synced yet"}
                  </div>
                </div>
                {isManager ? (
                  <button
                    type="button"
                    onClick={() => void sync(source)}
                    disabled={busy !== null || sourceSetup?.configured === false}
                    className="studio-btn-secondary inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${busy === source ? "animate-spin" : ""}`} strokeWidth={1.5} />
                    Sync now
                  </button>
                ) : null}
              </div>
              {st?.lastError ? <p className="text-xs text-[var(--danger)]">{st.lastError}</p> : null}
              {(st?.warnings ?? []).map((w) => (
                <p key={w} className="text-xs text-[var(--text-muted)]">
                  {w}
                </p>
              ))}
              {isManager && sourceSetup && sourceSetup.missing.length > 0 ? (
                <div className="space-y-1 text-xs text-[var(--text-secondary)]">
                  <p>
                    Missing server settings:{" "}
                    <code className="font-mono-meta">{sourceSetup.missing.join(", ")}</code>
                  </p>
                  <p className="text-[var(--text-muted)]">{WHAT_TO_GRANT[source]}</p>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
