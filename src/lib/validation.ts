import { z } from 'zod';

const safePhoneRegex = /^[+]?[\d\s\-().]{8,22}$/;

function hasValidPhoneDigits(phone: string): boolean {
  const digits = phone.replace(/[^\d]/g, '');
  return digits.length >= 8 && digits.length <= 15;
}

function isValidNonPastBookingDate(value: string): boolean {
  const trimmed = value
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .trim();
  const dmy = /^(\d{1,2})\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{4})$/.exec(trimmed);
  const ymd = /^(\d{4})\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{1,2})$/.exec(trimmed);
  if (!dmy && !ymd) return false;
  const day = dmy ? Number(dmy[1]) : Number(ymd![3]);
  const month = dmy ? Number(dmy[2]) : Number(ymd![2]);
  const year = dmy ? Number(dmy[3]) : Number(ymd![1]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const candidate = new Date(year, month - 1, day);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    return false;
  }
  const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const todayCasablanca = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Casablanca',
  }).format(new Date());
  return iso >= todayCasablanca;
}

export const bookingRequestSchema = z.object({
  tripSlug: z.string().min(2).max(120),
  fullName: z.string().trim().min(2, 'Nom complet requis').max(120),
  phone: z
    .string()
    .trim()
    .regex(safePhoneRegex, 'Numéro de téléphone invalide')
    .refine(hasValidPhoneDigits, 'Numéro de téléphone invalide'),
  email: z.string().trim().email('Adresse e-mail invalide').max(160),
  preferredDeparture: z
    .string()
    .trim()
    .min(2, 'Date de départ souhaitée requise')
    .max(120)
    .refine(isValidNonPastBookingDate, 'Date de départ invalide ou passée'),
  departureCity: z.string().trim().min(2, 'Ville de départ requise').max(80),
  meetingPointId: z.string().trim().max(120).optional(),
  meetingPointName: z.string().trim().max(160).optional(),
  travelersCount: z.coerce.number().int().min(1).max(100),
  pricingOptionId: z.string().max(120).optional(),
  notes: z.string().trim().max(1000).optional().default(''),
  language: z.enum(['fr', 'ar']).default('fr'),
  privacyAccepted: z.literal(true, {
    error: 'Veuillez accepter la politique de confidentialité',
  }),
  idempotencyKey: z.string().max(120).optional(),
  website_url: z.string().max(0).optional(), // Honeypot anti-spam field
});

export const privateTripRequestSchema = z.object({
  fullName: z.string().trim().min(2, 'Nom complet requis').max(120),
  phone: z.string().trim().regex(safePhoneRegex, 'Numéro de téléphone invalide'),
  email: z.string().trim().email('Adresse e-mail invalide').max(160),
  groupSize: z.coerce.number().int().min(1).max(500),
  desiredDestination: z.string().trim().min(2, 'Destination souhaitée requise').max(160),
  preferredDates: z.string().trim().min(2, 'Dates souhaitées requises').max(120),
  budget: z.string().trim().max(100).optional().default(''),
  tripType: z.string().trim().min(2).max(80),
  requirements: z.string().trim().max(1500).optional().default(''),
  language: z.enum(['fr', 'ar']).default('fr'),
  idempotencyKey: z.string().max(120).optional(),
  website_url: z.string().max(0).optional(),
});

export const testimonialSubmissionSchema = z.object({
  customerName: z.string().trim().min(2).max(100),
  city: z.string().trim().min(2).max(80),
  rating: z.coerce.number().int().min(1).max(5),
  tripReference: z.string().trim().min(2).max(160),
  tripSlug: z.string().max(120).optional(),
  reviewText: z.string().trim().min(10).max(1200),
  website_url: z.string().max(0).optional(),
});

export const bookingStatusUpdateSchema = z.object({
  status: z.enum([
    'new',
    'contacted',
    'pending_confirmation',
    'confirmed',
    'cancelled',
    'completed',
  ]),
  internalNotes: z.string().max(2000).optional(),
});

const galleryImageSchema = z.object({
  id: z.string().max(80),
  url: z.string().max(600).refine(isSafeHttpOrRelativeUrl, 'URL d’image invalide'),
  thumbnailUrl: z
    .string()
    .max(600)
    .refine((u) => !u || isSafeHttpOrRelativeUrl(u), 'URL de miniature invalide')
    .optional(),
  altFr: z.string().max(240).optional().default(''),
  altAr: z.string().max(240).optional().default(''),
});

const accommodationTypeEnum = z.enum([
  '',
  'hotel',
  'appartements_touristiques',
  'riad',
  'maison_hotes',
  'camp_touristique',
  'bivouac',
  'bungalow',
  'villa',
  'auberge',
  'multiple',
  'autre',
]);

const transportTypeEnum = z.enum([
  'autocar_touristique',
  'minibus',
  'voiture_privee',
  'avion',
  'train',
  'transport_mixte',
  'autre',
]);

const isoDateOptionalSchema = z
  .string()
  .max(30)
  .regex(/^(\d{4}-\d{2}-\d{2})?$/, 'Format de date attendu : AAAA-MM-JJ')
  .optional()
  .default('');

const optionalNullableIsoDateSchema = z
  .union([
    z
      .string()
      .max(30)
      .regex(/^(\d{4}-\d{2}-\d{2})?$/, 'Format de date attendu : AAAA-MM-JJ'),
    z.null(),
  ])
  .optional()
  .transform((val) => {
    if (typeof val !== 'string') return null;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : null;
  });

const weekdayKeyEnum = z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']);

const tripDestinationStopSchema = z.object({
  id: z.string().min(1).max(80),
  slug: z.string().max(80).optional(),
  nameFr: z.string().trim().max(160).default(''),
  nameAr: z.string().trim().max(160).default(''),
  isPrimary: z.boolean().default(false),
  sortOrder: z.coerce.number().int().min(0).max(99).default(0),
});

const departureScheduleSchema = z
  .object({
    mode: z.enum(['single_date', 'multiple_dates', 'recurring_weekly']),
    specificDate: isoDateOptionalSchema,
    specificDates: z
      .array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format de date attendu : AAAA-MM-JJ'))
      .max(60)
      .optional()
      .default([]),
    weekdays: z.array(weekdayKeyEnum).max(7).optional().default([]),
    startDate: optionalNullableIsoDateSchema,
    endDate: optionalNullableIsoDateSchema,
    isPaused: z.boolean().optional().default(false),
  })
  .superRefine((sched, ctx) => {
    if (sched.mode === 'recurring_weekly') {
      if (sched.startDate && sched.endDate && sched.endDate < sched.startDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['endDate'],
          message: 'La date de fin doit être postérieure ou égale à la date de début.',
        });
      }
    }
  });

export const tripPayloadSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .max(120)
      .optional()
      .default(''),
    categorySlug: z.string().min(1).max(80),
    destinationSlug: z.string().trim().max(80).optional().default(''),
    destinationsList: z.array(tripDestinationStopSchema).max(30).optional(),
    regionKey: z
      .string()
      .trim()
      .min(1, 'Région requise')
      .max(80)
      .transform((val) => val.toLowerCase()),
    status: z.enum(['draft', 'published']),
    hasBeenPublished: z.boolean().optional(),
    isFeatured: z.boolean(),
    isPopular: z.boolean(),
    titleFr: z.string().trim().max(200).default(''),
    titleAr: z.string().trim().max(200).default(''),
    locationLabelFr: z.string().trim().max(240).default(''),
    locationLabelAr: z.string().trim().max(240).default(''),
    shortDescriptionFr: z.string().trim().max(500).default(''),
    shortDescriptionAr: z.string().trim().max(500).default(''),
    fullDescriptionFr: z.string().max(25000).optional().default(''),
    fullDescriptionAr: z.string().max(25000).optional().default(''),
    durationDays: z.coerce.number().int().min(1).max(90).nullable().optional(),
    durationNights: z.coerce.number().int().min(0).max(90).nullable().optional(),
    durationAutoGenerate: z.boolean().optional(),
    durationFr: z.string().trim().max(80).default(''),
    durationAr: z.string().trim().max(80).default(''),
    departureFrequencyFr: z.string().trim().max(120).default(''),
    departureFrequencyAr: z.string().trim().max(120).default(''),
    departureSchedule: departureScheduleSchema.optional(),
    upcomingDates: z.array(z.string().max(80)).default([]),
    departureCities: z.array(z.string().max(60)).default([]),
    meetingPointAssignments: z
      .array(
        z.object({
          id: z.string().min(1).max(80),
          meetingPointId: z.string().max(80).optional(),
          cityId: z.string().max(80).optional(),
          cityName: z.string().trim().min(1).max(80),
          meetingPointName: z.string().trim().min(1).max(160),
          meetingPointNameAr: z.string().trim().max(160).optional().default(''),
          meetingTime: z.string().trim().max(40).optional().default(''),
        }),
      )
      .max(60)
      .optional()
      .default([]),
    meetingPointsAutoSync: z.boolean().optional(),
    meetingPointsFr: z.string().max(1500).optional().default(''),
    meetingPointsAr: z.string().max(1500).optional().default(''),
    groupSizeLabelFr: z.string().max(80).default('1 à 45 personnes'),
    groupSizeLabelAr: z.string().max(80).default('من 1 إلى 45 شخصاً'),
    maxCapacity: z.coerce.number().int().min(1).max(200),
    startingPrice: z.coerce.number().int().min(0).max(500000),
    previousPrice: z.coerce.number().int().min(0).max(500000).nullable().optional(),
    currency: z.string().max(10).default('MAD'),
    highlightsFr: z.array(z.string().max(240)).default([]),
    highlightsAr: z.array(z.string().max(240)).default([]),
    inclusionsFr: z.array(z.string().max(240)).default([]),
    inclusionsAr: z.array(z.string().max(240)).default([]),
    exclusionsFr: z.array(z.string().max(240)).default([]),
    exclusionsAr: z.array(z.string().max(240)).default([]),
    itinerary: z
      .array(
        z.object({
          dayNumber: z.coerce.number().int().min(1).max(30),
          titleFr: z.string().max(200),
          titleAr: z.string().max(200),
          descriptionFr: z.string().max(2000),
          descriptionAr: z.string().max(2000),
        }),
      )
      .default([]),
    programFr: z.string().max(25000).optional(),
    programAr: z.string().max(25000).optional(),
    pricingOptions: z
      .array(
        z.object({
          id: z.string().max(80),
          labelFr: z.string().max(160),
          labelAr: z.string().max(160),
          descriptionFr: z.string().max(400).optional().default(''),
          descriptionAr: z.string().max(400).optional().default(''),
          price: z.coerce.number().int().min(0),
          previousPrice: z.coerce.number().int().min(0).nullable().optional(),
          isDefault: z.boolean().default(false),
          benefitsFr: z.array(z.string().max(240)).optional().default([]),
          benefitsAr: z.array(z.string().max(240)).optional().default([]),
        }),
      )
      .default([]),
    accommodationFr: z.string().max(2000).optional().default(''),
    accommodationAr: z.string().max(2000).optional().default(''),
    accommodation: z
      .object({
        type: accommodationTypeEnum.default(''),
        customTypeFr: z.string().max(160).optional().default(''),
        customTypeAr: z.string().max(160).optional().default(''),
        establishmentName: z.string().max(200).optional().default(''),
        nights: z.coerce.number().int().min(0).max(90).nullable().optional(),
        descriptionFr: z.string().max(3000).optional().default(''),
        descriptionAr: z.string().max(3000).optional().default(''),
        detailsFr: z.string().max(2000).optional().default(''),
        detailsAr: z.string().max(2000).optional().default(''),
        photos: z.array(galleryImageSchema).max(20).optional().default([]),
      })
      .optional(),
    transportFr: z.string().max(2000).optional().default(''),
    transportAr: z.string().max(2000).optional().default(''),
    transport: z
      .object({
        types: z.array(transportTypeEnum).max(10).default([]),
        customTypeFr: z.string().max(160).optional().default(''),
        customTypeAr: z.string().max(160).optional().default(''),
        descriptionFr: z.string().max(3000).optional().default(''),
        descriptionAr: z.string().max(3000).optional().default(''),
        detailsFr: z.string().max(2000).optional().default(''),
        detailsAr: z.string().max(2000).optional().default(''),
        photos: z.array(galleryImageSchema).max(20).optional().default([]),
      })
      .optional(),
    cancellationPolicyFr: z.string().max(2000).optional().default(''),
    cancellationPolicyAr: z.string().max(2000).optional().default(''),
    useDefaultCancellationPolicy: z.boolean().optional().default(true),
    importantInfoFr: z.string().max(2000).optional().default(''),
    importantInfoAr: z.string().max(2000).optional().default(''),
    specialOfferFr: z.string().max(300).optional().default(''),
    specialOfferAr: z.string().max(300).optional().default(''),
    coverImageUrl: z
      .string()
      .max(600)
      .refine((u) => !u || isSafeHttpOrRelativeUrl(u), 'URL d’image principale invalide')
      .default(''),
    thumbnailUrl: z
      .string()
      .max(600)
      .refine((u) => !u || isSafeHttpOrRelativeUrl(u), 'URL de miniature invalide')
      .default(''),
    gallery: z.array(galleryImageSchema).default([]),
    whatsappSlot: z.enum(['primary', 'secondary']).default('primary'),
    seoTitleFr: z.string().max(160).optional().default(''),
    seoTitleAr: z.string().max(160).optional().default(''),
    seoDescriptionFr: z.string().max(320).optional().default(''),
    seoDescriptionAr: z.string().max(320).optional().default(''),
    imageDisplayMode: z.enum(['cover', 'contain']).optional().default('cover'),
    nextDepartureDate: z
      .string()
      .max(30)
      .regex(/^(\d{4}-\d{2}-\d{2})?$/, 'Format de date attendu : AAAA-MM-JJ')
      .nullable()
      .optional()
      .default(''),
    isAvailable: z.boolean().optional().default(true),
    sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  })
  .superRefine((trip, ctx) => {
    if (
      typeof trip.durationDays === 'number' &&
      typeof trip.durationNights === 'number' &&
      trip.durationNights > trip.durationDays
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['durationNights'],
        message: 'Le nombre de nuits ne peut pas dépasser le nombre de jours.',
      });
    }

    if (trip.status === 'published') {
      if (trip.titleFr.length < 3) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['titleFr'], message: 'Le titre en français (3+ car.) est obligatoire pour publier.' });
      }
      if (trip.titleAr.length < 3) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['titleAr'], message: 'Le titre en arabe (3+ car.) est obligatoire pour publier.' });
      }
      if (trip.shortDescriptionFr.length < 3) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['shortDescriptionFr'], message: 'La description courte FR est obligatoire pour publier.' });
      }
      if (trip.shortDescriptionAr.length < 3) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['shortDescriptionAr'], message: 'La description courte AR est obligatoire pour publier.' });
      }
      if (trip.locationLabelFr.length < 2) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['locationLabelFr'], message: 'Au moins une destination FR est obligatoire pour publier.' });
      }
      if (trip.locationLabelAr.length < 2) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['locationLabelAr'], message: 'Au moins une destination AR est obligatoire pour publier.' });
      }
      if (trip.durationFr.length < 2) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['durationFr'], message: 'La durée FR est obligatoire pour publier.' });
      }
      if (trip.durationAr.length < 2) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['durationAr'], message: 'La durée AR est obligatoire pour publier.' });
      }
      if (trip.departureFrequencyFr.length < 2) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['departureFrequencyFr'], message: 'Le libellé de fréquence FR est obligatoire pour publier.' });
      }
      if (trip.departureFrequencyAr.length < 2) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['departureFrequencyAr'], message: 'Le libellé de fréquence AR est obligatoire pour publier.' });
      }
      if (!trip.coverImageUrl || !trip.thumbnailUrl) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['coverImageUrl'], message: 'L’image de couverture est obligatoire pour publier.' });
      }
      if (trip.departureCities.length === 0) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['departureCities'], message: 'Sélectionnez au moins une ville de départ pour publier.' });
      }
      if (trip.departureSchedule) {
        const sched = trip.departureSchedule;
        if (sched.mode === 'single_date' && !sched.specificDate) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['departureSchedule'], message: 'Sélectionnez une date de départ précise pour publier.' });
        }
        if (sched.mode === 'multiple_dates' && (!sched.specificDates || sched.specificDates.length === 0)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['departureSchedule'], message: 'Ajoutez au moins une date de départ pour publier.' });
        }
        if (sched.mode === 'recurring_weekly' && (!sched.weekdays || sched.weekdays.length === 0)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['departureSchedule'], message: 'Sélectionnez au moins un jour de départ hebdomadaire pour publier.' });
        }
      }
      if (trip.pricingOptions.some((o) => !o.labelFr.trim() || !o.labelAr.trim())) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['pricingOptions'], message: 'Chaque formule tarifaire doit avoir un nom en français et en arabe.' });
      }
    }
  });

export const departureCityPayloadSchema = z.object({
  name: z.string().trim().min(2, 'Nom de ville requis (min. 2 caractères)').max(80),
  nameAr: z.string().trim().max(80).optional().default(''),
  isActive: z.boolean().optional().default(true),
  upsertIfExists: z.boolean().optional().default(false),
});

export const meetingPointPayloadSchema = z.object({
  cityId: z.string().trim().min(1, 'Ville de départ requise').max(80),
  name: z.string().trim().min(2, 'Nom du point de rencontre requis (min. 2 caractères)').max(160),
  nameAr: z.string().trim().max(160).optional().default(''),
  defaultTime: z.string().trim().max(40).optional().default(''),
  isActive: z.boolean().optional().default(true),
  upsertIfExists: z.boolean().optional().default(false),
});

export const travelSectionPayloadSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9-]+$/, 'Le slug ne doit contenir que des lettres minuscules, chiffres et tirets'),
  titleFr: z.string().trim().min(2).max(180),
  titleAr: z.string().trim().min(2).max(180),
  subtitleFr: z.string().trim().max(400).optional().default(''),
  subtitleAr: z.string().trim().max(400).optional().default(''),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  sortMode: z
    .enum(['manual', 'newest', 'nearest_departure', 'popular', 'price_asc', 'price_desc'])
    .default('manual'),
  maxVisible: z.coerce.number().int().min(1).max(24).default(8),
  showViewAll: z.boolean().default(true),
  viewAllLabelFr: z.string().trim().max(100).optional().default('Voir tous les voyages'),
  viewAllLabelAr: z.string().trim().max(100).optional().default('عرض جميع الرحلات'),
  viewAllHref: z
    .string()
    .trim()
    .max(240)
    .refine((v) => !v || isSafeHttpOrRelativeUrl(v), 'Lien invalide')
    .optional()
    .default('/sejours'),
  scrollDirection: z.enum(['ltr', 'rtl']).default('ltr'),
  autoplayEnabled: z.boolean().default(true),
  autoplaySpeed: z.coerce.number().int().min(1500).max(15000).default(4200),
  cardImageFit: z.enum(['auto', 'cover', 'contain']).default('auto'),
  presentation: z.enum(['standard', 'featured_highlight']).optional().default('standard'),
  backgroundColor: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || /^#[0-9a-fA-F]{6}$/.test(v),
      'Couleur hexadécimale invalide (ex : #FBF4E8)',
    )
    .optional()
    .default(''),
  tripIds: z.array(z.string().min(1).max(120)).max(500).default([]),
});

export const emailTemplateItemSchema = z.object({
  subjectFr: z.string().trim().min(2).max(220),
  subjectAr: z.string().trim().min(2).max(220),
  bodyFr: z.string().trim().min(5).max(4000),
  bodyAr: z.string().trim().min(5).max(4000),
});

export const emailTemplatesPayloadSchema = z.object({
  agencyBooking: emailTemplateItemSchema,
  customerConfirmation: emailTemplateItemSchema,
  privateQuote: emailTemplateItemSchema,
});

export const headerNavPayloadSchema = z.object({
  showTopBar: z.boolean(),
  showLanguageSwitcher: z.boolean(),
  showPrimaryCta: z.boolean(),
  primaryCtaLabelFr: z.string().trim().min(1).max(80),
  primaryCtaLabelAr: z.string().trim().min(1).max(80),
  primaryCtaHref: z.string().trim().min(1).max(200).refine(isSafeHttpOrRelativeUrl, 'URL invalide'),
  links: z
    .array(
      z.object({
        id: z.string().min(1).max(60),
        labelFr: z.string().trim().min(1).max(80),
        labelAr: z.string().trim().min(1).max(80),
        href: z.string().trim().min(1).max(200).refine(isSafeHttpOrRelativeUrl, 'URL invalide'),
        isVisible: z.boolean(),
        sortOrder: z.coerce.number().int().min(0).max(99),
      }),
    )
    .max(12),
});

export const imageOptimizationPayloadSchema = z.object({
  preferredFormat: z.enum(['webp', 'avif']),
  quality: z.coerce.number().min(0.5).max(0.95),
  maxWidth: z.coerce.number().int().min(600).max(3200),
  maxHeight: z.coerce.number().int().min(600).max(3200),
  thumbnailWidth: z.coerce.number().int().min(200).max(900),
  skipAlreadyOptimized: z.boolean(),
  autoDeduplicate: z.boolean(),
});

export const adminUserPayloadSchema = z.object({
  email: z.string().trim().email('Adresse e-mail invalide').max(160),
  fullName: z.string().trim().min(2).max(120),
  role: z.enum(['super_admin', 'admin', 'editor']),
  status: z.enum(['active', 'invited', 'disabled']).default('active'),
});

export const analyticsTrackSchema = z.object({
  type: z.enum(['visit', 'section_view', 'search']),
  sectionId: z.string().max(120).optional(),
  query: z.string().trim().max(80).optional(),
});

export function isSafeHttpOrRelativeUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/')) return !url.startsWith('//');
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getValidInstagramUrl(raw?: string | null): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^(www\.)?(instagram\.com|instagr\.am)\//i.test(trimmed)
    ? `https://${trimmed}`
    : trimmed;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host !== 'instagram.com' &&
      host !== 'www.instagram.com' &&
      host !== 'instagr.am' &&
      host !== 'www.instagr.am'
    ) {
      return null;
    }
    if (!parsed.pathname || parsed.pathname === '/') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export const teamMemberSchema = z.object({
  id: z.string().trim().min(1).max(120),
  fullName: z.string().trim().min(1, 'Le nom complet est requis.').max(120),
  roleFr: z.string().trim().max(160).default(''),
  roleAr: z.string().trim().max(160).default(''),
  bioFr: z.string().trim().max(1200).default(''),
  bioAr: z.string().trim().max(1200).default(''),
  photoUrl: z
    .string()
    .trim()
    .max(600)
    .refine((v) => !v || isSafeHttpOrRelativeUrl(v), 'URL de photo d’équipe invalide.')
    .default(''),
  instagramUrl: z
    .string()
    .trim()
    .max(400)
    .refine((v) => !v || getValidInstagramUrl(v) !== null, 'URL Instagram invalide.')
    .transform((v) => (v ? getValidInstagramUrl(v) || '' : ''))
    .default(''),
  isPublished: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
});

export const teamListPayloadSchema = z.object({
  team: z.array(teamMemberSchema).max(50),
});

export const regionItemSchema = z.object({
  id: z.string().trim().min(1).max(80),
  key: z
    .string()
    .trim()
    .min(2, 'Identifiant de région requis (min. 2 caractères)')
    .max(60)
    .transform((v) =>
      v
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, ''),
    )
    .refine(
      (v) => /^[a-z0-9][a-z0-9_-]*$/.test(v),
      'Clé de région invalide (lettres minuscules, chiffres et tirets uniquement).',
    ),
  nameFr: z.string().trim().min(2, 'Nom français requis').max(120),
  nameAr: z.string().trim().min(2, 'Nom arabe requis').max(120),
  isVisible: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
});

export const regionsListPayloadSchema = z.object({
  regions: z
    .array(regionItemSchema)
    .max(40)
    .superRefine((items, ctx) => {
      const seen = new Set<string>();
      items.forEach((item, index) => {
        const k = item.key.toLowerCase();
        if (seen.has(k)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [index, 'key'],
            message: `Région en double : "${item.key}" existe déjà.`,
          });
        }
        seen.add(k);
      });
    }),
});

export function sanitizeWhatsappDigits(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}
