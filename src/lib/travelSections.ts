import type { HomepageTravelSection, TravelSectionSortMode, Trip } from '../types/smartorga';

/**
 * Resolves a dynamic homepage section's visible trips:
 * - Strictly excludes unpublished/draft trips (only status === 'published')
 * - Preserves manual order by default, or sorts by the selected sortMode
 * - Caps output to section.maxVisible
 */
export function resolveSectionTrips(
  section: HomepageTravelSection,
  allPublishedTrips: Trip[],
): Trip[] {
  const publishedMap = new Map<string, Trip>();
  for (const trip of allPublishedTrips) {
    if (trip.status === 'published') {
      publishedMap.set(trip.id, trip);
    }
  }

  // Gather linked published trips in their exact manual join order (deduped)
  const seen = new Set<string>();
  const linked: Trip[] = [];
  for (const id of section.tripIds || []) {
    if (seen.has(id)) continue;
    const trip = publishedMap.get(id);
    if (trip) {
      seen.add(id);
      linked.push(trip);
    }
  }

  const sorted = sortTripsList(linked, section.sortMode || 'manual');
  const limit = Math.max(1, Math.min(24, section.maxVisible || 8));
  return sorted.slice(0, limit);
}

export function sortTripsList(trips: Trip[], mode: TravelSectionSortMode): Trip[] {
  if (mode === 'manual') return [...trips];

  const list = [...trips];
  switch (mode) {
    case 'newest':
      return list.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    case 'nearest_departure':
      return list.sort((a, b) => {
        const aTime = a.nextDepartureDate ? new Date(a.nextDepartureDate).getTime() : Number.MAX_SAFE_INTEGER;
        const bTime = b.nextDepartureDate ? new Date(b.nextDepartureDate).getTime() : Number.MAX_SAFE_INTEGER;
        if (aTime !== bTime) return aTime - bTime;
        return a.sortOrder - b.sortOrder;
      });
    case 'popular':
      return list.sort((a, b) => {
        if (a.isPopular !== b.isPopular) return a.isPopular ? -1 : 1;
        return (b.viewCount || 0) - (a.viewCount || 0);
      });
    case 'price_asc':
      return list.sort((a, b) => a.startingPrice - b.startingPrice);
    case 'price_desc':
      return list.sort((a, b) => b.startingPrice - a.startingPrice);
    default:
      return list;
  }
}

export function extractDurationDays(durationLabel: string): number {
  const match = durationLabel.match(/(\d+)/);
  return match ? Number(match[1]) : 0;
}
