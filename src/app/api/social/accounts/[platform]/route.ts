import { NextResponse, type NextRequest } from "next/server";
import { adminDb } from "@/lib/server/firebaseAdmin";
import { deleteTokens } from "@/lib/server/social/store";
import { errorResponseBody, HttpError, requireManager } from "@/lib/server/requestAuth";
import { isSocialPlatform } from "@/types/social";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Manager-only disconnect. Keeps historical snapshots, removes tokens. */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ platform: string }> }
) {
  try {
    const { platform } = await params;
    if (!isSocialPlatform(platform)) throw new HttpError(404, "Unknown platform.");
    await requireManager(req);
    await deleteTokens(platform);
    await adminDb().collection("socialAccounts").doc(platform).delete();
    return NextResponse.json({ ok: true });
  } catch (err) {
    const { status, body } = errorResponseBody(err);
    return NextResponse.json(body, { status });
  }
}
