import { EMPTY_DAILY_METRICS } from "@/types/social";
import { formBody, requestJson, toNumber } from "./http";
import { env, type DailyRow, type PlatformAdapter, type PostRow, type StoredTokens } from "./types";

// LinkedIn Community Management API (organization Page analytics). Requires
// LinkedIn's app review; see README.
const SCOPES = ["r_organization_social", "rw_organization_admin"];
const API = "https://api.linkedin.com/rest";

const apiVersion = () => process.env.LINKEDIN_API_VERSION?.trim() || "202611";

function headers(tokens: StoredTokens): RequestInit {
  return {
    headers: {
      Authorization: `Bearer ${tokens.accessToken}`,
      "LinkedIn-Version": apiVersion(),
      "X-Restli-Protocol-Version": "2.0.0",
    },
  };
}

function orgUrn(tokens: StoredTokens): string {
  const urn = tokens.extra.organizationUrn;
  if (!urn) throw new Error("LinkedIn organization missing. Reconnect LinkedIn.");
  return urn;
}

interface ShareStats {
  impressionCount?: number;
  uniqueImpressionsCount?: number;
  clickCount?: number;
  likeCount?: number;
  commentCount?: number;
  shareCount?: number;
}

function engagementFrom(s: ShareStats | undefined): number | null {
  if (!s) return null;
  return (s.clickCount ?? 0) + (s.likeCount ?? 0) + (s.commentCount ?? 0) + (s.shareCount ?? 0);
}

interface TokenResponse {
  access_token: string;
  expires_in?: number;
  refresh_token?: string;
}

export const linkedinAdapter: PlatformAdapter = {
  platform: "linkedin",
  requiredEnv: ["LINKEDIN_CLIENT_ID", "LINKEDIN_CLIENT_SECRET"],

  authorizeUrl({ state, redirectUri }) {
    const p = new URLSearchParams({
      response_type: "code",
      client_id: env("LINKEDIN_CLIENT_ID"),
      redirect_uri: redirectUri,
      scope: SCOPES.join(" "),
      state,
    });
    return `https://www.linkedin.com/oauth/v2/authorization?${p}`;
  },

  async exchangeCode({ code, redirectUri }) {
    const t = await requestJson<TokenResponse>("LinkedIn", "https://www.linkedin.com/oauth/v2/accessToken", {
      method: "POST",
      body: formBody({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: env("LINKEDIN_CLIENT_ID"),
        client_secret: env("LINKEDIN_CLIENT_SECRET"),
      }),
    });
    const tokens: StoredTokens = {
      accessToken: t.access_token,
      refreshToken: t.refresh_token ?? null,
      expiresAt: t.expires_in ? Date.now() + t.expires_in * 1000 : null,
      extra: {},
    };

    const configured = process.env.LINKEDIN_ORGANIZATION_ID?.trim();
    if (configured) {
      tokens.extra.organizationUrn = configured.startsWith("urn:")
        ? configured
        : `urn:li:organization:${configured}`;
    } else {
      const acls = await requestJson<{ elements?: { organization?: string }[] }>(
        "LinkedIn",
        `${API}/organizationAcls?q=roleAssignee&role=ADMINISTRATOR&state=APPROVED`,
        headers(tokens)
      );
      const urn = acls.elements?.find((e) => e.organization)?.organization;
      if (!urn) {
        throw new Error("This LinkedIn member is not an administrator of any Company Page.");
      }
      tokens.extra.organizationUrn = urn;
    }
    return tokens;
  },

  async refreshIfNeeded(tokens) {
    if (!tokens.expiresAt || tokens.expiresAt - Date.now() > 7 * 86400_000) return null;
    if (!tokens.refreshToken) {
      if (tokens.expiresAt < Date.now()) {
        throw new Error("LinkedIn access expired. Reconnect LinkedIn.");
      }
      return null;
    }
    const t = await requestJson<TokenResponse>("LinkedIn", "https://www.linkedin.com/oauth/v2/accessToken", {
      method: "POST",
      body: formBody({
        grant_type: "refresh_token",
        refresh_token: tokens.refreshToken,
        client_id: env("LINKEDIN_CLIENT_ID"),
        client_secret: env("LINKEDIN_CLIENT_SECRET"),
      }),
    });
    return {
      ...tokens,
      accessToken: t.access_token,
      refreshToken: t.refresh_token ?? tokens.refreshToken,
      expiresAt: t.expires_in ? Date.now() + t.expires_in * 1000 : tokens.expiresAt,
    };
  },

  async fetchAccount(tokens) {
    const urn = orgUrn(tokens);
    const id = urn.split(":").pop() ?? urn;
    const org = await requestJson<{ localizedName?: string; vanityName?: string }>(
      "LinkedIn",
      `${API}/organizations/${id}`,
      headers(tokens)
    );
    let followers: number | null = null;
    try {
      const size = await requestJson<{ firstDegreeSize?: number }>(
        "LinkedIn",
        `${API}/networkSizes/${encodeURIComponent(urn)}?edgeType=COMPANY_FOLLOWED_BY_MEMBER`,
        headers(tokens)
      );
      followers = toNumber(size.firstDegreeSize);
    } catch {
      followers = null;
    }
    return {
      accountId: urn,
      name: org.localizedName ?? "LinkedIn Page",
      handle: org.vanityName ?? null,
      profileUrl: org.vanityName
        ? `https://www.linkedin.com/company/${org.vanityName}/`
        : `https://www.linkedin.com/company/${id}/`,
      avatarUrl: null,
      followers,
    };
  },

  async fetchDaily(tokens, { startDate, endDate }) {
    const urn = encodeURIComponent(orgUrn(tokens));
    const start = Date.parse(`${startDate}T00:00:00Z`);
    const end = Date.parse(`${endDate}T00:00:00Z`) + 86400_000;
    const interval = `timeIntervals=(timeRange:(start:${start},end:${end}),timeGranularityType:DAY)`;

    const shares = await requestJson<{
      elements?: { timeRange?: { start: number }; totalShareStatistics?: ShareStats }[];
    }>(
      "LinkedIn",
      `${API}/organizationalEntityShareStatistics?q=organizationalEntity&organizationalEntity=${urn}&${interval}`,
      headers(tokens)
    );

    const rows = new Map<string, DailyRow>();
    const rowFor = (ms: number) => {
      const date = new Date(ms).toISOString().slice(0, 10);
      const row = rows.get(date) ?? ({ ...EMPTY_DAILY_METRICS, platform: "linkedin", date } as DailyRow);
      rows.set(date, row);
      return row;
    };

    for (const el of shares.elements ?? []) {
      if (!el.timeRange) continue;
      const s = el.totalShareStatistics ?? {};
      const row = rowFor(el.timeRange.start);
      row.views = toNumber(s.impressionCount);
      row.reach = toNumber(s.uniqueImpressionsCount);
      row.likes = toNumber(s.likeCount);
      row.comments = toNumber(s.commentCount);
      row.shares = toNumber(s.shareCount);
      row.engagements = engagementFrom(s);
    }

    try {
      const followers = await requestJson<{
        elements?: {
          timeRange?: { start: number };
          followerGains?: { organicFollowerGain?: number; paidFollowerGain?: number };
        }[];
      }>(
        "LinkedIn",
        `${API}/organizationalEntityFollowerStatistics?q=organizationalEntity&organizationalEntity=${urn}&${interval}`,
        headers(tokens)
      );
      for (const el of followers.elements ?? []) {
        if (!el.timeRange) continue;
        const g = el.followerGains ?? {};
        rowFor(el.timeRange.start).newFollowers =
          (g.organicFollowerGain ?? 0) + (g.paidFollowerGain ?? 0);
      }
    } catch {
      // follower statistics optional
    }
    return Array.from(rows.values()).sort((a, b) => a.date.localeCompare(b.date));
  },

  async fetchPosts(tokens, limit) {
    const urn = orgUrn(tokens);
    const posts = await requestJson<{
      elements?: { id: string; commentary?: string; publishedAt?: number; createdAt?: number }[];
    }>(
      "LinkedIn",
      `${API}/posts?author=${encodeURIComponent(urn)}&q=author&count=${Math.min(limit, 50)}&sortBy=LAST_MODIFIED`,
      headers(tokens)
    );
    const list = posts.elements ?? [];
    if (list.length === 0) return [];

    const stats = new Map<string, ShareStats>();
    const shareUrns = list.map((p) => p.id).filter((id) => id.startsWith("urn:li:share:"));
    const ugcUrns = list.map((p) => p.id).filter((id) => id.startsWith("urn:li:ugcPost:"));
    const loadStats = async (param: "shares" | "ugcPosts", urns: string[]) => {
      if (urns.length === 0) return;
      const listParam = `${param}=List(${urns.map(encodeURIComponent).join(",")})`;
      try {
        const data = await requestJson<{
          elements?: { share?: string; ugcPost?: string; totalShareStatistics?: ShareStats }[];
        }>(
          "LinkedIn",
          `${API}/organizationalEntityShareStatistics?q=organizationalEntity&organizationalEntity=${encodeURIComponent(
            urn
          )}&${listParam}`,
          headers(tokens)
        );
        for (const el of data.elements ?? []) {
          const key = el.share ?? el.ugcPost;
          if (key && el.totalShareStatistics) stats.set(key, el.totalShareStatistics);
        }
      } catch {
        // stats unavailable; posts still listed
      }
    };
    await loadStats("shares", shareUrns);
    await loadStats("ugcPosts", ugcUrns);

    return list.map((p): PostRow => {
      const s = stats.get(p.id);
      const ts = p.publishedAt ?? p.createdAt ?? Date.now();
      return {
        platform: "linkedin",
        postId: p.id,
        url: `https://www.linkedin.com/feed/update/${p.id}/`,
        title: (p.commentary ?? "").split("\n")[0].slice(0, 160),
        thumbnailUrl: null,
        publishedAt: new Date(ts).toISOString(),
        mediaType: null,
        views: s ? toNumber(s.impressionCount) ?? 0 : null,
        reach: s ? toNumber(s.uniqueImpressionsCount) : null,
        likes: s ? toNumber(s.likeCount) ?? 0 : null,
        comments: s ? toNumber(s.commentCount) ?? 0 : null,
        shares: s ? toNumber(s.shareCount) ?? 0 : null,
        saves: null,
        engagements: s ? engagementFrom(s) : null,
      };
    });
  },
};
