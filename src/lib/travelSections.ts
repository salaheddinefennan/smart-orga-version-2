import type { HomepageTravelSection, Language, TravelSectionSortMode, Trip } from '../types/smartorga';
import {
  formatIsoToShortDisplay,
  generateDepartureFrequencyLabels,
  generateDurationLabels,
  getScheduledDepartureOccurrences,
  normalizeDateToIso,
} from './tripScheduling';

export const DEFAULT_FEATURED_SECTION_BG = '#FBF4E8';

export const FEATURED_SECTION_BG_PRESETS: ReadonlyArray<{
  hex: string;
  labelFr: string;
  labelAr: string;
}> = [
  { hex: '#FBF4E8', labelFr: 'Sable chaud', labelAr: 'رملي دافئ' },
  { hex: '#FFF8EC', labelFr: 'Crème dorée', labelAr: 'كريمي ذهبي' },
  { hex: '#F7EFE2', labelFr: 'Lin ambré', labelAr: 'كتان عنبري' },
  { hex: '#FDF2EA', labelFr: 'Pêche douce', labelAr: 'خوخي ناعم' },
  { hex: '#EEF5FA', labelFr: 'Bleu Smart Orga', labelAr: 'أزرق سمارت أورغا' },
  { hex: '#FFFFFF', labelFr: 'Blanc pur', labelAr: 'أبيض ناصع' },
];

export function isFeaturedHighlightSection(section: Pick<HomepageTravelSection, 'slug' | 'presentation'>): boolean {
  return section.presentation === 'featured_highlight' || section.slug === 'voyages-a-la-une';
}

export function getSafeSectionBackgroundColor(
  rawColor?: string,
  fallback = DEFAULT_FEATURED_SECTION_BG,
): string {
  if (typeof rawColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(rawColor.trim())) {
    return rawColor.trim().toUpperCase();
  }
  return fallback;
}

/**
 * Resolves a dynamic homepage section's visible trips:
 * - Strictly excludes unpublished/draft/archived trips (only status === 'published')
 * - For featured_highlight ("Voyages à la une"), also ensures the trip is active (isAvailable !== false)
 *   and returns ALL selected trips without an arbitrary maxVisible cap
 * - Preserves manual order by default, or sorts by the selected sortMode
 * - Caps output to section.maxVisible for standard sections
 */
export function resolveSectionTrips(
  section: HomepageTravelSection,
  allPublishedTrips: Trip[],
): Trip[] {
  const isFeatured = isFeaturedHighlightSection(section);
  const publishedMap = new Map<string, Trip>();
  for (const trip of allPublishedTrips) {
    if (trip.status === 'published' && (!isFeatured || trip.isAvailable !== false)) {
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
  if (isFeatured) {
    return sorted;
  }

  const limit = Math.max(1, Math.min(24, section.maxVisible || 8));
  return sorted.slice(0, limit);
}

/**
 * Computes the compact departure label for a Voyages à la une card
 * directly from the trip's scheduling configuration (never invents dates).
 */
export function getFeaturedCardDepartureLabel(trip: Trip, lang: Language): string | null {
  const sched = trip.departureSchedule;
  if (sched && sched.mode) {
    if (sched.mode === 'single_date') {
      const iso = normalizeDateToIso(sched.specificDate) || normalizeDateToIso(trip.nextDepartureDate);
      return iso ? formatIsoToShortDisplay(iso, lang) : null;
    }

    if (sched.mode === 'multiple_dates') {
      const upcoming = getScheduledDepartureOccurrences(trip, { maxOccurrences: 1 });
      if (upcoming[0]) {
        return formatIsoToShortDisplay(upcoming[0], lang);
      }
      const validDates = Array.from(
        new Set(
          (sched.specificDates || [])
            .map((d) => normalizeDateToIso(d))
            .filter((d): d is string => Boolean(d)),
        ),
      ).sort();
      if (validDates.length === 1) {
        return formatIsoToShortDisplay(validDates[0], lang);
      }
      if (validDates.length > 1) {
        const labels = generateDepartureFrequencyLabels(sched);
        return lang === 'ar' ? labels.departureFrequencyAr : labels.departureFrequencyFr;
      }
      return null;
    }

    if (sched.mode === 'recurring_weekly') {
      if (sched.isPaused) {
        return null;
      }
      const labels = generateDepartureFrequencyLabels(sched);
      return (lang === 'ar' ? labels.departureFrequencyAr : labels.departureFrequencyFr).trim() || null;
    }
  }

  const nextIso = normalizeDateToIso(trip.nextDepartureDate);
  if (nextIso) {
    return formatIsoToShortDisplay(nextIso, lang);
  }

  const fallbackFreq = (lang === 'ar' ? trip.departureFrequencyAr : trip.departureFrequencyFr)?.trim();
  return fallbackFreq || null;
}

/**
 * Computes the trip duration label from existing durationDays / durationNights
 * or stored durationFr / durationAr strings (never invents missing values).
 */
export function getFeaturedCardDurationLabel(trip: Trip, lang: Language): string | null {
  if (typeof trip.durationDays === 'number' && Number.isFinite(trip.durationDays) && trip.durationDays >= 1) {
    const generated = generateDurationLabels(trip.durationDays, trip.durationNights);
    if (generated) {
      return lang === 'ar' ? generated.durationAr : generated.durationFr;
    }
  }
  const stored = (
    lang === 'ar'
      ? trip.durationAr || trip.durationFr
      : trip.durationFr || trip.durationAr
  )?.trim();
  return stored || null;
}

/**
 * Computes a concise departure city label when cities are configured on the trip.
 */
export function getFeaturedCardDepartureCityLabel(trip: Trip): string | null {
  const cities = Array.isArray(trip.departureCities)
    ? trip.departureCities.map((c) => c.trim()).filter(Boolean)
    : [];
  if (cities.length === 0) return null;
  if (cities.length <= 2) return cities.join(', ');
  return `${cities[0]}, ${cities[1]} +${cities.length - 2}`;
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
