import { describe, expect, it } from "vitest";
import { formatSubmittedDate, sortContentItems } from "./date";
import type { ContentItem } from "@/types/content";

function makeItem(
  serialNo: number,
  title: string,
  submittedDate?: string
): ContentItem {
  return {
    id: `item-${serialNo}`,
    serialNo,
    format: "reel",
    title,
    topicType: "General",
    effortLevel: "low",
    status: "idea_pending",
    referenceUrl: "",
    referenceBackupUrl: "",
    referenceNotes: "",
    adaptationIdea: "",
    callToAction: "",
    scriptUrl: "",
    scriptText: "",
    hashtags: [],
    assignedTo: [],
    targetPostDate: null,
    submittedDate: submittedDate ?? null,
    latestDraftUrl: null,
    latestDraftVersion: 0,
    publishedUrl: null,
    gate1ReviewedBy: null,
    gate1ReviewedAt: null,
    gate1Feedback: null,
    gate2ReviewedBy: null,
    gate2ReviewedAt: null,
    gate2Feedback: null,
    createdByUid: "u1",
    createdByName: "Team",
    createdAt: null,
    updatedAt: null,
  };
}

describe("date helpers and sorting", () => {
  it("formats submittedDate cleanly", () => {
    const item = makeItem(1, "Test", "2026-10-15");
    expect(formatSubmittedDate(item)).toContain("Oct");
    expect(formatSubmittedDate(item)).toContain("2026");
  });

  it("sorts by newest and oldest submitted date", () => {
    const items = [
      makeItem(1, "Alpha", "2026-10-05"),
      makeItem(2, "Beta", "2026-11-20"),
      makeItem(3, "Gamma", "2026-10-28"),
    ];
    expect(sortContentItems(items, "date_desc").map((i) => i.serialNo)).toEqual([
      2, 3, 1,
    ]);
    expect(sortContentItems(items, "date_asc").map((i) => i.serialNo)).toEqual([
      1, 3, 2,
    ]);
  });

  it("sorts by serial number and title", () => {
    const items = [
      makeItem(10, "Charlie", "2026-10-05"),
      makeItem(2, "Alpha", "2026-11-20"),
    ];
    expect(sortContentItems(items, "serial_desc").map((i) => i.serialNo)).toEqual([
      10, 2,
    ]);
    expect(sortContentItems(items, "serial_asc").map((i) => i.serialNo)).toEqual([
      2, 10,
    ]);
    expect(sortContentItems(items, "title_asc").map((i) => i.title)).toEqual([
      "Alpha",
      "Charlie",
    ]);
  });
});
