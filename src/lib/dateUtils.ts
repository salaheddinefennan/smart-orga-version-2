import type { Language, Trip } from '../types/smartorga';

export type DateParseResult =
  | { status: 'empty' }
  | { status: 'valid'; iso: string; year: number; month: number; day: number }
  | { status: 'invalid' }
  | { status: 'past'; iso: string; year: number; month: number; day: number };

const MONTH_NAMES_FR = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
] as const;

const MONTH_NAMES_AR = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'ماي',
  'يونيو',
  'يوليوز',
  'غشت',
  'شتنبر',
  'أكتوبر',
  'نونبر',
  'دجنبر',
] as const;

const WEEKDAYS_FR = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'] as const;
const WEEKDAYS_AR = ['إث', 'ثل', 'أر', 'خم', 'جم', 'سب', 'أح'] as const;

export function getMonthNames(lang: Language): readonly string[] {
  return lang === 'ar' ? MONTH_NAMES_AR : MONTH_NAMES_FR;
}

export function getWeekdayLabels(lang: Language): readonly string[] {
  return lang === 'ar' ? WEEKDAYS_AR : WEEKDAYS_FR;
}

export function normalizeAsciiDigits(input: string): string {
  return input
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0));
}

export function getTodayLocalParts(): { year: number; month: number; day: number; iso: string } {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const day = now.getDate();
  return {
    year,
    month,
    day,
    iso: toIsoDate(year, month, day),
  };
}

export function toIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const candidate = new Date(year, month - 1, day);
  return (
    candidate.getFullYear() === year &&
    candidate.getMonth() === month - 1 &&
    candidate.getDate() === day
  );
}

/**
 * Formats an ISO date (YYYY-MM-DD) for display in the input field according to language.
 * French uses JJ/MM/AAAA; Arabic uses YYYY/MM/DD or DD/MM/YYYY — in Morocco DD/MM/YYYY
 * (with LTR digit order) is standard and unambiguous across both FR and AR.
 * Keeping DD/MM/YYYY in FR and YYYY/MM/DD in AR? Wait: let's support DD/MM/YYYY in FR
 * and YYYY/MM/DD in AR? Actually in Morocco both FR and AR use DD/MM/YYYY, OR let's check:
 * in FR `DD/MM/YYYY`, in AR `YYYY/MM/DD` or `DD/MM/YYYY`?
 * We parse both DD/MM/YYYY and YYYY/MM/DD seamlessly, and format consistently as DD/MM/YYYY
 * with localized month/weekday labels and localized placeholder.
 */
export function formatIsoToDisplayDate(iso: string, _lang?: Language): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return '';
  const [, yyyy, mm, dd] = match;
  return `${dd}/${mm}/${yyyy}`;
}

export function parseManualDateInput(raw: string, todayIsoOverride?: string): DateParseResult {
  const cleaned = normalizeAsciiDigits(raw).trim();
  if (!cleaned) {
    return { status: 'empty' };
  }

  let year = 0;
  let month = 0;
  let day = 0;

  // Match DD/MM/YYYY, D/M/YYYY, DD-MM-YYYY, DD.MM.YYYY
  const dmyMatch = /^(\d{1,2})\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{4})$/.exec(cleaned);
  // Match YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD
  const ymdMatch = /^(\d{4})\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{1,2})$/.exec(cleaned);

  if (dmyMatch) {
    day = Number(dmyMatch[1]);
    month = Number(dmyMatch[2]);
    year = Number(dmyMatch[3]);
  } else if (ymdMatch) {
    year = Number(ymdMatch[1]);
    month = Number(ymdMatch[2]);
    day = Number(ymdMatch[3]);
  } else {
    return { status: 'invalid' };
  }

  if (!isValidCalendarDate(year, month, day)) {
    return { status: 'invalid' };
  }

  const iso = toIsoDate(year, month, day);
  const todayIso = todayIsoOverride || getTodayLocalParts().iso;
  if (iso < todayIso) {
    return { status: 'past', iso, year, month, day };
  }

  return { status: 'valid', iso, year, month, day };
}

import { getScheduledDepartureOccurrences } from './tripScheduling';

/**
 * Extracts valid future scheduled departure ISO dates (YYYY-MM-DD) for a trip.
 * Respects trip availability: if trip.isAvailable === false, never returns confirmed dates.
 */
export function getAvailableScheduledDepartureDates(trip: Trip, todayIsoOverride?: string): string[] {
  return getScheduledDepartureOccurrences(trip, {
    todayIso: todayIsoOverride || getTodayLocalParts().iso,
    horizonDays: 120,
    maxOccurrences: 24,
  });
}

export function isValidPhoneNumber(raw: string): boolean {
  const trimmed = normalizeAsciiDigits(raw).trim();
  if (!/^[+]?[\d\s\-().]{8,22}$/.test(trimmed)) return false;
  const digits = trimmed.replace(/[^\d]/g, '');
  return digits.length >= 8 && digits.length <= 15;
}
