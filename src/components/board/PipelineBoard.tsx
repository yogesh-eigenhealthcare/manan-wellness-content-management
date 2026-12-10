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
  dotClass: string;
}[] = [
  {
    title: "Idea pending",
    statuses: ["idea_pending"],
    dotClass: "bg-amber-500",
  },
  {
    title: "Approved and in production",
    statuses: ["approved_for_production", "in_production"],
    dotClass: "bg-sky-500",
  },
  {
    title: "Final review",
    statuses: ["draft_review"],
    dotClass: "bg-amber-400",
  },
  {
    title: "Changes requested",
    statuses: ["changes_requested"],
    dotClass: "bg-orange-500",
  },
  {
    title: "Ready to post",
    statuses: ["approved_to_post"],
    dotClass: "bg-emerald-500",
  },
  {
    title: "Posted",
    statuses: ["posted"],
    dotClass: "bg-teal-500",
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
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
                      >
                        <span
                          className={`inline-block h-1.5 w-1.5 rounded-full ${meta.dotClass}`}
                        />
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
          dotClass: "bg-rose-500",
        },
      ]
    : KANBAN_COLUMNS;

  const getColumnItems = (col: (typeof columns)[number]) => {
    const rawColItems = items.filter((it) => col.statuses.includes(it.status));
    return col.title === "Approved and in production"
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
        className={`group w-full space-y-2 rounded-xl border border-[#B8E0FD] bg-[#E8F5FE] p-2.5 text-left shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-[#1A9CF9] hover:bg-[#DDF0FE] active:scale-[0.99] dark:border-[rgba(243,244,246,0.14)] dark:bg-[#22252D] dark:hover:border-[rgba(243,198,143,0.4)] dark:hover:bg-[#2A2E38] ${
          delayMs !== undefined ? "animate-board-card" : ""
        }`}
      >
        <ContentThumbnail
          format={item.format}
          referenceUrl={item.referenceUrl}
          referenceBackupUrl={item.referenceBackupUrl}
          latestDraftUrl={item.latestDraftUrl}
          latestDraftKind={item.latestDraftKind}
          title={item.title}
          size="card"
        />

        <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
          <span className="truncate">
            <span className="font-mono-meta mr-1">#{item.serialNo}</span>·{" "}
            {item.topicType}
          </span>
        </div>

        <div className="line-clamp-2 text-sm font-medium text-[var(--text-primary)]">
          {item.title}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 text-xs text-[var(--text-muted)]">
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}
          >
            <span
              className={`inline-block h-1.5 w-1.5 rounded-full ${meta.dotClass}`}
            />
            {meta.shortLabel}
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="font-mono-meta text-[10px] text-[var(--text-muted)]">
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
        className="animate-board-view rounded-2xl border border-[#B8E0FD] bg-[#F5FAFF] p-4 shadow-xs dark:border-[rgba(243,244,246,0.12)] dark:bg-[#15181E]"
      >
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setExpandedColumn(null)}
              className="studio-surface inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium text-[var(--text-primary)] transition-all duration-150 hover:bg-[var(--bg-hover)] active:scale-95"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>All categories</span>
            </button>
            <span className={`inline-block h-2.5 w-2.5 rounded-full ${expandedCol.dotClass}`} />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              {expandedCol.title}
            </h2>
            <span className="font-mono-meta rounded-full bg-[var(--bg-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-secondary)]">
              {colItems.length}
            </span>
          </div>
        </header>

        {colItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#B8E0FD] bg-[#E8F5FE]/80 p-8 text-center text-xs text-[var(--text-muted)] dark:border-[rgba(243,244,246,0.14)] dark:bg-[#22252D]/60">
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
    <div className="animate-board-view flex items-start gap-4 overflow-x-auto pb-4">
      {columns.map((col) => {
        const colItems = getColumnItems(col);
        const visibleItems = colItems.slice(0, INITIAL_COLUMN_ITEMS);
        const remaining = colItems.length - visibleItems.length;

        return (
          <section
            key={col.title}
            className="flex w-72 shrink-0 flex-col rounded-2xl border border-[#B8E0FD] bg-[#F5FAFF] shadow-xs dark:border-[rgba(243,244,246,0.12)] dark:bg-[#15181E]"
          >
            <header className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
              <div className="flex items-center gap-2">
                <span className={`inline-block h-2 w-2 rounded-full ${col.dotClass}`} />
                <h2 className="text-xs font-semibold text-[var(--text-primary)]">
                  {col.title}
                </h2>
              </div>
              <span className="font-mono-meta rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                {colItems.length}
              </span>
            </header>

            <div className="flex flex-col gap-2.5 p-2.5">
              {visibleItems.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#B8E0FD] bg-[#E8F5FE]/80 p-4 text-center text-xs text-[var(--text-muted)] dark:border-[rgba(243,244,246,0.14)] dark:bg-[#22252D]/60">
                  No items
                </div>
              ) : (
                visibleItems.map((item) => renderCard(item))
              )}

              {remaining > 0 ? (
                <button
                  type="button"
                  onClick={() => setExpandedColumn(col.title)}
                  className="studio-btn-secondary h-8 w-full rounded-full text-xs font-medium"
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
