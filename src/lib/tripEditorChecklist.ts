import {
  hasAccommodationContent,
  hasRichContent,
  hasTransportContent,
} from './tripContent';
import type { Trip, TripPricingOption } from '../types/smartorga';

export type TripSectionId =
  | 'general'
  | 'duration'
  | 'scheduling'
  | 'presentation'
  | 'highlights'
  | 'program'
  | 'media'
  | 'pricing'
  | 'accommodation'
  | 'transport'
  | 'services'
  | 'logistics_seo';

export interface ChecklistMissingItem {
  key: string;
  sectionId: TripSectionId;
  labelFr: string;
  labelAr: string;
}

export interface LanguageGapItem {
  key: string;
  sectionId: TripSectionId;
  labelFr: string;
  labelAr: string;
}

export interface SectionStatusSummary {
  id: TripSectionId;
  isRequired: boolean;
  status: 'complete' | 'warning' | 'optional_filled' | 'optional_empty';
  countBadgeFr?: string;
  countBadgeAr?: string;
  missingItems: ChecklistMissingItem[];
  languageGap?: LanguageGapItem | null;
}

export interface TripCompletionAnalysis {
  sections: Record<TripSectionId, SectionStatusSummary>;
  missingRequired: ChecklistMissingItem[];
  languageGaps: LanguageGapItem[];
  requiredSectionsTotal: number;
  requiredSectionsCompleted: number;
  optionalSectionsTotal: number;
  optionalSectionsFilled: number;
  readyToPublish: boolean;
}

export type TripDraftLike = Omit<Trip, 'id' | 'viewCount' | 'createdAt' | 'updatedAt'>;

/**
 * Synchronizes main trip pricing fields cleanly with pricingOptions:
 * - Single-price trips (0 packages): keeps the manual startingPrice & optional previousPrice.
 * - Multi-package trips (1+ packages): prevents conflicting values by computing startingPrice
 *   from the lowest package price (and matching promotional previousPrice if higher).
 */
export function syncPricingWithPackages(
  startingPrice: number,
  previousPrice: number | null | undefined,
  pricingOptions: TripPricingOption[],
): {
  startingPrice: number;
  previousPrice: number | null;
  pricingOptions: TripPricingOption[];
} {
  if (!pricingOptions || pricingOptions.length === 0) {
    const cleanPrice = Math.max(0, Math.round(Number(startingPrice) || 0));
    const cleanPrev =
      typeof previousPrice === 'number' && previousPrice > cleanPrice
        ? Math.round(previousPrice)
        : null;
    return {
      startingPrice: cleanPrice,
      previousPrice: cleanPrev,
      pricingOptions: [],
    };
  }

  const normalized = pricingOptions.map((opt) => ({
    ...opt,
    price: Math.max(0, Math.round(Number(opt.price) || 0)),
    previousPrice:
      typeof opt.previousPrice === 'number' && opt.previousPrice > Math.max(0, Math.round(Number(opt.price) || 0))
        ? Math.round(opt.previousPrice)
        : null,
  }));

  if (!normalized.some((o) => o.isDefault)) {
    normalized[0].isDefault = true;
  }

  let lowest = normalized[0];
  for (const opt of normalized) {
    if (opt.price < lowest.price) {
      lowest = opt;
    }
  }

  return {
    startingPrice: lowest.price,
    previousPrice:
      typeof lowest.previousPrice === 'number' && lowest.previousPrice > lowest.price
        ? lowest.previousPrice
        : null,
    pricingOptions: normalized,
  };
}

export function analyzeTripCompletion(draft: TripDraftLike): TripCompletionAnalysis {
  const missingRequired: ChecklistMissingItem[] = [];
  const languageGaps: LanguageGapItem[] = [];

  const pushMissing = (
    list: ChecklistMissingItem[],
    item: ChecklistMissingItem,
  ) => {
    list.push(item);
    missingRequired.push(item);
  };

  // 1. General & Destinations
  const genMissing: ChecklistMissingItem[] = [];
  const validStops = (draft.destinationsList || []).filter(
    (s) => s.nameFr.trim().length > 0 || s.nameAr.trim().length > 0,
  );
  if (validStops.length === 0) {
    pushMissing(genMissing, {
      key: 'destinations',
      sectionId: 'general',
      labelFr: 'Au moins 1 destination (FR & AR)',
      labelAr: 'وجهة واحدة على الأقل (FR و AR)',
    });
  } else if (validStops.some((s) => !s.nameFr.trim() || !s.nameAr.trim())) {
    pushMissing(genMissing, {
      key: 'destinations-bilingual',
      sectionId: 'general',
      labelFr: 'Nom FR et AR requis pour chaque destination',
      labelAr: 'اسم كل وجهة مطلوب بالفرنسية والعربية',
    });
  }
  if (draft.titleFr.trim().length < 3) {
    pushMissing(genMissing, {
      key: 'titleFr',
      sectionId: 'general',
      labelFr: 'Titre du séjour (FR, 3+ car.)',
      labelAr: 'عنوان الرحلة بالفرنسية',
    });
  }
  if (draft.titleAr.trim().length < 3) {
    pushMissing(genMissing, {
      key: 'titleAr',
      sectionId: 'general',
      labelFr: 'Titre du séjour (AR, 3+ car.)',
      labelAr: 'عنوان الرحلة بالعربية (3+ أحرف)',
    });
  }
  if (draft.shortDescriptionFr.trim().length < 3) {
    pushMissing(genMissing, {
      key: 'shortDescriptionFr',
      sectionId: 'general',
      labelFr: 'Résumé carte (FR)',
      labelAr: 'الوصف المختصر بالفرنسية',
    });
  }
  if (draft.shortDescriptionAr.trim().length < 3) {
    pushMissing(genMissing, {
      key: 'shortDescriptionAr',
      sectionId: 'general',
      labelFr: 'Résumé carte (AR)',
      labelAr: 'الوصف المختصر بالعربية',
    });
  }

  let genLangGap: LanguageGapItem | null = null;
  if (
    (draft.titleFr.trim().length >= 3 && draft.titleAr.trim().length < 3) ||
    (draft.shortDescriptionFr.trim().length >= 3 && draft.shortDescriptionAr.trim().length < 3)
  ) {
    genLangGap = {
      key: 'general-ar-gap',
      sectionId: 'general',
      labelFr: 'Traduction arabe incomplète dans Informations générales',
      labelAr: 'الترجمة العربية غير مكتملة في المعلومات العامة',
    };
    languageGaps.push(genLangGap);
  } else if (
    (draft.titleAr.trim().length >= 3 && draft.titleFr.trim().length < 3) ||
    (draft.shortDescriptionAr.trim().length >= 3 && draft.shortDescriptionFr.trim().length < 3)
  ) {
    genLangGap = {
      key: 'general-fr-gap',
      sectionId: 'general',
      labelFr: 'Traduction française incomplète dans Informations générales',
      labelAr: 'الترجمة الفرنسية غير مكتملة في المعلومات العامة',
    };
    languageGaps.push(genLangGap);
  }

  // 2. Duration & Translations
  const durMissing: ChecklistMissingItem[] = [];
  if (
    typeof draft.durationDays === 'number' &&
    typeof draft.durationNights === 'number' &&
    draft.durationNights > draft.durationDays
  ) {
    pushMissing(durMissing, {
      key: 'durationNights',
      sectionId: 'duration',
      labelFr: 'Nuits ≤ nombre de jours',
      labelAr: 'عدد الليالي يجب ألا يتجاوز الأيام',
    });
  }
  if (draft.durationFr.trim().length < 2) {
    pushMissing(durMissing, {
      key: 'durationFr',
      sectionId: 'duration',
      labelFr: 'Durée affichée (FR)',
      labelAr: 'المدة بالفرنسية',
    });
  }
  if (draft.durationAr.trim().length < 2) {
    pushMissing(durMissing, {
      key: 'durationAr',
      sectionId: 'duration',
      labelFr: 'Durée affichée (AR)',
      labelAr: 'المدة بالعربية',
    });
  }

  // 3. Departure Scheduling & Capacity
  const schedMissing: ChecklistMissingItem[] = [];
  const sched = draft.departureSchedule;
  if (!sched) {
    pushMissing(schedMissing, {
      key: 'schedule',
      sectionId: 'scheduling',
      labelFr: 'Mode de planification des départs',
      labelAr: 'نمط برمجة مواعيد الانطلاق',
    });
  } else {
    if (sched.mode === 'single_date' && !sched.specificDate) {
      pushMissing(schedMissing, {
        key: 'specificDate',
        sectionId: 'scheduling',
        labelFr: 'Date de départ précise',
        labelAr: 'تاريخ الانطلاق المحدد',
      });
    }
    if (sched.mode === 'multiple_dates' && (!sched.specificDates || sched.specificDates.length === 0)) {
      pushMissing(schedMissing, {
        key: 'specificDates',
        sectionId: 'scheduling',
        labelFr: 'Au moins 1 date programmée',
        labelAr: 'تاريخ واحد على الأقل',
      });
    }
    if (sched.mode === 'recurring_weekly') {
      if (!sched.weekdays || sched.weekdays.length === 0) {
        pushMissing(schedMissing, {
          key: 'weekdays',
          sectionId: 'scheduling',
          labelFr: 'Au moins 1 jour hebdomadaire',
          labelAr: 'يوم أسبوعي واحد على الأقل',
        });
      }
      if (sched.startDate && sched.endDate && sched.endDate < sched.startDate) {
        pushMissing(schedMissing, {
          key: 'endDateOrder',
          sectionId: 'scheduling',
          labelFr: 'Date de fin ≥ date de début',
          labelAr: 'تاريخ النهاية بعد تاريخ البداية',
        });
      }
    }
  }
  if (draft.departureFrequencyFr.trim().length < 2) {
    pushMissing(schedMissing, {
      key: 'departureFrequencyFr',
      sectionId: 'scheduling',
      labelFr: 'Libellé de fréquence (FR)',
      labelAr: 'صيغة الانطلاق (FR)',
    });
  }
  if (draft.departureFrequencyAr.trim().length < 2) {
    pushMissing(schedMissing, {
      key: 'departureFrequencyAr',
      sectionId: 'scheduling',
      labelFr: 'Libellé de fréquence (AR)',
      labelAr: 'صيغة الانطلاق (AR)',
    });
  }
  if (!draft.maxCapacity || draft.maxCapacity < 1) {
    pushMissing(schedMissing, {
      key: 'maxCapacity',
      sectionId: 'scheduling',
      labelFr: 'Capacité max par départ (≥ 1)',
      labelAr: 'السعة القصوى لكل انطلاق',
    });
  }

  // 4. Presentation (Optional)
  const hasPresFr = hasRichContent(draft.fullDescriptionFr);
  const hasPresAr = hasRichContent(draft.fullDescriptionAr);
  let presLangGap: LanguageGapItem | null = null;
  if (hasPresFr && !hasPresAr) {
    presLangGap = {
      key: 'pres-ar-gap',
      sectionId: 'presentation',
      labelFr: 'Présentation FR remplie (AR vide)',
      labelAr: 'تقديم الرحلة بالفرنسية فقط (العربية فارغة)',
    };
    languageGaps.push(presLangGap);
  } else if (hasPresAr && !hasPresFr) {
    presLangGap = {
      key: 'pres-fr-gap',
      sectionId: 'presentation',
      labelFr: 'Présentation AR remplie (FR vide)',
      labelAr: 'تقديم الرحلة بالعربية فقط (الفرنسية فارغة)',
    };
    languageGaps.push(presLangGap);
  }

  // 5. Highlights (Optional)
  const hlFr = draft.highlightsFr.filter((s) => s.trim().length > 0);
  const hlAr = draft.highlightsAr.filter((s) => s.trim().length > 0);
  const hlCount = Math.max(hlFr.length, hlAr.length);
  let hlLangGap: LanguageGapItem | null = null;
  if (hlFr.length > 0 && hlAr.length === 0) {
    hlLangGap = {
      key: 'hl-ar-gap',
      sectionId: 'highlights',
      labelFr: 'Points forts FR ajoutés (AR vide)',
      labelAr: 'المميزات بالفرنسية فقط (العربية فارغة)',
    };
    languageGaps.push(hlLangGap);
  } else if (hlAr.length > 0 && hlFr.length === 0) {
    hlLangGap = {
      key: 'hl-fr-gap',
      sectionId: 'highlights',
      labelFr: 'Points forts AR ajoutés (FR vide)',
      labelAr: 'المميزات بالعربية فقط (الفرنسية فارغة)',
    };
    languageGaps.push(hlLangGap);
  }

  // 6. Program (Optional)
  const hasProgFr = hasRichContent(draft.programFr);
  const hasProgAr = hasRichContent(draft.programAr);
  let progLangGap: LanguageGapItem | null = null;
  if (hasProgFr && !hasProgAr) {
    progLangGap = {
      key: 'prog-ar-gap',
      sectionId: 'program',
      labelFr: 'Programme FR rempli (AR vide)',
      labelAr: 'البرنامج بالفرنسية فقط (العربية فارغة)',
    };
    languageGaps.push(progLangGap);
  } else if (hasProgAr && !hasProgFr) {
    progLangGap = {
      key: 'prog-fr-gap',
      sectionId: 'program',
      labelFr: 'Programme AR rempli (FR vide)',
      labelAr: 'البرنامج بالعربية فقط (الفرنسية فارغة)',
    };
    languageGaps.push(progLangGap);
  }

  // 7. Media & Gallery
  const mediaMissing: ChecklistMissingItem[] = [];
  if (!draft.coverImageUrl || !draft.coverImageUrl.trim()) {
    pushMissing(mediaMissing, {
      key: 'coverImageUrl',
      sectionId: 'media',
      labelFr: 'Image de couverture',
      labelAr: 'صورة الغلاف الرئيسية',
    });
  }

  // 8. Pricing & Packages
  const pricingMissing: ChecklistMissingItem[] = [];
  if (draft.pricingOptions.length === 0) {
    if (typeof draft.startingPrice !== 'number' || draft.startingPrice < 0) {
      pushMissing(pricingMissing, {
        key: 'startingPrice',
        sectionId: 'pricing',
        labelFr: 'Tarif principal valide (MAD)',
        labelAr: 'السعر الأساسي (MAD)',
      });
    }
  } else {
    const invalidPkg = draft.pricingOptions.some(
      (o) => !o.labelFr.trim() || !o.labelAr.trim() || o.price < 0,
    );
    if (invalidPkg) {
      pushMissing(pricingMissing, {
        key: 'pricingOptions',
        sectionId: 'pricing',
        labelFr: 'Nom FR/AR et prix valides pour chaque formule',
        labelAr: 'اسم بالفرنسية والعربية وسعر صالح لكل باقة',
      });
    }
  }

  // 9. Accommodation (Optional)
  const hasAcc = hasAccommodationContent({
    ...draft,
    id: 'draft',
    viewCount: 0,
    createdAt: '',
    updatedAt: '',
  } as Trip);

  // 10. Transport (Optional)
  const hasTr = hasTransportContent({
    ...draft,
    id: 'draft',
    viewCount: 0,
    createdAt: '',
    updatedAt: '',
  } as Trip);

  // 11. Included & Excluded Services (Optional)
  const incFr = draft.inclusionsFr.filter((s) => s.trim().length > 0);
  const incAr = draft.inclusionsAr.filter((s) => s.trim().length > 0);
  const excFr = draft.exclusionsFr.filter((s) => s.trim().length > 0);
  const excAr = draft.exclusionsAr.filter((s) => s.trim().length > 0);
  const servicesCount =
    Math.max(incFr.length, incAr.length) + Math.max(excFr.length, excAr.length);
  let servicesLangGap: LanguageGapItem | null = null;
  if (
    (incFr.length > 0 && incAr.length === 0) ||
    (excFr.length > 0 && excAr.length === 0)
  ) {
    servicesLangGap = {
      key: 'services-ar-gap',
      sectionId: 'services',
      labelFr: 'Services FR renseignés (AR incomplet)',
      labelAr: 'الخدمات بالفرنسية مضافة (العربية غير مكتملة)',
    };
    languageGaps.push(servicesLangGap);
  } else if (
    (incAr.length > 0 && incFr.length === 0) ||
    (excAr.length > 0 && excFr.length === 0)
  ) {
    servicesLangGap = {
      key: 'services-fr-gap',
      sectionId: 'services',
      labelFr: 'Services AR renseignés (FR incomplet)',
      labelAr: 'الخدمات بالعربية مضافة (الفرنسية غير مكتملة)',
    };
    languageGaps.push(servicesLangGap);
  }

  // 12. Departure Cities, Meeting Points & SEO
  const logisticsMissing: ChecklistMissingItem[] = [];
  if (!draft.departureCities || draft.departureCities.filter((c) => c.trim().length > 0).length === 0) {
    pushMissing(logisticsMissing, {
      key: 'departureCities',
      sectionId: 'logistics_seo',
      labelFr: 'Au moins 1 ville de départ',
      labelAr: 'مدينة انطلاق واحدة على الأقل',
    });
  }

  const sections: Record<TripSectionId, SectionStatusSummary> = {
    general: {
      id: 'general',
      isRequired: true,
      status: genMissing.length === 0 ? 'complete' : 'warning',
      countBadgeFr: validStops.length > 0 ? `${validStops.length} dest.` : undefined,
      countBadgeAr: validStops.length > 0 ? `${validStops.length} وجهة` : undefined,
      missingItems: genMissing,
      languageGap: genLangGap,
    },
    duration: {
      id: 'duration',
      isRequired: true,
      status: durMissing.length === 0 ? 'complete' : 'warning',
      countBadgeFr: draft.durationFr.trim() || undefined,
      countBadgeAr: draft.durationAr.trim() || undefined,
      missingItems: durMissing,
    },
    scheduling: {
      id: 'scheduling',
      isRequired: true,
      status: schedMissing.length === 0 ? 'complete' : 'warning',
      countBadgeFr:
        sched?.mode === 'recurring_weekly' && sched.isPaused
          ? 'En pause'
          : `${draft.maxCapacity} pl./départ`,
      countBadgeAr:
        sched?.mode === 'recurring_weekly' && sched.isPaused
          ? 'متوقف مؤقتاً'
          : `${draft.maxCapacity} مقعد/انطلاق`,
      missingItems: schedMissing,
    },
    presentation: {
      id: 'presentation',
      isRequired: false,
      status: hasPresFr || hasPresAr ? 'optional_filled' : 'optional_empty',
      countBadgeFr: hasPresFr || hasPresAr ? 'Rédigée' : 'Optionnel',
      countBadgeAr: hasPresFr || hasPresAr ? 'مكتوب' : 'اختياري',
      missingItems: [],
      languageGap: presLangGap,
    },
    highlights: {
      id: 'highlights',
      isRequired: false,
      status: hlCount > 0 ? 'optional_filled' : 'optional_empty',
      countBadgeFr: hlCount > 0 ? `${hlCount} point${hlCount > 1 ? 's' : ''}` : 'Optionnel',
      countBadgeAr: hlCount > 0 ? `${hlCount} ميزة` : 'اختياري',
      missingItems: [],
      languageGap: hlLangGap,
    },
    program: {
      id: 'program',
      isRequired: false,
      status: hasProgFr || hasProgAr ? 'optional_filled' : 'optional_empty',
      countBadgeFr: hasProgFr || hasProgAr ? 'Rédigé' : 'Optionnel',
      countBadgeAr: hasProgFr || hasProgAr ? 'مكتوب' : 'اختياري',
      missingItems: [],
      languageGap: progLangGap,
    },
    media: {
      id: 'media',
      isRequired: true,
      status: mediaMissing.length === 0 ? 'complete' : 'warning',
      countBadgeFr: `${draft.gallery.length} photo${draft.gallery.length > 1 ? 's' : ''}`,
      countBadgeAr: `${draft.gallery.length} صور`,
      missingItems: mediaMissing,
    },
    pricing: {
      id: 'pricing',
      isRequired: true,
      status: pricingMissing.length === 0 ? 'complete' : 'warning',
      countBadgeFr:
        draft.pricingOptions.length > 0
          ? `${draft.pricingOptions.length} formule${draft.pricingOptions.length > 1 ? 's' : ''}`
          : `${draft.startingPrice} ${draft.currency || 'MAD'}`,
      countBadgeAr:
        draft.pricingOptions.length > 0
          ? `${draft.pricingOptions.length} باقات`
          : `${draft.startingPrice} ${draft.currency || 'MAD'}`,
      missingItems: pricingMissing,
    },
    accommodation: {
      id: 'accommodation',
      isRequired: false,
      status: hasAcc ? 'optional_filled' : 'optional_empty',
      countBadgeFr: hasAcc ? 'Configuré' : 'Optionnel',
      countBadgeAr: hasAcc ? 'محدد' : 'اختياري',
      missingItems: [],
    },
    transport: {
      id: 'transport',
      isRequired: false,
      status: hasTr ? 'optional_filled' : 'optional_empty',
      countBadgeFr:
        (draft.transport?.types?.length || 0) > 0
          ? `${draft.transport!.types.length} mode${draft.transport!.types.length > 1 ? 's' : ''}`
          : hasTr
            ? 'Configuré'
            : 'Optionnel',
      countBadgeAr:
        (draft.transport?.types?.length || 0) > 0
          ? `${draft.transport!.types.length} وسائل`
          : hasTr
            ? 'محدد'
            : 'اختياري',
      missingItems: [],
    },
    services: {
      id: 'services',
      isRequired: false,
      status: servicesCount > 0 ? 'optional_filled' : 'optional_empty',
      countBadgeFr: servicesCount > 0 ? `${servicesCount} élément${servicesCount > 1 ? 's' : ''}` : 'Optionnel',
      countBadgeAr: servicesCount > 0 ? `${servicesCount} عنصر` : 'اختياري',
      missingItems: [],
      languageGap: servicesLangGap,
    },
    logistics_seo: {
      id: 'logistics_seo',
      isRequired: true,
      status: logisticsMissing.length === 0 ? 'complete' : 'warning',
      countBadgeFr: `${draft.departureCities.length} ville${draft.departureCities.length > 1 ? 's' : ''}`,
      countBadgeAr: `${draft.departureCities.length} مدن`,
      missingItems: logisticsMissing,
    },
  };

  const allValues = Object.values(sections);
  const requiredSections = allValues.filter((s) => s.isRequired);
  const optionalSections = allValues.filter((s) => !s.isRequired);

  return {
    sections,
    missingRequired,
    languageGaps,
    requiredSectionsTotal: requiredSections.length,
    requiredSectionsCompleted: requiredSections.filter((s) => s.status === 'complete').length,
    optionalSectionsTotal: optionalSections.length,
    optionalSectionsFilled: optionalSections.filter((s) => s.status === 'optional_filled').length,
    readyToPublish: missingRequired.length === 0,
  };
}
