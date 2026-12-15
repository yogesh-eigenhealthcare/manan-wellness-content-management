import { describe, expect, it } from "vitest";
import { dateRange, engagementsOf, shiftDate, summarizeSocial } from "./insights";
import { EMPTY_DAILY_METRICS, type SocialAccount, type SocialDaily, type SocialPost } from "@/types/social";

function day(platform: SocialDaily["platform"], date: string, patch: Partial<SocialDaily>): SocialDaily {
  return { ...EMPTY_DAILY_METRICS, platform, date, ...patch };
}

function post(patch: Partial<SocialPost>): SocialPost {
  return {
    platform: "instagram",
    postId: "p",
    url: null,
    title: "",
    thumbnailUrl: null,
    publishedAt: "2026-12-10T10:00:00Z",
    mediaType: null,
    views: null,
    reach: null,
    likes: null,
    comments: null,
    shares: null,
    saves: null,
    engagements: null,
    contentItemId: null,
    ...patch,
  };
}

const account = (platform: SocialAccount["platform"], followers: number): SocialAccount => ({
  platform,
  accountId: "a",
  name: platform,
  handle: null,
  profileUrl: null,
  avatarUrl: null,
  followers,
  connectedByUid: "u",
  connectedByName: "U",
  connectedAt: null,
  lastSyncAt: null,
  lastSyncStatus: "ok",
  lastError: null,
});

describe("date helpers", () => {
  it("shifts across month boundaries", () => {
    expect(shiftDate("2026-12-01", -1)).toBe("2026-11-30");
    expect(shiftDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(dateRange("2026-12-03", 3)).toEqual(["2026-12-01", "2026-12-02", "2026-12-03"]);
  });
});

describe("engagementsOf", () => {
  it("prefers the reported total and otherwise sums parts", () => {
    expect(engagementsOf({ engagements: 9, likes: 1, comments: 1, shares: 1, saves: 1 })).toBe(9);
    expect(engagementsOf({ engagements: null, likes: 3, comments: null, shares: 2, saves: null })).toBe(5);
    expect(engagementsOf({ engagements: null, likes: null, comments: null, shares: null, saves: null })).toBeNull();
  });
});

describe("summarizeSocial", () => {
  const daily = [
    day("instagram", "2026-12-14", { views: 100, likes: 10, newFollowers: 5, followers: 1005 }),
    day("instagram", "2026-12-13", { views: 50, likes: 5, newFollowers: 3 }),
    day("instagram", "2026-12-12", { views: 40, likes: 4 }), // previous period
    day("youtube", "2026-12-14", { views: 200, engagements: 20, watchMinutes: 300 }),
    day("youtube", "2026-12-11", { views: 100, engagements: 5 }), // previous period
  ];
  const posts = [
    post({ postId: "a", publishedAt: "2026-12-14T08:00:00Z", views: 90, likes: 9, contentItemId: "i1" }),
    post({ postId: "b", publishedAt: "2026-12-13T08:00:00Z", views: 300, likes: 1, contentItemId: "i2" }),
    post({ postId: "c", publishedAt: "2026-12-01T08:00:00Z", views: 999 }),
    post({ platform: "youtube", postId: "y", publishedAt: "2026-12-14T08:00:00Z", views: 10 }),
  ];
  const accounts = [account("instagram", 1005), account("youtube", 400)];

  it("totals the current period and compares with the previous one", () => {
    const s = summarizeSocial({
      daily,
      posts,
      accounts,
      platforms: ["instagram", "youtube"],
      rangeDays: 2,
      endDate: "2026-12-14",
      contentItems: [
        { id: "i1", topicType: "Anxiety", format: "reel" },
        { id: "i2", topicType: "Stress", format: "reel" },
      ],
    });
    expect(s.rangeStart).toBe("2026-12-13");
    expect(s.views.current).toBe(350);
    expect(s.views.previous).toBe(140);
    expect(s.views.changePct).toBe(150);
    expect(s.engagements.current).toBe(35);
    expect(s.engagementRate.current).toBe(10);
    expect(s.followers.current).toBe(1405);
    expect(s.followers.previous).toBe(1397);
    expect(s.postsPublished.current).toBe(3);
    expect(s.watchMinutes).toBe(300);
    expect(s.topPosts.map((p) => p.postId)).toEqual(["b", "a", "y"]);
    expect(s.byTopic.map((t) => t.key)).toEqual(["Stress", "Anxiety"]);
    expect(s.byFormat).toEqual([{ key: "reel", posts: 2, views: 390, engagements: 10 }]);
    expect(s.viewsSeries).toHaveLength(2);
    expect(s.viewsSeries[1].values).toEqual({ instagram: 100, youtube: 200 });
  });

  it("filters to one platform", () => {
    const s = summarizeSocial({
      daily,
      posts,
      accounts,
      platforms: ["youtube"],
      rangeDays: 2,
      endDate: "2026-12-14",
    });
    expect(s.views.current).toBe(200);
    expect(s.followers.current).toBe(400);
    expect(s.followers.previous).toBeNull();
    expect(s.platformRows).toEqual([
      { platform: "youtube", followers: 400, views: 200, engagements: 20, engagementRate: 10, posts: 1 },
    ]);
  });
});
