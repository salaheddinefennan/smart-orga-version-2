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
  shortDescriptionFr: z.string().trim().min(5).max(500),
  shortDescriptionAr: z.string().trim().min(5).max(500),
  fullDescriptionFr: z.string().trim().min(10).max(5000),
  fullDescriptionAr: z.string().trim().min(10).max(5000),
  durationFr: z.string().trim().min(2).max(80),
  durationAr: z.string().trim().min(2).max(80),
  departureFrequencyFr: z.string().trim().min(2).max(120),
  departureFrequencyAr: z.string().trim().min(2).max(120),
  upcomingDates: z.array(z.string().max(80)).default([]),
  departureCities: z.array(z.string().max(60)).min(1),
  meetingPointsFr: z.string().max(500).default(''),
  meetingPointsAr: z.string().max(500).default(''),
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
  pricingOptions: z
    .array(
      z.object({
        id: z.string().max(80),
        labelFr: z.string().max(160),
        labelAr: z.string().max(160),
        descriptionFr: z.string().max(400).default(''),
        descriptionAr: z.string().max(400).default(''),
        price: z.coerce.number().int().min(0),
        previousPrice: z.coerce.number().int().min(0).nullable().optional(),
        isDefault: z.boolean().default(false),
      }),
    )
    .default([]),
  accommodationFr: z.string().max(1000).default(''),
  accommodationAr: z.string().max(1000).default(''),
  transportFr: z.string().max(1000).default(''),
  transportAr: z.string().max(1000).default(''),
  cancellationPolicyFr: z.string().max(1500).default(''),
  cancellationPolicyAr: z.string().max(1500).default(''),
  importantInfoFr: z.string().max(1500).default(''),
  importantInfoAr: z.string().max(1500).default(''),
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
  gallery: z
    .array(
      z.object({
        id: z.string().max(80),
        url: z.string().max(600).refine(isSafeHttpOrRelativeUrl, 'URL d’image de galerie invalide'),
        thumbnailUrl: z
          .string()
          .max(600)
          .refine((u) => !u || isSafeHttpOrRelativeUrl(u), 'URL de miniature invalide')
          .optional(),
        altFr: z.string().max(240).default(''),
        altAr: z.string().max(240).default(''),
      }),
    )
    .default([]),
  whatsappSlot: z.enum(['primary', 'secondary']).default('primary'),
  seoTitleFr: z.string().max(160).default(''),
  seoTitleAr: z.string().max(160).default(''),
  seoDescriptionFr: z.string().max(320).default(''),
  seoDescriptionAr: z.string().max(320).default(''),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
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
