"use client";

import { authedFetch, authedFetchBlob } from "@/lib/social/api";
import type { DocFull, DocMeta } from "./types";

export function fetchDocList() {
  return authedFetch<{ docs: DocMeta[] }>("/api/docs");
}

function docApiPath(slug: string) {
  return `/api/docs/${slug.split("/").map(encodeURIComponent).join("/")}`;
}

export function fetchDoc(slug: string) {
  return authedFetch<{ doc: DocFull }>(docApiPath(slug));
}

export function fetchDocPdf(slug: string) {
  return authedFetchBlob(`${docApiPath(slug)}?file=1`);
}
