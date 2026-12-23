import type { UserRole, WorkflowStatus } from "@/types/content";

export interface StatusMeta {
  value: WorkflowStatus;
  label: string;
  shortLabel: string;
  description: string;
  stage: "gate1" | "production" | "gate2" | "publishing";
  toneClass: "tone-cream" | "tone-sky" | "tone-lavender" | "tone-rose" | "tone-mint";
}

export const STATUS_META: Record<WorkflowStatus, StatusMeta> = {
  idea_pending: {
    value: "idea_pending",
    label: "Idea",
    shortLabel: "Idea",
    description: "Waiting for an approver to approve this reference idea.",
    stage: "gate1",
    toneClass: "tone-cream",
  },
  idea_rejected: {
    value: "idea_rejected",
    label: "Idea parked",
    shortLabel: "Parked",
    description: "Declined at idea review. A creator can revise and re-submit.",
    stage: "gate1",
    toneClass: "tone-rose",
  },
  approved_for_production: {
    value: "approved_for_production",
    label: "Approved idea",
    shortLabel: "Approved idea",
    description: "Idea approved. Ready for script and production.",
    stage: "production",
    toneClass: "tone-sky",
  },
  in_production: {
    value: "in_production",
    label: "In production",
    shortLabel: "Creating",
    description: "Team is shooting, animating, or editing the recreated post.",
    stage: "production",
    toneClass: "tone-sky",
  },
  draft_review: {
    value: "draft_review",
    label: "Content for review",
    shortLabel: "For review",
    description: "Draft submitted. Waiting for approval before posting.",
    stage: "gate2",
    toneClass: "tone-lavender",
  },
  changes_requested: {
    value: "changes_requested",
    label: "Changes requested",
    shortLabel: "Changes requested",
    description: "Feedback left on the draft. Submit a revised version.",
    stage: "gate2",
    toneClass: "tone-rose",
  },
  changes_done: {
    value: "changes_done",
    label: "Changes done",
    shortLabel: "Changes done",
    description: "Revised draft submitted. Waiting for approval.",
    stage: "gate2",
    toneClass: "tone-lavender",
  },
  approved_to_post: {
    value: "approved_to_post",
    label: "Ready to post",
    shortLabel: "Ready to post",
    description: "Final cut approved. Ready to publish.",
    stage: "publishing",
    toneClass: "tone-mint",
  },
  posted: {
    value: "posted",
    label: "Posted",
    shortLabel: "Posted",
    description: "Published live on social media.",
    stage: "publishing",
    toneClass: "tone-mint",
  },
};

export const WORKFLOW_ORDER: WorkflowStatus[] = [
  "idea_pending",
  "approved_for_production",
  "in_production",
  "draft_review",
  "changes_requested",
  "changes_done",
  "approved_to_post",
  "posted",
  "idea_rejected",
];

/**
 * Transitions per role. Must stay strictly aligned with firestore.rules.
 */
export const CREATOR_TRANSITIONS: Record<WorkflowStatus, WorkflowStatus[]> = {
  idea_pending: [],
  idea_rejected: ["idea_pending"],
  approved_for_production: ["in_production", "draft_review"],
  in_production: ["draft_review"],
  draft_review: [],
  changes_requested: ["changes_done"],
  changes_done: [],
  approved_to_post: ["posted"],
  posted: [],
};

export const APPROVER_TRANSITIONS: Record<WorkflowStatus, WorkflowStatus[]> = {
  idea_pending: ["approved_for_production", "idea_rejected"],
  idea_rejected: ["approved_for_production"],
  approved_for_production: [],
  in_production: [],
  draft_review: ["approved_to_post", "changes_requested"],
  changes_requested: [],
  changes_done: ["approved_to_post", "changes_requested"],
  approved_to_post: [],
  posted: [],
};

export const ADMIN_TRANSITIONS: Record<WorkflowStatus, WorkflowStatus[]> = {
  idea_pending: ["approved_for_production", "idea_rejected"],
  idea_rejected: ["idea_pending", "approved_for_production"],
  approved_for_production: ["in_production", "draft_review", "idea_rejected"],
  in_production: ["draft_review", "approved_for_production"],
  draft_review: ["approved_to_post", "changes_requested"],
  changes_requested: ["changes_done", "approved_to_post"],
  changes_done: ["approved_to_post", "changes_requested"],
  approved_to_post: ["posted", "changes_requested"],
  posted: ["approved_to_post"],
};

const TRANSITIONS_BY_ROLE = {
  admin: ADMIN_TRANSITIONS,
  creator: CREATOR_TRANSITIONS,
  approver: APPROVER_TRANSITIONS,
};

/**
 * Returns whether a user with the given role can move an item from `from` to `to`.
 */
export function canUserPerformTransition(
  role: UserRole | null | undefined,
  from: WorkflowStatus,
  to: WorkflowStatus
): boolean {
  if (!role || from === to) return false;
  return TRANSITIONS_BY_ROLE[role][from]?.includes(to) ?? false;
}

/** Status an item moves to when a new draft is submitted. */
export function draftSubmitStatus(current: WorkflowStatus): WorkflowStatus {
  return current === "changes_requested" || current === "changes_done"
    ? "changes_done"
    : "draft_review";
}

export function isGate1Pending(status: WorkflowStatus): boolean {
  return status === "idea_pending";
}

export function isGate2Pending(status: WorkflowStatus): boolean {
  return status === "draft_review" || status === "changes_done";
}

export interface ProgressCheckpoint {
  key:
    | "approved_for_production"
    | "in_production"
    | "draft_review"
    | "approved_to_post"
    | "posted";
  label: string;
}

export interface WorkflowProgressState {
  checkpoints: ProgressCheckpoint[];
  currentIndex: number;
  isComplete: boolean;
  isRework: boolean;
  percent: number;
}

const BASE_PROGRESS_CHECKPOINTS: ProgressCheckpoint[] = [
  { key: "approved_for_production", label: "Approved idea" },
  { key: "in_production", label: "In production" },
  { key: "draft_review", label: "Content for review" },
  { key: "approved_to_post", label: "Ready to post" },
  { key: "posted", label: "Posted" },
];

const PROGRESS_INDEX: Partial<Record<WorkflowStatus, number>> = {
  approved_for_production: 0,
  in_production: 1,
  draft_review: 2,
  changes_requested: 2,
  changes_done: 2,
  approved_to_post: 3,
  posted: 4,
};

/**
 * Returns checkpoint progress once a Gate 1 idea has been approved;
 * returns null while the idea is still pending or parked.
 */
export function getWorkflowProgress(
  status: WorkflowStatus
): WorkflowProgressState | null {
  const currentIndex = PROGRESS_INDEX[status];
  if (currentIndex === undefined) {
    return null;
  }

  const isRework = status === "changes_requested";
  const isComplete = status === "posted";
  const reviewLabel = isRework
    ? "Changes requested"
    : status === "changes_done"
      ? "Changes done"
      : null;
  const checkpoints = BASE_PROGRESS_CHECKPOINTS.map((cp) =>
    cp.key === "draft_review" && reviewLabel ? { ...cp, label: reviewLabel } : cp
  );

  return {
    checkpoints,
    currentIndex,
    isComplete,
    isRework,
    percent: Math.round((currentIndex / (checkpoints.length - 1)) * 100),
  };
}
