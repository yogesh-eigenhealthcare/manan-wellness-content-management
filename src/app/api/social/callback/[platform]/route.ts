import { FieldValue } from "firebase-admin/firestore";
import { NextResponse, type NextRequest } from "next/server";
import { adminDb } from "@/lib/server/firebaseAdmin";
import { ADAPTERS, appOrigin, redirectUriFor } from "@/lib/server/social";
import { consumeOAuthState, purgePlatformData, saveTokens } from "@/lib/server/social/store";
import { syncPlatform } from "@/lib/server/social/sync";
import { isSocialPlatform } from "@/types/social";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** OAuth redirect target. Stores tokens, runs a first sync, returns to Settings. */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ platform: string }> }
) {
  const { platform } = await params;
  const back = (query: Record<string, string>) =>
    NextResponse.redirect(
      `${appOrigin(req.nextUrl.origin)}/settings?${new URLSearchParams(query)}#connected-accounts`
    );

  if (!isSocialPlatform(platform)) return back({ social_error: "Unknown platform." });

  const sp = req.nextUrl.searchParams;
  const providerError = sp.get("error_description") || sp.get("error");
  if (providerError) return back({ social: platform, social_error: providerError.slice(0, 200) });

  const code = sp.get("code");
  const state = sp.get("state");
  if (!code || !state) return back({ social: platform, social_error: "Missing sign-in response." });

  try {
    const who = await consumeOAuthState(state, platform);
    const adapter = ADAPTERS[platform];
    const tokens = await adapter.exchangeCode({
      code,
      redirectUri: redirectUriFor(platform, req.nextUrl.origin),
    });
    await saveTokens(platform, tokens);
    const account = await adapter.fetchAccount(tokens);
    // A different account, or a switch from channel-ID mode: start history fresh.
    const previous = (await adminDb().collection("socialAccounts").doc(platform).get()).data();
    if (
      previous &&
      (previous.accountId !== account.accountId || previous.connectionMode === "channelId")
    ) {
      await purgePlatformData(platform);
    }
    await adminDb()
      .collection("socialAccounts")
      .doc(platform)
      .set({
        platform,
        ...account,
        connectionMode: "oauth",
        connectedByUid: who.uid,
        connectedByName: who.name,
        connectedAt: FieldValue.serverTimestamp(),
        lastSyncAt: null,
        lastSyncStatus: "pending",
        lastError: null,
      });
    const result = await syncPlatform(platform);
    if (result.status === "error") {
      return back({ social: platform, social_status: "connected", social_error: result.message ?? "" });
    }
    return back({ social: platform, social_status: "connected" });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Connection failed.";
    return back({ social: platform, social_error: message.slice(0, 200) });
  }
}
