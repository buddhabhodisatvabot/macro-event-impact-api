const CACHE = new Map<string, number>();
const STALE_MS = 60_000;
export const recordFetch = (key: string) => CACHE.set(key, Date.now());
export function getFreshness(key: string) {
  const ts = CACHE.get(key) ?? Date.now();
  const staleness_ms = Date.now() - ts;
  return { last_updated: new Date(ts).toISOString(), staleness_ms, confidence: Math.round(Math.max(0.2, 1 - staleness_ms / 120_000) * 100) / 100 };
}
export const isStale = (key: string) => !CACHE.has(key) || Date.now() - CACHE.get(key)! > STALE_MS;
