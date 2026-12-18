"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { DocsView } from "@/components/views/DocsView";

function DocsInner() {
  const searchParams = useSearchParams();
  return <DocsView selectedSlug={searchParams.get("doc")} />;
}

export default function DocsPage() {
  return (
    <AppShell>
      <Suspense fallback={null}>
        <DocsInner />
      </Suspense>
    </AppShell>
  );
}
