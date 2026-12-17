import type {
  SocialAccount,
  SocialDaily,
  SocialPlatform,
  SocialPost,
} from "@/types/social";

export type SocialRangeDays = 7 | 30 | 90 | 365;

export const SOCIAL_RANGE_OPTIONS: { value: SocialRangeDays; label: string }[] = [
  { value: 7, label: "Last 7 days" },
  { value: 30, label: "Last 30 days" },
  { value: 90, label: "Last 90 days" },
  { value: 365, label: "Last 12 months" },
];

/** Adds `days` to a YYYY-MM-DD date string (UTC calendar arithmetic). */
export function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Inclusive list of dates ending at `endDate`. */
export function dateRange(endDate: string, days: number): string[] {
  const out: string[] = [];
  for (let i = days - 1; i >= 0; i -= 1) out.push(shiftDate(endDate, -i));
  return out;
}

export function sumNullable(values: (number | null | undefined)[]): number | null {
  let seen = false;
  let total = 0;
  for (const v of values) {
    if (typeof v === "number" && Number.isFinite(v)) {
      seen = true;
      total += v;
    }
  }
  return seen ? total : null;
}

/** Engagements as reported, else likes + comments + shares + saves. */
export function engagementsOf(row: {
  engagements: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
}): number | null {
  if (typeof row.engagements === "number") return row.engagements;
  return sumNullable([row.likes, row.comments, row.shares, row.saves]);
}

export interface KpiValue {
  current: number | null;
  previous: number | null;
  /** Percent change from previous period; null when not computable. */
  changePct: number | null;
}

export function kpi(current: number | null, previous: number | null): KpiValue {
  const changePct =
    current !== null && previous !== null && previous > 0
      ? Math.round(((current - previous) / previous) * 1000) / 10
      : null;
  return { current, previous, changePct };
}

export interface PlatformRow {
  platform: SocialPlatform;
  followers: number | null;
  views: number | null;
  engagements: number | null;
  engagementRate: number | null;
  posts: number;
}

export interface SeriesPoint {
  date: string;
  values: Partial<Record<SocialPlatform, number | null>>;
}

export interface TopicRow {
  key: string;
  posts: number;
  views: number;
  engagements: number;
}

export interface SocialSummary {
  rangeStart: string;
  rangeEnd: string;
  followers: KpiValue;
  views: KpiValue;
  engagements: KpiValue;
  engagementRate: KpiValue;
  postsPublished: KpiValue;
  watchMinutes: number | null;
  viewsSeries: SeriesPoint[];
  followerSeries: SeriesPoint[];
  platformRows: PlatformRow[];
  topPosts: (SocialPost & { engagementTotal: number | null })[];
  byTopic: TopicRow[];
  byFormat: TopicRow[];
}

function rate(engagements: number | null, views: number | null): number | null {
  if (engagements === null || views === null || views <= 0) return null;
  return Math.round((engagements / views) * 1000) / 10;
}

function inRange(date: string, start: string, end: string): boolean {
  return date >= start && date <= end;
}

export interface SummarizeInput {
  daily: SocialDaily[];
  posts: SocialPost[];
  accounts: SocialAccount[];
  platforms: SocialPlatform[];
  rangeDays: number;
  /** Last day included in the range, YYYY-MM-DD. */
  endDate: string;
  contentItems?: { id: string; topicType?: string; format?: string }[];
}

export function summarizeSocial(input: SummarizeInput): SocialSummary {
  const { platforms, rangeDays, endDate } = input;
  const selected = new Set(platforms);
  const rangeStart = shiftDate(endDate, -(rangeDays - 1));
  const prevEnd = shiftDate(rangeStart, -1);
  const prevStart = shiftDate(prevEnd, -(rangeDays - 1));

  const daily = input.daily.filter((d) => selected.has(d.platform));
  const posts = input.posts.filter((p) => selected.has(p.platform));
  const accounts = input.accounts.filter((a) => selected.has(a.platform));

  const cur = daily.filter((d) => inRange(d.date, rangeStart, endDate));
  const prev = daily.filter((d) => inRange(d.date, prevStart, prevEnd));

  const viewsCur = sumNullable(cur.map((d) => d.views));
  const viewsPrev = sumNullable(prev.map((d) => d.views));
  const engCur = sumNullable(cur.map(engagementsOf));
  const engPrev = sumNullable(prev.map(engagementsOf));

  const followersNow = sumNullable(accounts.map((a) => a.followers));
  const gained = sumNullable(cur.map((d) => d.newFollowers));
  const followersPrev =
    followersNow !== null && gained !== null ? followersNow - gained : null;

  const postDate = (p: SocialPost) => p.publishedAt.slice(0, 10);
  const postsCur = posts.filter((p) => inRange(postDate(p), rangeStart, endDate));
  const postsPrev = posts.filter((p) => inRange(postDate(p), prevStart, prevEnd));

  const dates = dateRange(endDate, rangeDays);
  const byKey = new Map<string, SocialDaily>();
  for (const d of daily) byKey.set(`${d.platform}_${d.date}`, d);

  const viewsSeries: SeriesPoint[] = dates.map((date) => {
    const values: SeriesPoint["values"] = {};
    for (const p of platforms) values[p] = byKey.get(`${p}_${date}`)?.views ?? null;
    return { date, values };
  });

  const followerSeries: SeriesPoint[] = dates.map((date) => {
    const values: SeriesPoint["values"] = {};
    for (const p of platforms) values[p] = byKey.get(`${p}_${date}`)?.followers ?? null;
    return { date, values };
  });

  const platformRows: PlatformRow[] = platforms.map((platform) => {
    const rows = cur.filter((d) => d.platform === platform);
    const views = sumNullable(rows.map((d) => d.views));
    const engagements = sumNullable(rows.map(engagementsOf));
    return {
      platform,
      followers: accounts.find((a) => a.platform === platform)?.followers ?? null,
      views,
      engagements,
      engagementRate: rate(engagements, views),
      posts: postsCur.filter((p) => p.platform === platform).length,
    };
  });

  const topPosts = postsCur
    .map((p) => ({ ...p, engagementTotal: engagementsOf(p) }))
    .sort(
      (a, b) =>
        (b.views ?? -1) - (a.views ?? -1) ||
        (b.engagementTotal ?? -1) - (a.engagementTotal ?? -1)
    )
    .slice(0, 10);

  const itemsById = new Map((input.contentItems ?? []).map((i) => [i.id, i]));
  const group = (pick: (item: { topicType?: string; format?: string }) => string) => {
    const acc = new Map<string, TopicRow>();
    for (const p of postsCur) {
      if (!p.contentItemId) continue;
      const item = itemsById.get(p.contentItemId);
      if (!item) continue;
      const key = pick(item) || "General";
      const row = acc.get(key) ?? { key, posts: 0, views: 0, engagements: 0 };
      row.posts += 1;
      row.views += p.views ?? 0;
      row.engagements += engagementsOf(p) ?? 0;
      acc.set(key, row);
    }
    return Array.from(acc.values()).sort((a, b) => b.views - a.views);
  };

  return {
    rangeStart,
    rangeEnd: endDate,
    followers: kpi(followersNow, followersPrev),
    views: kpi(viewsCur, viewsPrev),
    engagements: kpi(engCur, engPrev),
    engagementRate: kpi(rate(engCur, viewsCur), rate(engPrev, viewsPrev)),
    postsPublished: kpi(postsCur.length, postsPrev.length),
    watchMinutes: sumNullable(cur.map((d) => d.watchMinutes)),
    viewsSeries,
    followerSeries,
    platformRows,
    topPosts,
    byTopic: group((i) => i.topicType ?? ""),
    byFormat: group((i) => i.format ?? ""),
  };
}

export function formatCompactNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "–";
  return new Intl.NumberFormat("en-IN", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}
