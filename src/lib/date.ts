import type { ContentItem } from "@/types/content";

export type ContentSortOption =
  | "date_desc"
  | "date_asc"
  | "serial_desc"
  | "serial_asc"
  | "title_asc";

export const CONTENT_SORT_OPTIONS: { value: ContentSortOption; label: string }[] = [
  { value: "date_asc", label: "Oldest submitted" },
  { value: "date_desc", label: "Newest submitted" },
  { value: "serial_desc", label: "Item # (High to low)" },
  { value: "serial_asc", label: "Item # (Low to high)" },
  { value: "title_asc", label: "Title A–Z" },
];

export function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseTimestampToDate(ts: unknown): Date | null {
  if (!ts) return null;
  if (ts instanceof Date) return Number.isNaN(ts.getTime()) ? null : ts;
  if (
    typeof ts === "object" &&
    ts !== null &&
    "toDate" in ts &&
    typeof (ts as { toDate?: unknown }).toDate === "function"
  ) {
    const d = (ts as { toDate: () => Date }).toDate();
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof ts === "object" && ts !== null && "seconds" in ts) {
    const secs = Number((ts as { seconds?: unknown }).seconds);
    if (!Number.isNaN(secs)) return new Date(secs * 1000);
  }
  if (typeof ts === "string" || typeof ts === "number") {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export function getItemSubmittedDate(
  item: Pick<ContentItem, "submittedDate" | "createdAt">
): Date | null {
  if (item.submittedDate && /^\d{4}-\d{2}-\d{2}$/.test(item.submittedDate)) {
    const [y, m, d] = item.submittedDate.split("-").map(Number);
    return new Date(y, m - 1, d);
  }
  return parseTimestampToDate(item.createdAt);
}

export function formatSubmittedDate(
  item: Pick<ContentItem, "submittedDate" | "createdAt">
): string {
  const date = getItemSubmittedDate(item);
  if (!date) return "—";
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatDateTime(ts: unknown): string {
  const date = parseTimestampToDate(ts);
  if (!date) return "—";
  const datePart = date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const timePart = date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return `${datePart}, ${timePart}`;
}

export function sortContentItems<T extends ContentItem>(
  items: T[],
  sortBy: ContentSortOption
): T[] {
  const copy = [...items];
  copy.sort((a, b) => {
    if (sortBy === "date_desc" || sortBy === "date_asc") {
      const ta = getItemSubmittedDate(a)?.getTime() ?? 0;
      const tb = getItemSubmittedDate(b)?.getTime() ?? 0;
      if (ta !== tb) {
        return sortBy === "date_desc" ? tb - ta : ta - tb;
      }
      return sortBy === "date_desc"
        ? b.serialNo - a.serialNo
        : a.serialNo - b.serialNo;
    }
    if (sortBy === "serial_desc") return b.serialNo - a.serialNo;
    if (sortBy === "serial_asc") return a.serialNo - b.serialNo;
    return a.title.localeCompare(b.title);
  });
  return copy;
}
