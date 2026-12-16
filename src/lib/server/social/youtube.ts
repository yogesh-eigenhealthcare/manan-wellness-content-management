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
    statistics?: { subscriberCount?: string; hiddenSubscriberCount?: boolean; viewCount?: string };
    contentDetails?: { relatedPlaylists?: { uploads?: string } };
  }[];
}

const API = "https://www.googleapis.com/youtube/v3";

/** Channel-ID mode: public stats read with YOUTUBE_API_KEY, no sign-in to the channel. */
export function isChannelIdMode(tokens: StoredTokens): boolean {
  return tokens.extra.mode === "channelId";
}

/** GET a YouTube Data API URL with either the API key or the OAuth token. */
function ytGet<T>(tokens: StoredTokens, url: string): Promise<T> {
  if (isChannelIdMode(tokens)) {
    const sep = url.includes("?") ? "&" : "?";
    return requestJson<T>("YouTube", `${url}${sep}key=${encodeURIComponent(env("YOUTUBE_API_KEY"))}`);
  }
  return requestJson<T>("YouTube", url, {
    headers: { Authorization: `Bearer ${tokens.accessToken}` },
  });
}

const auth = (t: StoredTokens) => ({ headers: { Authorization: `Bearer ${t.accessToken}` } });

async function myChannel(tokens: StoredTokens) {
  const query = isChannelIdMode(tokens)
    ? `id=${encodeURIComponent(tokens.extra.channelId ?? "")}`
    : "mine=true";
  const data = await ytGet<ChannelsResponse>(
    tokens,
    `${API}/channels?part=snippet,statistics,contentDetails&${query}`
  );
  const channel = data.items?.[0];
  if (!channel) {
    throw new Error(
      isChannelIdMode(tokens)
        ? "YouTube channel not found. Check the channel ID in Settings."
        : "No YouTube channel found for this Google account."
    );
  }
  return channel;
}

/**
 * Accepts a channel ID (UC...), an @handle, or a channel URL and returns the
 * lookup to use with channels.list.
 */
export function parseYouTubeChannelInput(raw: string): { id: string } | { handle: string } | null {
  const input = raw.trim();
  if (!input) return null;
  if (/^UC[A-Za-z0-9_-]{22}$/.test(input)) return { id: input };
  if (/^@[A-Za-z0-9._-]{3,100}$/.test(input)) return { handle: input };
  try {
    const url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
    const host = url.hostname.toLowerCase().replace(/^(www\.|m\.)/, "");
    if (host !== "youtube.com") return null;
    const channel = url.pathname.match(/^\/channel\/(UC[A-Za-z0-9_-]{22})/);
    if (channel) return { id: channel[1] };
    const handle = url.pathname.match(/^\/(@[A-Za-z0-9._-]{3,100})/);
    if (handle) return { handle: handle[1] };
  } catch {
    return null;
  }
  return null;
}

/** Looks up a public channel with the API key and returns its canonical ID. */
export async function resolveYouTubeChannelId(raw: string): Promise<string> {
  const parsed = parseYouTubeChannelInput(raw);
  if (!parsed) {
    throw new Error("Enter a channel ID (starts with UC), an @handle, or a youtube.com channel link.");
  }
  const query = "id" in parsed ? `id=${parsed.id}` : `forHandle=${encodeURIComponent(parsed.handle)}`;
  const data = await requestJson<ChannelsResponse>(
    "YouTube",
    `${API}/channels?part=id&${query}&key=${encodeURIComponent(env("YOUTUBE_API_KEY"))}`
  );
  const id = data.items?.[0]?.id;
  if (!id) throw new Error("No public YouTube channel matches that ID or handle.");
  return id;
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
    if (isChannelIdMode(tokens)) return null;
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
      lifetimeViews: toNumber(c.statistics?.viewCount),
    };
  },

  async fetchDaily(tokens, { startDate, endDate }) {
    // Daily analytics need the channel owner's sign-in. In channel-ID mode the
    // sync derives daily views from lifetime totals instead.
    if (isChannelIdMode(tokens)) return [];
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
    const list = await ytGet<{ items?: { contentDetails?: { videoId?: string } }[] }>(
      tokens,
      `${API}/playlistItems?part=contentDetails&maxResults=${Math.min(
        limit,
        50
      )}&playlistId=${encodeURIComponent(uploads)}`
    );
    const ids = (list.items ?? [])
      .map((i) => i.contentDetails?.videoId)
      .filter((v): v is string => Boolean(v));
    if (ids.length === 0) return [];
    const videos = await ytGet<{
      items?: {
        id: string;
        snippet?: {
          title?: string;
          publishedAt?: string;
          thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
        };
        statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
      }[];
    }>(tokens, `${API}/videos?part=snippet,statistics&id=${ids.join(",")}`);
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
