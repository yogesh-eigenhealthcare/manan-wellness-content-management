import { EMPTY_DAILY_METRICS } from "@/types/social";
import { formBody, requestJson, toNumber } from "./http";
import { env, type DailyRow, type PlatformAdapter, type PostRow, type StoredTokens } from "./types";

const SCOPES = [
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/yt-analytics.readonly",
];

interface GoogleTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
}

interface ChannelsResponse {
  items?: {
    id: string;
    snippet?: { title?: string; customUrl?: string; thumbnails?: { default?: { url?: string } } };
    statistics?: { subscriberCount?: string; hiddenSubscriberCount?: boolean };
    contentDetails?: { relatedPlaylists?: { uploads?: string } };
  }[];
}

const auth = (t: StoredTokens) => ({ headers: { Authorization: `Bearer ${t.accessToken}` } });

async function myChannel(tokens: StoredTokens) {
  const data = await requestJson<ChannelsResponse>(
    "YouTube",
    "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true",
    auth(tokens)
  );
  const channel = data.items?.[0];
  if (!channel) throw new Error("No YouTube channel found for this Google account.");
  return channel;
}

export const youtubeAdapter: PlatformAdapter = {
  platform: "youtube",
  requiredEnv: ["YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET"],

  authorizeUrl({ state, redirectUri }) {
    const p = new URLSearchParams({
      client_id: env("YOUTUBE_CLIENT_ID"),
      redirect_uri: redirectUri,
      response_type: "code",
      scope: SCOPES.join(" "),
      access_type: "offline",
      prompt: "consent",
      include_granted_scopes: "true",
      state,
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
  },

  async exchangeCode({ code, redirectUri }) {
    const t = await requestJson<GoogleTokenResponse>("YouTube", "https://oauth2.googleapis.com/token", {
      method: "POST",
      body: formBody({
        code,
        client_id: env("YOUTUBE_CLIENT_ID"),
        client_secret: env("YOUTUBE_CLIENT_SECRET"),
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });
    return {
      accessToken: t.access_token,
      refreshToken: t.refresh_token ?? null,
      expiresAt: t.expires_in ? Date.now() + t.expires_in * 1000 : null,
      extra: {},
    };
  },

  async refreshIfNeeded(tokens) {
    if (tokens.expiresAt && tokens.expiresAt - Date.now() > 120_000) return null;
    if (!tokens.refreshToken) {
      throw new Error("YouTube access expired and no refresh token is stored. Reconnect YouTube.");
    }
    const t = await requestJson<GoogleTokenResponse>("YouTube", "https://oauth2.googleapis.com/token", {
      method: "POST",
      body: formBody({
        client_id: env("YOUTUBE_CLIENT_ID"),
        client_secret: env("YOUTUBE_CLIENT_SECRET"),
        refresh_token: tokens.refreshToken,
        grant_type: "refresh_token",
      }),
    });
    return {
      ...tokens,
      accessToken: t.access_token,
      refreshToken: t.refresh_token ?? tokens.refreshToken,
      expiresAt: t.expires_in ? Date.now() + t.expires_in * 1000 : null,
    };
  },

  async fetchAccount(tokens) {
    const c = await myChannel(tokens);
    const handle = c.snippet?.customUrl ?? null;
    return {
      accountId: c.id,
      name: c.snippet?.title ?? "YouTube channel",
      handle,
      profileUrl: handle
        ? `https://www.youtube.com/${handle.startsWith("@") ? handle : `@${handle}`}`
        : `https://www.youtube.com/channel/${c.id}`,
      avatarUrl: c.snippet?.thumbnails?.default?.url ?? null,
      followers: c.statistics?.hiddenSubscriberCount ? null : toNumber(c.statistics?.subscriberCount),
    };
  },

  async fetchDaily(tokens, { startDate, endDate }) {
    const metrics = [
      "views",
      "estimatedMinutesWatched",
      "likes",
      "comments",
      "shares",
      "subscribersGained",
      "subscribersLost",
    ];
    const p = new URLSearchParams({
      ids: "channel==MINE",
      startDate,
      endDate,
      metrics: metrics.join(","),
      dimensions: "day",
      sort: "day",
    });
    const data = await requestJson<{
      columnHeaders?: { name: string }[];
      rows?: (string | number)[][];
    }>("YouTube", `https://youtubeanalytics.googleapis.com/v2/reports?${p}`, auth(tokens));

    const cols = (data.columnHeaders ?? []).map((h) => h.name);
    const idx = (name: string) => cols.indexOf(name);
    return (data.rows ?? []).map((row): DailyRow => {
      const get = (name: string) => (idx(name) >= 0 ? toNumber(row[idx(name)]) : null);
      const gained = get("subscribersGained");
      const lost = get("subscribersLost");
      return {
        ...EMPTY_DAILY_METRICS,
        platform: "youtube",
        date: String(row[idx("day")]),
        views: get("views"),
        watchMinutes: get("estimatedMinutesWatched"),
        likes: get("likes"),
        comments: get("comments"),
        shares: get("shares"),
        newFollowers: gained !== null || lost !== null ? (gained ?? 0) - (lost ?? 0) : null,
      };
    });
  },

  async fetchPosts(tokens, limit) {
    const c = await myChannel(tokens);
    const uploads = c.contentDetails?.relatedPlaylists?.uploads;
    if (!uploads) return [];
    const list = await requestJson<{ items?: { contentDetails?: { videoId?: string } }[] }>(
      "YouTube",
      `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&maxResults=${Math.min(
        limit,
        50
      )}&playlistId=${encodeURIComponent(uploads)}`,
      auth(tokens)
    );
    const ids = (list.items ?? [])
      .map((i) => i.contentDetails?.videoId)
      .filter((v): v is string => Boolean(v));
    if (ids.length === 0) return [];
    const videos = await requestJson<{
      items?: {
        id: string;
        snippet?: {
          title?: string;
          publishedAt?: string;
          thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
        };
        statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
      }[];
    }>(
      "YouTube",
      `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${ids.join(",")}`,
      auth(tokens)
    );
    return (videos.items ?? []).map((v): PostRow => {
      const likes = toNumber(v.statistics?.likeCount);
      const comments = toNumber(v.statistics?.commentCount);
      return {
        platform: "youtube",
        postId: v.id,
        url: `https://www.youtube.com/watch?v=${v.id}`,
        title: v.snippet?.title ?? "",
        thumbnailUrl: v.snippet?.thumbnails?.medium?.url ?? v.snippet?.thumbnails?.default?.url ?? null,
        publishedAt: v.snippet?.publishedAt ?? new Date().toISOString(),
        mediaType: "video",
        views: toNumber(v.statistics?.viewCount),
        reach: null,
        likes,
        comments,
        shares: null,
        saves: null,
        engagements: null,
      };
    });
  },
};
