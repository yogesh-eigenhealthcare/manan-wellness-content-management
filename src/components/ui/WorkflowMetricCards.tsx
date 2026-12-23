import { ChevronRight } from "lucide-react";
import { STATUS_META } from "@/lib/workflow";

const metrics = [
  { status: "idea_pending", label: "Idea", page: "board" },
  { status: "in_production", label: "Approved idea", page: "board" },
  { status: "draft_review", label: "Content for review", page: "board" },
  { status: "changes_requested", label: "Changes requested", page: "board" },
  { status: "changes_done", label: "Changes done", page: "board" },
  { status: "approved_to_post", label: "Ready & posted", page: "content" },
] as const;

type MetricStatus = (typeof metrics)[number]["status"];

interface WorkflowMetricCardsProps {
  counts: Record<MetricStatus, number>;
  details?: Partial<Record<MetricStatus, string>>;
  onNavigate?: (page: "board" | "content") => void;
}

export function WorkflowMetricCards({ counts, details, onNavigate }: WorkflowMetricCardsProps) {
  return (
    <ul aria-label="Workflow metrics" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      {metrics.map(({ status, label, page }) => {
        const detail = details?.[status];
        const cardClass = `studio-tone ${STATUS_META[status].toneClass} flex h-full w-full flex-col items-start rounded-xl border p-3 text-left sm:p-4`;
        const content = (
          <>
            <span className="flex min-h-10 items-start gap-2 text-[13px] font-semibold leading-5">
              <span aria-hidden="true" className="studio-tone-dot mt-1.5 size-2 rounded-full" />
              {label}
            </span>
            <span className="mt-2 flex w-full items-center justify-between gap-2">
              <span className="text-3xl font-semibold leading-none tracking-tight tabular-nums">
                {counts[status]}
              </span>
              {onNavigate && <ChevronRight aria-hidden="true" className="size-4" strokeWidth={1.5} />}
            </span>
            {detail && <span className="mt-2 text-xs leading-5">{detail}</span>}
          </>
        );

        return (
          <li key={status} className="min-w-0">
            {onNavigate ? (
              <button type="button" onClick={() => onNavigate(page)} className={`${cardClass} studio-tone-interactive`}>
                {content}
              </button>
            ) : (
              <div className={cardClass}>{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
