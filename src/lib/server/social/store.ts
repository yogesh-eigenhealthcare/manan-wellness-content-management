import { randomBytes } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import type { SocialPlatform } from "@/types/social";
import { decryptSecret, encryptSecret } from "../crypto";
import { adminDb } from "../firebaseAdmin";
import type { StoredTokens } from "./types";

// Server-only collections. Firestore rules deny every client read and write
// (they fall through to the catch-all deny).
const TOKENS = "socialTokens";
const STATES = "socialOAuthStates";
const STATE_TTL_MS = 15 * 60 * 1000;

export async function saveTokens(platform: SocialPlatform, tokens: StoredTokens) {
  await adminDb()
    .collection(TOKENS)
    .doc(platform)
    .set({
      platform,
      payload: encryptSecret(JSON.stringify(tokens)),
      expiresAt: tokens.expiresAt,
      updatedAt: FieldValue.serverTimestamp(),
    });
}

export async function loadTokens(platform: SocialPlatform): Promise<StoredTokens | null> {
  const snap = await adminDb().collection(TOKENS).doc(platform).get();
  const payload = snap.data()?.payload;
  if (typeof payload !== "string") return null;
  return JSON.parse(decryptSecret(payload)) as StoredTokens;
}

export async function deleteTokens(platform: SocialPlatform) {
  await adminDb().collection(TOKENS).doc(platform).delete();
}

export async function createOAuthState(
  platform: SocialPlatform,
  user: { uid: string; name: string }
): Promise<string> {
  const state = randomBytes(24).toString("base64url");
  await adminDb()
    .collection(STATES)
    .doc(state)
    .set({
      platform,
      uid: user.uid,
      name: user.name,
      expiresAt: Date.now() + STATE_TTL_MS,
    });
  return state;
}

/** Reads and deletes a one-time OAuth state. */
export async function consumeOAuthState(
  state: string,
  platform: SocialPlatform
): Promise<{ uid: string; name: string }> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(state)) throw new Error("Invalid sign-in state.");
  const ref = adminDb().collection(STATES).doc(state);
  const snap = await ref.get();
  await ref.delete().catch(() => undefined);
  const data = snap.data();
  if (!data || data.platform !== platform || typeof data.expiresAt !== "number" || data.expiresAt < Date.now()) {
    throw new Error("The sign-in link expired. Start the connection again from Settings.");
  }
  return { uid: String(data.uid), name: String(data.name) };
}

/**
 * Deletes a platform's stored daily snapshots and posts. Used when the
 * connected account changes, so numbers from a previous account (for example
 * a different YouTube channel signed in by mistake) don't mix with the new one.
 */
export async function purgePlatformData(platform: SocialPlatform): Promise<number> {
  const db = adminDb();
  let deleted = 0;
  for (const name of ["socialDaily", "socialPosts"]) {
    const snap = await db.collection(name).where("platform", "==", platform).get();
    for (let i = 0; i < snap.docs.length; i += 400) {
      const batch = db.batch();
      for (const d of snap.docs.slice(i, i + 400)) batch.delete(d.ref);
      await batch.commit();
    }
    deleted += snap.size;
  }
  return deleted;
}
