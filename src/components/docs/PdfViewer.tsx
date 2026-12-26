"use client";

import React, { useEffect, useState } from "react";
import { Download, ExternalLink } from "lucide-react";
import { fetchDocPdf } from "@/lib/docs/api";

/**
 * Shows a PDF doc in the browser's own viewer. The file needs a signed-in
 * request, which an iframe can't send, so it is fetched first and shown from
 * a temporary blob URL.
 */
export function PdfViewer({
  slug,
  title,
  reloadKey,
}: {
  slug: string;
  title: string;
  reloadKey: number;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    setUrl(null);
    setError(null);
    fetchDocPdf(slug)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [slug, reloadKey]);

  if (error) {
    return <p className="text-sm text-[var(--danger)]">Could not load the PDF: {error}</p>;
  }
  if (!url) {
    return (
      <div
        aria-busy="true"
        className="flex h-64 items-center justify-center rounded-xl border border-[var(--border-subtle)] text-sm text-[var(--text-muted)]"
      >
        Loading PDF...
      </div>
    );
  }

  const button =
    "studio-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold";
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <a href={url} target="_blank" rel="noopener" className={button}>
          <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
          Open in new tab
        </a>
        <a href={url} download={slug.split("/").pop()} className={button}>
          <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
          Download
        </a>
        <p className="text-xs text-[var(--text-muted)] md:hidden">
          Some phones can&apos;t show the full PDF here. Open or download it instead.
        </p>
      </div>
      <iframe
        src={url}
        title={title}
        className="h-[80dvh] w-full rounded-xl border border-[var(--border-subtle)] bg-white"
      />
    </div>
  );
}
