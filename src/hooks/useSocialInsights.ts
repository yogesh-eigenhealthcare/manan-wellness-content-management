"use client";

import { useEffect, useState } from "react";
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import type { SocialAccount, SocialDaily, SocialPost } from "@/types/social";

/** Live subscription to the server-written social snapshots. */
export function useSocialInsights(sinceDate: string) {
  const { user } = useAuth();
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [daily, setDaily] = useState<SocialDaily[]>([]);
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    const onErr = (err: Error) => {
      console.error("Social insights subscription failed:", err);
      setError(err.message);
      setLoading(false);
    };
    const unsubAccounts = onSnapshot(
      collection(db, "socialAccounts"),
      (snap) => {
        setAccounts(snap.docs.map((d) => ({ platform: d.id, ...d.data() }) as SocialAccount));
        setLoading(false);
      },
      onErr
    );
    const unsubPosts = onSnapshot(
      query(collection(db, "socialPosts"), orderBy("publishedAt", "desc"), limit(400)),
      (snap) => setPosts(snap.docs.map((d) => d.data() as SocialPost)),
      onErr
    );
    return () => {
      unsubAccounts();
      unsubPosts();
    };
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(
      query(collection(db, "socialDaily"), where("date", ">=", sinceDate)),
      (snap) => setDaily(snap.docs.map((d) => d.data() as SocialDaily)),
      (err) => {
        console.error("Social daily subscription failed:", err);
        setError(err.message);
      }
    );
    return unsub;
  }, [user, sinceDate]);

  return { accounts, daily, posts, loading, error };
}

/** Platform stats for the posts linked to one studio content item. */
export function useItemSocialPosts(itemId: string | null) {
  const { user } = useAuth();
  const [posts, setPosts] = useState<SocialPost[]>([]);
  useEffect(() => {
    if (!user || !itemId) return;
    return onSnapshot(
      query(collection(db, "socialPosts"), where("contentItemId", "==", itemId)),
      (snap) => setPosts(snap.docs.map((d) => d.data() as SocialPost)),
      (err) => console.error("Item social posts subscription failed:", err)
    );
  }, [user, itemId]);
  return itemId ? posts : [];
}
