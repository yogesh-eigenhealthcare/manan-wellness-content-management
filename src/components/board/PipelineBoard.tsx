"use client";

import React, { useState } from "react";
import { ArrowLeft, ExternalLink, MessageSquare } from "lucide-react";
import { ContentThumbnail } from "@/components/video/ContentThumbnail";
import { formatSubmittedDate } from "@/lib/date";
import { STATUS_META } from "@/lib/workflow";
import {
  formatLabel,
  type ContentItem,
  type WorkflowStatus,
} from "@/types/content";

interface PipelineBoardProps {
  items: ContentItem[];
  viewMode: "kanban" | "table";
  showParked?: boolean;
  onSelectItem: (item: ContentItem) => void;
}

const INITIAL_COLUMN_ITEMS = 4;

const KANBAN_COLUMNS: {
  title: string;
  statuses: WorkflowStatus[];
  toneClass: string;
}[] = [
  {
    title: "Idea",
    statuses: ["idea_pending"],
    toneClass: STATUS_META.idea_pending.toneClass,
  },
  {
    title: "Approved idea",
    statuses: ["approved_for_production", "in_production"],
    toneClass: STATUS_META.in_production.toneClass,
  },
  {
    title: "Content for review",
    statuses: ["draft_review"],
    toneClass: STATUS_META.draft_review.toneClass,
  },
  {
    title: "Changes requested",
    statuses: ["changes_requested"],
    toneClass: STATUS_META.changes_requested.toneClass,
  },
  {
    title: "Changes done",
    statuses: ["changes_done"],
    toneClass: STATUS_META.changes_done.toneClass,
  },
  {
    title: "Ready to post",
    statuses: ["approved_to_post"],
    toneClass: STATUS_META.approved_to_post.toneClass,
  },
  {
    title: "Posted",
    statuses: ["posted"],
    toneClass: STATUS_META.posted.toneClass,
  },
];

export function PipelineBoard({
  items,
  viewMode,
  showParked = false,
  onSelectItem,
}: PipelineBoardProps) {
  const [expandedColumn, setExpandedColumn] = useState<string | null>(null);

  if (viewMode === "table") {
    return (
      <div
        tabIndex={0}
        role="region"
        aria-labelledby="content-table-caption"
        className="table-wrapper"
      >
        <table className="responsive-data-table">
          <caption id="content-table-caption" className="sr-only">
            Manan Wellness content pipeline items
          </caption>
          <thead>
            <tr>
              <th>Video / Post</th>
              <th>Format</th>
              <th>Topic</th>
              <th>Status</th>
              <th>Assigned to</th>
              <th>Effort</th>
              <th>Submitted</th>
              <th>Draft</th>
              <th>Links</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-10 text-center text-[var(--text-muted)]">
                  No content items match the current filters
                </td>
              </tr>
            ) : (
              items.map((item) => {
                const meta = STATUS_META[item.status];
                return (
                  <tr
                    key={item.id}
                    onClick={() => onSelectItem(item)}
                    className="cursor-pointer"
                  >
                    <th>
                      <div className="flex items-center gap-3">
                        <ContentThumbnail
                          format={item.format}
                          referenceUrl={item.referenceUrl}
                          referenceBackupUrl={item.referenceBackupUrl}
                          latestDraftUrl={item.latestDraftUrl}
                          latestDraftKind={item.latestDraftKind}
                          title={item.title}
                          size="table"
                        />
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => onSelectItem(item)}
                            className="line-clamp-1 text-left text-sm font-medium text-[var(--text-primary)] hover:text-[var(--accent-text)]"
                          >
                            <span className="font-mono-meta mr-1.5 text-xs text-[var(--text-muted)]">
                              #{item.serialNo}
                            </span>
                            {item.title}
                          </button>
                          {item.adaptationIdea || item.callToAction ? (
                            <p className="mt-0.5 line-clamp-1 max-w-xs text-xs font-normal text-[var(--text-muted)]">
                              {item.adaptationIdea || item.callToAction}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </th>
                    <td data-label="Format" className="whitespace-nowrap text-xs">
                      {formatLabel(item.format)}
                    </td>
                    <td data-label="Topic" className="text-xs">
                      {item.topicType}
                    </td>
                    <td data-label="Status">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium studio-tone ${meta.toneClass}`}
                      >
                        <span aria-hidden="true" className="studio-tone-dot size-1.5 rounded-full" />
                        {meta.shortLabel}
                      </span>
                    </td>
                    <td data-label="Assigned to" className="text-xs capitalize">
                      {item.assignedTo.length > 0 ? item.assignedTo.join(", ") : "Unassigned"}
                    </td>
                    <td data-label="Effort" className="text-xs capitalize">
                      {item.effortLevel}
                    </td>
                    <td data-label="Submitted" className="font-mono-meta whitespace-nowrap text-xs">
                      {formatSubmittedDate(item)}
                    </td>
                    <td data-label="Draft" className="font-mono-meta text-xs">
                      {item.latestDraftVersion > 0 ? `v${item.latestDraftVersion}` : "—"}
                    </td>
                    <td
                      data-label="Links"
                      onClick={(e) => e.stopPropagation()}
                      className="whitespace-nowrap"
                    >
                      <div className="flex items-center gap-3 text-xs">
                        {item.referenceUrl ? (
                          <a
                            href={item.referenceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--accent-text)]"
                          >
                            Ref <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
                          </a>
                        ) : null}
                        {item.latestDraftUrl ? (
                          <a
                            href={item.latestDraftUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-[var(--accent-text)] hover:underline"
                          >
                            Draft <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
                          </a>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    );
  }

  const columns = showParked
    ? [
        ...KANBAN_COLUMNS,
        {
          title: "Parked",
          statuses: ["idea_rejected"] as WorkflowStatus[],
          toneClass: STATUS_META.idea_rejected.toneClass,
        },
      ]
    : KANBAN_COLUMNS;

  const getColumnItems = (col: (typeof columns)[number]) => {
    const rawColItems = items.filter((it) => col.statuses.includes(it.status));
    return col.title === "Approved idea"
      ? [
          ...rawColItems.filter((it) => it.status === "in_production"),
          ...rawColItems.filter((it) => it.status !== "in_production"),
        ]
      : rawColItems;
  };

  const renderCard = (item: ContentItem, index?: number) => {
    const meta = STATUS_META[item.status];
    const delayMs =
      typeof index === "number" ? Math.min(index * 24, 320) : undefined;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onSelectItem(item)}
        style={delayMs !== undefined ? { animationDelay: `${delayMs}ms` } : undefined}
        className={`studio-tone studio-tone-interactive ${meta.toneClass} flex w-full min-w-0 flex-col gap-2.5 rounded-[10px] border p-3 text-left ${
          delayMs !== undefined ? "animate-board-card" : ""
        }`}
      >
        <div className="flex w-full min-w-0 items-center gap-2 text-xs text-[var(--text-muted)]">
          <ContentThumbnail
            format={item.format}
            referenceUrl={item.referenceUrl}
            referenceBackupUrl={item.referenceBackupUrl}
            latestDraftUrl={item.latestDraftUrl}
            latestDraftKind={item.latestDraftKind}
            title={item.title}
            size="compact"
          />
          <div className="min-w-0">
            <p className="truncate font-medium">{formatLabel(item.format)}</p>
            <p className="truncate"><span className="tabular-nums">#{item.serialNo}</span> · {item.topicType}</p>
          </div>
        </div>

        <div className="line-clamp-2 [overflow-wrap:anywhere] text-sm font-semibold leading-5">
          {item.title}
        </div>

        <div className="flex w-full flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-t border-[var(--border-subtle)] pt-2 text-xs text-[var(--text-muted)]">
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium studio-tone ${meta.toneClass}`}
          >
            <span aria-hidden="true" className="studio-tone-dot size-1.5 rounded-full" />
            {meta.shortLabel}
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="font-mono-meta whitespace-nowrap text-[11px] text-[var(--text-muted)]">
              {formatSubmittedDate(item)}
            </span>
            {item.latestDraftVersion > 0 ? (
              <span className="font-mono-meta rounded bg-[var(--bg-raised)] px-1.5 py-0.5 text-[11px] text-[var(--text-primary)]">
                v{item.latestDraftVersion}
              </span>
            ) : null}
            {item.gate2Feedback && item.status === "changes_requested" ? (
              <MessageSquare
                className="h-3.5 w-3.5 text-[var(--warning)]"
                strokeWidth={1.5}
              />
            ) : null}
          </div>
        </div>
      </button>
    );
  };

  const expandedCol = expandedColumn
    ? columns.find((c) => c.title === expandedColumn) ?? null
    : null;

  if (expandedCol) {
    const colItems = getColumnItems(expandedCol);
    return (
      <section
        key={expandedCol.title}
        className="studio-raised animate-board-view rounded-xl border p-4"
      >
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setExpandedColumn(null)}
              className="studio-surface studio-interactive inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>All categories</span>
            </button>
            <h2 className={`studio-tone inline-flex items-center gap-2 rounded-md border px-2 py-1 text-sm font-semibold ${expandedCol.toneClass}`}>
              <span aria-hidden="true" className="studio-tone-dot size-2 rounded-full" />
              {expandedCol.title}
            </h2>
            <span className="font-mono-meta rounded-full bg-[var(--bg-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-secondary)]">
              {colItems.length}
            </span>
          </div>
        </header>

        {colItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-strong)] p-8 text-center text-xs text-[var(--text-muted)]">
            No items
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {colItems.map((item, idx) => renderCard(item, idx))}
          </div>
        )}
      </section>
    );
  }

  return (
    <div
      role="region"
      aria-label="Workflow lanes"
      tabIndex={0}
      className="studio-kanban animate-board-view grid auto-cols-[min(80vw,17rem)] grid-flow-col items-start gap-3 overflow-x-auto rounded-xl p-1 pb-3 focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] sm:auto-cols-[minmax(12rem,1fr)]"
    >
      {columns.map((col) => {
        const colItems = getColumnItems(col);
        const visibleItems = colItems.slice(0, INITIAL_COLUMN_ITEMS);
        const remaining = colItems.length - visibleItems.length;

        return (
          <section
            key={col.title}
            className="studio-raised flex min-h-64 min-w-0 flex-col rounded-xl border"
          >
            <header className={`studio-tone flex min-h-14 items-center justify-between gap-2 rounded-t-[11px] border-b px-3 py-2 ${col.toneClass}`}>
              <div className="flex min-w-0 items-center gap-2">
                <span aria-hidden="true" className="studio-tone-dot size-2 rounded-full" />
                <h2 className="text-[13px] font-semibold leading-5">
                  {col.title}
                </h2>
              </div>
              <span className="shrink-0 rounded-md bg-[var(--bg-surface)] px-1.5 py-0.5 text-xs font-semibold tabular-nums">
                {colItems.length}
              </span>
            </header>

            <div className="flex flex-1 flex-col gap-2.5 p-2.5">
              {visibleItems.length === 0 ? (
                <div className="flex flex-1 items-center justify-center rounded-lg px-3 py-4 text-center text-[13px] text-[var(--text-muted)]">
                  No items
                </div>
              ) : (
                visibleItems.map((item) => renderCard(item))
              )}

              {remaining > 0 ? (
                <button
                  type="button"
                  onClick={() => setExpandedColumn(col.title)}
                  className="studio-btn-secondary h-8 w-full rounded-lg text-xs font-medium"
                >
                  Show more ({remaining})
                </button>
              ) : null}
            </div>
          </section>
        );
      })}
    </div>
  );
}
