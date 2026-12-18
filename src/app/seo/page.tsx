"use client";

import React, { useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { SeoView } from "@/components/views/SeoView";
import { useAuth } from "@/contexts/AuthContext";
import { useSeo } from "@/hooks/useSeo";
import { shiftDate } from "@/lib/social/insights";
import type { SeoRangeDays } from "@/types/seo";

function SeoInner() {
  const { isManager } = useAuth();
  const [rangeDays, setRangeDays] = useState<SeoRangeDays>(30);
  // Daily search rows for the longest range (plus its previous period) are small; load them once.
  const [since] = useState(() => shiftDate(new Date().toISOString().slice(0, 10), -200));
  const data = useSeo(since);

  return <SeoView {...data} isManager={isManager} rangeDays={rangeDays} onRangeChange={setRangeDays} />;
}

export default function SeoPage() {
  return (
    <AppShell>
      <SeoInner />
    </AppShell>
  );
}
