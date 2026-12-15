import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret } from "./crypto";

const KEY = "test-key-that-is-long-enough-123";

describe("token encryption", () => {
  it("round-trips and uses a fresh IV each time", () => {
    const a = encryptSecret("access-token-value", KEY);
    const b = encryptSecret("access-token-value", KEY);
    expect(a).not.toBe(b);
    expect(a.startsWith("v1:")).toBe(true);
    expect(decryptSecret(a, KEY)).toBe("access-token-value");
  });

  it("rejects a wrong key, tampering and a weak key", () => {
    const enc = encryptSecret("secret", KEY);
    expect(() => decryptSecret(enc, "another-key-that-is-long-enough")).toThrow();
    const parts = enc.split(":");
    parts[3] = Buffer.from("tampered").toString("base64");
    expect(() => decryptSecret(parts.join(":"), KEY)).toThrow();
    expect(() => encryptSecret("x", "short")).toThrow(/SOCIAL_TOKEN_ENCRYPTION_KEY/);
  });
});
