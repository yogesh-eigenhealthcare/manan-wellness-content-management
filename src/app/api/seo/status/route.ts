import { NextResponse, type NextRequest } from "next/server";
import { serviceAccountEmail } from "@/lib/server/analytics/google";
import { seoSetup } from "@/lib/server/seo/config";
import { errorResponseBody, requireAdmin } from "@/lib/server/requestAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Admin-only: what is configured for the SEO & AI Search page. */
export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    return NextResponse.json({ serviceAccountEmail: await serviceAccountEmail(), ...seoSetup() });
  } catch (err) {
    const { status, body } = errorResponseBody(err);
    return NextResponse.json(body, { status });
  }
}
