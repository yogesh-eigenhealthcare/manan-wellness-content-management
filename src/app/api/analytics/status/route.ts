import { NextResponse, type NextRequest } from "next/server";
import { sourceSetup } from "@/lib/server/analytics/config";
import { serviceAccountEmail } from "@/lib/server/analytics/google";
import { errorResponseBody, requireAdmin } from "@/lib/server/requestAuth";
import { ANALYTICS_SOURCES } from "@/types/analytics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Admin-only: which analytics sources are configured and which account to grant access to. */
export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    return NextResponse.json({
      serviceAccountEmail: await serviceAccountEmail(),
      sources: ANALYTICS_SOURCES.map(sourceSetup),
    });
  } catch (err) {
    const { status, body } = errorResponseBody(err);
    return NextResponse.json(body, { status });
  }
}
