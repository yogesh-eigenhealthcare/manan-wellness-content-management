import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const PREFIX = "v1";

function keyFrom(secret: string | undefined): Buffer {
  if (!secret || secret.trim().length < 16) {
    throw new Error(
      "SOCIAL_TOKEN_ENCRYPTION_KEY is missing or shorter than 16 characters."
    );
  }
  // Any long random string works; it is stretched to a 256-bit key.
  return createHash("sha256").update(secret.trim()).digest();
}

/** Encrypts a string with AES-256-GCM. Output: v1:<iv>:<tag>:<ciphertext> (base64). */
export function encryptSecret(
  plain: string,
  secret: string | undefined = process.env.SOCIAL_TOKEN_ENCRYPTION_KEY
): string {
  const key = keyFrom(secret);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [PREFIX, iv.toString("base64"), tag.toString("base64"), enc.toString("base64")].join(":");
}

export function decryptSecret(
  payload: string,
  secret: string | undefined = process.env.SOCIAL_TOKEN_ENCRYPTION_KEY
): string {
  const [prefix, iv, tag, data] = payload.split(":");
  if (prefix !== PREFIX || !iv || !tag || !data) {
    throw new Error("Stored token has an unknown format.");
  }
  const decipher = createDecipheriv("aes-256-gcm", keyFrom(secret), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(data, "base64")),
    decipher.final(),
  ]).toString("utf8");
}
