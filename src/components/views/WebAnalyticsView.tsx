"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ExternalLink, Link2, MessageSquareReply, RefreshCw, Star } from "lucide-react";
import { TrendChart, type TrendLine } from "@/components/charts/TrendChart";
import { KpiCard } from "@/components/ui/KpiCard";
import { syncAnalyticsNow } from "@/lib/analytics/api";
import { formatDuration, summarizePlay, summarizeWeb } from "@/lib/analytics/summary";
import { formatDateTime } from "@/lib/date";
import { formatCompactNumber } from "@/lib/social/insights";
import {
  ANALYTICS_PUBLIC_IDS,
  ANALYTICS_RANGE_OPTIONS,
  ANALYTICS_SOURCES,
  ANALYTICS_SOURCE_LABELS,
  type AnalyticsBreakdown,
  type AnalyticsDaily,
  type AnalyticsRangeDays,
  type AnalyticsSource,
  type AnalyticsSourceStatus,
  type BreakdownRow,
  type PlayReview,
} from "@/types/analytics";

const COLORS = {
  users: "#2563EB",
  sessions: "#0B8A7A",
  installs: "#15803D",
  uninstalls: "#DC2626",
  audience: "#2563EB",
  visitors: "#7C3AED",
  acquisitions: "#0B8A7A",
};

const PLATFORM_STYLE: Record<string, { label: string; color: string }> = {
  web: { label: "Web", color: "#2563EB" },
  android: { label: "Android", color: "#15803D" },
  ios: { label: "iOS", color: "#6B7280" },
};

function platformStyle(key: string) {
  return PLATFORM_STYLE[key] ?? { label: key, color: "#B45309" };
}

const cardClass = "studio-surface rounded-2xl border border-[var(--border-strong)] p-5 shadow-xs";

interface WebAnalyticsViewProps {
  sources: AnalyticsSourceStatus[];
  daily: AnalyticsDaily[];
  breakdowns: AnalyticsBreakdown[];
  reviews: PlayReview[];
  loading: boolean;
  error: string | null;
  isManager: boolean;
  rangeDays: AnalyticsRangeDays;
  onRangeChange: (days: AnalyticsRangeDays) => void;
  /** Last full day included (YYYY-MM-DD). */
  endDate: string;
}

function ExternalA({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-xs text-[var(--accent-text)] hover:underline"
    >
      {children}
      <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
    </a>
  );
}

function BarList({
  title,
  subtitle,
  rows,
  unit,
  format = (k) => k,
  empty = "No data for this range yet.",
}: {
  title: string;
  subtitle?: string;
  rows: BreakdownRow[];
  unit: string;
  format?: (key: string) => string;
  empty?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <section className={cardClass}>
      <h2 className="text-base font-semibold text-[var(--text-primary)]">{title}</h2>
      {subtitle ? <p className="mt-0.5 text-xs text-[var(--text-muted)]">{subtitle}</p> : null}
      {rows.length === 0 ? (
        <p className="mt-4 text-xs text-[var(--text-muted)]">{empty}</p>
      ) : (
        <div className="mt-4 space-y-3">
          {rows.map((r) => (
            <div key={r.key} className="space-y-1.5">
              <div className="flex justify-between gap-3 text-xs">
                <span className="truncate font-medium text-[var(--text-primary)]" title={r.key}>
                  {format(r.key)}
                </span>
                <span className="font-mono-meta shrink-0 text-[var(--text-muted)]">
                  {formatCompactNumber(r.value)} {unit}
                  {r.users !== null ? ` · ${formatCompactNumber(r.users)} users` : ""}
                </span>
              </div>
              <div className="studio-raised h-2 overflow-hidden rounded-full">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${Math.round((r.value / max) * 100)}%`, backgroundColor: "var(--accent-border)" }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function SetupCard({ source, isManager }: { source: AnalyticsSource; isManager: boolean }) {
  return (
    <div className="studio-surface space-y-3 rounded-2xl border p-10 text-center">
      <Link2 className="mx-auto h-6 w-6 text-[var(--text-muted)]" strokeWidth={1.5} />
      <p className="text-sm font-semibold text-[var(--text-primary)]">
        No {ANALYTICS_SOURCE_LABELS[source]} data yet.
      </p>
      <p className="mx-auto max-w-md text-xs text-[var(--text-muted)]">
        {isManager
          ? "Finish the setup in Settings. Numbers appear here after the first sync."
          : "Ask a manager to finish the analytics setup in Settings."}
      </p>
      {isManager ? (
        <Link
          href="/settings#analytics-sources"
          className="studio-btn-accent inline-flex h-9 items-center rounded-full px-4 text-sm font-medium"
        >
          Open setup
        </Link>
      ) : null}
    </div>
  );
}

const capitalize = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function WebSourceTab({
  source,
  daily,
  breakdown,
  status,
  rangeDays,
  endDate,
  isManager,
}: {
  source: "website" | "app";
  daily: AnalyticsDaily[];
  breakdown: AnalyticsBreakdown | null;
  status: AnalyticsSourceStatus | undefined;
  rangeDays: AnalyticsRangeDays;
  endDate: string;
  isManager: boolean;
}) {
  const s = useMemo(
    () => summarizeWeb({ source, daily, breakdown, rangeDays, endDate }),
    [source, daily, breakdown, rangeDays, endDate]
  );
  const ids = ANALYTICS_PUBLIC_IDS[source];
  const clarityLatest = status?.clarityLatest ?? null;

  if (!s.hasData && !clarityLatest) return <SetupCard source={source} isManager={isManager} />;

  const trendLines: TrendLine[] =
    source === "app" && s.platforms.length > 0
      ? s.platforms.map((p) => ({ key: `platform:${p.key}`, ...platformStyle(p.key) }))
      : [
          { key: "users", label: "Users", color: COLORS.users },
          { key: "sessions", label: "Sessions", color: COLORS.sessions },
        ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-4">
        <ExternalA href={ids.url}>{ids.url.replace("https://", "")}</ExternalA>
        {status?.ga4PropertyId ? (
          <ExternalA href={`https://analytics.google.com/analytics/web/#/p${status.ga4PropertyId}/reports/intelligenthome`}>
            Open in Google Analytics
          </ExternalA>
        ) : null}
        <ExternalA href={`https://clarity.microsoft.com/projects/view/${ids.clarityProjectId}/dashboard`}>
          Open in Clarity
        </ExternalA>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard
          label="Users"
          value={formatCompactNumber(s.users.current)}
          kpi={s.users}
          hint={s.exactUsers ? undefined : "sum of daily users"}
        />
        <KpiCard label="New users" value={formatCompactNumber(s.newUsers.current)} kpi={s.newUsers} />
        <KpiCard label="Sessions" value={formatCompactNumber(s.sessions.current)} kpi={s.sessions} />
        <KpiCard
          label={source === "app" ? "Page & screen views" : "Page views"}
          value={formatCompactNumber(s.pageViews.current)}
          kpi={s.pageViews}
        />
        <KpiCard
          label="Engagement rate"
          value={s.engagementRate.current === null ? "–" : String(s.engagementRate.current)}
          suffix="%"
          kpi={s.engagementRate}
        />
        <KpiCard
          label="Avg. engagement time"
          value={formatDuration(s.avgEngagementSec.current)}
          kpi={s.avgEngagementSec}
          hint={s.avgEngagementSec.changePct === null ? "per user" : undefined}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className={`${cardClass} lg:col-span-2`}>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {source === "app" && s.platforms.length > 0 ? "Users per day by platform" : "Users and sessions per day"}
          </h2>
          <p className="mb-4 mt-0.5 text-xs text-[var(--text-muted)]">
            {s.rangeStart} to {s.rangeEnd} · Google Analytics
          </p>
          <TrendChart series={s.series} lines={trendLines} label="Daily users" />
        </section>

        {source === "app" && s.platforms.length > 0 ? (
          <BarList
            title="By platform"
            subtitle="Sum of daily users in this range"
            rows={s.platforms.map((p) => ({ key: p.key, value: p.users, users: null }))}
            unit="users"
            format={(k) => platformStyle(k).label}
          />
        ) : (
          <BarList
            title="Devices"
            subtitle="Sessions by device type"
            rows={breakdown?.devices ?? []}
            unit="sessions"
            format={capitalize}
          />
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <BarList
          title={source === "app" ? "Top pages & screens" : "Top pages"}
          subtitle="By views"
          rows={breakdown?.topPages ?? []}
          unit="views"
        />
        <BarList
          title="Where visitors come from"
          subtitle="Sessions by channel"
          rows={breakdown?.channels ?? []}
          unit="sessions"
        />
        <BarList title="Countries" subtitle="Sessions by country" rows={breakdown?.countries ?? []} unit="sessions" />
        <BarList
          title="Top events"
          subtitle={
            s.keyEvents.current !== null
              ? `${formatCompactNumber(s.keyEvents.current)} key events in this range`
              : "Event count"
          }
          rows={breakdown?.events ?? []}
          unit="events"
        />
      </div>

      <ClarityPanel latest={clarityLatest} range={s.clarity} fetchedAt={status?.clarityFetchedAt} />
    </div>
  );
}

function ClarityPanel({
  latest,
  range,
  fetchedAt,
}: {
  latest: AnalyticsSourceStatus["clarityLatest"];
  range: ReturnType<typeof summarizeWeb>["clarity"];
  fetchedAt: unknown;
}) {
  if (!latest && !range) return null;
  const pct = (v: number | null | undefined) => (typeof v === "number" ? `${Math.round(v * 10) / 10}%` : "–");
  const cells: [string, string, string][] = [
    ["Sessions", formatCompactNumber(latest?.sessions ?? null), range ? formatCompactNumber(range.sessions ?? null) : "–"],
    ["Scroll depth", pct(latest?.scrollDepth), pct(range?.scrollDepth)],
    ["Active time", formatDuration(latest?.activeTimeSec ?? null), formatDuration(range?.activeTimeSec ?? null)],
    ["Rage clicks", pct(latest?.rageClickPct), pct(range?.rageClickPct)],
    ["Dead clicks", pct(latest?.deadClickPct), pct(range?.deadClickPct)],
    ["Quick backs", pct(latest?.quickbackPct), pct(range?.quickbackPct)],
    ["Script errors", pct(latest?.scriptErrorPct), pct(range?.scriptErrorPct)],
  ];
  return (
    <section className={cardClass}>
      <h2 className="text-base font-semibold text-[var(--text-primary)]">Behaviour (Microsoft Clarity)</h2>
      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
        Last 24 hours{fetchedAt ? ` as of ${formatDateTime(fetchedAt)}` : ""}
        {range ? ` · range figures average ${range.days} daily snapshot${range.days === 1 ? "" : "s"}` : ""}.
        Click and error figures are the share of sessions affected.
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        {cells.map(([label, now, avg]) => (
          <div key={label} className="studio-raised rounded-xl border p-3">
            <div className="text-[11px] text-[var(--text-muted)]">{label}</div>
            <div className="mt-1 text-lg font-semibold tabular-nums text-[var(--text-primary)]">{now}</div>
            <div className="text-[11px] text-[var(--text-muted)]">range: {avg}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Stars({ rating }: { rating: number | null }) {
  if (rating === null) return null;
  return (
    <span className="inline-flex" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          className="h-3.5 w-3.5"
          strokeWidth={1.5}
          style={{ color: "#D97706", fill: i <= rating ? "#D97706" : "transparent" }}
        />
      ))}
    </span>
  );
}

function PlayStoreTab({
  daily,
  reviews,
  status,
  rangeDays,
  endDate,
  isManager,
}: {
  daily: AnalyticsDaily[];
  reviews: PlayReview[];
  status: AnalyticsSourceStatus | undefined;
  rangeDays: AnalyticsRangeDays;
  endDate: string;
  isManager: boolean;
}) {
  const s = useMemo(() => summarizePlay({ daily, rangeDays, endDate }), [daily, rangeDays, endDate]);
  if (!s.hasData && reviews.length === 0) return <SetupCard source="playstore" isManager={isManager} />;
  const pkg = status?.packageName ?? null;
  const rateValue = (v: number | null) => (v === null ? "–" : String(v));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-4">
        {pkg ? <ExternalA href={`https://play.google.com/store/apps/details?id=${pkg}`}>Store listing</ExternalA> : null}
        <ExternalA href="https://play.google.com/console">Open Play Console</ExternalA>
        <span className="text-xs text-[var(--text-muted)]">
          Play Console reports arrive 2–3 days late{s.latestDate ? ` · latest data ${s.latestDate}` : ""}.
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard
          label="Installed audience"
          value={formatCompactNumber(s.installedAudience.current)}
          kpi={s.installedAudience}
          hint={s.installedAudience.changePct === null ? "devices with the app" : undefined}
        />
        <KpiCard label="New installs" value={formatCompactNumber(s.installs.current)} kpi={s.installs} />
        <KpiCard label="Uninstalls" value={formatCompactNumber(s.uninstalls.current)} kpi={s.uninstalls} invert />
        <KpiCard
          label="Rating"
          value={s.rating === null ? "–" : s.rating.toFixed(2)}
          suffix=" ★"
          hint="overall average"
        />
        <KpiCard label="Store listing visitors" value={formatCompactNumber(s.storeVisitors.current)} kpi={s.storeVisitors} />
        <KpiCard
          label="Store listing conversion"
          value={rateValue(s.storeConversion.current)}
          suffix="%"
          kpi={s.storeConversion}
          hint={s.storeConversion.changePct === null ? "installs ÷ visitors" : undefined}
        />
        <KpiCard
          label="Crash rate"
          value={rateValue(s.crashRatePct.current)}
          suffix="%"
          kpi={s.crashRatePct}
          invert
          hint={s.crashRatePct.changePct === null ? "users affected per day" : undefined}
        />
        <KpiCard
          label="ANR rate"
          value={rateValue(s.anrRatePct.current)}
          suffix="%"
          kpi={s.anrRatePct}
          invert
          hint={s.anrRatePct.changePct === null ? "app not responding" : undefined}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className={cardClass}>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Installs and uninstalls</h2>
          <p className="mb-4 mt-0.5 text-xs text-[var(--text-muted)]">Per day</p>
          <TrendChart
            series={s.installSeries}
            lines={[
              { key: "installs", label: "Installs", color: COLORS.installs },
              { key: "uninstalls", label: "Uninstalls", color: COLORS.uninstalls },
            ]}
            label="Daily installs and uninstalls"
          />
        </section>
        <section className={cardClass}>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Store listing</h2>
          <p className="mb-4 mt-0.5 text-xs text-[var(--text-muted)]">Visitors and installs from the listing, per day</p>
          <TrendChart
            series={s.storeSeries}
            lines={[
              { key: "visitors", label: "Visitors", color: COLORS.visitors },
              { key: "acquisitions", label: "Installs from listing", color: COLORS.acquisitions },
            ]}
            label="Daily store listing visitors and acquisitions"
          />
        </section>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className={`${cardClass} lg:col-span-2`}>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Installed audience</h2>
          <p className="mb-4 mt-0.5 text-xs text-[var(--text-muted)]">Devices with the app installed</p>
          <TrendChart
            series={s.audienceSeries}
            lines={[{ key: "activeDevices", label: "Devices", color: COLORS.audience }]}
            label="Installed audience over time"
            connectGaps
          />
        </section>
        <section className={cardClass}>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Traffic sources</h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">Store listing visitors and conversion</p>
          {s.bySource.length === 0 ? (
            <p className="mt-4 text-xs text-[var(--text-muted)]">No store listing data for this range yet.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {s.bySource.map((r) => {
                const max = Math.max(1, ...s.bySource.map((x) => x.visitors));
                return (
                  <div key={r.key} className="space-y-1.5">
                    <div className="flex justify-between gap-3 text-xs">
                      <span className="truncate font-medium text-[var(--text-primary)]">{r.key}</span>
                      <span className="font-mono-meta shrink-0 text-[var(--text-muted)]">
                        {r.visitors} visitors · {r.acquisitions} installs
                        {r.conversionPct !== null ? ` · ${r.conversionPct}%` : ""}
                      </span>
                    </div>
                    <div className="studio-raised h-2 overflow-hidden rounded-full">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.round((r.visitors / max) * 100)}%`,
                          backgroundColor: COLORS.visitors,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <section className={cardClass}>
        <h2 className="text-base font-semibold text-[var(--text-primary)]">Latest reviews</h2>
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
          Google only shares reviews from the last 7 days, so this list builds up from the first sync onward.
        </p>
        {reviews.length === 0 ? (
          <p className="mt-4 text-xs text-[var(--text-muted)]">No reviews collected yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-[var(--border-subtle)]">
            {reviews.map((r) => (
              <li key={r.reviewId} className="space-y-1.5 py-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <Stars rating={r.rating} />
                  <span className="font-medium text-[var(--text-primary)]">{r.author}</span>
                  <span className="font-mono-meta text-[var(--text-muted)]">{r.lastModified.slice(0, 10)}</span>
                  {r.appVersion ? <span className="text-[var(--text-muted)]">v{r.appVersion}</span> : null}
                  {r.replyText ? (
                    <span className="inline-flex items-center gap-1 text-[var(--accent-text)]">
                      <MessageSquareReply className="h-3 w-3" strokeWidth={1.5} /> Replied
                    </span>
                  ) : (
                    <span className="text-[var(--danger)]">No reply yet</span>
                  )}
                </div>
                {r.text ? <p className="text-sm text-[var(--text-secondary)]">{r.text}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export function WebAnalyticsView({
  sources,
  daily,
  breakdowns,
  reviews,
  loading,
  error,
  isManager,
  rangeDays,
  onRangeChange,
  endDate,
}: WebAnalyticsViewProps) {
  const [tab, setTab] = useState<AnalyticsSource>("website");
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState<string | null>(null);

  const status = sources.find((s) => s.source === tab);
  const breakdown = breakdowns.find((b) => b.source === tab && b.rangeDays === rangeDays) ?? null;

  const handleRefresh = async () => {
    setRefreshing(true);
    setRefreshMsg(null);
    try {
      const { results } = await syncAnalyticsNow(tab);
      const r = results[0];
      setRefreshMsg(
        !r || r.status === "ok"
          ? "Refreshed."
          : r.status === "skipped"
            ? "This source is not set up yet. See Settings."
            : `Refresh finished with problems: ${r.message ?? "unknown error"}`
      );
    } catch (err) {
      setRefreshMsg(err instanceof Error ? err.message : "Refresh failed.");
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Website & app analytics
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {status?.lastSyncAt
              ? `Last synced ${formatDateTime(status.lastSyncAt)}`
              : "Numbers sync from Google Analytics, Clarity and Play Console once a day."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Date range"
            value={rangeDays}
            onChange={(e) => onRangeChange(Number(e.target.value) as AnalyticsRangeDays)}
            className="studio-input h-9 rounded-full border px-3 text-sm"
          >
            {ANALYTICS_RANGE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          {isManager ? (
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="studio-btn-secondary inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-medium disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} strokeWidth={1.5} />
              {refreshing ? "Refreshing" : "Refresh now"}
            </button>
          ) : null}
        </div>
      </div>

      <div role="tablist" aria-label="Source" className="flex flex-wrap gap-2">
        {ANALYTICS_SOURCES.map((s) => {
          const active = tab === s;
          return (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(s)}
              className={`inline-flex h-8 items-center rounded-full border px-3.5 text-xs font-medium transition-colors ${
                active
                  ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]"
                  : "studio-raised text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              }`}
            >
              {ANALYTICS_SOURCE_LABELS[s]}
            </button>
          );
        })}
      </div>

      {error ? (
        <p role="alert" className="studio-raised rounded-xl border px-4 py-3 text-xs text-[var(--danger)]">
          Could not load analytics: {error}
        </p>
      ) : null}
      {refreshMsg ? (
        <p role="status" className="studio-raised rounded-xl border px-4 py-3 text-xs text-[var(--text-secondary)]">
          {refreshMsg}
        </p>
      ) : null}
      {status && status.lastSyncStatus !== "ok" && status.lastError ? (
        <p role="alert" className="studio-raised rounded-xl border px-4 py-3 text-xs text-[var(--danger)]">
          Last sync {status.lastSyncStatus === "partial" ? "partly failed" : "failed"}: {status.lastError}
        </p>
      ) : null}

      {loading ? (
        <div className="studio-surface rounded-2xl border p-12 text-center text-sm text-[var(--text-muted)]">
          Loading analytics...
        </div>
      ) : tab === "playstore" ? (
        <PlayStoreTab
          daily={daily}
          reviews={reviews}
          status={status}
          rangeDays={rangeDays}
          endDate={endDate}
          isManager={isManager}
        />
      ) : (
        <WebSourceTab
          key={tab}
          source={tab}
          daily={daily}
          breakdown={breakdown}
          status={status}
          rangeDays={rangeDays}
          endDate={endDate}
          isManager={isManager}
        />
      )}
    </div>
  );
}
