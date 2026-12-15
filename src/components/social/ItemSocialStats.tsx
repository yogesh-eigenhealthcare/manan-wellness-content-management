"use client";

import React from "react";
import { BarChart3 } from "lucide-react";
import { useItemSocialPosts } from "@/hooks/useSocialInsights";
import { engagementsOf, formatCompactNumber } from "@/lib/social/insights";
import { PLATFORM_COLORS } from "@/lib/social/platformStyle";
import { SOCIAL_PLATFORM_LABELS } from "@/types/social";

/** Live platform numbers for a posted studio item, matched by its published link. */
export function ItemSocialStats({ itemId }: { itemId: string }) {
  const posts = useItemSocialPosts(itemId);

  if (posts.length === 0) {
    return (
      <p className="px-1 text-xs text-[var(--text-muted)]">
        Post stats appear here after the next daily sync, once the live link matches a post on a
        connected account.
      </p>
    );
  }

  return (
    <section className="studio-surface space-y-3 rounded-2xl border p-5">
      <div className="flex items-center gap-2">
        <BarChart3 className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Post performance</h2>
      </div>
      {posts.map((p) => {
        const stats: [string, number | null][] = [
          ["Views", p.views],
          ["Reach", p.reach],
          ["Likes", p.likes],
          ["Comments", p.comments],
          ["Shares", p.shares],
          ["Saves", p.saves],
          ["Engagements", engagementsOf(p)],
        ];
        return (
          <div key={`${p.platform}_${p.postId}`} className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <span className="size-2 rounded-full" style={{ backgroundColor: PLATFORM_COLORS[p.platform] }} />
              {SOCIAL_PLATFORM_LABELS[p.platform]}
            </div>
            <dl className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {stats
                .filter(([, v]) => v !== null)
                .map(([label, v]) => (
                  <div key={label} className="studio-raised rounded-xl border px-3 py-2">
                    <dt className="text-[11px] text-[var(--text-muted)]">{label}</dt>
                    <dd className="text-base font-semibold tabular-nums text-[var(--text-primary)]">
                      {formatCompactNumber(v)}
                    </dd>
                  </div>
                ))}
            </dl>
          </div>
        );
      })}
    </section>
  );
}
