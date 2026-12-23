import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { normalizeRole } from "../../types/content";
import { adminAuth, adminDb } from "./firebaseAdmin";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface AdminIdentity {
  uid: string;
  name: string;
}

function bearer(req: NextRequest): string | null {
  const header = req.headers.get("authorization") ?? "";
  const m = header.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : null;
}

/** Verifies the Firebase ID token and that the caller has the admin role. */
export async function requireAdmin(req: NextRequest): Promise<AdminIdentity> {
  const token = bearer(req);
  if (!token) throw new HttpError(401, "Sign in required.");
  let decoded;
  try {
    decoded = await adminAuth().verifyIdToken(token);
  } catch {
    throw new HttpError(401, "Your session has expired. Sign in again.");
  }
  const snap = await adminDb().collection("users").doc(decoded.uid).get();
  const data = snap.data();
  if (!data || normalizeRole(data.role) !== "admin") {
    throw new HttpError(403, "Only admins can do this.");
  }
  const name = String(data.displayName || data.email || decoded.email || "Admin").slice(0, 100);
  return { uid: decoded.uid, name };
}

/**
 * Any signed-in team member (admin, creator or approver) with a profile in `users`.
 * Used for read-only, team-internal content such as the Docs page.
 */
export async function requireMember(req: NextRequest): Promise<{ uid: string }> {
  const token = bearer(req);
  if (!token) throw new HttpError(401, "Sign in required.");
  let decoded;
  try {
    decoded = await adminAuth().verifyIdToken(token);
  } catch {
    throw new HttpError(401, "Your session has expired. Sign in again.");
  }
  const snap = await adminDb().collection("users").doc(decoded.uid).get();
  const role = snap.data()?.role;
  if (!["admin", "creator", "approver", "manager", "member"].includes(role)) {
    throw new HttpError(403, "Only team members can read the docs.");
  }
  return { uid: decoded.uid };
}

/** True when the request carries Vercel Cron's `Authorization: Bearer $CRON_SECRET`. */
export function isCronRequest(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  const token = bearer(req);
  if (!secret || !token) return false;
  const a = Buffer.from(token);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function errorResponseBody(err: unknown): { status: number; body: { error: string } } {
  if (err instanceof HttpError) return { status: err.status, body: { error: err.message } };
  const message = err instanceof Error ? err.message : "Unexpected server error.";
  return { status: 500, body: { error: message } };
}
