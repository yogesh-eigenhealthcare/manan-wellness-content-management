import type { ContentItem } from "@/types/content";

function parseCalendarDate(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000-")) {
    return false;
  }
  const date = parseCalendarDate(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function getCalendarMonth(value: string | null): string | null {
  return value && isCalendarDate(`${value}-01`) ? value : null;
}

export function shiftCalendarMonth(month: string, offset: number): string | null {
  const date = parseCalendarDate(`${month}-01`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return getCalendarMonth(date.toISOString().slice(0, 7));
}

export function getCalendarWeeks(month: string): (string | null)[][] {
  const firstDay = parseCalendarDate(`${month}-01`);
  const leadingDays = (firstDay.getUTCDay() + 6) % 7;
  const lastDay = new Date(firstDay);
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
  const daysInMonth = lastDay.getUTCDate();
  const weekCount = Math.ceil((leadingDays + daysInMonth) / 7);

  return Array.from({ length: weekCount }, (_, week) =>
    Array.from({ length: 7 }, (_, weekday) => {
      const day = week * 7 + weekday - leadingDays + 1;
      return day >= 1 && day <= daysInMonth
        ? `${month}-${String(day).padStart(2, "0")}`
        : null;
    })
  );
}

const monthLabel = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const dayLabel = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

export function formatCalendarMonth(month: string): string {
  return monthLabel.format(parseCalendarDate(`${month}-01`));
}

export function formatCalendarDay(date: string): string {
  return dayLabel.format(parseCalendarDate(date));
}

export function groupContentByPostingDate<T extends Pick<ContentItem, "targetPostDate">>(
  items: T[]
) {
  const byDate = new Map<string, T[]>();
  const unscheduled: { item: T; invalidDate: boolean }[] = [];

  for (const item of items) {
    const rawDate = item.targetPostDate;
    const date = typeof rawDate === "string" ? rawDate.trim() : rawDate;
    if (typeof date !== "string" || !isCalendarDate(date)) {
      unscheduled.push({ item, invalidDate: Boolean(date) });
      continue;
    }

    const existing = byDate.get(date);
    if (existing) {
      existing.push(item);
    } else {
      byDate.set(date, [item]);
    }
  }

  return { byDate, unscheduled };
}

export function postingCalendarHref(month: string | null, view: string | null): string {
  const params = new URLSearchParams();
  const validMonth = getCalendarMonth(month);
  if (validMonth) params.set("month", validMonth);
  if (view === "unscheduled") params.set("view", view);
  const query = params.toString();
  return query ? `/calendar?${query}` : "/calendar";
}
