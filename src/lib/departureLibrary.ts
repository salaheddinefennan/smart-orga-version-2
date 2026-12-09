import type {
  BookingRequest,
  DepartureCityRecord,
  MeetingPointRecord,
  Trip,
  TripMeetingPointAssignment,
} from '../types/smartorga';

/**
 * Normalizes a city or meeting point name for reliable duplicate detection:
 * - trims and collapses repeated whitespace
 * - strips diacritics/accents
 * - converts to lowercase
 */
export function normalizeLibraryText(value: string): string {
  if (!value || typeof value !== 'string') return '';
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildMeetingPointNormalizedKey(cityId: string, name: string): string {
  return `${cityId.trim()}::${normalizeLibraryText(name)}`;
}

export function createInitialDepartureCitiesSeed(nowIso: string): DepartureCityRecord[] {
  const base: Array<{ id: string; name: string; nameAr: string }> = [
    { id: 'city-casablanca', name: 'Casablanca', nameAr: 'الدار البيضاء' },
    { id: 'city-rabat', name: 'Rabat', nameAr: 'الرباط' },
    { id: 'city-mohammedia', name: 'Mohammedia', nameAr: 'المحمدية' },
    { id: 'city-kenitra', name: 'Kenitra', nameAr: 'القنيطرة' },
    { id: 'city-marrakech', name: 'Marrakech', nameAr: 'مراكش' },
    { id: 'city-tanger', name: 'Tanger', nameAr: 'طنجة' },
    { id: 'city-fes', name: 'Fès', nameAr: 'فاس' },
    { id: 'city-agadir', name: 'Agadir', nameAr: 'أكادير' },
  ];

  return base.map((item, idx) => ({
    id: item.id,
    name: item.name,
    nameAr: item.nameAr,
    normalizedName: normalizeLibraryText(item.name),
    isActive: true,
    sortOrder: idx,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));
}

export function createInitialMeetingPointsSeed(nowIso: string): MeetingPointRecord[] {
  const base: Array<{
    id: string;
    cityId: string;
    cityName: string;
    name: string;
    nameAr: string;
    defaultTime?: string;
  }> = [
    {
      id: 'mp-casa-voyageurs',
      cityId: 'city-casablanca',
      cityName: 'Casablanca',
      name: 'Gare Casa Voyageurs',
      nameAr: 'محطة الدار البيضاء المسافرين',
    },
    {
      id: 'mp-casa-marjane-hay-hassani',
      cityId: 'city-casablanca',
      cityName: 'Casablanca',
      name: 'Marjane Hay Hassani',
      nameAr: 'مرجان الحي الحسني',
    },
    {
      id: 'mp-casa-marjane-californie',
      cityId: 'city-casablanca',
      cityName: 'Casablanca',
      name: 'Marjane Californie',
      nameAr: 'مرجان كاليفورنيا',
    },
    {
      id: 'mp-rabat-ville',
      cityId: 'city-rabat',
      cityName: 'Rabat',
      name: 'Gare Rabat Ville',
      nameAr: 'محطة الرباط المدينة',
    },
    {
      id: 'mp-mohammedia-shell',
      cityId: 'city-mohammedia',
      cityName: 'Mohammedia',
      name: 'Station Shell Mohammedia',
      nameAr: 'محطة شيل المحمدية',
    },
    {
      id: 'mp-kenitra-gare',
      cityId: 'city-kenitra',
      cityName: 'Kenitra',
      name: 'Gare Kenitra',
      nameAr: 'محطة القنيطرة',
    },
  ];

  return base.map((item) => ({
    id: item.id,
    cityId: item.cityId,
    cityName: item.cityName,
    name: item.name,
    nameAr: item.nameAr,
    defaultTime: item.defaultTime || '',
    normalizedKey: buildMeetingPointNormalizedKey(item.cityId, item.name),
    isActive: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));
}

export function formatMeetingPointsSummary(
  assignments: TripMeetingPointAssignment[],
  lang: 'fr' | 'ar',
  cityLabels?: Map<string, DepartureCityRecord>,
): string {
  if (!assignments || assignments.length === 0) return '';

  const grouped = new Map<string, { cityLabel: string; items: string[] }>();

  for (const item of assignments) {
    const cityKey = item.cityId || normalizeLibraryText(item.cityName);
    const cityRecord = item.cityId && cityLabels ? cityLabels.get(item.cityId) : undefined;
    const cityLabel =
      lang === 'ar'
        ? cityRecord?.nameAr?.trim() || item.cityName
        : cityRecord?.name || item.cityName;

    const pointLabel =
      lang === 'ar'
        ? item.meetingPointNameAr?.trim() || item.meetingPointName
        : item.meetingPointName;

    const timePart = item.meetingTime?.trim() ? ` (${item.meetingTime.trim()})` : '';
    const formattedPoint = `${pointLabel}${timePart}`;

    const entry = grouped.get(cityKey);
    if (entry) {
      entry.items.push(formattedPoint);
    } else {
      grouped.set(cityKey, { cityLabel, items: [formattedPoint] });
    }
  }

  return Array.from(grouped.values())
    .map((group) => `${group.cityLabel} : ${group.items.join(', ')}`)
    .join(' · ');
}

export interface LibraryUsageSummary {
  cityTripsCount: Record<string, number>;
  cityBookingsCount: Record<string, number>;
  cityMeetingPointsCount: Record<string, number>;
  meetingPointTripsCount: Record<string, number>;
  meetingPointBookingsCount: Record<string, number>;
}

export function computeLibraryUsageSummary(
  cities: DepartureCityRecord[],
  meetingPoints: MeetingPointRecord[],
  trips: Trip[],
  bookings: BookingRequest[],
): LibraryUsageSummary {
  const cityTripsCount: Record<string, number> = {};
  const cityBookingsCount: Record<string, number> = {};
  const cityMeetingPointsCount: Record<string, number> = {};
  const meetingPointTripsCount: Record<string, number> = {};
  const meetingPointBookingsCount: Record<string, number> = {};

  for (const city of cities) {
    cityTripsCount[city.id] = 0;
    cityBookingsCount[city.id] = 0;
    cityMeetingPointsCount[city.id] = 0;
  }
  for (const mp of meetingPoints) {
    meetingPointTripsCount[mp.id] = 0;
    meetingPointBookingsCount[mp.id] = 0;
    if (cityMeetingPointsCount[mp.cityId] !== undefined) {
      cityMeetingPointsCount[mp.cityId] += 1;
    }
  }

  for (const trip of trips) {
    const tripCityKeys = new Set((trip.departureCities || []).map(normalizeLibraryText));
    const assignedCityIds = new Set(
      (trip.meetingPointAssignments || []).map((a) => a.cityId).filter(Boolean) as string[],
    );
    const assignedMpIds = new Set(
      (trip.meetingPointAssignments || []).map((a) => a.meetingPointId).filter(Boolean) as string[],
    );
    const assignedMpKeys = new Set(
      (trip.meetingPointAssignments || []).map((a) =>
        `${normalizeLibraryText(a.cityName)}::${normalizeLibraryText(a.meetingPointName)}`,
      ),
    );
    const legacyTextFr = normalizeLibraryText(trip.meetingPointsFr || '');
    const legacyTextAr = normalizeLibraryText(trip.meetingPointsAr || '');

    for (const city of cities) {
      if (assignedCityIds.has(city.id) || tripCityKeys.has(city.normalizedName)) {
        cityTripsCount[city.id] += 1;
      }
    }

    for (const mp of meetingPoints) {
      const mpCityNorm = normalizeLibraryText(mp.cityName);
      const mpNameNorm = normalizeLibraryText(mp.name);
      const mpNameArNorm = normalizeLibraryText(mp.nameAr || '');
      const composite = `${mpCityNorm}::${mpNameNorm}`;
      const matchedInAssignments = assignedMpIds.has(mp.id) || assignedMpKeys.has(composite);
      const matchedInLegacyText =
        (mpNameNorm.length >= 3 && legacyTextFr.includes(mpNameNorm)) ||
        (mpNameArNorm.length >= 3 && legacyTextAr.includes(mpNameArNorm));
      if (matchedInAssignments || matchedInLegacyText) {
        meetingPointTripsCount[mp.id] += 1;
      }
    }
  }

  for (const booking of bookings) {
    const bookingCityNorm = normalizeLibraryText(booking.departureCity || '');
    for (const city of cities) {
      if (bookingCityNorm && bookingCityNorm === city.normalizedName) {
        cityBookingsCount[city.id] += 1;
      }
    }
    if (booking.meetingPointId && meetingPointBookingsCount[booking.meetingPointId] !== undefined) {
      meetingPointBookingsCount[booking.meetingPointId] += 1;
    } else if (booking.meetingPointName) {
      const bMpNorm = normalizeLibraryText(booking.meetingPointName);
      for (const mp of meetingPoints) {
        if (normalizeLibraryText(mp.name) === bMpNorm && bookingCityNorm === normalizeLibraryText(mp.cityName)) {
          meetingPointBookingsCount[mp.id] += 1;
        }
      }
    }
  }

  return {
    cityTripsCount,
    cityBookingsCount,
    cityMeetingPointsCount,
    meetingPointTripsCount,
    meetingPointBookingsCount,
  };
}
