import { GoogleAuth } from "google-auth-library";
import { parseServiceAccount } from "../firebaseAdmin";
import { requestJson } from "../social/http";

/** One token covers every Google API the analytics sync reads. */
const SCOPES = [
  "https://www.googleapis.com/auth/analytics.readonly",
  "https://www.googleapis.com/auth/androidpublisher",
  "https://www.googleapis.com/auth/playdeveloperreporting",
  "https://www.googleapis.com/auth/devstorage.read_only",
  "https://www.googleapis.com/auth/webmasters.readonly",
];

let cachedAuth: GoogleAuth | null = null;

/**
 * Service account used for GA4 + Play. ANALYTICS_SERVICE_ACCOUNT_KEY wins,
 * else the Firebase Admin key, else Application Default Credentials.
 */
export function googleAuth(): GoogleAuth {
  if (cachedAuth) return cachedAuth;
  const raw =
    process.env.ANALYTICS_SERVICE_ACCOUNT_KEY?.trim() ||
    process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim() ||
    "";
  if (raw) {
    const sa = parseServiceAccount(raw);
    cachedAuth = new GoogleAuth({
      credentials: { client_email: sa.client_email, private_key: sa.private_key },
      scopes: SCOPES,
    });
  } else {
    cachedAuth = new GoogleAuth({ scopes: SCOPES });
  }
  return cachedAuth;
}

/** Email managers must grant access to in GA4 and Play Console. */
export async function serviceAccountEmail(): Promise<string | null> {
  try {
    const creds = await googleAuth().getCredentials();
    return creds.client_email ?? null;
  } catch {
    return null;
  }
}

async function accessToken(): Promise<string> {
  const token = await googleAuth().getAccessToken();
  if (!token) throw new Error("Could not get a Google access token for the analytics service account.");
  return token;
}

/** Authenticated JSON request to a Google API; throws a readable error on failure. */
export async function googleJson<T>(label: string, url: string, init: RequestInit = {}): Promise<T> {
  const token = await accessToken();
  return requestJson<T>(label, url, {
    ...init,
    headers: {
      ...(init.headers ?? {}),
      Authorization: `Bearer ${token}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
  });
}

/** Downloads a Cloud Storage object; returns null when it does not exist (yet). */
export async function downloadGcsObject(bucket: string, object: string): Promise<Uint8Array | null> {
  const token = await accessToken();
  const url = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(
    object
  )}?alt=media`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) {
    const text = (await res.text()).slice(0, 200);
    throw new Error(`Cloud Storage ${res.status} for ${object}: ${text}`);
  }
  return new Uint8Array(await res.arrayBuffer());
}
