import { EMPTY_DAILY_METRICS } from "@/types/social";
import { dateRange } from "@/lib/social/insights";
import { META_GRAPH_VERSION, formBody, metaEndTimeToDate, requestJson, toNumber, unixDayStart } from "./http";
import { fetchMetricsTolerant } from "./metaTolerant";
import { env, type DailyRow, type PlatformAdapter, type PostRow, type StoredTokens } from "./types";

// Instagram API with Instagram Login (Business or Creator accounts).
const SCOPES = ["instagram_business_basic", "instagram_business_manage_insights"];
const graph = (path: string) => `https://graph.instagram.com/${META_GRAPH_VERSION()}${path}`;

interface InsightEntry {
  name: string;
  total_value?: { value?: number };
  values?: { value?: number; end_time?: string }[];
}

function userId(tokens: StoredTokens): string {
  const id = tokens.extra.userId;
  if (!id) throw new Error("Instagram account id missing. Reconnect Instagram.");
  return id;
}

const withToken = (url: string, tokens: StoredTokens) =>
  `${url}${url.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(tokens.accessToken)}`;

export const instagramAdapter: PlatformAdapter = {
  platform: "instagram",
  requiredEnv: ["INSTAGRAM_APP_ID", "INSTAGRAM_APP_SECRET"],

  authorizeUrl({ state, redirectUri }) {
    const p = new URLSearchParams({
      client_id: env("INSTAGRAM_APP_ID"),
      redirect_uri: redirectUri,
      response_type: "code",
      scope: SCOPES.join(","),
      state,
    });
    return `https://www.instagram.com/oauth/authorize?${p}`;
  },

  async exchangeCode({ code, redirectUri }) {
    const short = await requestJson<
      { access_token?: string; user_id?: number | string; data?: { access_token: string; user_id: string }[] }
    >("Instagram", "https://api.instagram.com/oauth/access_token", {
      method: "POST",
      body: formBody({
        client_id: env("INSTAGRAM_APP_ID"),
        client_secret: env("INSTAGRAM_APP_SECRET"),
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
        code: code.replace(/#_$/, ""),
      }),
    });
    const shortToken = short.access_token ?? short.data?.[0]?.access_token;
    if (!shortToken) throw new Error("Instagram did not return an access token.");

    const long = await requestJson<{ access_token: string; expires_in?: number }>(
      "Instagram",
      `https://graph.instagram.com/access_token?${new URLSearchParams({
        grant_type: "ig_exchange_token",
        client_secret: env("INSTAGRAM_APP_SECRET"),
        access_token: shortToken,
      })}`
    );
    const tokens: StoredTokens = {
      accessToken: long.access_token,
      refreshToken: null,
      expiresAt: long.expires_in ? Date.now() + long.expires_in * 1000 : null,
      extra: {},
    };
    const me = await requestJson<{ user_id?: string; id?: string }>(
      "Instagram",
      withToken(graph("/me?fields=user_id,username"), tokens)
    );
    tokens.extra.userId = String(me.user_id ?? me.id ?? "");
    return tokens;
  },

  async refreshIfNeeded(tokens) {
    // Long-lived tokens last 60 days; refresh once fewer than 20 days remain.
    if (!tokens.expiresAt || tokens.expiresAt - Date.now() > 20 * 86400_000) return null;
    if (tokens.expiresAt < Date.now()) {
      throw new Error("Instagram access expired. Reconnect Instagram.");
    }
    const t = await requestJson<{ access_token: string; expires_in?: number }>(
      "Instagram",
      `https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(
        tokens.accessToken
      )}`
    );
    return {
      ...tokens,
      accessToken: t.access_token,
      expiresAt: t.expires_in ? Date.now() + t.expires_in * 1000 : tokens.expiresAt,
    };
  },

  async fetchAccount(tokens) {
    const me = await requestJson<{
      user_id?: string;
      id?: string;
      username?: string;
      name?: string;
      profile_picture_url?: string;
      followers_count?: number;
    }>(
      "Instagram",
      withToken(graph("/me?fields=user_id,username,name,profile_picture_url,followers_count"), tokens)
    );
    const handle = me.username ?? null;
    return {
      accountId: String(me.user_id ?? me.id ?? userId(tokens)),
      name: me.name || handle || "Instagram account",
      handle: handle ? `@${handle}` : null,
      profileUrl: handle ? `https://www.instagram.com/${handle}/` : null,
      avatarUrl: me.profile_picture_url ?? null,
      followers: toNumber(me.followers_count),
    };
  },

  async fetchDaily(tokens, { startDate, endDate }) {
    const id = userId(tokens);
    const metrics = ["views", "reach", "total_interactions", "likes", "comments", "shares", "saves"];
    const rows: DailyRow[] = [];

    for (const date of dateRange(endDate, Math.round((Date.parse(endDate) - Date.parse(startDate)) / 86400_000) + 1)) {
      const since = unixDayStart(date);
      const until = since + 86400;
      const entries = await fetchMetricsTolerant<InsightEntry>(metrics, async (list) => {
        const data = await requestJson<{ data?: InsightEntry[] }>(
          "Instagram",
          withToken(
            graph(
              `/${id}/insights?metric=${list.join(",")}&period=day&metric_type=total_value&since=${since}&until=${until}`
            ),
            tokens
          )
        );
        return data.data ?? [];
      });
      const val = (name: string) =>
        toNumber(entries.find((e) => e.name === name)?.total_value?.value);
      rows.push({
        ...EMPTY_DAILY_METRICS,
        platform: "instagram",
        date,
        views: val("views"),
        reach: val("reach"),
        engagements: val("total_interactions"),
        likes: val("likes"),
        comments: val("comments"),
        shares: val("shares"),
        saves: val("saves"),
      });
    }

    // New followers per day (time series; Meta only keeps the last 30 days and
    // needs 100+ followers). Optional, so failures are ignored.
    try {
      const data = await requestJson<{ data?: InsightEntry[] }>(
        "Instagram",
        withToken(
          graph(
            `/${id}/insights?metric=follower_count&period=day&since=${unixDayStart(startDate)}&until=${
              unixDayStart(endDate) + 86400
            }`
          ),
          tokens
        )
      );
      for (const v of data.data?.[0]?.values ?? []) {
        if (!v.end_time) continue;
        const row = rows.find((r) => r.date === metaEndTimeToDate(v.end_time!));
        if (row) row.newFollowers = toNumber(v.value);
      }
    } catch {
      // follower_count unavailable for this account
    }
    return rows;
  },

  async fetchPosts(tokens, limit) {
    const media = await requestJson<{
      data?: {
        id: string;
        caption?: string;
        media_type?: string;
        media_product_type?: string;
        permalink?: string;
        thumbnail_url?: string;
        media_url?: string;
        timestamp?: string;
        like_count?: number;
        comments_count?: number;
      }[];
    }>(
      "Instagram",
      withToken(
        graph(
          `/me/media?fields=id,caption,media_type,media_product_type,permalink,thumbnail_url,media_url,timestamp,like_count,comments_count&limit=${Math.min(
            limit,
            50
          )}`
        ),
        tokens
      )
    );

    const out: PostRow[] = [];
    for (const m of media.data ?? []) {
      const entries = await fetchMetricsTolerant<InsightEntry>(
        ["views", "reach", "likes", "comments", "shares", "saved", "total_interactions"],
        async (list) => {
          const data = await requestJson<{ data?: InsightEntry[] }>(
            "Instagram",
            withToken(graph(`/${m.id}/insights?metric=${list.join(",")}`), tokens)
          );
          return data.data ?? [];
        }
      ).catch(() => [] as InsightEntry[]);
      const val = (name: string) => {
        const e = entries.find((x) => x.name === name);
        return toNumber(e?.values?.[0]?.value ?? e?.total_value?.value);
      };
      out.push({
        platform: "instagram",
        postId: m.id,
        url: m.permalink ?? null,
        title: (m.caption ?? "").split("\n")[0].slice(0, 160),
        thumbnailUrl: m.thumbnail_url ?? (m.media_type === "VIDEO" ? null : m.media_url ?? null),
        publishedAt: m.timestamp ? new Date(m.timestamp).toISOString() : new Date().toISOString(),
        mediaType: (m.media_product_type ?? m.media_type ?? "").toLowerCase() || null,
        views: val("views"),
        reach: val("reach"),
        likes: val("likes") ?? toNumber(m.like_count),
        comments: val("comments") ?? toNumber(m.comments_count),
        shares: val("shares"),
        saves: val("saved"),
        engagements: val("total_interactions"),
      });
    }
    return out;
  },
};
