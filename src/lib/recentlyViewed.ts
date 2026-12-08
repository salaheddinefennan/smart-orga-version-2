const RECENTLY_VIEWED_KEY = 'smartorga_recently_viewed_v1';
const MAX_RECENT_ITEMS = 4;

export interface RecentlyViewedEntry {
  slug: string;
  viewedAt: number;
}

export function getRecentlyViewedSlugs(): RecentlyViewedEntry[] {
  try {
    const raw = window.localStorage.getItem(RECENTLY_VIEWED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is RecentlyViewedEntry =>
          typeof item?.slug === 'string' && typeof item?.viewedAt === 'number',
      )
      .slice(0, MAX_RECENT_ITEMS);
  } catch {
    return [];
  }
}

export function recordRecentlyViewedTrip(slug: string): RecentlyViewedEntry[] {
  if (!slug) return [];
  const existing = getRecentlyViewedSlugs().filter((item) => item.slug !== slug);
  const next: RecentlyViewedEntry[] = [{ slug, viewedAt: Date.now() }, ...existing].slice(
    0,
    MAX_RECENT_ITEMS,
  );
  try {
    window.localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(next));
  } catch {
    // Graceful fallback when storage is unavailable
  }
  return next;
}

export function clearRecentlyViewedTrips(): void {
  try {
    window.localStorage.removeItem(RECENTLY_VIEWED_KEY);
  } catch {
    // Ignore storage errors
  }
}
