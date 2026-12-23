"use client";

import React, { useState } from "react";
import { Check, Copy, Hash, Monitor, Moon, Sun, Trash2, UserPlus } from "lucide-react";
import { AnalyticsSourcesSection } from "@/components/analytics/AnalyticsSourcesSection";
import { ConnectedAccountsSection } from "@/components/social/ConnectedAccountsSection";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme, type ThemePreference } from "@/contexts/ThemeContext";
import {
  ROLE_LABELS,
  type HashtagPreset,
  type UserProfile,
  type UserRole,
} from "@/types/content";

const PAGE_SIZE = 4;

function ShowMoreButton({
  expanded,
  hidden,
  onClick,
}: {
  expanded: boolean;
  hidden: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={expanded}
      onClick={onClick}
      className="studio-raised h-8 w-full rounded-full border text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
    >
      {expanded ? "Show less" : `Show more (${hidden})`}
    </button>
  );
}

interface SettingsViewProps {
  hashtagPresets: HashtagPreset[];
}

export function SettingsView({ hashtagPresets }: SettingsViewProps) {
  const { preference, systemScheme, setThemePreference } = useTheme();
  const {
    profile,
    teamUsers,
    preassignments,
    isAdmin,
    updateMemberRole,
    saveRolePreassignment,
    removeRolePreassignment,
    removeMember,
  } = useAuth();

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<UserRole>("creator");
  const [teamTag, setTeamTag] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  /** Role picked in a row but not saved yet, by uid. */
  const [roleDrafts, setRoleDrafts] = useState<Record<string, UserRole>>({});
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [teamMsg, setTeamMsg] = useState<string | null>(null);
  const [showAllMembers, setShowAllMembers] = useState(false);
  const [showAllInvites, setShowAllInvites] = useState(false);

  const visibleMembers = showAllMembers ? teamUsers : teamUsers.slice(0, PAGE_SIZE);
  const memberEmails = new Set(teamUsers.map((u) => u.email.toLowerCase()));
  const pendingInvites = preassignments.filter((p) => !memberEmails.has(p.email));
  const visibleInvites = showAllInvites ? pendingInvites : pendingInvites.slice(0, PAGE_SIZE);

  const discardRoleDraft = (uid: string) =>
    setRoleDrafts((drafts) => {
      const next = { ...drafts };
      delete next[uid];
      return next;
    });

  const handleSaveRole = async (member: UserProfile) => {
    const nextRole = roleDrafts[member.uid];
    if (!nextRole) return;
    setSavingUid(member.uid);
    setTeamMsg(null);
    try {
      await updateMemberRole(member.uid, nextRole, member.teamTag);
      discardRoleDraft(member.uid);
      setTeamMsg(`${member.displayName} is now ${ROLE_LABELS[nextRole]}.`);
    } catch (err: unknown) {
      setTeamMsg(err instanceof Error ? err.message : "Failed to save the role");
    } finally {
      setSavingUid(null);
    }
  };

  const handleRemoveMember = async (member: UserProfile) => {
    if (!window.confirm(`Remove ${member.displayName} (${member.email})? They will lose access.`)) {
      return;
    }
    setTeamMsg(null);
    try {
      await removeMember(member.uid, member.email);
      discardRoleDraft(member.uid);
      setTeamMsg(`Removed ${member.email}.`);
    } catch (err: unknown) {
      setTeamMsg(err instanceof Error ? err.message : "Failed to remove the member");
    }
  };

  const handlePreassign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      await saveRolePreassignment(email, role, teamTag);
      setMsg(`Added ${email.trim().toLowerCase()}. They can now sign in.`);
      setEmail("");
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : "Failed to add the user");
    } finally {
      setBusy(false);
    }
  };

  const handleCopyTags = async (preset: HashtagPreset) => {
    await navigator.clipboard.writeText(preset.tags.join(" "));
    setCopiedId(preset.id);
    setTimeout(() => setCopiedId((c) => (c === preset.id ? null : c)), 1800);
  };

  const themeOptions: {
    value: ThemePreference;
    label: string;
    description: string;
    icon: React.ReactNode;
  }[] = [
    {
      value: "system",
      label: `System (${systemScheme})`,
      description: "Matches your device theme",
      icon: <Monitor className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />,
    },
    {
      value: "light",
      label: "Light",
      description: "Bright studio surface",
      icon: <Sun className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />,
    },
    {
      value: "dark",
      label: "Dark",
      description: "Graphite dark studio",
      icon: <Moon className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />,
    },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
        Settings
      </h1>

      {/* Appearance */}
      <section className="studio-surface rounded-2xl border p-5">
        <h2 className="text-base font-semibold text-[var(--text-primary)]">
          Appearance
        </h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Choose Dark, Light, or System theme
        </p>

        <fieldset className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <legend className="sr-only">Theme preference</legend>
          {themeOptions.map((opt) => {
            const active = preference === opt.value;
            return (
              <label
                key={opt.value}
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                  active
                    ? "border-[var(--accent-border)] bg-[var(--accent-soft)]"
                    : "studio-raised hover:bg-[var(--bg-hover)]"
                }`}
              >
                <input
                  type="radio"
                  name="theme-preference"
                  value={opt.value}
                  checked={active}
                  onChange={() => setThemePreference(opt.value)}
                  className="mt-0.5"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-medium text-[var(--text-primary)]">
                    {opt.icon}
                    <span>{opt.label}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {opt.description}
                  </p>
                </div>
              </label>
            );
          })}
        </fieldset>
      </section>

      {/* Team roles and access */}
      <section className="studio-surface space-y-4 rounded-2xl border p-5">
        <div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Team roles and permissions
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Creators submit ideas, scripts and videos. Approvers comment and approve. Admins can do both and manage roles. Only people added by an admin can sign in.
          </p>
        </div>

        {!isAdmin ? (
          <div className="studio-raised rounded-xl border px-4 py-3 text-xs text-[var(--text-secondary)]">
            Only an admin can change roles. To set up the first admin, add the email to{" "}
            <code className="font-mono-meta">scripts/managers.json</code> and run{" "}
            <code className="font-mono-meta">npm run seed:managers</code>.
          </div>
        ) : (
          <form
            onSubmit={handlePreassign}
            className="studio-raised space-y-3 rounded-xl border p-4"
          >
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
              <UserPlus className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
              <span>Add a user by email</span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
              <input
                type="email"
                required
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@mananwellness.com"
                className="studio-input h-9 sm:col-span-2 rounded-xl border px-3 text-sm"
              />
              <select
                aria-label="Role for the new user"
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="studio-input h-9 rounded-xl border px-2.5 text-sm"
              >
                {Object.entries(ROLE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={busy}
                className="studio-btn-accent h-9 rounded-full px-3 text-xs font-medium disabled:opacity-50"
              >
                Add user
              </button>
            </div>
            <input
              type="text"
              value={teamTag}
              onChange={(e) => setTeamTag(e.target.value)}
              placeholder="Team label"
              className="studio-input h-9 w-full rounded-xl border px-3 text-xs"
            />
            {msg ? (
              <p role="status" className="text-xs font-medium text-[var(--accent-text)]">
                {msg}
              </p>
            ) : null}
          </form>
        )}

        <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)]">
          {visibleMembers.map((u) => (
            <div
              key={u.uid}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
            >
              <div>
                <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                  <span>{u.displayName}</span>
                  {u.uid === profile?.uid ? (
                    <span className="studio-raised rounded border px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                      You
                    </span>
                  ) : null}
                </div>
                <div className="text-xs text-[var(--text-muted)]">
                  {u.email} {u.teamTag ? `· ${u.teamTag}` : ""}
                </div>
              </div>

              {isAdmin ? (
                <div className="flex items-center gap-2">
                  {roleDrafts[u.uid] ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleSaveRole(u)}
                        disabled={savingUid === u.uid}
                        className="studio-btn-accent h-8 rounded-full px-3 text-xs font-medium disabled:opacity-50"
                      >
                        {savingUid === u.uid ? "Saving" : "Save"}
                      </button>
                      <button
                        type="button"
                        onClick={() => discardRoleDraft(u.uid)}
                        disabled={savingUid === u.uid}
                        className="h-8 px-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        Cancel
                      </button>
                    </>
                  ) : null}
                  <select
                    aria-label={`Role for ${u.displayName}`}
                    value={roleDrafts[u.uid] ?? u.role}
                    disabled={savingUid === u.uid || u.uid === profile?.uid}
                    onChange={(e) => {
                      const next = e.target.value as UserRole;
                      setTeamMsg(null);
                      if (next === u.role) discardRoleDraft(u.uid);
                      else setRoleDrafts((drafts) => ({ ...drafts, [u.uid]: next }));
                    }}
                    className="studio-input h-8 rounded-lg border px-2.5 text-xs font-medium"
                  >
                    {Object.entries(ROLE_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleRemoveMember(u)}
                    disabled={u.uid === profile?.uid}
                    className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--danger)] disabled:invisible"
                    aria-label={`Remove ${u.displayName}`}
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                </div>
              ) : (
                <span className="studio-raised inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs text-[var(--text-secondary)]">
                  <span
                    className="inline-block h-1.5 w-1.5 rounded-full"
                    style={{
                      backgroundColor:
                        u.role === "admin" ? "var(--accent)" : "var(--text-muted)",
                    }}
                  />
                  {ROLE_LABELS[u.role]}
                </span>
              )}
            </div>
          ))}
        </div>

        {teamUsers.length > PAGE_SIZE ? (
          <ShowMoreButton
            expanded={showAllMembers}
            hidden={teamUsers.length - PAGE_SIZE}
            onClick={() => setShowAllMembers((v) => !v)}
          />
        ) : null}

        {teamMsg ? (
          <p role="status" className="text-xs font-medium text-[var(--accent-text)]">
            {teamMsg}
          </p>
        ) : null}

        {isAdmin && pendingInvites.length > 0 ? (
          <div className="space-y-2">
            <h3 className="text-xs font-medium text-[var(--text-secondary)]">
              Added, not signed in yet ({pendingInvites.length})
            </h3>
            <div className="divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)]">
              {visibleInvites.map((p) => (
                <div
                  key={p.email}
                  className="flex items-center justify-between px-4 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[var(--text-primary)]">
                      {p.email}
                    </span>
                    <span className="studio-raised rounded border px-1.5 py-0.5 capitalize text-[var(--text-secondary)]">
                      {ROLE_LABELS[p.role]}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void removeRolePreassignment(p.email)}
                    className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--danger)]"
                    aria-label={`Remove ${p.email}`}
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                </div>
              ))}
            </div>
            {pendingInvites.length > PAGE_SIZE ? (
              <ShowMoreButton
                expanded={showAllInvites}
                hidden={pendingInvites.length - PAGE_SIZE}
                onClick={() => setShowAllInvites((v) => !v)}
              />
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Connected social accounts (Social Media Insights) */}
      <ConnectedAccountsSection />

      {/* Web & app analytics sources */}
      <AnalyticsSourcesSection />

      {/* Hashtag Bank */}
      <section className="studio-surface space-y-3 rounded-2xl border p-5">
        <div className="flex items-center gap-2">
          <Hash className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Hashtag presets
          </h2>
          <span className="font-mono-meta text-xs text-[var(--text-muted)]">
            ({hashtagPresets.length})
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {hashtagPresets.map((preset) => (
            <div key={preset.id} className="studio-raised rounded-xl border p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium capitalize text-[var(--text-primary)]">
                  {preset.category}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyTags(preset)}
                  className="studio-surface inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                >
                  {copiedId === preset.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[var(--positive)]" strokeWidth={1.5} />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                {preset.tags.join(" ")}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
