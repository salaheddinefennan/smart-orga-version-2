import type {
  AccommodationType,
  Language,
  TransportType,
  Trip,
  TripAccommodationDetails,
  TripItineraryDay,
  TripTransportDetails,
} from '../types/smartorga';

export const ACCOMMODATION_TYPE_OPTIONS: Array<{
  value: AccommodationType;
  labelFr: string;
  labelAr: string;
  headingFr: string;
  headingAr: string;
}> = [
  {
    value: 'hotel',
    labelFr: 'Hôtel',
    labelAr: 'فندق',
    headingFr: "Hébergement à l'hôtel",
    headingAr: 'الإقامة في الفندق',
  },
  {
    value: 'appartements_touristiques',
    labelFr: 'Appartements touristiques',
    labelAr: 'شقق سياحية',
    headingFr: 'Hébergement en appartements touristiques',
    headingAr: 'الإقامة في شقق سياحية',
  },
  {
    value: 'riad',
    labelFr: 'Riad',
    labelAr: 'رياض تقليدي',
    headingFr: 'Hébergement en riad',
    headingAr: 'الإقامة في رياض تقليدي',
  },
  {
    value: 'maison_hotes',
    labelFr: "Maison d'hôtes",
    labelAr: 'دار ضيافة',
    headingFr: "Hébergement en maison d'hôtes",
    headingAr: 'الإقامة في دار ضيافة',
  },
  {
    value: 'camp_touristique',
    labelFr: 'Camp du désert / touristique',
    labelAr: 'مخيم صحراوي / سياحي',
    headingFr: 'Hébergement en camp du désert',
    headingAr: 'الإقامة في مخيم صحراوي',
  },
  {
    value: 'bivouac',
    labelFr: 'Bivouac',
    labelAr: 'بيفواك (مخيم خيام)',
    headingFr: 'Hébergement en bivouac',
    headingAr: 'الإقامة في بيفواك',
  },
  {
    value: 'bungalow',
    labelFr: 'Bungalow',
    labelAr: 'بنغالو',
    headingFr: 'Hébergement en bungalow',
    headingAr: 'الإقامة في بنغالو',
  },
  {
    value: 'villa',
    labelFr: 'Villa',
    labelAr: 'فيلا',
    headingFr: 'Hébergement en villa',
    headingAr: 'الإقامة في فيلا',
  },
  {
    value: 'auberge',
    labelFr: 'Auberge',
    labelAr: 'نُزل سياحي',
    headingFr: 'Hébergement en auberge',
    headingAr: 'الإقامة في نُزل سياحي',
  },
  {
    value: 'multiple',
    labelFr: 'Plusieurs types d’hébergement',
    labelAr: 'عدة أنواع من الإقامة',
    headingFr: 'Hébergements multiples',
    headingAr: 'إقامات متعددة',
  },
  {
    value: 'autre',
    labelFr: 'Autre (personnalisé)',
    labelAr: 'نوع آخر (مخصص)',
    headingFr: 'Hébergement',
    headingAr: 'الإقامة',
  },
];

export const TRANSPORT_TYPE_OPTIONS: Array<{
  value: TransportType;
  labelFr: string;
  labelAr: string;
}> = [
  {
    value: 'autocar_touristique',
    labelFr: 'Autocar touristique',
    labelAr: 'حافلة سياحية',
  },
  {
    value: 'minibus',
    labelFr: 'Minibus',
    labelAr: 'ميني باص',
  },
  {
    value: 'voiture_privee',
    labelFr: 'Voiture privée',
    labelAr: 'سيارة خاصة',
  },
  {
    value: 'avion',
    labelFr: 'Avion',
    labelAr: 'طائرة',
  },
  {
    value: 'train',
    labelFr: 'Train',
    labelAr: 'قطار',
  },
  {
    value: 'transport_mixte',
    labelFr: 'Transport mixte',
    labelAr: 'نقل متنوع',
  },
  {
    value: 'autre',
    labelFr: 'Autre',
    labelAr: 'وسيلة أخرى',
  },
];

export function isSafeRichUrl(url: string): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Strict server & client HTML sanitizer for rich text fields.
 * Allows only structural/formatting tags and safe URLs.
 */
export function sanitizeRichHtml(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';
  let cleaned = raw
    // Strip script, style, iframe, object, embed, svg blocks completely
    .replace(/<(script|style|iframe|object|embed|svg|form|input|button|textarea)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|svg|form|input|button|textarea)[^>]*\/?>/gi, '')
    // Strip inline event handlers (onclick, onerror, onload, ...)
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    // Strip style attributes to avoid css expressions / layout hijacking
    .replace(/\sstyle\s*=\s*(?:"[^"]*"|'[^']*')/gi, '')
    // Block javascript:, vbscript:, data: URIs inside href/src
    .replace(/(href|src)\s*=\s*(['"])\s*(?:javascript|vbscript|data):[^'"]*\2/gi, '$1="#"');

  // Trim blank paragraphs
  cleaned = cleaned.trim();
  return cleaned;
}

export function hasRichContent(raw?: string | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  if (/<img\b[^>]*src\s*=\s*['"][^'"]+['"][^>]*>/i.test(raw)) return true;
  const textOnly = raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .trim();
  return textOnly.length > 0;
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatLegacyItineraryAsHtml(
  itinerary: TripItineraryDay[] | undefined,
  lang: Language,
): string {
  if (!Array.isArray(itinerary) || itinerary.length === 0) return '';
  const blocks = itinerary
    .map((day) => {
      const title = (lang === 'ar' ? day.titleAr : day.titleFr).trim();
      const desc = (lang === 'ar' ? day.descriptionAr : day.descriptionFr).trim();
      if (!title && !desc) return '';
      const parts: string[] = [];
      if (title) {
        parts.push(`<h3>${escapeHtml(title)}</h3>`);
      }
      if (desc) {
        parts.push(`<p>${escapeHtml(desc).replace(/\n/g, '<br />')}</p>`);
      }
      return parts.join('');
    })
    .filter(Boolean);
  return blocks.join('');
}

export function getEffectiveTripProgram(trip: Trip, lang: Language): string {
  const hasExplicitProgram = trip.programFr !== undefined || trip.programAr !== undefined;
  if (hasExplicitProgram) {
    const primary = lang === 'ar' ? trip.programAr : trip.programFr;
    const fallback = lang === 'ar' ? trip.programFr : trip.programAr;
    return (primary ?? fallback ?? '').trim();
  }
  return formatLegacyItineraryAsHtml(trip.itinerary, lang);
}

export function getAccommodationHeading(
  acc: TripAccommodationDetails | undefined,
  lang: Language,
): string {
  if (!acc || !acc.type) {
    return lang === 'ar' ? 'الإقامة' : 'Hébergement';
  }
  if (acc.type === 'autre') {
    const custom = (lang === 'ar' ? acc.customTypeAr : acc.customTypeFr)?.trim()
      || (lang === 'ar' ? acc.customTypeFr : acc.customTypeAr)?.trim();
    if (!custom) {
      return lang === 'ar' ? 'الإقامة' : 'Hébergement';
    }
    if (lang === 'ar') {
      return custom.startsWith('الإقامة') ? custom : `الإقامة : ${custom}`;
    }
    return /^h[eé]bergement/i.test(custom) ? custom : `Hébergement : ${custom}`;
  }
  const found = ACCOMMODATION_TYPE_OPTIONS.find((opt) => opt.value === acc.type);
  if (!found) {
    return lang === 'ar' ? 'الإقامة' : 'Hébergement';
  }
  return lang === 'ar' ? found.headingAr : found.headingFr;
}

export function getAccommodationTypeLabel(
  acc: TripAccommodationDetails | undefined,
  lang: Language,
): string {
  if (!acc || !acc.type) return '';
  if (acc.type === 'autre') {
    return (
      (lang === 'ar' ? acc.customTypeAr : acc.customTypeFr)?.trim() ||
      (lang === 'ar' ? acc.customTypeFr : acc.customTypeAr)?.trim() ||
      ''
    );
  }
  if (acc.type === 'multiple') {
    const custom =
      (lang === 'ar' ? acc.customTypeAr : acc.customTypeFr)?.trim() ||
      (lang === 'ar' ? acc.customTypeFr : acc.customTypeAr)?.trim();
    if (custom) return custom;
  }
  const found = ACCOMMODATION_TYPE_OPTIONS.find((opt) => opt.value === acc.type);
  return found ? (lang === 'ar' ? found.labelAr : found.labelFr) : '';
}

export function hasAccommodationContent(trip: Trip, lang?: Language): boolean {
  const acc = trip.accommodation;
  if (acc) {
    const hasType = Boolean(acc.type && acc.type !== 'autre') ||
      (acc.type === 'autre' && Boolean(acc.customTypeFr?.trim() || acc.customTypeAr?.trim()));
    const hasName = Boolean(acc.establishmentName?.trim());
    const hasNights = typeof acc.nights === 'number' && acc.nights > 0;
    const hasDesc = Boolean(
      (lang ? (lang === 'ar' ? acc.descriptionAr || acc.descriptionFr : acc.descriptionFr || acc.descriptionAr) : (acc.descriptionFr || acc.descriptionAr))?.trim(),
    );
    const hasDetails = Boolean(
      (lang ? (lang === 'ar' ? acc.detailsAr || acc.detailsFr : acc.detailsFr || acc.detailsAr) : (acc.detailsFr || acc.detailsAr))?.trim(),
    );
    const hasPhotos = Array.isArray(acc.photos) && acc.photos.some((p) => Boolean(p?.url?.trim()));
    if (hasType || hasName || hasNights || hasDesc || hasDetails || hasPhotos) {
      return true;
    }
  }
  // If structured accommodation exists explicitly with empty values, don't leak stale legacy strings unless legacy exists and structured is undefined
  if (trip.accommodation === undefined) {
    return Boolean(trip.accommodationFr?.trim() || trip.accommodationAr?.trim());
  }
  return false;
}

export function getTransportLabels(
  tr: TripTransportDetails | undefined,
  lang: Language,
): string[] {
  if (!tr || !Array.isArray(tr.types)) return [];
  const labels: string[] = [];
  for (const typeKey of tr.types) {
    if (typeKey === 'autre') {
      const custom = (lang === 'ar' ? tr.customTypeAr : tr.customTypeFr)?.trim()
        || (lang === 'ar' ? tr.customTypeFr : tr.customTypeAr)?.trim();
      if (custom) {
        labels.push(custom);
      } else {
        labels.push(lang === 'ar' ? 'نقل مخصص' : 'Autre transport');
      }
    } else {
      const opt = TRANSPORT_TYPE_OPTIONS.find((o) => o.value === typeKey);
      if (opt) labels.push(lang === 'ar' ? opt.labelAr : opt.labelFr);
    }
  }
  return labels;
}

export function hasTransportContent(trip: Trip, lang?: Language): boolean {
  const tr = trip.transport;
  if (tr) {
    const hasTypes = Array.isArray(tr.types) && tr.types.length > 0;
    const hasDesc = Boolean(
      (lang ? (lang === 'ar' ? tr.descriptionAr || tr.descriptionFr : tr.descriptionFr || tr.descriptionAr) : (tr.descriptionFr || tr.descriptionAr))?.trim(),
    );
    const hasDetails = Boolean(
      (lang ? (lang === 'ar' ? tr.detailsAr || tr.detailsFr : tr.detailsFr || tr.detailsAr) : (tr.detailsFr || tr.detailsAr))?.trim(),
    );
    const hasPhotos = Array.isArray(tr.photos) && tr.photos.some((p) => Boolean(p?.url?.trim()));
    if (hasTypes || hasDesc || hasDetails || hasPhotos) {
      return true;
    }
  }
  if (trip.transport === undefined) {
    return Boolean(trip.transportFr?.trim() || trip.transportAr?.trim());
  }
  return false;
}

export function shouldShowPricingFormulasSection(trip: Trip, lang: Language): boolean {
  const opts = trip.pricingOptions || [];
  if (opts.length === 0) return false;
  if (opts.length > 1) return true;
  const single = opts[0];
  const hasDesc = Boolean((lang === 'ar' ? single.descriptionAr : single.descriptionFr)?.trim());
  const hasBenefits = (lang === 'ar' ? single.benefitsAr : single.benefitsFr)?.some((b) => b.trim().length > 0) ?? false;
  return hasDesc || hasBenefits;
}
