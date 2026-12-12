"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { ModalDialog } from "@/components/ui/ModalDialog";
import {
  formatCalendarDay,
  formatCalendarMonth,
  getCalendarWeeks,
  groupContentByPostingDate,
  postingCalendarHref,
  shiftCalendarMonth,
} from "@/lib/postingCalendar";
import { STATUS_META, WORKFLOW_ORDER } from "@/lib/workflow";
import { FORMAT_OPTIONS, type ContentFormat, type ContentItem, type WorkflowStatus } from "@/types/content";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const dayPreviewCount = 4;
const navigationButton =
  "studio-input inline-flex h-9 min-w-9 items-center justify-center rounded-lg border px-2.5 text-sm font-medium hover:bg-[var(--bg-hover)]";
const formatLabels = Object.fromEntries(FORMAT_OPTIONS.map(({ value, label }) => [value, label]));

function CalendarItemCard({
  item,
  month,
  unscheduled = false,
  invalidDate = false,
  compact = false,
}: {
  item: ContentItem;
  month: string;
  unscheduled?: boolean;
  invalidDate?: boolean;
  compact?: boolean;
}) {
  const params = new URLSearchParams({ id: item.id, from: "calendar", month });
  if (unscheduled) params.set("view", "unscheduled");
  const status = STATUS_META[item.status];

  if (compact) {
    return (
      <Link
        href={`/item?${params}`}
        title={item.title}
        className={`flex h-6 min-w-0 items-center gap-1.5 rounded px-1.5 text-xs hover:bg-[var(--tone-surface)] focus-visible:-outline-offset-2 ${status.toneClass}`}
      >
        <span aria-hidden="true" className="studio-tone-dot size-2 rounded-full" />
        <span className="truncate">{item.title}</span>
        <span className="sr-only">, {status.shortLabel}</span>
      </Link>
    );
  }

  return (
    <Link
      href={`/item?${params}`}
      className={`studio-raised studio-interactive studio-calendar-card block rounded-lg border px-2.5 py-2 ${status.toneClass}`}
    >
      <span className="line-clamp-2 break-words text-xs font-semibold leading-4 text-[var(--text-primary)]">
        {item.title}
      </span>
      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
        <span>{formatLabels[item.format] ?? item.format}</span>
        <span className="studio-tone inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium">
          <span aria-hidden="true" className="studio-tone-dot size-1.5 rounded-full" />
          {status.shortLabel}
        </span>
      </span>
      {invalidDate && (
        <span className="mt-1.5 block text-xs font-medium text-[var(--text-secondary)]">
          Target date needs correction
        </span>
      )}
    </Link>
  );
}

function CalendarDayList({ items, month }: { items: ContentItem[]; month: string }) {
  return (
    <ul className="space-y-1.5">
      {items.map((item) => (
        <li key={item.id}><CalendarItemCard item={item} month={month} /></li>
      ))}
    </ul>
  );
}

function CalendarDayCell({
  date,
  today,
  items,
  month,
  onOpen,
}: {
  date: string;
  today: string;
  items: ContentItem[];
  month: string;
  onOpen: () => void;
}) {
  const label = formatCalendarDay(date);
  const hiddenCount = items.length - dayPreviewCount;

  return (
    <div className="min-h-28 p-1.5">
      <button
        type="button"
        aria-label={`View posts for ${label}`}
        aria-haspopup="dialog"
        onClick={onOpen}
        className="mb-1 flex w-full items-center rounded-md px-1 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
      >
        <time
          dateTime={date}
          aria-current={date === today ? "date" : undefined}
          className={`inline-flex size-6 items-center justify-center rounded-full ${
            date === today ? "bg-[var(--accent)] text-[var(--accent-ink)]" : ""
          }`}
        >
          {Number(date.slice(-2))}
        </time>
      </button>
      {items.length > 0 && (
        <ul>
          {items.slice(0, dayPreviewCount).map((item) => (
            <li key={item.id}><CalendarItemCard item={item} month={month} compact /></li>
          ))}
        </ul>
      )}
      {hiddenCount > 0 && (
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={`View all ${items.length} posts for ${label}`}
          onClick={onOpen}
          className="mt-0.5 rounded px-1.5 py-1 text-xs font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-soft)]"
        >
          +{hiddenCount} more
        </button>
      )}
    </div>
  );
}

function CalendarMonth({
  month,
  today,
  byDate,
  headingId,
}: {
  month: string;
  today: string;
  byDate: Map<string, ContentItem[]>;
  headingId: string;
}) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const weeks = getCalendarWeeks(month);
  const datedItems = [...byDate.entries()]
    .filter(([date]) => date.startsWith(`${month}-`))
    .sort(([first], [second]) => first.localeCompare(second));
  const selectedItems = selectedDate ? byDate.get(selectedDate) ?? [] : [];

  return (
    <>
      {datedItems.length === 0 && (
        <p role="status" className="studio-surface rounded-xl border p-5 text-sm text-[var(--text-muted)]">
          No content with a target post date in this month matches the current view.
        </p>
      )}
      <div className="studio-surface hidden overflow-hidden rounded-xl border xl:block">
        <table aria-labelledby={headingId} className="w-full table-fixed border-collapse">
          <thead className="studio-raised">
            <tr>
              {WEEKDAYS.map((day) => (
                <th
                  key={day}
                  scope="col"
                  className="border-b border-[var(--border-subtle)] px-2.5 py-2.5 text-left text-xs font-semibold text-[var(--text-secondary)]"
                >
                  <span aria-hidden="true">{day.slice(0, 3)}</span>
                  <span className="sr-only">{day}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week, weekIndex) => (
              <tr key={weekIndex}>
                {week.map((date, weekday) => (
                  <td
                    key={weekday}
                    className={`border-b border-r border-[var(--border-subtle)] align-top last:border-r-0 ${
                      date ? "" : "bg-[var(--bg-app)]"
                    }`}
                  >
                    {date && (
                      <CalendarDayCell
                        date={date}
                        today={today}
                        items={byDate.get(date) ?? []}
                        month={month}
                        onOpen={() => setSelectedDate(date)}
                      />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="space-y-3 xl:hidden">
        {datedItems.map(([date, items]) => (
          <section key={date} className="studio-surface rounded-xl border p-3">
            <h3 className="mb-2 text-sm font-semibold">
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setSelectedDate(date)}
                className="rounded text-left hover:text-[var(--accent-text)]"
              >
                <time dateTime={date} aria-current={date === today ? "date" : undefined}>
                  {formatCalendarDay(date)}
                </time>
              </button>
            </h3>
            <CalendarDayList items={items} month={month} />
          </section>
        ))}
      </div>
      <ModalDialog
        open={selectedDate !== null}
        onClose={() => setSelectedDate(null)}
        titleId="posting-calendar-day"
        title={selectedDate ? formatCalendarDay(selectedDate) : ""}
        maxWidthClass="max-w-lg"
      >
        {selectedItems.length > 0 ? (
          <CalendarDayList items={selectedItems} month={month} />
        ) : (
          <p className="text-sm text-[var(--text-muted)]">No posts to show for this date.</p>
        )}
      </ModalDialog>
    </>
  );
}

export function PostingCalendarView({
  items,
  loading,
  month,
  today,
  showUnscheduled,
  onNewIdea,
}: {
  items: ContentItem[];
  loading: boolean;
  month: string;
  today: string;
  showUnscheduled: boolean;
  onNewIdea: () => void;
}) {
  const [status, setStatus] = useState<WorkflowStatus | "all">("all");
  const [format, setFormat] = useState<ContentFormat | "all">("all");
  const { byDate, unscheduled } = useMemo(() => groupContentByPostingDate(
    items.filter((item) =>
      (status === "all" || item.status === status) &&
      (format === "all" || item.format === format)
    )
  ), [items, status, format]);
  const previousMonth = shiftCalendarMonth(month, -1);
  const nextMonth = shiftCalendarMonth(month, 1);
  const headingId = "posting-calendar-period";

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-[28px] font-semibold tracking-tight">Posting Calendar</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">Content by target post date</p>
        </div>
        <button type="button" onClick={onNewIdea} className="studio-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold">
          <Plus aria-hidden="true" className="size-4" />
          New idea
        </button>
      </header>

      <div className="studio-surface flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3">
        <nav aria-label="Calendar view" className="flex flex-wrap gap-1">
          <Link
            href={postingCalendarHref(month, null)}
            scroll={false}
            aria-current={showUnscheduled ? undefined : "page"}
            className="rounded-lg px-3 py-2 text-sm hover:bg-[var(--bg-hover)] aria-[current=page]:bg-[var(--accent-soft)] aria-[current=page]:font-semibold aria-[current=page]:text-[var(--accent-text)]"
          >
            Calendar
          </Link>
          <Link
            href={postingCalendarHref(month, "unscheduled")}
            scroll={false}
            aria-current={showUnscheduled ? "page" : undefined}
            className="rounded-lg px-3 py-2 text-sm hover:bg-[var(--bg-hover)] aria-[current=page]:bg-[var(--accent-soft)] aria-[current=page]:font-semibold aria-[current=page]:text-[var(--accent-text)]"
          >
            Unscheduled{loading ? "" : ` (${unscheduled.length})`}
          </Link>
        </nav>
        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(event) => setStatus(event.target.value as WorkflowStatus | "all")}
            className="studio-input h-9 rounded-lg border px-2.5 text-sm"
          >
            <option value="all">All statuses</option>
            {WORKFLOW_ORDER.map((value) => (
              <option key={value} value={value}>{STATUS_META[value].label}</option>
            ))}
          </select>
          <select
            aria-label="Filter by format"
            value={format}
            onChange={(event) => setFormat(event.target.value as ContentFormat | "all")}
            className="studio-input h-9 rounded-lg border px-2.5 text-sm"
          >
            <option value="all">All formats</option>
            {FORMAT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={headingId} aria-live="polite" className="font-display text-lg font-semibold">
          {showUnscheduled ? "Unscheduled content" : formatCalendarMonth(month)}
        </h2>
        {!showUnscheduled && (
          <nav aria-label="Calendar month" className="flex items-center gap-1.5">
            {previousMonth && (
              <Link href={postingCalendarHref(previousMonth, null)} scroll={false} aria-label="Previous month" className={navigationButton}>
                <ChevronLeft aria-hidden="true" className="size-4" />
              </Link>
            )}
            <Link href={postingCalendarHref(today.slice(0, 7), null)} scroll={false} className={navigationButton}>
              Today
            </Link>
            {nextMonth && (
              <Link href={postingCalendarHref(nextMonth, null)} scroll={false} aria-label="Next month" className={navigationButton}>
                <ChevronRight aria-hidden="true" className="size-4" />
              </Link>
            )}
          </nav>
        )}
      </div>

      {loading && (
        <p role="status" className="studio-surface rounded-xl border p-5 text-sm text-[var(--text-muted)]">
          Loading content…
        </p>
      )}
      {!loading && !showUnscheduled && (
        <CalendarMonth key={month} month={month} today={today} byDate={byDate} headingId={headingId} />
      )}
      {!loading && showUnscheduled && (
        unscheduled.length > 0 ? (
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {unscheduled.map(({ item, invalidDate }) => (
              <li key={item.id}><CalendarItemCard item={item} month={month} unscheduled invalidDate={invalidDate} /></li>
            ))}
          </ul>
        ) : (
          <p role="status" className="studio-surface rounded-xl border p-5 text-sm text-[var(--text-muted)]">
            No unscheduled content matches the current filters.
          </p>
        )
      )}
    </div>
  );
}
