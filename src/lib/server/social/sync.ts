import { FieldValue } from "firebase-admin/firestore";
import { shiftDate } from "@/lib/social/insights";
import { buildPublishedUrlIndex, matchContentItem } from "@/lib/social/postMatching";
import { deriveFromSnapshots } from "@/lib/social/snapshots";
import { SOCIAL_PLATFORMS, SOCIAL_PLATFORM_LABELS, type SocialPlatform } from "@/types/social";
import { adminDb } from "../firebaseAdmin";
import { ADAPTERS } from "./index";
import { loadTokens, saveTokens } from "./store";

const BACKFILL_DAYS = 28;
const ROLLING_DAYS = 7;
const POST_LIMIT = 25;

export interface PlatformSyncResult {
  platform: SocialPlatform;
  status: "ok" | "error" | "skipped";
  message?: string;
  days?: number;
  posts?: number;
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

async function loadPublishedIndex() {
  const snap = await adminDb()
    .collection("contentItems")
    .where("status", "==", "posted")
    .get();
  return buildPublishedUrlIndex(
    snap.docs.map((d) => ({ id: d.id, publishedUrl: (d.data().publishedUrl as string | null) ?? null }))
  );
}

export async function syncPlatform(
  platform: SocialPlatform,
  publishedIndex?: Map<string, string>
): Promise<PlatformSyncResult> {
  const db = adminDb();
  const adapter = ADAPTERS[platform];
  const accountRef = db.collection("socialAccounts").doc(platform);

  let tokens = await loadTokens(platform);
  const accountSnap = await accountRef.get();
  if (!tokens || !accountSnap.exists) return { platform, status: "skipped" };

  try {
    const refreshed = await adapter.refreshIfNeeded(tokens);
    if (refreshed) {
      tokens = refreshed;
      await saveTokens(platform, tokens);
    }

    const account = await adapter.fetchAccount(tokens);
    const endDate = todayUtc();
    const firstSync = !accountSnap.data()?.lastSyncAt;
    const startDate = shiftDate(endDate, -((firstSync ? BACKFILL_DAYS : ROLLING_DAYS) - 1));

    const daily = await adapter.fetchDaily(tokens, { startDate, endDate });
    const posts = await adapter.fetchPosts(tokens, POST_LIMIT);
    const index = publishedIndex ?? (await loadPublishedIndex());

    const batch = db.batch();
    for (const row of daily) {
      // Never overwrite a recorded follower total with a metrics-only row.
      const { followers: _ignored, ...metrics } = row as typeof row & { followers?: unknown };
      void _ignored;
      batch.set(
        db.collection("socialDaily").doc(`${platform}_${row.date}`),
        { ...metrics, updatedAt: FieldValue.serverTimestamp() },
        { merge: true }
      );
    }
    // Follower totals are only known "as of now", so record today's snapshot.
    const todayRef = db.collection("socialDaily").doc(`${platform}_${endDate}`);
    const todayPayload: Record<string, unknown> = {
      platform,
      date: endDate,
      followers: account.followers,
      updatedAt: FieldValue.serverTimestamp(),
    };

    // Public-stats mode (no daily analytics, only lifetime totals): keep the
    // first snapshot of each day and derive yesterday's views and subscriber
    // change from the difference between yesterday's and today's snapshots.
    const lifetimeViews = account.lifetimeViews ?? null;
    if (daily.length === 0 && lifetimeViews !== null) {
      const todayData = (await todayRef.get()).data();
      const hasSnapshot = typeof todayData?.lifetimeViews === "number";
      const current = hasSnapshot
        ? {
            lifetimeViews: todayData!.lifetimeViews as number,
            snapshotSubscribers: (todayData!.snapshotSubscribers as number | null) ?? null,
          }
        : { lifetimeViews, snapshotSubscribers: account.followers };
      if (!hasSnapshot) {
        todayPayload.lifetimeViews = current.lifetimeViews;
        todayPayload.snapshotSubscribers = current.snapshotSubscribers;
      }
      const yesterday = shiftDate(endDate, -1);
      const yRef = db.collection("socialDaily").doc(`${platform}_${yesterday}`);
      const yData = (await yRef.get()).data();
      const derived = deriveFromSnapshots(
        yData && typeof yData.lifetimeViews === "number"
          ? {
              lifetimeViews: yData.lifetimeViews as number,
              snapshotSubscribers: (yData.snapshotSubscribers as number | null) ?? null,
            }
          : null,
        current
      );
      if (derived && (yData?.views == null || yData?.derived === true)) {
        batch.set(
          yRef,
          {
            platform,
            date: yesterday,
            views: derived.views,
            newFollowers: derived.newFollowers,
            derived: true,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );
      }
    }
    batch.set(todayRef, todayPayload, { merge: true });
    for (const post of posts) {
      const safeId = post.postId.replace(/[^A-Za-z0-9_:-]/g, "_");
      batch.set(
        db.collection("socialPosts").doc(`${platform}_${safeId}`),
        {
          ...post,
          contentItemId: matchContentItem(index, platform, post.postId, post.url),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    }
    batch.set(
      accountRef,
      {
        accountId: account.accountId,
        name: account.name,
        handle: account.handle,
        profileUrl: account.profileUrl,
        avatarUrl: account.avatarUrl,
        followers: account.followers,
        lifetimeViews: account.lifetimeViews ?? null,
        lastSyncAt: FieldValue.serverTimestamp(),
        lastSyncStatus: "ok",
        lastError: null,
      },
      { merge: true }
    );
    await batch.commit();
    return { platform, status: "ok", days: daily.length, posts: posts.length };
  } catch (err) {
    const message = (err instanceof Error ? err.message : String(err)).slice(0, 500);
    await accountRef.set(
      { lastSyncStatus: "error", lastError: message, lastSyncAttemptAt: FieldValue.serverTimestamp() },
      { merge: true }
    );
    console.error(`[social-sync] ${SOCIAL_PLATFORM_LABELS[platform]} failed:`, message);
    return { platform, status: "error", message };
  }
}

export async function syncAll(platforms: SocialPlatform[] = SOCIAL_PLATFORMS) {
  const index = await loadPublishedIndex();
  const results: PlatformSyncResult[] = [];
  for (const p of platforms) results.push(await syncPlatform(p, index));
  return results;
}
