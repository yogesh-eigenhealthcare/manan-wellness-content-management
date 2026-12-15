export class SocialApiError extends Error {
  constructor(
    public platform: string,
    public status: number,
    message: string
  ) {
    super(message);
  }
}

function extractMessage(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const err = b.error;
  if (err && typeof err === "object") {
    const e = err as Record<string, unknown>;
    if (typeof e.message === "string") return e.message;
  }
  if (typeof err === "string") {
    return typeof b.error_description === "string" ? `${err}: ${b.error_description}` : err;
  }
  if (typeof b.message === "string") return b.message;
  if (typeof b.error_message === "string") return b.error_message;
  return null;
}

/** fetch() that parses JSON and throws a readable SocialApiError on failure. */
export async function requestJson<T>(
  platform: string,
  url: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(url, { ...init, cache: "no-store" });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!res.ok) {
    const detail = extractMessage(body) ?? text.slice(0, 200) ?? res.statusText;
    throw new SocialApiError(platform, res.status, `${platform} API ${res.status}: ${detail}`);
  }
  return body as T;
}

export function formBody(values: Record<string, string>): URLSearchParams {
  return new URLSearchParams(values);
}

export function toNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

/** Unix seconds at 00:00 UTC of a YYYY-MM-DD date. */
export function unixDayStart(date: string): number {
  return Math.floor(Date.parse(`${date}T00:00:00Z`) / 1000);
}

/**
 * Meta reports daily values with an end_time at the END of the day it covers
 * (e.g. 2026-12-14T08:00:00+0000 covers Dec 13 Pacific). Step back a few hours
 * before taking the calendar date.
 */
export function metaEndTimeToDate(endTime: string): string {
  const ms = Date.parse(endTime);
  return new Date(ms - 12 * 3600 * 1000).toISOString().slice(0, 10);
}

export const META_GRAPH_VERSION = () =>
  process.env.META_GRAPH_API_VERSION?.trim() || "v25.0";
