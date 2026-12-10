"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { SubmitIdeaModal } from "@/components/modals/SubmitIdeaModal";
import { PostingCalendarView } from "@/components/views/PostingCalendarView";
import { useContent } from "@/contexts/ContentContext";
import { getTodayDateString } from "@/lib/date";
import { getCalendarMonth } from "@/lib/postingCalendar";

function CalendarPageContent() {
  const searchParams = useSearchParams();
  const { items, loading, hashtagPresets, submitIdea } = useContent();
  const [submitOpen, setSubmitOpen] = useState(false);
  const today = getTodayDateString();
  const month = getCalendarMonth(searchParams.get("month")) ?? today.slice(0, 7);
  const showUnscheduled = searchParams.get("view") === "unscheduled";

  return (
    <>
      <PostingCalendarView
        items={items}
        loading={loading}
        month={month}
        today={today}
        showUnscheduled={showUnscheduled}
        onNewIdea={() => setSubmitOpen(true)}
      />
      <SubmitIdeaModal
        open={submitOpen}
        onClose={() => setSubmitOpen(false)}
        hashtagPresets={hashtagPresets}
        onSubmit={submitIdea}
      />
    </>
  );
}

export default function CalendarPage() {
  return (
    <AppShell>
      <Suspense fallback={<p className="text-sm text-[var(--text-muted)]">Loading calendar…</p>}>
        <CalendarPageContent />
      </Suspense>
    </AppShell>
  );
}
