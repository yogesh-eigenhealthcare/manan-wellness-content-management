import { FieldValue } from "firebase-admin/firestore";
import { NextResponse, type NextRequest } from "next/server";
import { adminDb } from "@/lib/server/firebaseAdmin";
import { errorResponseBody, HttpError, requireManager } from "@/lib/server/requestAuth";
import { purgePlatformData, saveTokens } from "@/lib/server/social/store";
import { syncPlatform } from "@/lib/server/social/sync";
import { resolveYouTubeChannelId, youtubeAdapter } from "@/lib/server/social/youtube";
import type { StoredTokens } from "@/lib/server/social/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Manager-only. Connects YouTube by public channel ID (or @handle / link)
 * using YOUTUBE_API_KEY, without signing in to the channel's Google account.
 * Body: { channel: string }
 */
export async function POST(req: NextRequest) {
  try {
    const manager = await requireManager(req);
    if (!process.env.YOUTUBE_API_KEY?.trim()) {
      throw new HttpError(503, "YOUTUBE_API_KEY is not set on the server yet.");
    }
    const body = (await req.json().catch(() => ({}))) as { channel?: unknown };
    if (typeof body.channel !== "string" || !body.channel.trim() || body.channel.length > 300) {
      throw new HttpError(400, "Enter the YouTube channel ID.");
    }

    let channelId: string;
    try {
      channelId = await resolveYouTubeChannelId(body.channel);
    } catch (err) {
      throw new HttpError(400, err instanceof Error ? err.message : "Channel not found.");
    }

    // Clear YouTube history that came from a different source: another
    // channel, or an earlier sign-in connection (only sign-in writes watch time).
    const db = adminDb();
    const previous = (await db.collection("socialAccounts").doc("youtube").get()).data();
    // Single-field query (no composite index needed); filter in memory.
    const youtubeDaily = await db.collection("socialDaily").where("platform", "==", "youtube").get();
    const oauthLeftovers = youtubeDaily.docs.some((d) => typeof d.data().watchMinutes === "number");
    if (
      !previous ||
      previous.connectionMode !== "channelId" ||
      previous.accountId !== channelId ||
      oauthLeftovers
    ) {
      await purgePlatformData("youtube");
    }

    const tokens: StoredTokens = {
      accessToken: "",
      refreshToken: null,
      expiresAt: null,
      extra: { mode: "channelId", channelId },
    };
    await saveTokens("youtube", tokens);
    const account = await youtubeAdapter.fetchAccount(tokens);
    await adminDb()
      .collection("socialAccounts")
      .doc("youtube")
      .set({
        platform: "youtube",
        accountId: account.accountId,
        name: account.name,
        handle: account.handle,
        profileUrl: account.profileUrl,
        avatarUrl: account.avatarUrl,
        followers: account.followers,
        connectionMode: "channelId",
        connectedByUid: manager.uid,
        connectedByName: manager.name,
        connectedAt: FieldValue.serverTimestamp(),
        lastSyncAt: null,
        lastSyncStatus: "pending",
        lastError: null,
      });
    const result = await syncPlatform("youtube");
    return NextResponse.json({ ok: true, channelId, name: account.name, result });
  } catch (err) {
    const { status, body } = errorResponseBody(err);
    return NextResponse.json(body, { status });
  }
}
