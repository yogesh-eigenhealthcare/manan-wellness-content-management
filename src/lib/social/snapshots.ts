export interface LifetimeSnapshot {
  lifetimeViews: number | null;
  snapshotSubscribers: number | null;
}

/**
 * Works out one day's views and subscriber change from two consecutive daily
 * snapshots of lifetime totals (used when a platform only exposes public
 * totals, such as YouTube connected by channel ID). Returns null when the
 * previous snapshot is missing. Negative view deltas (YouTube removes spam
 * views) are clamped to 0.
 */
export function deriveFromSnapshots(
  previous: LifetimeSnapshot | null,
  current: LifetimeSnapshot
): { views: number | null; newFollowers: number | null } | null {
  if (!previous) return null;
  const views =
    previous.lifetimeViews !== null && current.lifetimeViews !== null
      ? Math.max(0, current.lifetimeViews - previous.lifetimeViews)
      : null;
  const newFollowers =
    previous.snapshotSubscribers !== null && current.snapshotSubscribers !== null
      ? current.snapshotSubscribers - previous.snapshotSubscribers
      : null;
  if (views === null && newFollowers === null) return null;
  return { views, newFollowers };
}
