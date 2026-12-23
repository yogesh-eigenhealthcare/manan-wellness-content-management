"use client";

import { useEffect, useState } from "react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { getTodayDateString } from "@/lib/date";
import type { PreparedDraftFile, PreparedScriptFile } from "@/lib/fileUpload";
import { draftSubmitStatus } from "@/lib/workflow";
import {
  normalizeAssignees,
  normalizeRole,
  type CommentActionType,
  type ContentComment,
  type ContentFormat,
  type ContentItem,
  type DraftSubmission,
  type EffortLevel,
  type HashtagPreset,
  type PostPlatform,
} from "@/types/content";

export interface SubmitIdeaInput {
  format: ContentFormat;
  title: string;
  topicType: string;
  effortLevel: EffortLevel;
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
  isPriority?: boolean;
  platforms: PostPlatform[];
  scriptFile: PreparedScriptFile | null;
}

export function useContentItems() {
  const { user, profile, role, isAdmin, canReview } = useAuth();
  const [items, setItems] = useState<ContentItem[]>([]);
  const [hashtagPresets, setHashtagPresets] = useState<HashtagPreset[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setItems([]);
      setHashtagPresets([]);
      setLoading(false);
      return;
    }

    const unsubItems = onSnapshot(
      query(collection(db, "contentItems"), orderBy("updatedAt", "desc")),
      (snap) => {
        const list = snap.docs.map((d) => {
          const data = d.data() as Omit<ContentItem, "id">;
          return {
            id: d.id,
            ...data,
            assignedTo: normalizeAssignees(data.assignedTo),
          };
        });
        setItems(list);
        setLoading(false);
      },
      (err) => {
        console.error("Failed to subscribe to contentItems:", err);
        setLoading(false);
      }
    );

    const unsubHashtags = onSnapshot(
      query(collection(db, "hashtagPresets"), orderBy("category", "asc")),
      (snap) => {
        setHashtagPresets(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<HashtagPreset, "id">),
          }))
        );
      }
    );

    return () => {
      unsubItems();
      unsubHashtags();
    };
  }, [user]);

  const actorName = (
    profile?.displayName ||
    profile?.email ||
    "Team Member"
  ).slice(0, 100);
  const actorRole = role ?? "creator";

  const addAuditComment = async (
    itemId: string,
    actionType: CommentActionType,
    body: string,
    draftVersion: number | null = null,
    timestampLabel: string | null = null
  ) => {
    if (!user) throw new Error("Not authenticated");
    await addDoc(collection(db, "contentItems", itemId, "comments"), {
      authorUid: user.uid,
      authorName: actorName,
      authorRole: actorRole,
      actionType,
      draftVersion,
      timestampLabel,
      body: body.trim(),
      createdAt: serverTimestamp(),
    });
  };

  const scriptFileRef = (itemId: string) =>
    doc(db, "contentItems", itemId, "scripts", "current");

  const scriptFileData = (file: PreparedScriptFile) => ({
    fileName: file.fileName,
    fileDataUrl: file.fileDataUrl,
    uploadedByUid: user?.uid,
    uploadedAt: serverTimestamp(),
  });

  /** Stores or replaces the item's script file. */
  const uploadScriptFile = async (itemId: string, file: PreparedScriptFile) => {
    if (!user) throw new Error("Not authenticated");
    const batch = writeBatch(db);
    batch.update(doc(db, "contentItems", itemId), {
      scriptFileName: file.fileName,
      updatedAt: serverTimestamp(),
      updatedByUid: user.uid,
      updatedByName: actorName,
    });
    batch.set(scriptFileRef(itemId), scriptFileData(file));
    await batch.commit();
  };

  /** Fetched on demand so item lists don't carry file contents. */
  const getScriptFileUrl = async (itemId: string): Promise<string> => {
    const snap = await getDoc(scriptFileRef(itemId));
    const url = snap.data()?.fileDataUrl;
    if (typeof url !== "string") throw new Error("Script file not found.");
    return url;
  };

  const submitIdea = async (input: SubmitIdeaInput): Promise<string> => {
    if (!user) throw new Error("Not authenticated");
    const maxSerial = items.reduce(
      (max, item) => (item.serialNo > max ? item.serialNo : max),
      0
    );

    const docRef = doc(collection(db, "contentItems"));
    const batch = writeBatch(db);
    batch.set(docRef, {
      platforms: input.platforms,
      scriptFileName: input.scriptFile?.fileName ?? null,
      serialNo: maxSerial + 1,
      format: input.format,
      title: input.title.trim(),
      topicType: input.topicType,
      effortLevel: input.effortLevel,
      status: "idea_pending",
      referenceUrl: input.referenceUrl.trim(),
      referenceBackupUrl: input.referenceBackupUrl.trim(),
      referenceNotes: input.referenceNotes.trim(),
      adaptationIdea: input.adaptationIdea.trim(),
      callToAction: input.callToAction.trim(),
      scriptUrl: input.scriptUrl.trim(),
      scriptText: input.scriptText.trim(),
      hashtags: input.hashtags,
      assignedTo: normalizeAssignees(input.assignedTo),
      targetPostDate: input.targetPostDate || null,
      submittedDate: getTodayDateString(),
      isPriority: Boolean(input.isPriority),
      latestDraftUrl: null,
      latestDraftKind: null,
      latestDraftName: null,
      latestDraftVersion: 0,
      publishedUrl: null,
      gate1ReviewedBy: null,
      gate1ReviewedAt: null,
      gate1Feedback: null,
      gate2ReviewedBy: null,
      gate2ReviewedAt: null,
      gate2Feedback: null,
      createdByUid: user.uid,
      createdByName: actorName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      updatedByUid: user.uid,
      updatedByName: actorName,
    });
    if (input.scriptFile) {
      batch.set(scriptFileRef(docRef.id), scriptFileData(input.scriptFile));
    }
    await batch.commit();

    return docRef.id;
  };

  const reviewGate1 = async (
    itemId: string,
    decision: "approved_for_production" | "idea_rejected",
    feedback: string,
    overrides?: { assignedTo?: string[]; effortLevel?: EffortLevel }
  ) => {
    if (!user) throw new Error("Not authenticated");
    if (!canReview) {
      throw new Error("Only an admin or approver can approve or decline ideas.");
    }
    const payload: Record<string, unknown> = {
      status: decision,
      gate1ReviewedBy: actorName,
      gate1ReviewedAt: serverTimestamp(),
      gate1Feedback: feedback.trim(),
      updatedAt: serverTimestamp(),
      updatedByUid: user.uid,
      updatedByName: actorName,
    };
    // Approvers may only change approval fields (see firestore.rules).
    if (isAdmin && overrides?.assignedTo) {
      payload.assignedTo = normalizeAssignees(overrides.assignedTo);
    }
    if (isAdmin && overrides?.effortLevel) {
      payload.effortLevel = overrides.effortLevel;
    }

    await updateDoc(doc(db, "contentItems", itemId), payload);
    await addAuditComment(
      itemId,
      decision === "approved_for_production" ? "gate1_approve" : "gate1_reject",
      feedback.trim() ||
        (decision === "approved_for_production"
          ? "Approved for recreation."
          : "Declined at idea review.")
    );
  };

  const resubmitIdea = async (itemId: string, notes?: string) => {
    if (!user) throw new Error("Not authenticated");
    await updateDoc(doc(db, "contentItems", itemId), {
      status: "idea_pending",
      updatedAt: serverTimestamp(),
      updatedByUid: user.uid,
      updatedByName: actorName,
    });
    if (notes?.trim()) {
      await addAuditComment(itemId, "comment", `Re-submitted idea: ${notes.trim()}`);
    }
  };

  const startProduction = async (itemId: string) => {
    if (!user) throw new Error("Not authenticated");
    await updateDoc(doc(db, "contentItems", itemId), {
      status: "in_production",
      updatedAt: serverTimestamp(),
      updatedByUid: user.uid,
      updatedByName: actorName,
    });
  };

  const submitDraftLink = async (
    itemId: string,
    currentVersion: number,
    videoUrl: string,
    notes: string
  ) => {
    if (!user) throw new Error("Not authenticated");
    const nextVersion = currentVersion + 1;
    const cleanUrl = videoUrl.trim();
    const cleanNotes = notes.trim().slice(0, 2000);

    const batch = writeBatch(db);
    const itemRef = doc(db, "contentItems", itemId);
    const draftRef = doc(collection(db, "contentItems", itemId, "drafts"));
    const commentRef = doc(collection(db, "contentItems", itemId, "comments"));

    batch.update(itemRef, {
      status: draftSubmitStatus(
        items.find((i) => i.id === itemId)?.status ?? "in_production"
      ),
      latestDraftUrl: cleanUrl,
      latestDraftKind: "video",
      latestDraftName: null,
      latestDraftVersion: nextVersion,
      updatedAt: serverTimestamp(),
      updatedByUid: user.uid,
      updatedByName: actorName,
    });

    batch.set(draftRef, {
      version: nextVersion,
      draftKind: "video",
      videoUrl: cleanUrl,
      notes: cleanNotes,
      submittedByUid: user.uid,
      submittedByName: actorName,
      submittedAt: serverTimestamp(),
    });

    batch.set(commentRef, {
      authorUid: user.uid,
      authorName: actorName,
      authorRole: actorRole,
      actionType: "draft_submit",
      draftVersion: nextVersion,
      timestampLabel: null,
      body:
        cleanNotes ||
        `Submitted video draft v${nextVersion} for review.`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  };

  const submitDraftFile = async (
    itemId: string,
    currentVersion: number,
    file: PreparedDraftFile,
    notes: string
  ) => {
    if (!user) throw new Error("Not authenticated");
    const nextVersion = currentVersion + 1;
    const cleanNotes = notes.trim().slice(0, 2000);
    const safeFileName = file.fileName.slice(0, 200) || `draft-v${nextVersion}`;
    const safeMimeType = file.mimeType.slice(0, 100);

    const batch = writeBatch(db);
    const itemRef = doc(db, "contentItems", itemId);
    const draftRef = doc(collection(db, "contentItems", itemId, "drafts"));
    const commentRef = doc(collection(db, "contentItems", itemId, "comments"));

    batch.update(itemRef, {
      status: draftSubmitStatus(
        items.find((i) => i.id === itemId)?.status ?? "in_production"
      ),
      latestDraftUrl: null,
      latestDraftKind: file.draftKind,
      latestDraftName: safeFileName,
      latestDraftVersion: nextVersion,
      updatedAt: serverTimestamp(),
      updatedByUid: user.uid,
      updatedByName: actorName,
    });

    batch.set(draftRef, {
      version: nextVersion,
      draftKind: file.draftKind,
      videoUrl: "",
      fileDataUrl: file.fileDataUrl,
      fileName: safeFileName,
      mimeType: safeMimeType,
      notes: cleanNotes,
      submittedByUid: user.uid,
      submittedByName: actorName,
      submittedAt: serverTimestamp(),
    });

    batch.set(commentRef, {
      authorUid: user.uid,
      authorName: actorName,
      authorRole: actorRole,
      actionType: "draft_submit",
      draftVersion: nextVersion,
      timestampLabel: null,
      body:
        cleanNotes ||
        `Uploaded ${file.draftKind.toUpperCase()} (${safeFileName}) draft v${nextVersion} for review.`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  };

  const reviewGate2 = async (
    itemId: string,
    draftVersion: number,
    decision: "approved_to_post" | "changes_requested",
    feedback: string
  ) => {
    if (!user) throw new Error("Not authenticated");
    if (!canReview) {
      throw new Error("Only an admin or approver can approve or request changes on drafts.");
    }
    const cleanFeedback = feedback.trim();
    await updateDoc(doc(db, "contentItems", itemId), {
      status: decision,
      gate2ReviewedBy: actorName,
      gate2ReviewedAt: serverTimestamp(),
      gate2Feedback: cleanFeedback,
      updatedAt: serverTimestamp(),
      updatedByUid: user.uid,
      updatedByName: actorName,
    });

    await addAuditComment(
      itemId,
      decision === "approved_to_post" ? "gate2_approve" : "gate2_request_changes",
      cleanFeedback ||
        (decision === "approved_to_post"
          ? `Approved draft v${draftVersion} for posting.`
          : `Requested changes on draft v${draftVersion}.`),
      draftVersion
    );
  };

  const markPosted = async (itemId: string, publishedUrl: string) => {
    if (!user) throw new Error("Not authenticated");
    const cleanUrl = publishedUrl.trim();
    await updateDoc(doc(db, "contentItems", itemId), {
      status: "posted",
      publishedUrl: cleanUrl,
      updatedAt: serverTimestamp(),
      updatedByUid: user.uid,
      updatedByName: actorName,
    });
    await addAuditComment(itemId, "posted", `Published live: ${cleanUrl}`);
  };

  const updateItemDetails = async (
    itemId: string,
    updates: Partial<
      Pick<
        ContentItem,
        | "title"
        | "format"
        | "topicType"
        | "effortLevel"
        | "referenceUrl"
        | "referenceBackupUrl"
        | "referenceNotes"
        | "adaptationIdea"
        | "callToAction"
        | "scriptUrl"
        | "scriptText"
        | "hashtags"
        | "assignedTo"
        | "targetPostDate"
        | "isPriority"
        | "platforms"
      >
    >
  ) => {
    if (!user) throw new Error("Not authenticated");
    const payload = {
      ...updates,
      ...(updates.assignedTo !== undefined
        ? { assignedTo: normalizeAssignees(updates.assignedTo) }
        : {}),
      updatedAt: serverTimestamp(),
      updatedByUid: user.uid,
      updatedByName: actorName,
    };
    await updateDoc(doc(db, "contentItems", itemId), payload);
  };

  const deleteContentItem = async (itemId: string) => {
    if (!isAdmin) {
      throw new Error("Only an admin can delete content items.");
    }
    await deleteDoc(doc(db, "contentItems", itemId));
  };

  return {
    items,
    hashtagPresets,
    loading,
    submitIdea,
    reviewGate1,
    resubmitIdea,
    startProduction,
    submitDraftLink,
    submitDraftFile,
    reviewGate2,
    markPosted,
    updateItemDetails,
    deleteContentItem,
    addAuditComment,
    uploadScriptFile,
    getScriptFileUrl,
  };
}

export function useItemSubcollections(itemId: string | null) {
  const [drafts, setDrafts] = useState<DraftSubmission[]>([]);
  const [comments, setComments] = useState<ContentComment[]>([]);

  useEffect(() => {
    if (!itemId) {
      setDrafts([]);
      setComments([]);
      return;
    }

    const unsubDrafts = onSnapshot(
      query(
        collection(db, "contentItems", itemId, "drafts"),
        orderBy("version", "desc")
      ),
      (snap) => {
        setDrafts(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<DraftSubmission, "id">),
          }))
        );
      },
      (err) => {
        console.error("Failed to subscribe to drafts:", err);
      }
    );

    const unsubComments = onSnapshot(
      query(
        collection(db, "contentItems", itemId, "comments"),
        orderBy("createdAt", "asc")
      ),
      (snap) => {
        setComments(
          snap.docs.map((d) => {
            const data = d.data() as Omit<ContentComment, "id">;
            return { id: d.id, ...data, authorRole: normalizeRole(data.authorRole) };
          })
        );
      },
      (err) => {
        console.error("Failed to subscribe to comments:", err);
      }
    );

    return () => {
      unsubDrafts();
      unsubComments();
    };
  }, [itemId]);

  return { drafts, comments };
}
