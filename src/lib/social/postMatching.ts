import type { SocialPlatform } from "@/types/social";

function safeUrl(raw: string | null | undefined): URL | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();
  try {
    return new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
}

function bareHost(url: URL): string {
  return url.hostname.toLowerCase().replace(/^(www\.|m\.|mobile\.|web\.)/, "");
}

/**
 * Reduces a post URL to a stable "platform:id" key so a link pasted into the
 * studio ("Mark posted") can be matched to the post the platform API returns.
 * Returns null when the URL is not a recognisable post link.
 */
export function canonicalPostKey(raw: string | null | undefined): string | null {
  const url = safeUrl(raw);
  if (!url) return null;
  const host = bareHost(url);
  const path = url.pathname.replace(/\/+$/, "");

  if (host === "instagram.com" || host === "instagr.am") {
    const m = path.match(/^\/(?:[^/]+\/)?(?:reel|reels|p|tv)\/([A-Za-z0-9_-]+)/);
    return m ? `instagram:${m[1]}` : null;
  }

  if (host === "youtu.be") {
    const id = path.split("/")[1];
    return id ? `youtube:${id}` : null;
  }
  if (host === "youtube.com" || host === "music.youtube.com") {
    const v = url.searchParams.get("v");
    if (v) return `youtube:${v}`;
    const m = path.match(/^\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{6,})/);
    return m ? `youtube:${m[1]}` : null;
  }

  if (host === "facebook.com" || host === "fb.com" || host === "fb.watch") {
    const storyId = url.searchParams.get("story_fbid") || url.searchParams.get("fbid");
    if (storyId) return `facebook:${storyId}`;
    const videoId = url.searchParams.get("v");
    if (videoId) return `facebook:${videoId}`;
    const m = path.match(/\/(?:posts|videos|reel|reels|photos|permalink)\/(?:[^/]+\/)*?([A-Za-z0-9]+)$/);
    if (m) return `facebook:${m[1]}`;
    return null;
  }

  if (host === "linkedin.com") {
    const decoded = decodeURIComponent(path);
    const urn = decoded.match(/urn:li:(?:share|ugcPost|activity):(\d+)/);
    if (urn) return `linkedin:${urn[1]}`;
    const activity = decoded.match(/activity-(\d+)/);
    return activity ? `linkedin:${activity[1]}` : null;
  }

  return null;
}

/** Platform a URL belongs to, or null if not one of the supported networks. */
export function platformForUrl(raw: string | null | undefined): SocialPlatform | null {
  const key = canonicalPostKey(raw);
  if (!key) return null;
  return key.split(":")[0] as SocialPlatform;
}

/**
 * Key for a post returned by a platform API. Facebook post ids look like
 * "{pageId}_{postId}", so only the part after the underscore is used, which is
 * what appears in most permalink formats.
 */
export function apiPostKey(platform: SocialPlatform, postId: string, url: string | null): string[] {
  const keys = new Set<string>();
  const fromUrl = canonicalPostKey(url);
  if (fromUrl) keys.add(fromUrl);
  if (platform === "facebook") {
    const tail = postId.includes("_") ? postId.split("_").pop() : postId;
    if (tail) keys.add(`facebook:${tail}`);
  } else if (platform === "linkedin") {
    const digits = postId.match(/(\d+)$/);
    if (digits) keys.add(`linkedin:${digits[1]}`);
  } else {
    keys.add(`${platform}:${postId}`);
  }
  return Array.from(keys);
}

/** Builds a lookup from canonical post key to studio content item id. */
export function buildPublishedUrlIndex(
  items: { id: string; publishedUrl?: string | null }[]
): Map<string, string> {
  const index = new Map<string, string>();
  for (const item of items) {
    const key = canonicalPostKey(item.publishedUrl);
    if (key && !index.has(key)) index.set(key, item.id);
  }
  return index;
}

export function matchContentItem(
  index: Map<string, string>,
  platform: SocialPlatform,
  postId: string,
  url: string | null
): string | null {
  for (const key of apiPostKey(platform, postId, url)) {
    const hit = index.get(key);
    if (hit) return hit;
  }
  return null;
}
