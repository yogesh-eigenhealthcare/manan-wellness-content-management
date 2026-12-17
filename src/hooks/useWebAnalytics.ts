"use client";

import { useEffect, useState } from "react";
import { collection, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import type {
  AnalyticsBreakdown,
  AnalyticsDaily,
  AnalyticsSourceStatus,
  PlayReview,
} from "@/types/analytics";

/** Live subscription to the server-written website, app and Play Store analytics. */
export function useWebAnalytics(sinceDate: string) {
  const { user } = useAuth();
  const [sources, setSources] = useState<AnalyticsSourceStatus[]>([]);
  const [daily, setDaily] = useState<AnalyticsDaily[]>([]);
  const [breakdowns, setBreakdowns] = useState<AnalyticsBreakdown[]>([]);
  const [reviews, setReviews] = useState<PlayReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    const onErr = (err: Error) => {
      console.error("Analytics subscription failed:", err);
      setError(err.message);
      setLoading(false);
    };
    const unsubs = [
      onSnapshot(
        collection(db, "analyticsSources"),
        (snap) => {
          setSources(snap.docs.map((d) => ({ source: d.id, ...d.data() }) as AnalyticsSourceStatus));
          setLoading(false);
        },
        onErr
      ),
      onSnapshot(
        collection(db, "analyticsBreakdowns"),
        (snap) => setBreakdowns(snap.docs.map((d) => d.data() as AnalyticsBreakdown)),
        onErr
      ),
      onSnapshot(
        query(collection(db, "playReviews"), orderBy("lastModified", "desc"), limit(30)),
        (snap) => setReviews(snap.docs.map((d) => d.data() as PlayReview)),
        onErr
      ),
    ];
    return () => unsubs.forEach((u) => u());
  }, [user]);

  useEffect(() => {
    if (!user) return;
    return onSnapshot(
      query(collection(db, "analyticsDaily"), where("date", ">=", sinceDate)),
      (snap) => setDaily(snap.docs.map((d) => d.data() as AnalyticsDaily)),
      (err) => {
        console.error("Analytics daily subscription failed:", err);
        setError(err.message);
      }
    );
  }, [user, sinceDate]);

  return { sources, daily, breakdowns, reviews, loading, error };
}
