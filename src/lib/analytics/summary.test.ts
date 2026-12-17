import { describe, expect, it } from "vitest";
import type { AnalyticsBreakdown, AnalyticsDaily } from "@/types/analytics";
import { formatDuration, summarizePlay, summarizeWeb } from "./summary";

const web = (date: string, patch: Partial<AnalyticsDaily>): AnalyticsDaily => ({ source: "app", date, ...patch });
const play = (date: string, patch: Partial<AnalyticsDaily>): AnalyticsDaily => ({ source: "playstore", date, ...patch });

describe("summarizeWeb", () => {
  const daily: AnalyticsDaily[] = [
    web("2026-12-13", { activeUsers: 2, sessions: 2 }),
    web("2026-12-15", {
      activeUsers: 10,
      sessions: 12,
      engagedSessions: 6,
      engagementSeconds: 300,
      platforms: { web: { activeUsers: 7, sessions: 8, pageViews: 9 }, android: { activeUsers: 3, sessions: 4, pageViews: 5 } },
      clarity: {
        sessions: 20, botSessions: 0, distinctUsers: 15, pagesPerSession: 2, scrollDepth: 50, activeTimeSec: 40,
        rageClickPct: 2, deadClickPct: 4, quickbackPct: 1, excessiveScrollPct: 0, scriptErrorPct: 0, errorClickPct: 0,
      },
    }),
    web("2026-12-16", { activeUsers: 4, sessions: 4, engagedSessions: 2, engagementSeconds: 100 }),
    { source: "website", date: "2026-12-16", activeUsers: 999 },
  ];

  it("falls back to summed daily rows and compares with the previous period", () => {
    const s = summarizeWeb({ source: "app", daily, breakdown: null, rangeDays: 2, endDate: "2026-12-16" });
    expect(s.rangeStart).toBe("2026-12-15");
    expect(s.exactUsers).toBe(false);
    expect(s.users).toEqual({ current: 14, previous: 2, changePct: 600 });
    expect(s.engagementRate.current).toBe(50);
    expect(s.avgEngagementSec.current).toBe(29);
    expect(s.platforms.map((p) => p.key)).toEqual(["web", "android"]);
    expect(s.series[0].values).toMatchObject({ users: 10, "platform:web": 7, "platform:android": 3 });
    expect(s.series[1].values["platform:web"]).toBeNull();
    expect(s.clarity).toMatchObject({ days: 1, sessions: 20, rageClickPct: 2 });
  });

  it("prefers exact GA4 range totals when a breakdown exists", () => {
    const metrics = { activeUsers: 11, newUsers: 5, sessions: 16, pageViews: 40, engagedSessions: 8, engagementSeconds: 440, keyEvents: 1 };
    const breakdown = {
      totals: { current: metrics, previous: { ...metrics, activeUsers: 10 } },
    } as AnalyticsBreakdown;
    const s = summarizeWeb({ source: "app", daily, breakdown, rangeDays: 2, endDate: "2026-12-16" });
    expect(s.exactUsers).toBe(true);
    expect(s.users).toEqual({ current: 11, previous: 10, changePct: 10 });
    expect(s.avgEngagementSec.current).toBe(40);
  });
});

describe("summarizePlay", () => {
  it("summarizes installs, store listing, audience and vitals", () => {
    const s = summarizePlay({
      rangeDays: 2,
      endDate: "2026-12-10",
      daily: [
        play("2026-12-08", { userInstalls: 2, activeDevices: 100, storeVisitors: 10, storeAcquisitions: 2, crashRate: 0.02 }),
        play("2026-12-09", {
          userInstalls: 3, userUninstalls: 1, activeDevices: 102, storeVisitors: 8, storeAcquisitions: 4, totalRating: 4.6,
          crashRate: 0.01, storeBySource: { "Google Play search": { visitors: 6, acquisitions: 4 }, "Google Play explore": { visitors: 2, acquisitions: 0 } },
        }),
        play("2026-12-10", { deviceInstalls: 1, crashRate: 0.03 }),
      ],
    });
    expect(s.installs).toEqual({ current: 4, previous: 2, changePct: 100 });
    expect(s.uninstalls.current).toBe(1);
    expect(s.installedAudience).toMatchObject({ current: 102, previous: 100 });
    expect(s.storeConversion.current).toBe(50);
    expect(s.storeConversion.previous).toBe(20);
    expect(s.rating).toBe(4.6);
    expect(s.crashRatePct.current).toBe(2);
    expect(s.bySource[0]).toEqual({ key: "Google Play search", visitors: 6, acquisitions: 4, conversionPct: 66.7 });
    expect(s.latestDate).toBe("2026-12-10");
    expect(s.installSeries.map((p) => p.values.installs)).toEqual([3, 1]);
  });

  it("reports no data when nothing has synced", () => {
    expect(summarizePlay({ rangeDays: 7, endDate: "2026-12-10", daily: [] }).hasData).toBe(false);
  });
});

describe("formatDuration", () => {
  it("formats seconds", () => {
    expect(formatDuration(null)).toBe("–");
    expect(formatDuration(42)).toBe("42s");
    expect(formatDuration(125)).toBe("2m 5s");
    expect(formatDuration(120)).toBe("2m");
  });
});
