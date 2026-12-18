"use client";

import { authedFetch } from "@/lib/social/api";
import type { DocFull, DocMeta } from "./types";

export function fetchDocList() {
  return authedFetch<{ docs: DocMeta[] }>("/api/docs");
}

export function fetchDoc(slug: string) {
  const path = slug.split("/").map(encodeURIComponent).join("/");
  return authedFetch<{ doc: DocFull }>(`/api/docs/${path}`);
}
