import { NextResponse, type NextRequest } from "next/server";
import { ADAPTERS, redirectUriFor } from "@/lib/server/social";
import { createOAuthState } from "@/lib/server/social/store";
import { missingEnv } from "@/lib/server/social/types";
import { errorResponseBody, HttpError, requireManager } from "@/lib/server/requestAuth";
import { isSocialPlatform, SOCIAL_PLATFORM_LABELS } from "@/types/social";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Manager-only. Returns the platform's OAuth consent URL to redirect to. */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ platform: string }> }
) {
  try {
    const { platform } = await params;
    if (!isSocialPlatform(platform)) throw new HttpError(404, "Unknown platform.");
    const manager = await requireManager(req);
    const adapter = ADAPTERS[platform];
    const missing = missingEnv(adapter);
    if (missing.length > 0) {
      throw new HttpError(
        503,
        `${SOCIAL_PLATFORM_LABELS[platform]} is not set up on the server yet. Missing: ${missing.join(", ")}.`
      );
    }
    const state = await createOAuthState(platform, manager);
    const url = adapter.authorizeUrl({
      state,
      redirectUri: redirectUriFor(platform, req.nextUrl.origin),
    });
    return NextResponse.json({ url });
  } catch (err) {
    const { status, body } = errorResponseBody(err);
    return NextResponse.json(body, { status });
  }
}
