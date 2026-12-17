"use client";

import React from "react";
import { TrendChart } from "@/components/charts/TrendChart";
import type { SeriesPoint } from "@/lib/social/insights";
import { PLATFORM_COLORS } from "@/lib/social/platformStyle";
import { SOCIAL_PLATFORM_LABELS, type SocialPlatform } from "@/types/social";

interface SocialTrendChartProps {
  series: SeriesPoint[];
  platforms: SocialPlatform[];
  /** Accessible name, e.g. "Daily views by platform". */
  label: string;
  /** Connect gaps (use for cumulative values such as follower totals). */
  connectGaps?: boolean;
}

/** One line per social platform, in the platform's colour. */
export function SocialTrendChart({ series, platforms, label, connectGaps }: SocialTrendChartProps) {
  return (
    <TrendChart
      series={series}
      lines={platforms.map((p) => ({ key: p, label: SOCIAL_PLATFORM_LABELS[p], color: PLATFORM_COLORS[p] }))}
      label={label}
      connectGaps={connectGaps}
    />
  );
}
