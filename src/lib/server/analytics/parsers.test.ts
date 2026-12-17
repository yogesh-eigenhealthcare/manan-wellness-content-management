import { describe, expect, it } from "vitest";
import { parseClarity } from "./clarity";
import { normalizeBucket, normalizePropertyId } from "./config";
import { cellDate, cellNumber, csvRecords, decodeReport, parseCsv } from "./csv";
import { buildDailyRows, ga4Date, parseTotals, toBreakdownRows, type Ga4Report } from "./ga4";
import {
  monthsBetween,
  parseInstalls,
  parseRatings,
  parseReviews,
  parseStorePerformance,
  parseVitalRows,
} from "./playStore";

function utf16le(text: string): Uint8Array {
  const out = new Uint8Array(2 + text.length * 2);
  out[0] = 0xff;
  out[1] = 0xfe;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    out[2 + i * 2] = c & 0xff;
    out[3 + i * 2] = c >> 8;
  }
  return out;
}

describe("csv helpers", () => {
  it("decodes UTF-16LE Play reports and UTF-8 with BOM", () => {
    expect(decodeReport(utf16le("Date,X\n2026-12-01,1\n"))).toBe("Date,X\n2026-12-01,1\n");
    expect(decodeReport(new TextEncoder().encode("\ufeffa,b"))).toBe("a,b");
  });

  it("parses quoted fields, escaped quotes and CRLF", () => {
    expect(parseCsv('a,"b,c","d ""e"""\r\n1,2,3\r\n')).toEqual([
      ["a", "b,c", 'd "e"'],
      ["1", "2", "3"],
    ]);
  });

  it("normalizes headers and reads cells", () => {
    const [rec] = csvRecords("Date,Daily Device Installs,Peers' median\n11/7/2026,\"1,234\",43.5%\n");
    expect(rec).toEqual({ date: "11/7/2026", dailydeviceinstalls: "1,234", peersmedian: "43.5%" });
    expect(cellNumber(rec.dailydeviceinstalls)).toBe(1234);
    expect(cellNumber(rec.peersmedian)).toBe(43.5);
    expect(cellNumber("NA")).toBeNull();
    expect(cellNumber("-")).toBeNull();
    expect(cellDate(rec.date)).toBe("2026-11-07");
    expect(cellDate("20261201")).toBe("2026-12-01");
    expect(cellDate("2026-12-01")).toBe("2026-12-01");
  });
});

describe("config", () => {
  it("accepts bucket URIs and property ids in common forms", () => {
    expect(normalizeBucket("gs://pubsite_prod_rev_123/stats/installs/")).toBe("pubsite_prod_rev_123");
    expect(normalizeBucket("pubsite_prod_rev_123")).toBe("pubsite_prod_rev_123");
    expect(normalizePropertyId("properties/456")).toBe("456");
    expect(normalizePropertyId("G-EYJWSJ1GBT")).toBeNull();
  });
});

describe("GA4", () => {
  const totals: Ga4Report = {
    dimensionHeaders: [{ name: "date" }],
    metricHeaders: ["activeUsers", "newUsers", "sessions", "screenPageViews", "engagedSessions", "userEngagementDuration", "keyEvents"].map(
      (name) => ({ name })
    ),
    rows: [
      { dimensionValues: [{ value: "20261215" }], metricValues: ["10", "4", "12", "30", "8", "600", "2"].map((value) => ({ value })) },
      { dimensionValues: [{ value: "20261214" }], metricValues: ["5", "5", "6", "9", "3", "120", "0"].map((value) => ({ value })) },
    ],
  };
  const byPlatform: Ga4Report = {
    metricHeaders: [{ name: "activeUsers" }, { name: "sessions" }, { name: "screenPageViews" }],
    rows: [
      { dimensionValues: [{ value: "20261215" }, { value: "web" }], metricValues: [{ value: "7" }, { value: "8" }, { value: "20" }] },
      { dimensionValues: [{ value: "20261215" }, { value: "Android" }], metricValues: [{ value: "3" }, { value: "4" }, { value: "10" }] },
    ],
  };

  it("builds sorted daily rows with a platform split", () => {
    expect(ga4Date("20261215")).toBe("2026-12-15");
    const rows = buildDailyRows(totals, byPlatform);
    expect(rows.map((r) => r.date)).toEqual(["2026-12-14", "2026-12-15"]);
    expect(rows[1]).toMatchObject({ activeUsers: 10, pageViews: 30, engagementSeconds: 600, keyEvents: 2 });
    expect(rows[1].platforms).toEqual({
      web: { activeUsers: 7, sessions: 8, pageViews: 20 },
      android: { activeUsers: 3, sessions: 4, pageViews: 10 },
    });
    expect(rows[0].platforms).toBeUndefined();
  });

  it("parses breakdown lists and named-range totals", () => {
    const report: Ga4Report = {
      metricHeaders: [{ name: "sessions" }, { name: "activeUsers" }],
      rows: [
        { dimensionValues: [{ value: "Organic Search" }], metricValues: [{ value: "40" }, { value: "30" }] },
        { dimensionValues: [{ value: "" }], metricValues: [{ value: "2" }, { value: "2" }] },
        { dimensionValues: [{ value: "Email" }], metricValues: [{ value: "0" }, { value: "0" }] },
      ],
    };
    expect(toBreakdownRows(report, "sessions", "activeUsers")).toEqual([
      { key: "Organic Search", value: 40, users: 30 },
      { key: "(not set)", value: 2, users: 2 },
    ]);
    const t = parseTotals({
      metricHeaders: [{ name: "activeUsers" }, { name: "sessions" }],
      rows: [
        { dimensionValues: [{ value: "previous" }], metricValues: [{ value: "8" }, { value: "9" }] },
        { dimensionValues: [{ value: "current" }], metricValues: [{ value: "12" }, { value: "15" }] },
      ],
    });
    expect(t?.current).toMatchObject({ activeUsers: 12, sessions: 15, pageViews: null });
    expect(t?.previous).toMatchObject({ activeUsers: 8, sessions: 9 });
    expect(parseTotals({ rows: [] })).toBeNull();
  });
});

describe("Clarity", () => {
  it("reads traffic, engagement and frustration metrics", () => {
    const snap = parseClarity([
      { metricName: "Traffic", information: [{ totalSessionCount: "120", totalBotSessionCount: "4", distinctUserCount: "90", pagesPerSessionPercentage: 1.456 }] },
      { metricName: "ScrollDepth", information: [{ averageScrollDepth: 47.33 }] },
      { metricName: "EngagementTime", information: [{ totalTime: 1551, activeTime: 428 }] },
      { metricName: "RageClickCount", information: [{ sessionsCount: "120", sessionsWithMetricPercentage: 2.5, subTotal: "3" }] },
      { metricName: "DeadClickCount", information: [{ sessionsWithMetricPercentage: 10.04 }] },
    ]);
    expect(snap).toMatchObject({
      sessions: 120,
      botSessions: 4,
      distinctUsers: 90,
      pagesPerSession: 1.46,
      scrollDepth: 47.3,
      activeTimeSec: 4, // 428 total active seconds / 120 sessions
      rageClickPct: 2.5,
      deadClickPct: 10,
      quickbackPct: null,
    });
    expect(parseClarity({ error: "x" }).sessions).toBeNull();
  });
});

describe("Play Store", () => {
  it("lists the months covering a window", () => {
    expect(monthsBetween("2026-11-20", "2027-01-05")).toEqual(["202611", "202612", "202701"]);
  });

  it("parses installs and ratings overview reports", () => {
    const installs = parseInstalls(
      "Date,Package Name,Daily Device Installs,Daily Device Uninstalls,Daily Device Upgrades,Total User Installs,Daily User Installs,Daily User Uninstalls,Active Device Installs\n" +
        "2026-12-01,com.mananwellness.com,4,1,0,300,3,1,210\n"
    );
    expect(installs.get("2026-12-01")).toEqual({
      deviceInstalls: 4,
      deviceUninstalls: 1,
      userInstalls: 3,
      userUninstalls: 1,
      activeDevices: 210,
    });
    const ratings = parseRatings("Date,Package Name,Daily Average Rating,Total Average Rating\n2026-12-01,x,NA,4.62\n");
    expect(ratings.get("2026-12-01")).toEqual({ dailyRating: null, totalRating: 4.62 });
  });

  it("sums store performance rows per day and keeps the traffic source split", () => {
    const days = parseStorePerformance(
      "Date,Package name,Traffic source,Store listing acquisitions,Store listing visitors,Store listing conversion rate\n" +
        "2026-11-21,x,Google Play explore,0,3,0%\n" +
        "2026-11-21,x,Google Play search,1,1,100%\n" +
        "2026-11-22,x,Google Play explore,1,1,100%\n"
    );
    expect(days.get("2026-11-21")).toEqual({
      storeVisitors: 4,
      storeAcquisitions: 1,
      storeBySource: {
        "Google Play explore": { visitors: 3, acquisitions: 0 },
        "Google Play search": { visitors: 1, acquisitions: 1 },
      },
    });
    const byCountry = parseStorePerformance(
      "Date,Package name,Country / region,Store listing acquisitions,Store listing visitors\n2026-11-21,x,IN,2,5\n2026-11-21,x,US,0,1\n"
    );
    expect(byCountry.get("2026-11-21")).toMatchObject({ storeVisitors: 6, storeAcquisitions: 2, storeBySource: null });
  });

  it("parses vitals rows and reviews", () => {
    const vitals = parseVitalRows(
      {
        rows: [
          { startTime: { year: 2026, month: 12, day: 3 }, metrics: [{ metric: "crashRate", decimalValue: { value: "0.0125" } }] },
          { startTime: { year: 2026, month: 12, day: 4 }, metrics: [] },
        ],
      },
      "crashRate"
    );
    expect(vitals.get("2026-12-03")).toBe(0.0125);
    expect(vitals.get("2026-12-04")).toBeNull();

    const reviews = parseReviews({
      reviews: [
        {
          reviewId: "gp:1",
          authorName: "Asha",
          comments: [
            { userComment: { text: " Calming app ", starRating: 5, lastModified: { seconds: "1765800000" }, appVersionName: "1.4.0" } },
            { developerComment: { text: "Thank you!", lastModified: { seconds: "1765900000" } } },
          ],
        },
        { reviewId: "gp:2", comments: [] },
      ],
    });
    expect(reviews).toHaveLength(1);
    expect(reviews[0]).toMatchObject({
      reviewId: "gp:1",
      author: "Asha",
      rating: 5,
      text: "Calming app",
      appVersion: "1.4.0",
      replyText: "Thank you!",
    });
    expect(reviews[0].lastModified).toBe(new Date(1765800000 * 1000).toISOString());
  });
});
