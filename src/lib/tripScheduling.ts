import type {
  BookingRequest,
  Destination,
  Language,
  Trip,
  TripDepartureSchedule,
  TripDestinationStop,
  TripRegion,
  WeekdayKey,
} from '../types/smartorga';
import { slugifyTripTitle } from './tripSlug.ts';

export const DEFAULT_REGIONS: TripRegion[] = [
  { id: 'reg-north', key: 'north', nameFr: 'Nord du Maroc', nameAr: 'شمال المغرب', isVisible: true, sortOrder: 1 },
  { id: 'reg-south', key: 'south', nameFr: 'Sud du Maroc', nameAr: 'جنوب المغرب', isVisible: true, sortOrder: 2 },
  { id: 'reg-atlas', key: 'atlas', nameFr: 'Région de l’Atlas', nameAr: 'منطقة الأطلس', isVisible: true, sortOrder: 3 },
  { id: 'reg-desert', key: 'desert', nameFr: 'Désert du Maroc', nameAr: 'صحراء المغرب', isVisible: true, sortOrder: 4 },
  { id: 'reg-abroad', key: 'abroad', nameFr: 'Voyage à l’étranger', nameAr: 'رحلات خارج المغرب', isVisible: true, sortOrder: 5 },
];

export const DEFAULT_DEPARTURE_CITIES: string[] = [
  'Casablanca',
  'Rabat',
  'Mohammedia',
  'Kenitra',
  'Marrakech',
  'Tanger',
  'Fès',
  'Agadir',
];

export const ORDERED_WEEKDAYS: WeekdayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

const WEEKDAY_TO_JS_DAY: Record<WeekdayKey, number> = {
  sun: 0,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6,
};

const JS_DAY_TO_WEEKDAY: Record<number, WeekdayKey> = {
  0: 'sun',
  1: 'mon',
  2: 'tue',
  3: 'wed',
  4: 'thu',
  5: 'fri',
  6: 'sat',
};

export const WEEKDAY_NAMES: Record<
  WeekdayKey,
  { fullFr: string; shortFr: string; fullAr: string; shortAr: string }
> = {
  mon: { fullFr: 'Lundi', shortFr: 'Lun', fullAr: 'الإثنين', shortAr: 'إث' },
  tue: { fullFr: 'Mardi', shortFr: 'Mar', fullAr: 'الثلاثاء', shortAr: 'ثل' },
  wed: { fullFr: 'Mercredi', shortFr: 'Mer', fullAr: 'الأربعاء', shortAr: 'أر' },
  thu: { fullFr: 'Jeudi', shortFr: 'Jeu', fullAr: 'الخميس', shortAr: 'خم' },
  fri: { fullFr: 'Vendredi', shortFr: 'Ven', fullAr: 'الجمعة', shortAr: 'جم' },
  sat: { fullFr: 'Samedi', shortFr: 'Sam', fullAr: 'السبت', shortAr: 'سب' },
  sun: { fullFr: 'Dimanche', shortFr: 'Dim', fullAr: 'الأحد', shortAr: 'أح' },
};

export function getTodayCasablancaIso(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Casablanca',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function normalizeAsciiDigitsSafe(input: string): string {
  return input
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0));
}

export function isIsoDateString(val: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(val.trim());
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < 2000 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

export function normalizeDateToIso(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = normalizeAsciiDigitsSafe(raw).trim();
  if (!cleaned) return null;
  const ymd = /^(\d{4})\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{1,2})$/.exec(cleaned);
  const dmy = /^(\d{1,2})\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{4})$/.exec(cleaned);
  let y = 0;
  let m = 0;
  let d = 0;
  if (ymd) {
    y = Number(ymd[1]);
    m = Number(ymd[2]);
    d = Number(ymd[3]);
  } else if (dmy) {
    d = Number(dmy[1]);
    m = Number(dmy[2]);
    y = Number(dmy[3]);
  } else {
    return null;
  }
  const iso = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return isIsoDateString(iso) ? iso : null;
}

export function addDaysToIso(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${String(dt.getUTCFullYear()).padStart(4, '0')}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

export function getWeekdayKeyFromIso(iso: string): WeekdayKey | null {
  if (!isIsoDateString(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return JS_DAY_TO_WEEKDAY[dt.getUTCDay()] ?? null;
}

export function formatIsoToShortDisplay(iso: string, lang: Language = 'fr'): string {
  if (!isIsoDateString(iso)) return iso;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekdayKey = getWeekdayKeyFromIso(iso);
  const weekday = weekdayKey
    ? lang === 'ar'
      ? WEEKDAY_NAMES[weekdayKey].fullAr
      : WEEKDAY_NAMES[weekdayKey].shortFr
    : '';
  const dd = String(d).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  try {
    const monthLabel = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-MA' : 'fr-FR', {
      month: 'short',
      timeZone: 'UTC',
    }).format(dt);
    return lang === 'ar'
      ? `${weekday} ${d} ${monthLabel} ${y}`
      : `${weekday} ${dd} ${monthLabel} ${y}`;
  } catch {
    return `${dd}/${mm}/${y}`;
  }
}

/* ==================== DURATION AUTO-GENERATION ==================== */

export function generateDurationLabels(
  daysRaw: number | null | undefined,
  nightsRaw: number | null | undefined,
): { durationFr: string; durationAr: string } | null {
  if (typeof daysRaw !== 'number' || !Number.isFinite(daysRaw) || daysRaw < 1) {
    return null;
  }
  const days = Math.floor(daysRaw);
  const nights =
    typeof nightsRaw === 'number' && Number.isFinite(nightsRaw) && nightsRaw >= 0
      ? Math.min(days, Math.floor(nightsRaw))
      : Math.max(0, days - 1);

  const frDays = days === 1 ? '1 jour' : `${days} jours`;
  const arDays =
    days === 1
      ? 'يوم واحد'
      : days === 2
        ? 'يومان'
        : days <= 10
          ? `${days} أيام`
          : `${days} يوماً`;

  if (nights === 0) {
    return { durationFr: frDays, durationAr: arDays };
  }

  const frNights = nights === 1 ? '1 nuit' : `${nights} nuits`;
  const arNights =
    nights === 1
      ? 'ليلة واحدة'
      : nights === 2
        ? 'ليلتان'
        : nights <= 10
          ? `${nights} ليالٍ`
          : `${nights} ليلة`;

  return {
    durationFr: `${frDays} / ${frNights}`,
    durationAr: `${arDays} / ${arNights}`,
  };
}

export function extractDurationNumbersFromText(
  durationFr?: string,
  durationAr?: string,
): { days: number | null; nights: number | null } {
  const frText = normalizeAsciiDigitsSafe(durationFr || '');
  const daysMatch = /(\d+)\s*(?:jours?|j\b)/i.exec(frText);
  const nightsMatch = /(\d+)\s*(?:nuits?|n\b)/i.exec(frText);
  if (daysMatch) {
    const d = Number(daysMatch[1]);
    const n = nightsMatch ? Number(nightsMatch[1]) : Math.max(0, d - 1);
    return {
      days: d >= 1 ? d : null,
      nights: n >= 0 && n <= d ? n : Math.max(0, d - 1),
    };
  }
  const arText = normalizeAsciiDigitsSafe(durationAr || '');
  const firstNum = /(\d+)/.exec(arText);
  if (firstNum) {
    const d = Number(firstNum[1]);
    return { days: d >= 1 ? d : null, nights: Math.max(0, d - 1) };
  }
  return { days: null, nights: null };
}

/* ==================== MULTI-DESTINATION HELPERS ==================== */

export function splitLegacyDestinations(label: string): string[] {
  return label
    .split(/\s*(?:→|·|•|\||\/|>)\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function getOrderedDestinations(
  trip: Pick<Trip, 'destinationsList' | 'destinationSlug' | 'locationLabelFr' | 'locationLabelAr'>,
  catalogDestinations: Destination[] = [],
): TripDestinationStop[] {
  if (trip.destinationsList && trip.destinationsList.length > 0) {
    return [...trip.destinationsList]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((stop, idx) => ({ ...stop, sortOrder: idx }));
  }

  const frParts = splitLegacyDestinations(trip.locationLabelFr || '');
  const arParts = splitLegacyDestinations(trip.locationLabelAr || '');
  const matchedCatalog = catalogDestinations.find((d) => d.slug === trip.destinationSlug);

  if (frParts.length === 0 && arParts.length === 0) {
    if (matchedCatalog) {
      return [
        {
          id: 'dest-stop-1',
          slug: matchedCatalog.slug,
          nameFr: matchedCatalog.nameFr,
          nameAr: matchedCatalog.nameAr,
          isPrimary: true,
          sortOrder: 0,
        },
      ];
    }
    return [];
  }

  const count = Math.max(frParts.length, arParts.length);
  const stops: TripDestinationStop[] = [];
  for (let i = 0; i < count; i += 1) {
    const nameFr = frParts[i] || arParts[i] || '';
    const nameAr = arParts[i] || frParts[i] || '';
    const lowerFr = nameFr.toLowerCase();
    const catMatch = catalogDestinations.find(
      (d) =>
        d.slug === lowerFr ||
        d.nameFr.toLowerCase() === lowerFr ||
        (i === 0 && d.slug === trip.destinationSlug),
    );
    stops.push({
      id: `dest-stop-${i + 1}`,
      slug: i === 0 ? trip.destinationSlug || catMatch?.slug : catMatch?.slug,
      nameFr,
      nameAr,
      isPrimary: i === 0,
      sortOrder: i,
    });
  }
  return stops;
}

export function formatDestinationsRoute(
  stops: TripDestinationStop[],
  lang: Language,
  separator = ' → ',
): string {
  const ordered = [...stops].sort((a, b) => a.sortOrder - b.sortOrder);
  const names = ordered
    .map((s) => (lang === 'ar' ? s.nameAr || s.nameFr : s.nameFr || s.nameAr).trim())
    .filter(Boolean);
  return names.join(separator);
}

export function syncTripDestinationFields(
  stops: TripDestinationStop[],
  fallbackSlug: string,
  catalogDestinations: Destination[] = [],
): {
  destinationsList: TripDestinationStop[];
  destinationSlug: string;
  locationLabelFr: string;
  locationLabelAr: string;
} {
  const normalized = stops
    .map((s, idx) => ({
      ...s,
      nameFr: s.nameFr.trim(),
      nameAr: s.nameAr.trim(),
      sortOrder: idx,
    }))
    .filter((s) => s.nameFr.length > 0 || s.nameAr.length > 0);

  if (normalized.length > 0 && !normalized.some((s) => s.isPrimary)) {
    normalized[0].isPrimary = true;
  }

  const primary = normalized.find((s) => s.isPrimary) || normalized[0];
  let resolvedSlug = primary?.slug?.trim() || '';
  if (!resolvedSlug && primary) {
    const slugFromStop = slugifyTripTitle(primary.nameFr);
    if (slugFromStop.length >= 2) {
      resolvedSlug = slugFromStop;
    } else if (catalogDestinations.length > 0) {
      const needle = primary.nameFr.toLowerCase();
      const cat = catalogDestinations.find(
        (d) => d.nameFr.toLowerCase().includes(needle) || d.slug.includes(needle),
      );
      if (cat) resolvedSlug = cat.slug;
    }
  }
  if (!resolvedSlug) {
    const anySlug = normalized.find((s) => s.slug?.trim())?.slug?.trim();
    resolvedSlug = anySlug || fallbackSlug || 'maroc';
  }

  return {
    destinationsList: normalized,
    destinationSlug: resolvedSlug,
    locationLabelFr: formatDestinationsRoute(normalized, 'fr', ' → '),
    locationLabelAr: formatDestinationsRoute(normalized, 'ar', ' ← '),
  };
}

/* ==================== FLEXIBLE SCHEDULING ENGINE ==================== */

export function sortWeekdaysOrdered(weekdays: WeekdayKey[]): WeekdayKey[] {
  const unique = new Set(weekdays);
  return ORDERED_WEEKDAYS.filter((wd) => unique.has(wd));
}

export function generateDepartureFrequencyLabels(
  schedule: TripDepartureSchedule,
): { departureFrequencyFr: string; departureFrequencyAr: string } {
  if (schedule.mode === 'single_date') {
    const iso = normalizeDateToIso(schedule.specificDate);
    if (iso) {
      return {
        departureFrequencyFr: `Départ le ${formatIsoToShortDisplay(iso, 'fr')}`,
        departureFrequencyAr: `الانطلاق يوم ${formatIsoToShortDisplay(iso, 'ar')}`,
      };
    }
    return {
      departureFrequencyFr: 'Date unique à définir',
      departureFrequencyAr: 'تاريخ محدد قريباً',
    };
  }

  if (schedule.mode === 'multiple_dates') {
    const validDates = Array.from(
      new Set(
        (schedule.specificDates || [])
          .map((d) => normalizeDateToIso(d))
          .filter((d): d is string => Boolean(d)),
      ),
    ).sort();

    if (validDates.length === 0) {
      return {
        departureFrequencyFr: 'Dates sélectionnées à définir',
        departureFrequencyAr: 'مواعيد محددة قريباً',
      };
    }
    if (validDates.length === 1) {
      return {
        departureFrequencyFr: `Départ le ${formatIsoToShortDisplay(validDates[0], 'fr')}`,
        departureFrequencyAr: `الانطلاق يوم ${formatIsoToShortDisplay(validDates[0], 'ar')}`,
      };
    }
    return {
      departureFrequencyFr: `${validDates.length} dates programmées`,
      departureFrequencyAr: `${validDates.length} مواعيد مبرمجة`,
    };
  }

  // recurring_weekly
  const ordered = sortWeekdaysOrdered(schedule.weekdays || []);
  if (ordered.length === 0) {
    return {
      departureFrequencyFr: 'Départs hebdomadaires',
      departureFrequencyAr: 'انطلاقات أسبوعية',
    };
  }
  if (ordered.length === 7) {
    return {
      departureFrequencyFr: 'Départs tous les jours',
      departureFrequencyAr: 'انطلاقات يومية',
    };
  }
  if (ordered.length === 1) {
    const wd = ordered[0];
    return {
      departureFrequencyFr: `Chaque ${WEEKDAY_NAMES[wd].fullFr.toLowerCase()}`,
      departureFrequencyAr: `كل يوم ${WEEKDAY_NAMES[wd].fullAr}`,
    };
  }
  const frList = ordered.map((wd) => WEEKDAY_NAMES[wd].fullFr.toLowerCase());
  const frJoined =
    frList.length === 2
      ? `${frList[0]} et ${frList[1]}`
      : `${frList.slice(0, -1).join(', ')} et ${frList[frList.length - 1]}`;
  const arList = ordered.map((wd) => WEEKDAY_NAMES[wd].fullAr);
  const arJoined = arList.join(' و');
  return {
    departureFrequencyFr: `Chaque ${frJoined}`,
    departureFrequencyAr: `كل ${arJoined}`,
  };
}

export function inferScheduleFromLegacyTrip(trip: Partial<Trip>): TripDepartureSchedule {
  if (trip.departureSchedule && trip.departureSchedule.mode) {
    const s = trip.departureSchedule;
    return {
      mode: s.mode,
      specificDate: normalizeDateToIso(s.specificDate) || undefined,
      specificDates: Array.from(
        new Set(
          (s.specificDates || [])
            .map((d) => normalizeDateToIso(d))
            .filter((d): d is string => Boolean(d)),
        ),
      ).sort(),
      weekdays: sortWeekdaysOrdered(s.weekdays || []),
      startDate: normalizeDateToIso(s.startDate) || null,
      endDate: normalizeDateToIso(s.endDate) || null,
      isPaused: Boolean(s.isPaused),
    };
  }

  const freqText = `${trip.departureFrequencyFr || ''} ${trip.departureFrequencyAr || ''}`.toLowerCase();
  const detectedWeekdays: WeekdayKey[] = [];
  const weekdayHints: Array<[WeekdayKey, RegExp]> = [
    ['mon', /\blundi\b|الإثنين|الاثنين/i],
    ['tue', /\bmardi\b|الثلاثاء/i],
    ['wed', /\bmercredi\b|الأربعاء|الاربعاء/i],
    ['thu', /\bjeudi\b|الخميس/i],
    ['fri', /\bvendredi\b|الجمعة/i],
    ['sat', /\bsamedi\b|السبت/i],
    ['sun', /\bdimanche\b|الأحد|الاحد/i],
  ];
  for (const [key, regex] of weekdayHints) {
    if (regex.test(freqText)) {
      detectedWeekdays.push(key);
    }
  }
  if (detectedWeekdays.length > 0 || /chaque\s+semaine|hebdomadaire|أسبوعي/i.test(freqText)) {
    return {
      mode: 'recurring_weekly',
      weekdays: detectedWeekdays.length > 0 ? sortWeekdaysOrdered(detectedWeekdays) : ['fri'],
    };
  }

  const isoList = Array.from(
    new Set(
      (trip.upcomingDates || [])
        .map((d) => normalizeDateToIso(d))
        .filter((d): d is string => Boolean(d)),
    ),
  ).sort();

  if (isoList.length > 1) {
    return {
      mode: 'multiple_dates',
      specificDates: isoList,
    };
  }

  const singleIso = normalizeDateToIso(trip.nextDepartureDate) || isoList[0];
  if (singleIso) {
    return {
      mode: 'single_date',
      specificDate: singleIso,
    };
  }

  return {
    mode: 'recurring_weekly',
    weekdays: ['fri'],
  };
}

export function isIsoMatchingSchedule(
  schedule: TripDepartureSchedule,
  iso: string,
  todayIso?: string,
): boolean {
  if (!isIsoDateString(iso)) return false;
  if (todayIso && iso < todayIso) return false;

  if (schedule.mode === 'single_date') {
    const target = normalizeDateToIso(schedule.specificDate);
    return Boolean(target && target === iso);
  }

  if (schedule.mode === 'multiple_dates') {
    const set = new Set(
      (schedule.specificDates || [])
        .map((d) => normalizeDateToIso(d))
        .filter((d): d is string => Boolean(d)),
    );
    return set.has(iso);
  }

  // recurring_weekly
  if (schedule.isPaused) return false;
  const weekdays = schedule.weekdays || [];
  if (weekdays.length === 0) return false;
  const start = normalizeDateToIso(schedule.startDate);
  const end = normalizeDateToIso(schedule.endDate);
  if (start && iso < start) return false;
  if (end && iso > end) return false;
  const dayKey = getWeekdayKeyFromIso(iso);
  return Boolean(dayKey && weekdays.includes(dayKey));
}

function diffIsoDays(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.split('-').map(Number);
  const [y2, m2, d2] = toIso.split('-').map(Number);
  const utc1 = Date.UTC(y1, m1 - 1, d1);
  const utc2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((utc2 - utc1) / 86400000);
}

export function getScheduledDepartureOccurrences(
  trip: Pick<Trip, 'departureSchedule' | 'nextDepartureDate' | 'upcomingDates' | 'departureFrequencyFr' | 'departureFrequencyAr' | 'isAvailable'>,
  options?: {
    todayIso?: string;
    horizonDays?: number;
    maxOccurrences?: number;
    fromIso?: string;
    toIso?: string;
    includeUnavailable?: boolean;
    includePast?: boolean;
  },
): string[] {
  if (!options?.includeUnavailable && trip.isAvailable === false) {
    return [];
  }

  const todayIso = options?.todayIso || getTodayCasablancaIso();
  const minIso = options?.includePast ? '2000-01-01' : todayIso;
  const fromIso = normalizeDateToIso(options?.fromIso);
  const toIso = normalizeDateToIso(options?.toIso);
  const lowerBound = fromIso && fromIso > minIso ? fromIso : minIso;
  const horizonDays = options?.horizonDays ?? 120;
  const hasExplicitTo = Boolean(toIso);
  const maxOccurrences =
    options?.maxOccurrences ?? (hasExplicitTo ? Number.POSITIVE_INFINITY : 24);

  const schedule = trip.departureSchedule;
  if (!schedule) {
    const collected = new Set<string>();
    const nextIso = normalizeDateToIso(trip.nextDepartureDate);
    if (nextIso && nextIso >= lowerBound && (!toIso || nextIso <= toIso)) {
      collected.add(nextIso);
    }
    for (const raw of trip.upcomingDates || []) {
      const iso = normalizeDateToIso(raw);
      if (iso && iso >= lowerBound && (!toIso || iso <= toIso)) {
        collected.add(iso);
      }
    }
    return Array.from(collected).sort().slice(0, maxOccurrences);
  }

  if (schedule.mode === 'single_date') {
    const iso = normalizeDateToIso(schedule.specificDate);
    if (!iso || iso < lowerBound || (toIso && iso > toIso)) return [];
    return [iso];
  }

  if (schedule.mode === 'multiple_dates') {
    return Array.from(
      new Set(
        (schedule.specificDates || [])
          .map((d) => normalizeDateToIso(d))
          .filter((d): d is string => Boolean(d))
          .filter((d) => d >= lowerBound && (!toIso || d <= toIso)),
      ),
    )
      .sort()
      .slice(0, maxOccurrences);
  }

  // recurring_weekly
  if (schedule.isPaused) return [];
  const weekdays = schedule.weekdays || [];
  if (weekdays.length === 0) return [];
  const startBound = normalizeDateToIso(schedule.startDate);
  const endBound = normalizeDateToIso(schedule.endDate);
  const effectiveStart = startBound && startBound > lowerBound ? startBound : lowerBound;
  const effectiveEnd =
    endBound && toIso
      ? endBound < toIso
        ? endBound
        : toIso
      : endBound || toIso || null;

  if (effectiveEnd && effectiveStart > effectiveEnd) {
    return [];
  }

  const maxSpanDays = hasExplicitTo
    ? Math.min(36500, Math.max(0, diffIsoDays(effectiveStart, effectiveEnd!)))
    : horizonDays;
  const targetJsDays = new Set(weekdays.map((wd) => WEEKDAY_TO_JS_DAY[wd]));

  const result: string[] = [];
  for (let offset = 0; offset <= maxSpanDays && result.length < maxOccurrences; offset += 1) {
    const candidateIso = addDaysToIso(effectiveStart, offset);
    if (effectiveEnd && candidateIso > effectiveEnd) break;
    const [y, m, d] = candidateIso.split('-').map(Number);
    const jsDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    if (targetJsDays.has(jsDay)) {
      result.push(candidateIso);
    }
  }
  return result;
}

export function computeNextDepartureDate(
  schedule: TripDepartureSchedule,
  todayIso?: string,
): string {
  const occurrences = getScheduledDepartureOccurrences(
    {
      departureSchedule: schedule,
      upcomingDates: [],
      departureFrequencyFr: '',
      departureFrequencyAr: '',
      isAvailable: true,
    },
    { todayIso, horizonDays: 365, maxOccurrences: 1 },
  );
  return occurrences[0] || '';
}

/* ==================== PER-DEPARTURE CAPACITY & OCCUPANCY ==================== */

export function buildTripDepartureOccupancyMap(
  bookings: BookingRequest[],
): Record<string, Record<string, number>> {
  const map: Record<string, Record<string, number>> = {};
  for (const booking of bookings) {
    // Strictly count ONLY confirmed bookings; never cancelled or unconfirmed
    if (booking.status !== 'confirmed') continue;
    const iso = normalizeDateToIso(booking.preferredDeparture);
    if (!iso) continue;
    const seats = Math.max(0, Math.floor(Number(booking.travelersCount) || 0));
    if (seats <= 0) continue;
    if (!map[booking.tripId]) {
      map[booking.tripId] = {};
    }
    map[booking.tripId][iso] = (map[booking.tripId][iso] || 0) + seats;
  }
  return map;
}

export function getDepartureSeatStats(
  tripMaxCapacity: number,
  tripOccupancy: Record<string, number> | undefined,
  departureIso: string | null,
): {
  maxCapacity: number;
  confirmedSeats: number;
  remainingSeats: number;
  isFull: boolean;
} {
  const maxCapacity = Math.max(1, Math.floor(Number(tripMaxCapacity) || 1));
  const normalizedIso = normalizeDateToIso(departureIso);
  const confirmedSeats =
    normalizedIso && tripOccupancy ? Math.max(0, tripOccupancy[normalizedIso] || 0) : 0;
  const remainingSeats = Math.max(0, maxCapacity - confirmedSeats);
  return {
    maxCapacity,
    confirmedSeats,
    remainingSeats,
    isFull: remainingSeats <= 0,
  };
}
