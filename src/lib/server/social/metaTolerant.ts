import { SocialApiError } from "./http";

/**
 * Meta rejects a whole insights request if any one metric is unsupported for
 * that account or media type. Try all metrics together, then fall back to one
 * request per metric and skip the ones that fail.
 */
export async function fetchMetricsTolerant<T>(
  metrics: string[],
  fetchFor: (metrics: string[]) => Promise<T[]>
): Promise<T[]> {
  try {
    return await fetchFor(metrics);
  } catch (err) {
    if (!(err instanceof SocialApiError) || err.status >= 500 || err.status === 401) throw err;
    const out: T[] = [];
    for (const m of metrics) {
      try {
        out.push(...(await fetchFor([m])));
      } catch (inner) {
        if (inner instanceof SocialApiError && inner.status === 401) throw inner;
      }
    }
    return out;
  }
}
