import { EMPTY_DAILY_METRICS } from "@/types/social";
import { META_GRAPH_VERSION, metaEndTimeToDate, requestJson, toNumber, unixDayStart } from "./http";
import { fetchMetricsTolerant } from "./metaTolerant";
import { env, type DailyRow, type PlatformAdapter, type PostRow, type StoredTokens } from "./types";

// Facebook Page Insights through Facebook Login. Page tokens obtained from a
// long-lived user token do not expire.
const SCOPES = ["pages_show_list", "pages_read_engagement", "read_insights"];
const graph = (path: string) => `https://graph.facebook.com/${META_GRAPH_VERSION()}${path}`;

interface InsightEntry {
  name: string;
  values?: { value?: number | Record<string, number>; end_time?: string }[];
}

function pageId(tokens: StoredTokens): string {
  const id = tokens.extra.pageId;
  if (!id) throw new Error("Facebook Page id missing. Reconnect Facebook.");
  return id;
}

const withToken = (url: string, token: string) =>
  `${url}${url.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(token)}`;

export const facebookAdapter: PlatformAdapter = {
  platform: "facebook",
  requiredEnv: ["FACEBOOK_APP_ID", "FACEBOOK_APP_SECRET"],

  authorizeUrl({ state, redirectUri }) {
    const p = new URLSearchParams({
      client_id: env("FACEBOOK_APP_ID"),
      redirect_uri: redirectUri,
      response_type: "code",
      scope: SCOPES.join(","),
      state,
    });
    return `https://www.facebook.com/${META_GRAPH_VERSION()}/dialog/oauth?${p}`;
  },

  async exchangeCode({ code, redirectUri }) {
    const short = await requestJson<{ access_token: string }>(
      "Facebook",
      graph(
        `/oauth/access_token?${new URLSearchParams({
          client_id: env("FACEBOOK_APP_ID"),
          client_secret: env("FACEBOOK_APP_SECRET"),
          redirect_uri: redirectUri,
          code,
        })}`
      )
    );
    const long = await requestJson<{ access_token: string }>(
      "Facebook",
      graph(
        `/oauth/access_token?${new URLSearchParams({
          grant_type: "fb_exchange_token",
          client_id: env("FACEBOOK_APP_ID"),
          client_secret: env("FACEBOOK_APP_SECRET"),
          fb_exchange_token: short.access_token,
        })}`
      )
    );
    const pages = await requestJson<{ data?: { id: string; name: string; access_token: string }[] }>(
      "Facebook",
      withToken(graph("/me/accounts?fields=id,name,access_token&limit=100"), long.access_token)
    );
    const wanted = process.env.FACEBOOK_PAGE_ID?.trim();
    const page = wanted
      ? pages.data?.find((p) => p.id === wanted)
      : pages.data?.[0];
    if (!page) {
      throw new Error(
        wanted
          ? `Facebook Page ${wanted} was not shared with this app. Reconnect and select it.`
          : "No Facebook Page found. Make sure you manage the Page and select it when connecting."
      );
    }
    return {
      accessToken: page.access_token,
      refreshToken: null,
      expiresAt: null,
      extra: { pageId: page.id },
    };
  },

  async refreshIfNeeded() {
    return null;
  },

  async fetchAccount(tokens) {
    const p = await requestJson<{
      id: string;
      name?: string;
      username?: string;
      link?: string;
      followers_count?: number;
      fan_count?: number;
      picture?: { data?: { url?: string } };
    }>(
      "Facebook",
      withToken(
        graph(`/${pageId(tokens)}?fields=id,name,username,link,followers_count,fan_count,picture`),
        tokens.accessToken
      )
    );
    return {
      accountId: p.id,
      name: p.name ?? "Facebook Page",
      handle: p.username ? `@${p.username}` : null,
      profileUrl: p.link ?? `https://www.facebook.com/${p.id}`,
      avatarUrl: p.picture?.data?.url ?? null,
      followers: toNumber(p.followers_count) ?? toNumber(p.fan_count),
    };
  },

  async fetchDaily(tokens, { startDate, endDate }) {
    const id = pageId(tokens);
    // Meta retired most reach/impression Page metrics in 2025-2026 in favour of
    // "media views". Unsupported metrics are skipped.
    const metricMap: Record<string, keyof DailyRow> = {
      page_media_view: "views",
      page_total_media_view_unique: "reach",
      page_post_engagements: "engagements",
      page_daily_follows_unique: "newFollowers",
    };
    const since = unixDayStart(startDate);
    const until = unixDayStart(endDate) + 86400;
    const entries = await fetchMetricsTolerant<InsightEntry>(Object.keys(metricMap), async (list) => {
      const data = await requestJson<{ data?: InsightEntry[] }>(
        "Facebook",
        withToken(
          graph(`/${id}/insights?metric=${list.join(",")}&period=day&since=${since}&until=${until}`),
          tokens.accessToken
        )
      );
      return data.data ?? [];
    });

    const rows = new Map<string, DailyRow>();
    for (const entry of entries) {
      const field = metricMap[entry.name];
      if (!field) continue;
      for (const v of entry.values ?? []) {
        if (!v.end_time) continue;
        const date = metaEndTimeToDate(v.end_time);
        if (date < startDate || date > endDate) continue;
        const row =
          rows.get(date) ?? ({ ...EMPTY_DAILY_METRICS, platform: "facebook", date } as DailyRow);
        (row as unknown as Record<string, number | null>)[field] =
          typeof v.value === "number" ? v.value : null;
        rows.set(date, row);
      }
    }
    return Array.from(rows.values()).sort((a, b) => a.date.localeCompare(b.date));
  },

  async fetchPosts(tokens, limit) {
    const id = pageId(tokens);
    const posts = await requestJson<{
      data?: {
        id: string;
        message?: string;
        created_time?: string;
        permalink_url?: string;
        full_picture?: string;
        shares?: { count?: number };
        reactions?: { summary?: { total_count?: number } };
        comments?: { summary?: { total_count?: number } };
      }[];
    }>(
      "Facebook",
      withToken(
        graph(
          `/${id}/posts?fields=id,message,created_time,permalink_url,full_picture,shares,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)&limit=${Math.min(
            limit,
            50
          )}`
        ),
        tokens.accessToken
      )
    );

    const out: PostRow[] = [];
    for (const p of posts.data ?? []) {
      let views: number | null = null;
      let reach: number | null = null;
      try {
        const ins = await fetchMetricsTolerant<InsightEntry>(
          ["post_media_view", "post_total_media_view_unique"],
          async (list) => {
            const data = await requestJson<{ data?: InsightEntry[] }>(
              "Facebook",
              withToken(graph(`/${p.id}/insights?metric=${list.join(",")}`), tokens.accessToken)
            );
            return data.data ?? [];
          }
        );
        const v = (name: string) => {
          const value = ins.find((e) => e.name === name)?.values?.[0]?.value;
          return typeof value === "number" ? value : null;
        };
        views = v("post_media_view");
        reach = v("post_total_media_view_unique");
      } catch {
        // insights not available for this post type
      }
      const likes = toNumber(p.reactions?.summary?.total_count);
      const comments = toNumber(p.comments?.summary?.total_count);
      const shares = toNumber(p.shares?.count) ?? 0;
      out.push({
        platform: "facebook",
        postId: p.id,
        url: p.permalink_url ?? null,
        title: (p.message ?? "").split("\n")[0].slice(0, 160),
        thumbnailUrl: p.full_picture ?? null,
        publishedAt: p.created_time ? new Date(p.created_time).toISOString() : new Date().toISOString(),
        mediaType: null,
        views,
        reach,
        likes,
        comments,
        shares,
        saves: null,
        engagements: null,
      });
    }
    return out;
  },
};
