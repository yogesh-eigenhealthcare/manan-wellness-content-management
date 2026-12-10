import { describe, expect, it } from "vitest";
import {
  formatCalendarDay,
  getCalendarMonth,
  getCalendarWeeks,
  groupContentByPostingDate,
  postingCalendarHref,
  shiftCalendarMonth,
} from "./postingCalendar";

describe("posting calendar", () => {
  it("places days in Monday-first weeks and pads partial weeks", () => {
    const weeks = getCalendarWeeks("2024-02");
    expect(weeks[0]).toEqual([
      null, null, null, "2024-02-01", "2024-02-02", "2024-02-03", "2024-02-04",
    ]);
    expect(weeks.at(-1)).toEqual([
      "2024-02-26", "2024-02-27", "2024-02-28", "2024-02-29", null, null, null,
    ]);
    expect(formatCalendarDay("2024-02-29")).toBe("Thursday 29 February");
  });

  it("validates month links and navigates across years", () => {
    expect(getCalendarMonth("2026-13")).toBeNull();
    expect(shiftCalendarMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftCalendarMonth("2027-01", -1)).toBe("2026-12");
    expect(shiftCalendarMonth("9999-12", 1)).toBeNull();
    expect(shiftCalendarMonth("0001-01", -1)).toBeNull();
    expect(postingCalendarHref("2026-12", "unscheduled")).toBe(
      "/calendar?month=2026-12&view=unscheduled"
    );
    expect(postingCalendarHref("2026-12&other=1", "invalid")).toBe("/calendar");
  });

  it("groups multiple posts on a day and flags invalid legacy dates", () => {
    const first = { id: "1", targetPostDate: "2024-02-29" };
    const second = { id: "2", targetPostDate: "2024-02-29" };
    const third = { id: "3", targetPostDate: "2024-03-01" };
    const undated = { id: "4", targetPostDate: null };
    const blank = { id: "5", targetPostDate: "" };
    const invalid = { id: "6", targetPostDate: "2026-02-29" };
    const { byDate, unscheduled } = groupContentByPostingDate([
      first, second, third, undated, blank, invalid,
    ]);

    expect(byDate.get("2024-02-29")).toEqual([first, second]);
    expect(byDate.get("2024-03-01")).toEqual([third]);
    expect(unscheduled).toEqual([
      { item: undated, invalidDate: false },
      { item: blank, invalidDate: false },
      { item: invalid, invalidDate: true },
    ]);
  });
});
