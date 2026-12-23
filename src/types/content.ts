export type UserRole = "admin" | "creator" | "approver";

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Admin",
  creator: "Creator",
  approver: "Approver",
};

/**
 * Maps a stored role to a current one. Accounts created before the three-role
 * model still hold "manager" (now admin) or "member" (now creator).
 * Must stay aligned with firestore.rules.
 */
export function normalizeRole(raw: unknown): UserRole {
  if (raw === "admin" || raw === "manager") return "admin";
  if (raw === "approver") return "approver";
  return "creator";
}

export type ContentFormat = "reel" | "long_form" | "carousel";

export type EffortLevel = "low" | "high" | "general";

export type PostPlatform = "instagram" | "youtube" | "linkedin";

export const PLATFORM_OPTIONS: { value: PostPlatform; label: string }[] = [
  { value: "instagram", label: "Instagram" },
  { value: "youtube", label: "YouTube" },
  { value: "linkedin", label: "LinkedIn" },
];

export type DraftKind = "video" | "image" | "pdf";

export type WorkflowStatus =
  | "idea_pending"
  | "idea_rejected"
  | "approved_for_production"
  | "in_production"
  | "draft_review"
  | "changes_requested"
  | "changes_done"
  | "approved_to_post"
  | "posted";

export type CommentActionType =
  | "comment"
  | "gate1_approve"
  | "gate1_reject"
  | "draft_submit"
  | "gate2_approve"
  | "gate2_request_changes"
  | "posted";

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: UserRole;
  teamTag: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RolePreassignment {
  email: string;
  role: UserRole;
  teamTag: string;
  updatedAt?: unknown;
}

export interface ContentItem {
  id: string;
  serialNo: number;
  format: ContentFormat;
  title: string;
  topicType: string;
  effortLevel: EffortLevel;
  status: WorkflowStatus;
  referenceUrl: string;
  referenceBackupUrl: string;
  referenceNotes: string;
  adaptationIdea: string;
  callToAction: string;
  scriptUrl: string;
  scriptText: string;
  hashtags: string[];
  assignedTo: string[];
  targetPostDate: string | null;
  submittedDate?: string | null;
  isPriority?: boolean;
  /** Where the post will be published. */
  platforms?: PostPlatform[];
  /** Name of the uploaded script file, stored in the scripts subcollection. */
  scriptFileName?: string | null;
  latestDraftUrl: string | null;
  latestDraftKind?: DraftKind | null;
  latestDraftName?: string | null;
  latestDraftVersion: number;
  publishedUrl: string | null;
  gate1ReviewedBy: string | null;
  gate1ReviewedAt: unknown | null;
  gate1Feedback: string | null;
  gate2ReviewedBy: string | null;
  gate2ReviewedAt: unknown | null;
  gate2Feedback: string | null;
  createdByUid: string;
  createdByName: string;
  createdAt: unknown;
  updatedAt: unknown;
  updatedByUid?: string | null;
  updatedByName?: string | null;
}

export interface DraftSubmission {
  id: string;
  version: number;
  draftKind?: DraftKind;
  videoUrl: string;
  fileDataUrl?: string;
  fileName?: string;
  mimeType?: string;
  notes: string;
  submittedByUid: string;
  submittedByName: string;
  submittedAt: unknown;
}

export interface ContentComment {
  id: string;
  authorUid: string;
  authorName: string;
  authorRole: UserRole;
  actionType: CommentActionType;
  draftVersion: number | null;
  timestampLabel: string | null;
  body: string;
  createdAt: unknown;
}

export interface HashtagPreset {
  id: string;
  category: string;
  tags: string[];
  updatedAt?: unknown;
}

export const FORMAT_OPTIONS: { value: ContentFormat; label: string }[] = [
  { value: "reel", label: "Reels / Shorts" },
  { value: "long_form", label: "Long form" },
  { value: "carousel", label: "Carousel / Post" },
];

export function formatLabel(format: ContentFormat | string): string {
  if (format === "reel") return "Reels / Shorts";
  if (format === "long_form") return "Long form";
  if (format === "carousel") return "Carousel / Post";
  return format;
}

export const TOPIC_OPTIONS = [
  "Anxiety",
  "Depression",
  "Overthink",
  "Panic attack",
  "Relationship",
  "Stress",
  "General",
  "funny meme",
] as const;

/**
 * Strips honorific "mam" (e.g. "Pragati Mam" -> "Pragati", "pragati mam" -> "pragati")
 * and collapses extra whitespace so team member names stay consistent.
 */
export function normalizeAssigneeName(name: string): string {
  return name.replace(/\bmam\b/gi, "").replace(/\s+/g, " ").trim();
}

export function normalizeAssignees(names?: string[] | null): string[] {
  if (!names || names.length === 0) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of names) {
    const cleaned = normalizeAssigneeName(raw);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
  }
  return result;
}

/** Names offered as suggested assignees: signed-in users with the approver role. */
export function approverNames(users: UserProfile[]): string[] {
  return normalizeAssignees(
    users.filter((u) => u.role === "approver").map((u) => u.displayName)
  ).sort((a, b) => a.localeCompare(b));
}

/** Assignee filter choices: approvers plus any name already saved on an item. */
export function assigneeFilterOptions(
  users: UserProfile[],
  items: Pick<ContentItem, "assignedTo">[]
): string[] {
  return normalizeAssignees([
    ...approverNames(users),
    ...items.flatMap((item) => item.assignedTo),
  ]).sort((a, b) => a.localeCompare(b));
}
