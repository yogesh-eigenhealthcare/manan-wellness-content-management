"use client";

import React, { useState } from "react";
import { PlatformPicker } from "@/components/ui/PlatformPicker";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { VideoPlayerCard } from "@/components/video/VideoPlayerCard";
import { useAuth } from "@/contexts/AuthContext";
import {
  SCRIPT_FILE_ACCEPT,
  prepareScriptFile,
  type PreparedScriptFile,
} from "@/lib/fileUpload";
import type { SubmitIdeaInput } from "@/hooks/useContentItems";
import {
  FORMAT_OPTIONS,
  TOPIC_OPTIONS,
  approverNames,
  type ContentFormat,
  type EffortLevel,
  type HashtagPreset,
  type PostPlatform,
} from "@/types/content";

interface SubmitIdeaModalProps {
  open: boolean;
  onClose: () => void;
  hashtagPresets: HashtagPreset[];
  onSubmit: (input: SubmitIdeaInput) => Promise<string>;
}

export function SubmitIdeaModal({
  open,
  onClose,
  hashtagPresets,
  onSubmit,
}: SubmitIdeaModalProps) {
  const { teamUsers } = useAuth();
  const approvers = approverNames(teamUsers);
  const [format, setFormat] = useState<ContentFormat>("reel");
  const [title, setTitle] = useState("");
  const [topicType, setTopicType] = useState<string>("General");
  const [effortLevel, setEffortLevel] = useState<EffortLevel>("low");
  const [referenceUrl, setReferenceUrl] = useState("");
  const [callToAction, setCallToAction] = useState("");
  const [scriptMode, setScriptMode] = useState<"write" | "upload">("write");
  const [scriptText, setScriptText] = useState("");
  const [scriptFile, setScriptFile] = useState<PreparedScriptFile | null>(null);
  const [platforms, setPlatforms] = useState<PostPlatform[]>([]);
  const [hashtagsRaw, setHashtagsRaw] = useState("");
  const [assignedTo, setAssignedTo] = useState<string[]>([]);
  const [isPriority, setIsPriority] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleAssignee = (person: string) => {
    setAssignedTo((prev) =>
      prev.includes(person) ? prev.filter((a) => a !== person) : [...prev, person]
    );
  };

  const resetForm = () => {
    setFormat("reel");
    setTitle("");
    setTopicType("General");
    setEffortLevel("low");
    setReferenceUrl("");
    setCallToAction("");
    setScriptMode("write");
    setScriptText("");
    setScriptFile(null);
    setPlatforms([]);
    setHashtagsRaw("");
    setAssignedTo([]);
    setIsPriority(false);
    setError(null);
  };

  const handleScriptFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    setScriptFile(null);
    setError(null);
    if (!file) return;
    try {
      setScriptFile(await prepareScriptFile(file));
    } catch (err: unknown) {
      input.value = "";
      setError(err instanceof Error ? err.message : "Could not load file");
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const targetPostDate = new FormData(form).get("targetPostDate");
    setSubmitting(true);
    setError(null);
    try {
      const hashtags = Array.from(
        new Set(
          hashtagsRaw
            .split(/[\s,]+/)
            .map((t) => t.trim())
            .filter(Boolean)
            .map((t) => (t.startsWith("#") ? t : `#${t}`))
        )
      );
      await onSubmit({
        format,
        title,
        topicType,
        effortLevel,
        referenceUrl,
        referenceBackupUrl: "",
        referenceNotes: "",
        adaptationIdea: "",
        callToAction,
        scriptUrl: "",
        scriptText: scriptMode === "write" ? scriptText : "",
        scriptFile: scriptMode === "upload" ? scriptFile : null,
        platforms,
        hashtags,
        assignedTo,
        targetPostDate: typeof targetPostDate === "string" && targetPostDate ? targetPostDate : null,
        isPriority,
      });
      form.reset();
      resetForm();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to submit idea");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      titleId="submit-idea-title"
      title="Submit new content idea"
      subtitle="Share a reference link and adaptation note for approval"
      maxWidthClass="max-w-4xl"
    >
      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="space-y-3.5">
          <div>
            <span className="mb-1.5 block text-xs text-[var(--text-muted)]">
              Format
            </span>
            <div className="flex flex-wrap gap-2">
              {FORMAT_OPTIONS.map((opt) => (
                <label
                  key={opt.value}
                  className="studio-raised inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 text-xs font-medium"
                >
                  <input
                    type="radio"
                    name="format"
                    value={opt.value}
                    checked={format === opt.value}
                    onChange={() => setFormat(opt.value)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="idea-title"
              className="mb-1 block text-xs text-[var(--text-muted)]"
            >
              Title / Hook <span aria-hidden="true">*</span>
            </label>
            <input
              id="idea-title"
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="5 signs your nervous system is overloaded"
              className="studio-input h-9 w-full rounded-lg border px-3 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="idea-topic"
                className="mb-1 block text-xs text-[var(--text-muted)]"
              >
                Topic
              </label>
              <select
                id="idea-topic"
                value={topicType}
                onChange={(e) => setTopicType(e.target.value)}
                className="studio-input h-9 w-full rounded-lg border px-2.5 text-sm"
              >
                {TOPIC_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="idea-effort"
                className="mb-1 block text-xs text-[var(--text-muted)]"
              >
                Effort level
              </label>
              <select
                id="idea-effort"
                value={effortLevel}
                onChange={(e) => setEffortLevel(e.target.value as EffortLevel)}
                className="studio-input h-9 w-full rounded-lg border px-2.5 text-sm"
              >
                <option value="low">Low effort</option>
                <option value="high">High effort</option>
                <option value="general">General</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="idea-target-date"
              className="mb-1 block text-xs text-[var(--text-muted)]"
            >
              Target post date (optional)
            </label>
            <input
              id="idea-target-date"
              name="targetPostDate"
              type="date"
              min="0001-01-01"
              max="9999-12-31"
              className="studio-input h-9 w-full rounded-lg border px-2.5 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="idea-ref-url"
              className="mb-1 block text-xs text-[var(--text-muted)]"
            >
              Reference URL
            </label>
            <input
              id="idea-ref-url"
              type="url"
              spellCheck={false}
              value={referenceUrl}
              onChange={(e) => setReferenceUrl(e.target.value)}
              placeholder="https://www.instagram.com/reel/..."
              className="studio-input h-9 w-full rounded-lg border px-3 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="idea-cta"
              className="mb-1 block text-xs text-[var(--text-muted)]"
            >
              Call to action
            </label>
            <input
              id="idea-cta"
              type="text"
              value={callToAction}
              onChange={(e) => setCallToAction(e.target.value)}
              placeholder='Comment "HELP" to book a session'
              className="studio-input h-9 w-full rounded-lg border px-3 text-sm"
            />
          </div>

          <div>
            <span className="mb-1.5 block text-xs text-[var(--text-muted)]">
              Upload platform
            </span>
            <PlatformPicker value={platforms} onChange={setPlatforms} />
          </div>

          <div>
            <span className="mb-1.5 block text-xs text-[var(--text-muted)]">
              Suggested assignee
            </span>
            <div className="flex flex-wrap gap-1.5">
              {approvers.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  No approvers yet. An admin can add them in Settings.
                </p>
              ) : null}
              {approvers.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => toggleAssignee(p)}
                  className={`h-8 rounded-full border px-3 text-xs capitalize transition-colors ${
                    assignedTo.includes(p)
                      ? "border-[var(--accent-border)] bg-[var(--accent)] font-medium text-[var(--accent-ink)]"
                      : "studio-surface text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="idea-hashtags"
              className="mb-1 block text-xs text-[var(--text-muted)]"
            >
              Hashtags (optional)
            </label>
            <input
              id="idea-hashtags"
              type="text"
              value={hashtagsRaw}
              onChange={(e) => setHashtagsRaw(e.target.value)}
              placeholder="#MananWellness #MentalHealthAwareness"
              className="studio-input h-9 w-full rounded-lg border px-3 text-xs"
            />
            {hashtagPresets.length > 0 ? (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {hashtagPresets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      setHashtagsRaw((prev) =>
                        [prev.trim(), preset.tags.join(" ")].filter(Boolean).join(" ")
                      )
                    }
                    className="studio-raised rounded border px-2 py-0.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                  >
                    + {preset.category}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <VideoPlayerCard
              label="Reference preview"
              url={referenceUrl}
              emptyHint="Paste a reference URL on the left to preview it here."
            />

            <fieldset>
              <legend className="mb-1.5 text-xs text-[var(--text-muted)]">Script</legend>
              <div className="mb-2 flex gap-2">
                {(["write", "upload"] as const).map((mode) => (
                  <label
                    key={mode}
                    className="studio-raised inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 text-xs font-medium"
                  >
                    <input
                      type="radio"
                      name="script-mode"
                      checked={scriptMode === mode}
                      onChange={() => {
                        setScriptMode(mode);
                        setScriptFile(null);
                      }}
                    />
                    <span>{mode === "write" ? "Write script" : "Upload script"}</span>
                  </label>
                ))}
              </div>
              {scriptMode === "write" ? (
                <textarea
                  aria-label="Script"
                  rows={6}
                  maxLength={15000}
                  value={scriptText}
                  onChange={(e) => setScriptText(e.target.value)}
                  placeholder="Hook, lines, or scene breakdown"
                  className="studio-input w-full rounded-lg border px-3 py-2 text-sm"
                />
              ) : (
                <>
                  <input
                    type="file"
                    aria-label="Script file"
                    accept={SCRIPT_FILE_ACCEPT}
                    onChange={handleScriptFile}
                    className="studio-input block w-full cursor-pointer rounded-lg border px-3 py-2 text-xs"
                  />
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                    PDF, Word or text file up to 650 KB
                  </p>
                </>
              )}
            </fieldset>
          </div>

          <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
            <label className="studio-raised flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs">
              <div>
                <span className="font-medium text-[var(--text-primary)]">
                  Mark as priority for review
                </span>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Highlights this idea at the top of the dashboard review queue.
                </p>
              </div>
              <input
                type="checkbox"
                checked={isPriority}
                onChange={(e) => setIsPriority(e.target.checked)}
                className="h-4 w-4 rounded accent-[var(--accent)]"
              />
            </label>

            {error ? (
              <div
                role="alert"
                className="studio-raised rounded-lg border border-l-4 px-3 py-2 text-xs text-[var(--danger)]"
                style={{ borderLeftColor: "var(--danger)" }}
              >
                {error}
              </div>
            ) : null}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="studio-raised h-9 rounded-full border px-4 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="studio-btn-accent h-9 rounded-full px-5 text-xs font-medium disabled:opacity-50"
              >
                {submitting ? "Submitting" : "Submit for approval"}
              </button>
            </div>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}
