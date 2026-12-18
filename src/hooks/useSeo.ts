"use client";

import { useEffect, useState } from "react";
import { collection, doc, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import type { SearchDaily, SeoAudit, SeoPage, SeoSearchRange, SeoStatus } from "@/types/seo";

/** Live subscription to the server-written SEO audit, Search Console and AI-visit data. */
export function useSeo(searchSince: string) {
  const { user } = useAuth();
  const [status, setStatus] = useState<SeoStatus | null>(null);
  const [audits, setAudits] = useState<SeoAudit[]>([]);
  const [pages, setPages] = useState<SeoPage[]>([]);
  const [ranges, setRanges] = useState<SeoSearchRange[]>([]);
  const [daily, setDaily] = useState<SearchDaily[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    const onErr = (err: Error) => {
      console.error("SEO subscription failed:", err);
      setError(err.message);
      setLoading(false);
    };
    const unsubs = [
      onSnapshot(
        doc(db, "seoStatus", "website"),
        (snap) => setStatus(snap.exists() ? (snap.data() as SeoStatus) : null),
        onErr
      ),
      onSnapshot(
        query(collection(db, "seoAudits"), orderBy("date", "desc"), limit(26)),
        (snap) => {
          setAudits(snap.docs.map((d) => d.data() as SeoAudit));
          setLoading(false);
        },
        onErr
      ),
      onSnapshot(collection(db, "seoPages"), (snap) => setPages(snap.docs.map((d) => d.data() as SeoPage)), onErr),
      onSnapshot(
        collection(db, "seoSearch"),
        (snap) => setRanges(snap.docs.map((d) => d.data() as SeoSearchRange)),
        onErr
      ),
    ];
    return () => unsubs.forEach((u) => u());
  }, [user]);

  useEffect(() => {
    if (!user) return;
    return onSnapshot(
      query(collection(db, "seoSearchDaily"), where("date", ">=", searchSince)),
      (snap) => setDaily(snap.docs.map((d) => d.data() as SearchDaily)),
      (err) => {
        console.error("Search daily subscription failed:", err);
        setError(err.message);
      }
    );
  }, [user, searchSince]);

  return { status, audits, pages, ranges, daily, loading, error };
}
