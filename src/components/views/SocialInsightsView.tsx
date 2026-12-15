"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, ExternalLink, Link2, RefreshCw } from "lucide-react";
import { SocialTrendChart } from "@/components/social/SocialTrendChart";
import { formatDateTime } from "@/lib/date";
import {
  SOCIAL_RANGE_OPTIONS,
  formatCompactNumber,
  summarizeSocial,
  type KpiValue,
  type SocialRangeDays,
} from "@/lib/social/insights";
import { syncSocialNow } from "@/lib/social/api";
import { PLATFORM_COLORS } from "@/lib/social/platformStyle";
import { formatLabel, type ContentItem } from "@/types/content";
import {
  SOCIAL_PLATFORMS,
  SOCIAL_PLATFORM_LABELS,
  type SocialAccount,
  type SocialDaily,
  type SocialPlatform,
  type SocialPost,
} from "@/types/social";

type PlatformTab = "all" | SocialPlatform;

interface SocialInsightsViewProps {
  accounts: SocialAccount[];
  daily: SocialDaily[];
  posts: SocialPost[];
  loading: boolean;
  error: string | null;
  contentItems: ContentItem[];
  isManager: boolean;
  rangeDays: SocialRangeDays;
  onRangeChange: (days: SocialRangeDays) => void;
  /** Last full day included (YYYY-MM-DD). */
  endDate: string;
}

function KpiCard({
  label,
  value,
  kpi,
  suffix,
  hint,
}: {
  label: string;
  value: string;
  kpi?: KpiValue;
  suffix?: string;
  hint?: string;
}) {
  const change = kpi?.changePct ?? null;
  const up = change !== null && change >= 0;
  return (
    <div className="studio-surface flex flex-col rounded-2xl border border-[var(--border-strong)] p-4 shadow-xs">
      <span className="text-xs font-medium text-[var(--text-muted)]">{label}</span>
      <span className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-[var(--text-primary)]">
        {value}
        {suffix && value !== "–" ? <span className="text-base font-medium">{suffix}</span> : null}
      </span>
      <span className="mt-1.5 flex min-h-5 items-center gap-1 text-xs">
        {change !== null ? (
          <span
            className="inline-flex items-center gap-0.5 font-medium"
            style={{ color: up ? "var(--positive)" : "var(--danger)" }}
          >
            {up ? (
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} />
            ) : (
              <ArrowDownRight className="h-3.5 w-3.5" strokeWidth={2} />
            )}
            {Math.abs(change)}%
          </span>
        ) : null}
        <span className="text-[var(--text-muted)]">{hint ?? (change !== null ? "vs previous period" : "")}</span>
      </span>
    </div>
  );
}

export function SocialInsightsView({
  accounts,
  daily,
  posts,
  loading,
  error,
  contentItems,
  isManager,
  rangeDays,
  onRangeChange,
  endDate,
}: SocialInsightsViewProps) {
  const [tab, setTab] = useState<PlatformTab>("all");
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState<string | null>(null);

  const connected = useMemo(
    () => SOCIAL_PLATFORMS.filter((p) => accounts.some((a) => a.platform === p)),
    [accounts]
  );
  const activePlatforms: SocialPlatform[] = tab === "all" ? connected : [tab];

  const summary = useMemo(
    () =>
      summarizeSocial({
        daily,
        posts,
        accounts,
        platforms: activePlatforms,
        rangeDays,
        endDate,
        contentItems,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [daily, posts, accounts, activePlatforms.join(","), rangeDays, endDate, contentItems]
  );

  const itemTitles = useMemo(
    () => new Map(contentItems.map((i) => [i.id, `#${i.serialNo} ${i.title}`])),
    [contentItems]
  );

  const lastSync = useMemo(() => {
    const synced = accounts
      .filter((a) => activePlatforms.includes(a.platform))
      .map((a) => a.lastSyncAt)
      .filter(Boolean);
    return synced.length ? formatDateTime(synced[0]) : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accounts, activePlatforms.join(",")]);

  const failing = accounts.filter(
    (a) => a.lastSyncStatus === "error" && activePlatforms.includes(a.platform)
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    setRefreshMsg(null);
    try {
      const { results } = await syncSocialNow(tab === "all" ? undefined : tab);
      const failed = results.filter((r) => r.status === "error");
      setRefreshMsg(
        failed.length
          ? `Refresh finished with errors: ${failed
              .map((f) => `${SOCIAL_PLATFORM_LABELS[f.platform]} (${f.message})`)
              .join("; ")}`
          : "Refreshed."
      );
    } catch (err) {
      setRefreshMsg(err instanceof Error ? err.message : "Refresh failed.");
    } finally {
      setRefreshing(false);
    }
  };

  const tabs: { value: PlatformTab; label: string }[] = [
    { value: "all", label: "All platforms" },
    ...SOCIAL_PLATFORMS.map((p) => ({ value: p as PlatformTab, label: SOCIAL_PLATFORM_LABELS[p] })),
  ];

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          Social media insights
        </h1>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          {lastSync ? `Last synced ${lastSync}` : "Numbers sync from each platform once a day."}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Date range"
          value={rangeDays}
          onChange={(e) => onRangeChange(Number(e.target.value) as SocialRangeDays)}
          className="studio-input h-9 rounded-full border px-3 text-sm"
        >
          {SOCIAL_RANGE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        {isManager && connected.length > 0 ? (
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
  );

  if (loading) {
    return (
      <div className="space-y-6">
        {header}
        <div className="studio-surface rounded-2xl border p-12 text-center text-sm text-[var(--text-muted)]">
          Loading social insights...
        </div>
      </div>
    );
  }

  const tabBar = (
    <div role="tablist" aria-label="Platform" className="flex flex-wrap gap-2">
      {tabs.map((t) => {
        const active = tab === t.value;
        const isConnected = t.value === "all" || connected.includes(t.value);
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => setTab(t.value)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition-colors ${
              active
                ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]"
                : "studio-raised text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            {t.value !== "all" ? (
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: isConnected ? PLATFORM_COLORS[t.value] : "var(--border-strong)" }}
              />
            ) : null}
            {t.label}
          </button>
        );
      })}
    </div>
  );

  const notConnectedCard = (platformLabel: string | null) => (
    <div className="studio-surface space-y-3 rounded-2xl border p-10 text-center">
      <Link2 className="mx-auto h-6 w-6 text-[var(--text-muted)]" strokeWidth={1.5} />
      <p className="text-sm font-semibold text-[var(--text-primary)]">
        {platformLabel ? `${platformLabel} is not connected yet.` : "No social accounts are connected yet."}
      </p>
      <p className="mx-auto max-w-md text-xs text-[var(--text-muted)]">
        {isManager
          ? "Connect accounts in Settings. Numbers appear here after the first sync."
          : "Ask a manager to connect the accounts in Settings."}
      </p>
      {isManager ? (
        <Link
          href="/settings#connected-accounts"
          className="studio-btn-accent inline-flex h-9 items-center rounded-full px-4 text-sm font-medium"
        >
          Connect in Settings
        </Link>
      ) : null}
    </div>
  );

  if (activePlatforms.length === 0) {
    return (
      <div className="space-y-6">
        {header}
        {tabBar}
        {notConnectedCard(tab === "all" ? null : SOCIAL_PLATFORM_LABELS[tab])}
      </div>
    );
  }

  const s = summary;
  const singleTab = tab !== "all";
  const maxPlatformViews = Math.max(1, ...s.platformRows.map((r) => r.views ?? 0));

  return (
    <div className="space-y-6">
      {header}
      {tabBar}

      {error ? (
        <p role="alert" className="studio-raised rounded-xl border px-4 py-3 text-xs text-[var(--danger)]">
          Could not load social data: {error}
        </p>
      ) : null}
      {refreshMsg ? (
        <p role="status" className="studio-raised rounded-xl border px-4 py-3 text-xs text-[var(--text-secondary)]">
          {refreshMsg}
        </p>
      ) : null}
      {failing.map((a) => (
        <p
          key={a.platform}
          role="alert"
          className="studio-raised rounded-xl border px-4 py-3 text-xs text-[var(--danger)]"
        >
          {SOCIAL_PLATFORM_LABELS[a.platform]} sync failed: {a.lastError}
          {isManager ? " Reconnect it in Settings if this keeps happening." : ""}
        </p>
      ))}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <KpiCard
          label={singleTab && tab === "youtube" ? "Subscribers" : "Followers"}
          value={formatCompactNumber(s.followers.current)}
          kpi={s.followers}
          hint={
            s.followers.current !== null && s.followers.previous !== null
              ? `${s.followers.current - s.followers.previous >= 0 ? "+" : ""}${formatCompactNumber(
                  s.followers.current - s.followers.previous
                )} in range`
              : undefined
          }
        />
        <KpiCard label="Views" value={formatCompactNumber(s.views.current)} kpi={s.views} />
        <KpiCard label="Engagements" value={formatCompactNumber(s.engagements.current)} kpi={s.engagements} />
        <KpiCard
          label="Engagement rate"
          value={s.engagementRate.current === null ? "–" : String(s.engagementRate.current)}
          suffix="%"
          kpi={s.engagementRate}
          hint={s.engagementRate.current !== null ? "engagements ÷ views" : undefined}
        />
        {singleTab &&
        tab === "youtube" &&
        accounts.find((a) => a.platform === "youtube")?.connectionMode === "channelId" ? (
          <KpiCard
            label="Total channel views"
            value={formatCompactNumber(
              accounts.find((a) => a.platform === "youtube")?.lifetimeViews ?? null
            )}
            hint="all time"
          />
        ) : singleTab && tab === "youtube" ? (
          <KpiCard
            label="Watch time"
            value={s.watchMinutes === null ? "–" : formatCompactNumber(Math.round(s.watchMinutes / 60))}
            suffix=" h"
          />
        ) : (
          <KpiCard
            label="Posts published"
            value={formatCompactNumber(s.postsPublished.current)}
            kpi={s.postsPublished}
          />
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className="studio-surface rounded-2xl border border-[var(--border-strong)] p-5 shadow-xs lg:col-span-2">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Views per day</h2>
          <p className="mb-4 mt-0.5 text-xs text-[var(--text-muted)]">
            {singleTab ? SOCIAL_PLATFORM_LABELS[tab] : "One line per connected platform"}
          </p>
          <SocialTrendChart series={s.viewsSeries} platforms={activePlatforms} label="Views per day by platform" />
          {activePlatforms.includes("youtube") &&
          accounts.find((a) => a.platform === "youtube")?.connectionMode === "channelId" ? (
            <p className="mt-3 text-[11px] text-[var(--text-muted)]">
              YouTube is connected by channel ID, so its daily views are the change in total views
              from one day&apos;s sync to the next. They start the day after the channel was added.
            </p>
          ) : null}
        </section>

        <section className="studio-surface rounded-2xl border border-[var(--border-strong)] p-5 shadow-xs">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">By platform</h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">Views and engagement rate in this range</p>
          <div className="mt-5 space-y-4">
            {s.platformRows.map((r) => (
              <div key={r.platform} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                    <span className="size-2 rounded-full" style={{ backgroundColor: PLATFORM_COLORS[r.platform] }} />
                    {SOCIAL_PLATFORM_LABELS[r.platform]}
                  </span>
                  <span className="font-mono-meta text-[var(--text-muted)]">
                    {formatCompactNumber(r.views)} views
                    {r.engagementRate !== null ? ` · ${r.engagementRate}%` : ""}
                  </span>
                </div>
                <div className="studio-raised h-2.5 overflow-hidden rounded-full">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.round(((r.views ?? 0) / maxPlatformViews) * 100)}%`,
                      backgroundColor: PLATFORM_COLORS[r.platform],
                    }}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-[var(--text-muted)]">
                  <span>{formatCompactNumber(r.followers)} followers</span>
                  <span>{r.posts} posts</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="studio-surface rounded-2xl border border-[var(--border-strong)] p-5 shadow-xs">
        <h2 className="text-base font-semibold text-[var(--text-primary)]">Followers over time</h2>
        <p className="mb-4 mt-0.5 text-xs text-[var(--text-muted)]">
          Recorded once a day from the first sync onward
        </p>
        <SocialTrendChart
          series={s.followerSeries}
          platforms={activePlatforms}
          label="Follower totals by platform"
          connectGaps
        />
      </section>

      <section className="studio-surface rounded-2xl border border-[var(--border-strong)] p-5 shadow-xs">
        <h2 className="text-base font-semibold text-[var(--text-primary)]">Top posts</h2>
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
          Posts published {s.rangeStart} to {s.rangeEnd}, by views
        </p>
        {s.topPosts.length === 0 ? (
          <p className="mt-4 text-xs text-[var(--text-muted)]">No posts published in this range.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="text-[var(--text-muted)]">
                <tr className="border-b border-[var(--border-subtle)]">
                  <th className="py-2 pr-3 font-medium">Post</th>
                  <th className="py-2 pr-3 font-medium">Platform</th>
                  <th className="py-2 pr-3 font-medium">Published</th>
                  <th className="py-2 pr-3 text-right font-medium">Views</th>
                  <th className="py-2 pr-3 text-right font-medium">Engagements</th>
                  <th className="py-2 font-medium">Studio item</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {s.topPosts.map((p) => (
                  <tr key={`${p.platform}_${p.postId}`} className="align-middle">
                    <td className="max-w-xs py-2.5 pr-3">
                      <div className="flex items-center gap-2.5">
                        {p.thumbnailUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={p.thumbnailUrl}
                            alt=""
                            className="h-10 w-10 shrink-0 rounded-lg object-cover"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <span className="studio-raised h-10 w-10 shrink-0 rounded-lg border" />
                        )}
                        {p.url ? (
                          <a
                            href={p.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="line-clamp-2 font-medium text-[var(--text-primary)] hover:underline"
                          >
                            {p.title || "Untitled post"}
                          </a>
                        ) : (
                          <span className="line-clamp-2 font-medium text-[var(--text-primary)]">
                            {p.title || "Untitled post"}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="size-2 rounded-full" style={{ backgroundColor: PLATFORM_COLORS[p.platform] }} />
                        {SOCIAL_PLATFORM_LABELS[p.platform]}
                      </span>
                    </td>
                    <td className="font-mono-meta py-2.5 pr-3 text-[var(--text-secondary)]">
                      {p.publishedAt.slice(0, 10)}
                    </td>
                    <td className="font-mono-meta py-2.5 pr-3 text-right text-[var(--text-primary)]">
                      {formatCompactNumber(p.views)}
                    </td>
                    <td className="font-mono-meta py-2.5 pr-3 text-right text-[var(--text-primary)]">
                      {formatCompactNumber(p.engagementTotal)}
                    </td>
                    <td className="py-2.5">
                      {p.contentItemId && itemTitles.has(p.contentItemId) ? (
                        <Link
                          href={`/item?id=${p.contentItemId}&from=content`}
                          className="inline-flex items-center gap-1 text-[var(--accent-text)] hover:underline"
                        >
                          <span className="line-clamp-1">{itemTitles.get(p.contentItemId)}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" strokeWidth={1.5} />
                        </Link>
                      ) : (
                        <span className="text-[var(--text-muted)]">Not linked</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {(
          [
            ["Performance by topic", "Linked studio posts grouped by topic", s.byTopic, (k: string) => k],
            ["Performance by format", "Linked studio posts grouped by format", s.byFormat, formatLabel],
          ] as const
        ).map(([title, sub, rows, label]) => {
          const maxViews = Math.max(1, ...rows.map((r) => r.views));
          return (
            <section
              key={title}
              className="studio-surface rounded-2xl border border-[var(--border-strong)] p-5 shadow-xs"
            >
              <h2 className="text-base font-semibold text-[var(--text-primary)]">{title}</h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">{sub}</p>
              {rows.length === 0 ? (
                <p className="mt-4 text-xs leading-relaxed text-[var(--text-muted)]">
                  No linked posts in this range. A post is linked when its live link was saved with
                  &ldquo;Mark posted&rdquo; on the studio item.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {rows.map((r) => (
                    <div key={r.key} className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-[var(--text-primary)]">{label(r.key)}</span>
                        <span className="font-mono-meta text-[var(--text-muted)]">
                          {formatCompactNumber(r.views)} views · {r.posts} posts
                        </span>
                      </div>
                      <div className="studio-raised h-2.5 overflow-hidden rounded-full">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.round((r.views / maxViews) * 100)}%`,
                            backgroundColor: "var(--accent-border)",
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
