"use client";

import React, { useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { SocialInsightsView } from "@/components/views/SocialInsightsView";
import { useAuth } from "@/contexts/AuthContext";
import { useContent } from "@/contexts/ContentContext";
import { useSocialInsights } from "@/hooks/useSocialInsights";
import { shiftDate, type SocialRangeDays } from "@/lib/social/insights";

function SocialInsightsInner() {
  const content = useContent();
  const { isManager } = useAuth();
  const [rangeDays, setRangeDays] = useState<SocialRangeDays>(30);
  const endDate = useMemo(() => new Date().toISOString().slice(0, 10), []);
  // Load the current range plus the previous one for period-over-period change.
  const sinceDate = shiftDate(endDate, -(rangeDays * 2 - 1));
  const social = useSocialInsights(sinceDate);

  return (
    <SocialInsightsView
      accounts={social.accounts}
      daily={social.daily}
      posts={social.posts}
      loading={social.loading}
      error={social.error}
      contentItems={content.items}
      isManager={isManager}
      rangeDays={rangeDays}
      onRangeChange={setRangeDays}
      endDate={endDate}
    />
  );
}

export default function SocialInsightsPage() {
  return (
    <AppShell>
      <SocialInsightsInner />
    </AppShell>
  );
}
