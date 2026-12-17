"use client";

import React, { useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { WebAnalyticsView } from "@/components/views/WebAnalyticsView";
import { useAuth } from "@/contexts/AuthContext";
import { useWebAnalytics } from "@/hooks/useWebAnalytics";
import { shiftDate } from "@/lib/social/insights";
import type { AnalyticsRangeDays } from "@/types/analytics";

function WebAnalyticsInner() {
  const { isManager } = useAuth();
  const [rangeDays, setRangeDays] = useState<AnalyticsRangeDays>(30);
  // Analytics are complete only for finished days, so ranges end yesterday.
  const endDate = useMemo(() => shiftDate(new Date().toISOString().slice(0, 10), -1), []);
  // Load the current range plus the previous one for period-over-period change.
  const sinceDate = shiftDate(endDate, -(rangeDays * 2 - 1));
  const data = useWebAnalytics(sinceDate);

  return (
    <WebAnalyticsView
      sources={data.sources}
      daily={data.daily}
      breakdowns={data.breakdowns}
      reviews={data.reviews}
      loading={data.loading}
      error={data.error}
      isManager={isManager}
      rangeDays={rangeDays}
      onRangeChange={setRangeDays}
      endDate={endDate}
    />
  );
}

export default function WebAnalyticsPage() {
  return (
    <AppShell>
      <WebAnalyticsInner />
    </AppShell>
  );
}
