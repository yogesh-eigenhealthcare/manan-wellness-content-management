import { NextResponse, type NextRequest } from "next/server";
import { listDocs } from "@/lib/server/docs";
import { errorResponseBody, requireMember } from "@/lib/server/requestAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Team-only: titles and frontmatter of every markdown and PDF file in src/contents. */
export async function GET(req: NextRequest) {
  try {
    await requireMember(req);
    const docs = await listDocs();
    return NextResponse.json({ docs }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    const { status, body } = errorResponseBody(err);
    return NextResponse.json(body, { status });
  }
}
