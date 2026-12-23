"use client";

import { useAuth } from "@/contexts/AuthContext";
import React, { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Plus,
  Search,
} from "lucide-react";
import { PipelineBoard } from "@/components/board/PipelineBoard";
import { useDebounce } from "@/hooks/useDebounce";
import { STATUS_META } from "@/lib/workflow";
import {
  CONTENT_SORT_OPTIONS,
  sortContentItems,
  type ContentSortOption,
} from "@/lib/date";
import {
  FORMAT_OPTIONS,
  assigneeFilterOptions,
  TOPIC_OPTIONS,
  type ContentFormat,
  type ContentItem,
  type WorkflowStatus,
} from "@/types/content";

interface ContentViewProps {
  items: ContentItem[];
  loading: boolean;
  initialQuery?: string;
  onSelectItem: (item: ContentItem) => void;
  onNewIdea: () => void;
}

type StageFilter =
  | "all"
  | "idea_pending"
  | "in_production"
  | "final_review"
  | "changes_requested"
  | "changes_done"
  | "ready_to_post"
  | "posted"
  | "parked";

const STAGE_FILTERS: {
  key: StageFilter;
  label: string;
  statuses?: WorkflowStatus[];
  toneClass?: string;
}[] = [
  { key: "all", label: "All stages" },
  {
    key: "idea_pending",
    label: "Idea",
    statuses: ["idea_pending"],
    toneClass: STATUS_META.idea_pending.toneClass,
  },
  {
    key: "in_production",
    label: "Approved idea",
    statuses: ["approved_for_production", "in_production"],
    toneClass: STATUS_META.in_production.toneClass,
  },
  {
    key: "final_review",
    label: "Content for review",
    statuses: ["draft_review"],
    toneClass: STATUS_META.draft_review.toneClass,
  },
  {
    key: "changes_requested",
    label: "Changes requested",
    statuses: ["changes_requested"],
    toneClass: STATUS_META.changes_requested.toneClass,
  },
  {
    key: "changes_done",
    label: "Changes done",
    statuses: ["changes_done"],
    toneClass: STATUS_META.changes_done.toneClass,
  },
  {
    key: "ready_to_post",
    label: "Ready to post",
    statuses: ["approved_to_post"],
    toneClass: STATUS_META.approved_to_post.toneClass,
  },
  {
    key: "posted",
    label: "Posted",
    statuses: ["posted"],
    toneClass: STATUS_META.posted.toneClass,
  },
  {
    key: "parked",
    label: "Parked",
    statuses: ["idea_rejected"],
    toneClass: STATUS_META.idea_rejected.toneClass,
  },
];

export function ContentView({
  items,
  loading,
  initialQuery = "",
  onSelectItem,
  onNewIdea,
}: ContentViewProps) {
  const { canCreate, teamUsers } = useAuth();
  const [formatTab, setFormatTab] = useState<"all" | ContentFormat>("all");
  const [stageFilter, setStageFilter] = useState<StageFilter>("all");
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [topicFilter, setTopicFilter] = useState("all");
  const [assigneeFilter, setAssigneeFilter] = useState("all");
  const [effortFilter, setEffortFilter] = useState("all");
  const [sortBy, setSortBy] = useState<ContentSortOption>("date_asc");

  const [pageSize, setPageSize] = useState(15);
  const [currentPage, setCurrentPage] = useState(1);

  const debouncedSearch = useDebounce(searchQuery, 250);

  useEffect(() => {
    setSearchQuery(initialQuery);
  }, [initialQuery]);

  const activeStageStatuses = useMemo(
    () => STAGE_FILTERS.find((f) => f.key === stageFilter)?.statuses ?? null,
    [stageFilter]
  );

  const filteredItems = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const matched = items.filter((item) => {
      if (formatTab !== "all" && item.format !== formatTab) return false;

      if (activeStageStatuses && !activeStageStatuses.includes(item.status)) {
        return false;
      }

      if (topicFilter !== "all" && item.topicType !== topicFilter) return false;
      if (effortFilter !== "all" && item.effortLevel !== effortFilter) return false;
      if (
        assigneeFilter !== "all" &&
        !item.assignedTo.some((a) => a.toLowerCase() === assigneeFilter.toLowerCase())
      ) {
        return false;
      }

      if (q) {
        const haystack = [
          item.title,
          item.adaptationIdea,
          item.callToAction,
          item.topicType,
          item.assignedTo.join(" "),
          item.hashtags.join(" "),
          String(item.serialNo),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
    return sortContentItems(matched, sortBy);
  }, [
    items,
    formatTab,
    activeStageStatuses,
    topicFilter,
    effortFilter,
    assigneeFilter,
    debouncedSearch,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));

  useEffect(() => {
    setCurrentPage(1);
  }, [formatTab, stageFilter, topicFilter, effortFilter, assigneeFilter, debouncedSearch, pageSize]);

  const clampedPage = Math.min(currentPage, totalPages);
  const startIndex = (clampedPage - 1) * pageSize;
  const paginatedItems = useMemo(
    () => filteredItems.slice(startIndex, startIndex + pageSize),
    [filteredItems, startIndex, pageSize]
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          Channel content
        </h1>
        {canCreate ? (
        <button
          type="button"
          onClick={onNewIdea}
          className="studio-btn-accent inline-flex h-9 items-center gap-2 rounded-full px-4 text-sm font-medium"
        >
          <Plus className="h-4 w-4" strokeWidth={1.75} />
          <span>New idea</span>
        </button>
        ) : null}
      </div>

      {/* Format Underline Tabs (YouTube Studio style) */}
      <div
        role="tablist"
        aria-label="Content format tabs"
        className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={formatTab === "all"}
          onClick={() => setFormatTab("all")}
          className={`border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
            formatTab === "all"
              ? "border-[var(--accent-text)] text-[var(--text-primary)]"
              : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          }`}
        >
          All <span className="font-mono-meta ml-1 text-xs">({items.length})</span>
        </button>
        {FORMAT_OPTIONS.map((opt) => {
          const count = items.filter((i) => i.format === opt.value).length;
          return (
            <button
              key={opt.value}
              type="button"
              role="tab"
              aria-selected={formatTab === opt.value}
              onClick={() => setFormatTab(opt.value)}
              className={`border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                formatTab === opt.value
                  ? "border-[var(--accent-text)] text-[var(--text-primary)]"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {opt.label}{" "}
              <span className="font-mono-meta ml-1 text-xs">({count})</span>
            </button>
          );
        })}
      </div>

      {/* Stage Filter Strip (aligned with Workflow Board columns) */}
      <div className="flex flex-wrap gap-2">
        {STAGE_FILTERS.map((filter) => (
          <button
            key={filter.key}
            type="button"
            onClick={() => setStageFilter(filter.key)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium transition-colors ${
              stageFilter === filter.key
                ? "studio-btn-secondary"
                : "studio-surface border text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            {filter.toneClass ? (
              <span aria-hidden="true" className={`studio-tone-dot size-1.5 rounded-full ${filter.toneClass}`} />
            ) : null}
            <span>{filter.label}</span>
          </button>
        ))}
      </div>

      {/* Filter Row */}
      <search>
        <form
          onSubmit={(e) => e.preventDefault()}
          className="studio-surface grid grid-cols-1 gap-3 rounded-2xl border p-3 sm:grid-cols-2 lg:grid-cols-6"
        >
          <div className="relative lg:col-span-2">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              strokeWidth={1.5}
            />
            <input
              type="search"
              aria-label="Filter content"
              spellCheck={false}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter"
              className="studio-input h-9 w-full rounded-xl border pl-9 pr-3 text-sm"
            />
          </div>

          <select
            aria-label="Filter by topic"
            value={topicFilter}
            onChange={(e) => setTopicFilter(e.target.value)}
            className="studio-input h-9 rounded-xl border px-3 text-sm"
          >
            <option value="all">All topics</option>
            {TOPIC_OPTIONS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by assignee"
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="studio-input h-9 rounded-xl border px-3 text-sm capitalize"
          >
            <option value="all">All assignees</option>
            {assigneeFilterOptions(teamUsers, items).map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by effort"
            value={effortFilter}
            onChange={(e) => setEffortFilter(e.target.value)}
            className="studio-input h-9 rounded-xl border px-3 text-sm"
          >
            <option value="all">All effort levels</option>
            <option value="low">Low effort</option>
            <option value="high">High effort</option>
            <option value="general">General</option>
          </select>

          <select
            aria-label="Sort content"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as ContentSortOption)}
            className="studio-input h-9 rounded-xl border px-3 text-sm"
          >
            {CONTENT_SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </form>
      </search>

      {/* Table */}
      {loading ? (
        <div className="studio-surface rounded-2xl border p-12 text-center text-sm text-[var(--text-muted)]">
          Loading content table
        </div>
      ) : (
        <PipelineBoard
          items={paginatedItems}
          viewMode="table"
          onSelectItem={onSelectItem}
        />
      )}

      {/* YouTube Studio Pagination Footer */}
      <div className="studio-surface flex flex-wrap items-center justify-end gap-6 rounded-2xl border px-4 py-2.5 text-xs text-[var(--text-muted)]">
        <label className="inline-flex items-center gap-2">
          <span>Rows per page:</span>
          <select
            aria-label="Rows per page"
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
            className="studio-input h-8 rounded-md border px-2 text-xs"
          >
            <option value={10}>10</option>
            <option value={15}>15</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
          </select>
        </label>

        <span className="font-mono-meta text-[var(--text-secondary)]">
          {filteredItems.length === 0 ? 0 : startIndex + 1}–
          {Math.min(startIndex + pageSize, filteredItems.length)} of{" "}
          {filteredItems.length}
        </span>

        <nav aria-label="Pagination" className="flex items-center gap-1">
          <button
            type="button"
            disabled={clampedPage <= 1}
            onClick={() => setCurrentPage(1)}
            aria-label="First page"
            className="rounded-md p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-35"
          >
            <ChevronsLeft className="h-4 w-4" strokeWidth={1.5} />
          </button>
          <button
            type="button"
            disabled={clampedPage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            aria-label="Previous page"
            className="rounded-md p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />
          </button>
          <button
            type="button"
            disabled={clampedPage >= totalPages}
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            aria-label="Next page"
            className="rounded-md p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-35"
          >
            <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
          </button>
          <button
            type="button"
            disabled={clampedPage >= totalPages}
            onClick={() => setCurrentPage(totalPages)}
            aria-label="Last page"
            className="rounded-md p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-35"
          >
            <ChevronsRight className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </nav>
      </div>
    </div>
  );
}
