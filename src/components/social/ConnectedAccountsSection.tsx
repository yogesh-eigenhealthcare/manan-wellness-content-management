"use client";

import React, { useEffect, useState } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import { ExternalLink, Link2, RefreshCw, Unlink } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { db } from "@/lib/firebase";
import { formatDateTime } from "@/lib/date";
import { formatCompactNumber } from "@/lib/social/insights";
import {
  connectYouTubeByChannel,
  disconnectSocial,
  fetchSocialSetupStatus,
  startSocialConnect,
  syncSocialNow,
  type SocialSetupStatus,
} from "@/lib/social/api";
import { PLATFORM_COLORS } from "@/lib/social/platformStyle";
import {
  SOCIAL_PLATFORMS,
  SOCIAL_PLATFORM_LABELS,
  isSocialPlatform,
  type SocialAccount,
  type SocialPlatform,
} from "@/types/social";

export function ConnectedAccountsSection() {
  const { isManager, user } = useAuth();
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [setup, setSetup] = useState<SocialSetupStatus | null>(null);
  const [busy, setBusy] = useState<SocialPlatform | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [channelInput, setChannelInput] = useState("");
  const [editingChannel, setEditingChannel] = useState(false);

  useEffect(() => {
    if (!user) return;
    return onSnapshot(
      collection(db, "socialAccounts"),
      (snap) => setAccounts(snap.docs.map((d) => ({ platform: d.id, ...d.data() }) as SocialAccount)),
      (err) => console.error("Failed to load connected accounts:", err)
    );
  }, [user]);

  useEffect(() => {
    if (!isManager) return;
    fetchSocialSetupStatus()
      .then(setSetup)
      .catch(() => setSetup(null));
  }, [isManager]);

  // Result of an OAuth round trip comes back as query params on /settings.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const platform = params.get("social");
    const error = params.get("social_error");
    const status = params.get("social_status");
    if (!platform && !error) return;
    const label = isSocialPlatform(platform) ? SOCIAL_PLATFORM_LABELS[platform] : "Account";
    if (status === "connected" && !error) {
      setMsg({ tone: "ok", text: `${label} connected. The first sync has finished.` });
    } else if (status === "connected" && error) {
      setMsg({ tone: "error", text: `${label} connected, but the first sync failed: ${error}` });
    } else if (error) {
      setMsg({ tone: "error", text: `${label} was not connected: ${error}` });
    }
    window.history.replaceState(null, "", `${window.location.pathname}#connected-accounts`);
  }, []);

  const run = async (platform: SocialPlatform, action: () => Promise<unknown>, okText?: string) => {
    setBusy(platform);
    setMsg(null);
    try {
      await action();
      if (okText) setMsg({ tone: "ok", text: okText });
    } catch (err) {
      setMsg({ tone: "error", text: err instanceof Error ? err.message : "Something went wrong." });
    } finally {
      setBusy(null);
    }
  };

  return (
    <section id="connected-accounts" className="studio-surface space-y-4 rounded-2xl border p-5">
      <div>
        <h2 className="text-base font-semibold text-[var(--text-primary)]">Connected social accounts</h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Feeds the Social Media Insights page. Numbers sync once a day.
          {isManager ? "" : " Only managers can connect or disconnect accounts."}
        </p>
      </div>

      {msg ? (
        <p
          role={msg.tone === "error" ? "alert" : "status"}
          className="studio-raised rounded-xl border px-4 py-3 text-xs"
          style={{ color: msg.tone === "error" ? "var(--danger)" : "var(--accent-text)" }}
        >
          {msg.text}
        </p>
      ) : null}

      {isManager && setup && setup.common.length > 0 ? (
        <p className="studio-raised rounded-xl border px-4 py-3 text-xs text-[var(--text-secondary)]">
          Server setup incomplete. Missing environment variables:{" "}
          <code className="font-mono-meta">{setup.common.join(", ")}</code>
        </p>
      ) : null}

      <ul className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)]">
        {SOCIAL_PLATFORMS.map((platform) => {
          const account = accounts.find((a) => a.platform === platform);
          const platformSetup = setup?.platforms.find((p) => p.platform === platform);
          const oauthMissing = platformSetup?.missing ?? [];
          const channelIdReady = platform === "youtube" && Boolean(setup?.youtubeApiKey);
          const missing =
            platform === "youtube" && oauthMissing.length > 0 && !channelIdReady
              ? ["YOUTUBE_API_KEY (for channel ID)", ...oauthMissing.map((m) => `${m} (for sign-in)`)]
              : channelIdReady
                ? []
                : oauthMissing;
          const showChannelForm =
            isManager && channelIdReady && (!account || editingChannel);
          const submitChannel = (e: React.FormEvent) => {
            e.preventDefault();
            if (!channelInput.trim()) return;
            run(
              "youtube",
              async () => {
                const res = await connectYouTubeByChannel(channelInput.trim());
                setChannelInput("");
                setEditingChannel(false);
                if (res.result?.status === "error") {
                  throw new Error(`${res.name} added, but the first sync failed: ${res.result.message}`);
                }
              },
              "YouTube channel added. The first sync has finished."
            );
          };
          return (
            <li key={platform} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                {account?.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={account.avatarUrl}
                    alt=""
                    className="size-9 rounded-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span
                    className="flex size-9 items-center justify-center rounded-full text-xs font-semibold text-white"
                    style={{ backgroundColor: PLATFORM_COLORS[platform] }}
                  >
                    {SOCIAL_PLATFORM_LABELS[platform].charAt(0)}
                  </span>
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
                    <span>{SOCIAL_PLATFORM_LABELS[platform]}</span>
                    {account ? (
                      <span
                        className="rounded-full border px-2 py-0.5 text-[10px] font-medium"
                        style={{
                          color: account.lastSyncStatus === "error" ? "var(--danger)" : "var(--positive)",
                        }}
                      >
                        {account.lastSyncStatus === "error"
                          ? "Sync error"
                          : account.connectionMode === "channelId"
                            ? "Public stats"
                            : "Connected"}
                      </span>
                    ) : null}
                  </div>
                  {account ? (
                    <p className="truncate text-xs text-[var(--text-muted)]">
                      {account.profileUrl ? (
                        <a
                          href={account.profileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 hover:underline"
                        >
                          {account.handle || account.name}
                          <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
                        </a>
                      ) : (
                        account.handle || account.name
                      )}
                      {" · "}
                      {formatCompactNumber(account.followers)} followers
                      {" · "}
                      {account.lastSyncAt ? `synced ${formatDateTime(account.lastSyncAt)}` : "not synced yet"}
                    </p>
                  ) : (
                    <p className="text-xs text-[var(--text-muted)]">
                      {isManager && missing.length > 0
                        ? `Server setup needed: ${missing.join(", ")}`
                        : "Not connected"}
                    </p>
                  )}
                  {account?.lastSyncStatus === "error" && account.lastError ? (
                    <p className="mt-0.5 text-xs text-[var(--danger)]">{account.lastError}</p>
                  ) : null}
                </div>
              </div>

              {isManager ? (
                <div className="flex flex-wrap items-center gap-2">
                  {account ? (
                    <>
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() =>
                          run(platform, async () => {
                            const { results } = await syncSocialNow(platform);
                            const r = results[0];
                            if (r?.status === "error") throw new Error(r.message || "Sync failed.");
                          }, `${SOCIAL_PLATFORM_LABELS[platform]} synced.`)
                        }
                        className="studio-btn-secondary inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${busy === platform ? "animate-spin" : ""}`}
                          strokeWidth={1.5}
                        />
                        Sync
                      </button>
                      {account.connectionMode === "channelId" ? (
                        <button
                          type="button"
                          disabled={busy !== null || !channelIdReady}
                          onClick={() => setEditingChannel((v) => !v)}
                          className="studio-btn-secondary inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium disabled:opacity-50"
                        >
                          <Link2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                          Change channel
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => run(platform, () => startSocialConnect(platform))}
                          className="studio-btn-secondary inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium disabled:opacity-50"
                        >
                          <Link2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                          Reconnect
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => {
                          if (
                            !window.confirm(
                              `Disconnect ${SOCIAL_PLATFORM_LABELS[platform]}? Past numbers stay; daily syncing stops.`
                            )
                          )
                            return;
                          run(
                            platform,
                            () => disconnectSocial(platform),
                            `${SOCIAL_PLATFORM_LABELS[platform]} disconnected.`
                          );
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium text-[var(--danger)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
                      >
                        <Unlink className="h-3.5 w-3.5" strokeWidth={1.5} />
                        Disconnect
                      </button>
                    </>
                  ) : platform === "youtube" && channelIdReady && oauthMissing.length > 0 ? null : (
                    <button
                      type="button"
                      disabled={busy !== null || oauthMissing.length > 0}
                      title={oauthMissing.length > 0 ? `Missing: ${oauthMissing.join(", ")}` : undefined}
                      onClick={() => run(platform, () => startSocialConnect(platform))}
                      className="studio-btn-accent inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium disabled:opacity-50"
                    >
                      <Link2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                      {busy === platform ? "Opening..." : "Connect"}
                    </button>
                  )}
                </div>
              ) : null}

              {showChannelForm ? (
                <form onSubmit={submitChannel} className="flex w-full flex-wrap items-center gap-2">
                  <input
                    type="text"
                    required
                    spellCheck={false}
                    value={channelInput}
                    onChange={(e) => setChannelInput(e.target.value)}
                    placeholder="Channel ID (UC...), @handle or channel link"
                    aria-label="YouTube channel ID"
                    className="studio-input h-9 min-w-0 flex-1 rounded-xl border px-3 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={busy !== null || !channelInput.trim()}
                    className="studio-btn-accent inline-flex h-9 items-center rounded-full px-4 text-xs font-medium disabled:opacity-50"
                  >
                    {busy === "youtube" ? "Adding..." : account ? "Save channel" : "Add channel"}
                  </button>
                  <p className="w-full text-[11px] text-[var(--text-muted)]">
                    Reads public numbers only (subscribers, total views, each video&apos;s views, likes
                    and comments). Daily views are worked out from one day to the next. Watch time
                    needs the sign-in Connect instead.
                  </p>
                </form>
              ) : null}
            </li>
          );
        })}
      </ul>

      {isManager && setup ? (
        <details className="text-xs text-[var(--text-muted)]">
          <summary className="cursor-pointer select-none">OAuth redirect URIs to register with each platform</summary>
          <ul className="mt-2 space-y-1">
            {setup.platforms.map((p) => (
              <li key={p.platform}>
                {SOCIAL_PLATFORM_LABELS[p.platform]}:{" "}
                <code className="font-mono-meta break-all text-[var(--text-secondary)]">{p.redirectUri}</code>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
