import { z } from 'zod';

const safePhoneRegex = /^[+]?[\d\s\-()]{8,22}$/;

export const bookingRequestSchema = z.object({
  tripSlug: z.string().min(2).max(120),
  fullName: z.string().trim().min(2, 'Nom complet requis').max(120),
  phone: z.string().trim().regex(safePhoneRegex, 'Numéro de téléphone invalide'),
  email: z.string().trim().email('Adresse e-mail invalide').max(160),
  preferredDeparture: z.string().trim().min(2, 'Date ou départ souhaité requis').max(120),
  departureCity: z.string().trim().min(2, 'Ville de départ requise').max(80),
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

export const tripPayloadSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9-]+$/, 'Le slug ne doit contenir que des lettres minuscules, chiffres et tirets'),
  categorySlug: z.string().min(1).max(80),
  destinationSlug: z.string().min(1).max(80),
  regionKey: z.enum(['north', 'south', 'atlas', 'desert', 'abroad']),
  status: z.enum(['draft', 'published']),
  isFeatured: z.boolean(),
  isPopular: z.boolean(),
  titleFr: z.string().trim().min(3).max(200),
  titleAr: z.string().trim().min(3).max(200),
  locationLabelFr: z.string().trim().min(2).max(240),
  locationLabelAr: z.string().trim().min(2).max(240),
  shortDescriptionFr: z.string().trim().min(3).max(500),
  shortDescriptionAr: z.string().trim().min(3).max(500),
  fullDescriptionFr: z.string().max(25000).optional().default(''),
  fullDescriptionAr: z.string().max(25000).optional().default(''),
  durationFr: z.string().trim().min(2).max(80),
  durationAr: z.string().trim().min(2).max(80),
  departureFrequencyFr: z.string().trim().min(2).max(120),
  departureFrequencyAr: z.string().trim().min(2).max(120),
  upcomingDates: z.array(z.string().max(80)).default([]),
  departureCities: z.array(z.string().max(60)).min(1),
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
    .min(1)
    .max(600)
    .refine(isSafeHttpOrRelativeUrl, 'URL d’image principale invalide'),
  thumbnailUrl: z
    .string()
    .min(1)
    .max(600)
    .refine(isSafeHttpOrRelativeUrl, 'URL de miniature invalide'),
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
  tripIds: z.array(z.string().min(1).max(120)).max(60).default([]),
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

export function sanitizeWhatsappDigits(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}
