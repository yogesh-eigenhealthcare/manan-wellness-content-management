import { applicationDefault, cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const DEFAULT_PROJECT_ID = "manan-content-management";

export function parseServiceAccount(raw: string): Record<string, string> {
  const text = raw.trim().startsWith("{")
    ? raw
    : Buffer.from(raw.trim(), "base64").toString("utf8");
  return JSON.parse(text) as Record<string, string>;
}

/**
 * Server-only Firebase Admin app. On Vercel set FIREBASE_SERVICE_ACCOUNT_KEY to
 * the service account JSON (raw or base64). Locally, Application Default
 * Credentials (GOOGLE_APPLICATION_CREDENTIALS) also work.
 */
export function getAdminApp(): App {
  const existing = getApps()[0];
  if (existing) return existing;

  const projectId =
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || DEFAULT_PROJECT_ID;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;

  if (raw && raw.trim()) {
    const sa = parseServiceAccount(raw);
    return initializeApp({
      credential: cert({
        projectId: sa.project_id ?? projectId,
        clientEmail: sa.client_email,
        privateKey: sa.private_key,
      }),
      projectId: sa.project_id ?? projectId,
    });
  }
  return initializeApp({ credential: applicationDefault(), projectId });
}

let firestoreConfigured = false;

export function adminDb() {
  const db = getFirestore(getAdminApp());
  if (!firestoreConfigured) {
    firestoreConfigured = true;
    db.settings({ ignoreUndefinedProperties: true });
  }
  return db;
}

export function adminAuth() {
  return getAuth(getAdminApp());
}
