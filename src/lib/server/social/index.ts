import type { SocialPlatform } from "@/types/social";
import { facebookAdapter } from "./facebook";
import { instagramAdapter } from "./instagram";
import { linkedinAdapter } from "./linkedin";
import type { PlatformAdapter } from "./types";
import { youtubeAdapter } from "./youtube";

export const ADAPTERS: Record<SocialPlatform, PlatformAdapter> = {
  youtube: youtubeAdapter,
  instagram: instagramAdapter,
  facebook: facebookAdapter,
  linkedin: linkedinAdapter,
};

/** Public origin used for OAuth redirect URIs. */
export function appOrigin(requestOrigin: string): string {
  return (process.env.SOCIAL_APP_URL?.trim() || requestOrigin).replace(/\/+$/, "");
}

export function redirectUriFor(platform: SocialPlatform, requestOrigin: string): string {
  return `${appOrigin(requestOrigin)}/api/social/callback/${platform}`;
}
