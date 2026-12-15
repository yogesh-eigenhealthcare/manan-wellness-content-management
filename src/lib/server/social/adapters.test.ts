import { afterEach, describe, expect, it, vi } from "vitest";
import { metaEndTimeToDate } from "./http";
import { facebookAdapter } from "./facebook";
import { fetchMetricsTolerant } from "./metaTolerant";
import { SocialApiError } from "./http";
import { youtubeAdapter } from "./youtube";
import type { StoredTokens } from "./types";

const tokens: StoredTokens = { accessToken: "t", refreshToken: null, expiresAt: null, extra: { pageId: "p1" } };

function mockFetch(handler: (url: string) => unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const body = handler(String(url));
      return new Response(JSON.stringify(body), { status: 200 });
    })
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("meta helpers", () => {
  it("maps Meta end_time to the day it covers", () => {
    expect(metaEndTimeToDate("2026-12-14T08:00:00+0000")).toBe("2026-12-13");
    expect(metaEndTimeToDate("2026-12-15T07:00:00+0000")).toBe("2026-12-14");
  });

  it("falls back to one request per metric when a metric is rejected", async () => {
    const calls: string[][] = [];
    const out = await fetchMetricsTolerant(["a", "b", "c"], async (list) => {
      calls.push(list);
      if (list.includes("b")) throw new SocialApiError("Facebook", 400, "bad metric");
      return list.map((name) => ({ name }));
    });
    expect(out.map((o) => o.name)).toEqual(["a", "c"]);
    expect(calls).toEqual([["a", "b", "c"], ["a"], ["b"], ["c"]]);
  });
});

describe("youtubeAdapter.fetchDaily", () => {
  it("maps analytics rows by column name", async () => {
    mockFetch(() => ({
      columnHeaders: [
        { name: "day" },
        { name: "views" },
        { name: "estimatedMinutesWatched" },
        { name: "likes" },
        { name: "comments" },
        { name: "shares" },
        { name: "subscribersGained" },
        { name: "subscribersLost" },
      ],
      rows: [["2026-12-13", 120, 300, 10, 2, 1, 5, 1]],
    }));
    const rows = await youtubeAdapter.fetchDaily(tokens, { startDate: "2026-12-13", endDate: "2026-12-13" });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      platform: "youtube",
      date: "2026-12-13",
      views: 120,
      watchMinutes: 300,
      likes: 10,
      newFollowers: 4,
    });
  });
});

describe("facebookAdapter.fetchDaily", () => {
  it("groups metric series by day and skips days outside the window", async () => {
    mockFetch(() => ({
      data: [
        {
          name: "page_media_view",
          values: [
            { value: 50, end_time: "2026-12-13T08:00:00+0000" },
            { value: 70, end_time: "2026-12-14T08:00:00+0000" },
          ],
        },
        { name: "page_post_engagements", values: [{ value: 9, end_time: "2026-12-14T08:00:00+0000" }] },
      ],
    }));
    const rows = await facebookAdapter.fetchDaily(tokens, { startDate: "2026-12-13", endDate: "2026-12-14" });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ date: "2026-12-13", views: 70, engagements: 9 });
  });
});

describe("YouTube channel ID mode", () => {
  it("parses channel IDs, handles and links", async () => {
    const { parseYouTubeChannelInput } = await import("./youtube");
    expect(parseYouTubeChannelInput("UCabcdefghijklmnopqrstuv")).toEqual({ id: "UCabcdefghijklmnopqrstuv" });
    expect(parseYouTubeChannelInput(" @MananWellness ")).toEqual({ handle: "@MananWellness" });
    expect(parseYouTubeChannelInput("https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv/videos")).toEqual({
      id: "UCabcdefghijklmnopqrstuv",
    });
    expect(parseYouTubeChannelInput("youtube.com/@manan.wellness")).toEqual({ handle: "@manan.wellness" });
    expect(parseYouTubeChannelInput("https://example.com/@x")).toBeNull();
    expect(parseYouTubeChannelInput("not a channel")).toBeNull();
  });

  it("reads public stats with the API key and skips daily analytics", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", "test-key");
    const urls: string[] = [];
    mockFetch((url) => {
      urls.push(url);
      return {
        items: [
          {
            id: "UCabcdefghijklmnopqrstuv",
            snippet: { title: "Manan Wellness", customUrl: "@mananwellness" },
            statistics: { subscriberCount: "1200", viewCount: "50000" },
          },
        ],
      };
    });
    const t: StoredTokens = {
      accessToken: "",
      refreshToken: null,
      expiresAt: null,
      extra: { mode: "channelId", channelId: "UCabcdefghijklmnopqrstuv" },
    };
    expect(await youtubeAdapter.refreshIfNeeded(t)).toBeNull();
    expect(await youtubeAdapter.fetchDaily(t, { startDate: "2026-12-01", endDate: "2026-12-14" })).toEqual([]);
    const account = await youtubeAdapter.fetchAccount(t);
    expect(account).toMatchObject({ name: "Manan Wellness", followers: 1200, lifetimeViews: 50000 });
    expect(urls[0]).toContain("id=UCabcdefghijklmnopqrstuv");
    expect(urls[0]).toContain("key=test-key");
    expect(urls[0]).not.toContain("mine=true");
    vi.unstubAllEnvs();
  });
});
