import { describe, expect, it } from "vitest";
import {
  buildPublishedUrlIndex,
  canonicalPostKey,
  matchContentItem,
  platformForUrl,
} from "./postMatching";

describe("canonicalPostKey", () => {
  it("normalises Instagram reel, post and profile-scoped links", () => {
    expect(canonicalPostKey("https://www.instagram.com/reel/DXwOOyhTirX/?igsh=abc")).toBe(
      "instagram:DXwOOyhTirX"
    );
    expect(canonicalPostKey("instagram.com/p/ABC123")).toBe("instagram:ABC123");
    expect(canonicalPostKey("https://www.instagram.com/mananwellness/reel/XYZ_9/")).toBe(
      "instagram:XYZ_9"
    );
    expect(canonicalPostKey("https://www.instagram.com/mananwellness/")).toBeNull();
  });

  it("normalises YouTube watch, short and youtu.be links", () => {
    expect(canonicalPostKey("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10")).toBe(
      "youtube:dQw4w9WgXcQ"
    );
    expect(canonicalPostKey("https://youtube.com/shorts/abcDEF12345")).toBe(
      "youtube:abcDEF12345"
    );
    expect(canonicalPostKey("https://youtu.be/dQw4w9WgXcQ")).toBe("youtube:dQw4w9WgXcQ");
  });

  it("normalises Facebook post and reel links", () => {
    expect(
      canonicalPostKey("https://www.facebook.com/mananwellness/posts/pfbid02abcXYZ")
    ).toBe("facebook:pfbid02abcXYZ");
    expect(canonicalPostKey("https://www.facebook.com/reel/123456789")).toBe(
      "facebook:123456789"
    );
    expect(
      canonicalPostKey("https://www.facebook.com/permalink.php?story_fbid=987&id=111")
    ).toBe("facebook:987");
  });

  it("normalises LinkedIn feed and post links", () => {
    expect(
      canonicalPostKey("https://www.linkedin.com/feed/update/urn:li:share:7123456789/")
    ).toBe("linkedin:7123456789");
    expect(
      canonicalPostKey(
        "https://www.linkedin.com/posts/manan-wellness_anxiety-activity-7111111111-AbCd"
      )
    ).toBe("linkedin:7111111111");
  });

  it("rejects unsupported or empty input", () => {
    expect(canonicalPostKey("")).toBeNull();
    expect(canonicalPostKey(null)).toBeNull();
    expect(canonicalPostKey("https://example.com/post/1")).toBeNull();
    expect(platformForUrl("https://youtu.be/abc")).toBe("youtube");
  });
});

describe("matchContentItem", () => {
  const index = buildPublishedUrlIndex([
    { id: "item-ig", publishedUrl: "https://www.instagram.com/reel/AAA111/" },
    { id: "item-yt", publishedUrl: "https://youtube.com/shorts/vid12345678" },
    { id: "item-fb", publishedUrl: "https://www.facebook.com/reel/555" },
    { id: "item-none", publishedUrl: null },
  ]);

  it("matches API posts by permalink or id", () => {
    expect(
      matchContentItem(index, "instagram", "1789", "https://www.instagram.com/reel/AAA111/")
    ).toBe("item-ig");
    expect(matchContentItem(index, "youtube", "vid12345678", null)).toBe("item-yt");
    expect(matchContentItem(index, "facebook", "100200_555", null)).toBe("item-fb");
    expect(matchContentItem(index, "instagram", "x", "https://www.instagram.com/p/ZZZ/")).toBeNull();
  });
});
