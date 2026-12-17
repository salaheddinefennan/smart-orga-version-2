import crypto from 'crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  DEFAULT_DEPARTURE_CITIES,
  DEFAULT_REGIONS,
  buildTripDepartureOccupancyMap,
} from '../src/lib/tripScheduling.ts';
import type {
  ActivityLog,
  AdminUserRecord,
  BookingRequest,
  DepartureCityRecord,
  Destination,
  EmailTemplatesConfig,
  FaqItem,
  GalleryItem,
  HeaderNavConfig,
  HomepageConfig,
  HomepageTravelSection,
  ImageOptimizationSettings,
  LegalPage,
  MediaAsset,
  MeetingPointRecord,
  PrivateTripRequest,
  PublicSiteBootstrap,
  SiteAnalytics,
  SiteSettings,
  TeamMember,
  Testimonial,
  Trip,
  TripCategory,
  TripDestinationStop,
  TripDepartureSchedule,
  TripGalleryImage,
  TripItineraryDay,
  TripMeetingPointAssignment,
  TripPricingOption,
  TripRegion,
} from '../src/types/smartorga.ts';
import {
  createDefaultAnalytics,
  createDefaultEmailTemplates,
  createDefaultHeaderNav,
  createDefaultImageOptimization,
  createDefaultRegions,
  createInitialSeedData,
  type PersistentDatabase,
} from './seedData.ts';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string | null | undefined): boolean {
  return Boolean(value && UUID_REGEX.test(value.trim()));
}

/** Deterministic RFC-4122-compatible UUID derived from a namespace + key for stable mapping */
export function deterministicUuid(namespace: string, key: string): string {
  const hash = crypto.createHash('sha256').update(`${namespace}:${key}`).digest();
  hash[6] = (hash[6] & 0x0f) | 0x40;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function ensureUuid(value: string | null | undefined, namespace = 'smartorga'): string {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed) {
      return isValidUuid(trimmed) ? trimmed : deterministicUuid(namespace, trimmed);
    }
  }
  return crypto.randomUUID();
}

export class SupabaseStoreError extends Error {
  readonly code: string;
  readonly statusCode: number;
  readonly context: string;

  constructor(context: string, message: string, code = 'SUPABASE_ERROR', statusCode = 503) {
    super(message);
    this.name = 'SupabaseStoreError';
    this.code = code;
    this.statusCode = statusCode;
    this.context = context;
  }
}

export function getSupabaseServerUrl(): string {
  return (process.env.SUPABASE_URL?.trim() || process.env.VITE_SUPABASE_URL?.trim() || '').replace(
    /\/+$/,
    '',
  );
}

export function getMissingSupabaseEnvVars(): string[] {
  const missing: string[] = [];
  if (!getSupabaseServerUrl()) missing.push('SUPABASE_URL');
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) missing.push('SUPABASE_SERVICE_ROLE_KEY');
  return missing;
}

export function isSupabaseDbConfigured(): boolean {
  return getMissingSupabaseEnvVars().length === 0;
}

export function isServerlessOrProdRuntime(): boolean {
  return Boolean(process.env.VERCEL || process.env.NODE_ENV === 'production');
}

let cachedSupabaseAdmin: SupabaseClient | null = null;
let cachedSupabaseUrl = '';
let cachedSupabaseKeyHash = '';

export function getSupabaseAdminClient(): SupabaseClient | null {
  const url = getSupabaseServerUrl();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
  if (!url || !key) return null;

  if (!/^https?:\/\/[^/\s]+/i.test(url)) {
    console.error('[Supabase] Invalid SUPABASE_URL format: expected an http(s):// URL.');
    return null;
  }

  const keyHash = crypto.createHash('sha256').update(key).digest('hex').slice(0, 12);
  if (!cachedSupabaseAdmin || cachedSupabaseUrl !== url || cachedSupabaseKeyHash !== keyHash) {
    try {
      cachedSupabaseAdmin = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      cachedSupabaseUrl = url;
      cachedSupabaseKeyHash = keyHash;
    } catch (err) {
      console.error(
        '[Supabase] Failed to initialize server client:',
        err instanceof Error ? err.message : 'Unknown error',
      );
      return null;
    }
  }
  return cachedSupabaseAdmin;
}

function requireSupabaseClient(context: string): SupabaseClient {
  const missing = getMissingSupabaseEnvVars();
  if (missing.length > 0) {
    console.error(`[Supabase:${context}] Missing required environment variables:`, missing.join(', '));
    throw new SupabaseStoreError(
      context,
      `Missing required Supabase server environment variables: ${missing.join(', ')}.`,
      'SUPABASE_NOT_CONFIGURED',
      503,
    );
  }
  const client = getSupabaseAdminClient();
  if (!client) {
    throw new SupabaseStoreError(
      context,
      'Supabase server URL is invalid or client initialization failed.',
      'SUPABASE_INVALID_CONFIG',
      503,
    );
  }
  return client;
}

function assertNoQueryError(
  context: string,
  error: { message?: string; code?: string; details?: string; hint?: string } | null,
): void {
  if (!error) return;
  console.error(`[Supabase:${context}] Query error`, {
    code: error.code || 'UNKNOWN',
    message: error.message || 'Unknown database error',
    details: error.details || undefined,
    hint: error.hint || undefined,
  });
  throw new SupabaseStoreError(
    context,
    error.message || `Supabase query failed during ${context}`,
    error.code || 'SUPABASE_QUERY_ERROR',
    503,
  );
}

interface TripExtensionMeta {
  categorySlug?: string;
  destinationSlug?: string;
  destinationsList?: TripDestinationStop[];
  upcomingDates?: string[];
  departureSchedule?: TripDepartureSchedule;
  durationDays?: number | null;
  durationNights?: number | null;
  durationAutoGenerate?: boolean;
  hasBeenPublished?: boolean;
  meetingPointsAutoSync?: boolean;
}

interface GalleryMetricMeta {
  likesCount?: number | null;
  commentsCount?: number | null;
}

interface SettingsExtraMeta {
  availableLanguages?: Array<'fr' | 'ar'>;
  departureCities?: string[];
}

interface AnalyticsMeta {
  totalVisits?: number;
  featuredSectionSeeded?: boolean;
}

type CmsModulesMap = {
  settings_extra?: SettingsExtraMeta;
  homepage_config?: HomepageConfig;
  header_nav?: HeaderNavConfig;
  image_optimization?: ImageOptimizationSettings;
  regions?: TripRegion[];
  trip_extensions?: Record<string, TripExtensionMeta>;
  gallery_metrics?: Record<string, GalleryMetricMeta>;
  analytics_meta?: AnalyticsMeta;
};

function getStructuralDefaults(): {
  settings: SiteSettings;
  homepage: HomepageConfig;
  headerNav: HeaderNavConfig;
  emailTemplates: EmailTemplatesConfig;
  imageOptimization: ImageOptimizationSettings;
  regions: TripRegion[];
  analytics: SiteAnalytics;
} {
  const seed = createInitialSeedData();
  return {
    settings: seed.settings,
    homepage: seed.homepage,
    headerNav: createDefaultHeaderNav(),
    emailTemplates: createDefaultEmailTemplates(),
    imageOptimization: createDefaultImageOptimization(),
    regions: createDefaultRegions(),
    analytics: createDefaultAnalytics(),
  };
}

function mapSiteSettingsRow(
  row: Record<string, unknown> | null,
  extra: SettingsExtraMeta | undefined,
  fallback: SiteSettings,
): SiteSettings {
  if (!row) return fallback;
  return {
    companyName: String(row.company_name ?? fallback.companyName),
    logoUrl: String(row.logo_url ?? ''),
    faviconUrl: String(row.favicon_url ?? ''),
    defaultLanguage: row.default_language === 'ar' ? 'ar' : 'fr',
    availableLanguages:
      Array.isArray(extra?.availableLanguages) && extra.availableLanguages.length > 0
        ? extra.availableLanguages
        : ['fr', 'ar'],
    currency: String(row.currency ?? fallback.currency),
    primaryWhatsapp: String(row.primary_whatsapp ?? fallback.primaryWhatsapp),
    secondaryWhatsapp: String(row.secondary_whatsapp ?? ''),
    defaultWhatsappMessageFr: String(
      row.default_whatsapp_message_fr ?? fallback.defaultWhatsappMessageFr,
    ),
    defaultWhatsappMessageAr: String(
      row.default_whatsapp_message_ar ?? fallback.defaultWhatsappMessageAr,
    ),
    contactEmail: String(row.contact_email ?? fallback.contactEmail),
    notificationEmail: String(row.notification_email ?? fallback.notificationEmail),
    sendCustomerConfirmation:
      typeof row.send_customer_confirmation === 'boolean'
        ? row.send_customer_confirmation
        : fallback.sendCustomerConfirmation,
    instagramUrl: String(row.instagram_url ?? ''),
    facebookUrl: String(row.facebook_url ?? ''),
    tiktokUrl: String(row.tiktok_url ?? ''),
    addressFr: String(row.address_fr ?? ''),
    addressAr: String(row.address_ar ?? ''),
    topBarDepartureFr: String(row.top_bar_departure_fr ?? fallback.topBarDepartureFr),
    topBarDepartureAr: String(row.top_bar_departure_ar ?? fallback.topBarDepartureAr),
    topBarDestinationsFr: String(row.top_bar_destinations_fr ?? fallback.topBarDestinationsFr),
    topBarDestinationsAr: String(row.top_bar_destinations_ar ?? fallback.topBarDestinationsAr),
    seoTitleFr: String(row.seo_title_fr ?? fallback.seoTitleFr),
    seoTitleAr: String(row.seo_title_ar ?? fallback.seoTitleAr),
    seoDescriptionFr: String(row.seo_description_fr ?? fallback.seoDescriptionFr),
    seoDescriptionAr: String(row.seo_description_ar ?? fallback.seoDescriptionAr),
    seoOgImage: String(row.seo_og_image ?? ''),
    footerDescriptionFr: String(row.footer_description_fr ?? ''),
    footerDescriptionAr: String(row.footer_description_ar ?? ''),
    departureCities:
      Array.isArray(extra?.departureCities) && extra.departureCities.length > 0
        ? extra.departureCities
        : DEFAULT_DEPARTURE_CITIES,
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

function mapCategoryRow(row: Record<string, unknown>): TripCategory {
  return {
    id: String(row.id),
    slug: String(row.slug),
    nameFr: String(row.name_fr ?? ''),
    nameAr: String(row.name_ar ?? ''),
    icon: String(row.icon ?? 'compass'),
    sortOrder: Number(row.sort_order ?? 0),
    isVisible: row.is_visible !== false,
  };
}

function mapDestinationRow(row: Record<string, unknown>): Destination {
  return {
    id: String(row.id),
    slug: String(row.slug),
    regionKey: String(row.region_key ?? 'atlas'),
    nameFr: String(row.name_fr ?? ''),
    nameAr: String(row.name_ar ?? ''),
    descriptionFr: String(row.description_fr ?? ''),
    descriptionAr: String(row.description_ar ?? ''),
    coverImageUrl: String(row.cover_image_url ?? ''),
    isPublished: row.is_published !== false,
    sortOrder: Number(row.sort_order ?? 0),
  };
}

function mapTeamRow(row: Record<string, unknown>): TeamMember {
  return {
    id: String(row.id),
    fullName: String(row.full_name ?? ''),
    roleFr: String(row.role_fr ?? ''),
    roleAr: String(row.role_ar ?? ''),
    bioFr: String(row.bio_fr ?? ''),
    bioAr: String(row.bio_ar ?? ''),
    photoUrl: String(row.photo_url ?? ''),
    instagramUrl: String(row.instagram_url ?? ''),
    isPublished: row.is_published !== false,
    sortOrder: Number(row.sort_order ?? 0),
  };
}

function mapTestimonialRow(row: Record<string, unknown>): Testimonial {
  return {
    id: String(row.id),
    customerName: String(row.customer_name ?? ''),
    city: String(row.city ?? ''),
    rating: Number(row.rating ?? 5),
    reviewText: String(row.review_text ?? ''),
    tripSlug: row.trip_slug ? String(row.trip_slug) : undefined,
    tripReference: String(row.trip_reference ?? ''),
    reviewDate: String(row.review_date ?? ''),
    avatarUrl: row.avatar_url ? String(row.avatar_url) : undefined,
    isVerified: Boolean(row.is_verified),
    isApproved: Boolean(row.is_approved),
    isPublished: Boolean(row.is_published),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

function mapFaqRow(row: Record<string, unknown>): FaqItem {
  return {
    id: String(row.id),
    questionFr: String(row.question_fr ?? ''),
    questionAr: String(row.question_ar ?? ''),
    answerFr: String(row.answer_fr ?? ''),
    answerAr: String(row.answer_ar ?? ''),
    isPublished: row.is_published !== false,
    sortOrder: Number(row.sort_order ?? 0),
  };
}

function mapGalleryRow(
  row: Record<string, unknown>,
  metrics: Record<string, GalleryMetricMeta> | undefined,
): GalleryItem {
  const id = String(row.id);
  const metric = metrics?.[id];
  const likesFromRow = typeof row.likes_count === 'number' ? row.likes_count : undefined;
  const commentsFromRow = typeof row.comments_count === 'number' ? row.comments_count : undefined;
  return {
    id,
    imageUrl: String(row.image_url ?? ''),
    thumbnailUrl: String(row.thumbnail_url ?? row.image_url ?? ''),
    captionFr: String(row.caption_fr ?? ''),
    captionAr: String(row.caption_ar ?? ''),
    instagramLink: String(row.instagram_link ?? ''),
    likesCount: likesFromRow ?? metric?.likesCount ?? null,
    commentsCount: commentsFromRow ?? metric?.commentsCount ?? null,
    isPublished: row.is_published !== false,
    sortOrder: Number(row.sort_order ?? 0),
  };
}

function mapLegalPageRow(row: Record<string, unknown>): LegalPage {
  return {
    slug: String(row.slug) as LegalPage['slug'],
    titleFr: String(row.title_fr ?? ''),
    titleAr: String(row.title_ar ?? ''),
    contentFr: String(row.content_fr ?? ''),
    contentAr: String(row.content_ar ?? ''),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

function mapBookingRow(row: Record<string, unknown>): BookingRequest {
  return {
    id: String(row.id),
    bookingReference: String(row.booking_reference ?? ''),
    idempotencyKey: row.idempotency_key ? String(row.idempotency_key) : undefined,
    tripId: row.trip_id ? String(row.trip_id) : '',
    tripSlug: String(row.trip_slug ?? ''),
    tripTitle: String(row.trip_title ?? ''),
    fullName: String(row.full_name ?? ''),
    phone: String(row.phone ?? ''),
    email: String(row.email ?? ''),
    preferredDeparture: String(row.preferred_departure ?? ''),
    departureCity: String(row.departure_city ?? ''),
    meetingPointId: row.meeting_point_id ? String(row.meeting_point_id) : undefined,
    meetingPointName: row.meeting_point_name ? String(row.meeting_point_name) : undefined,
    travelersCount: Number(row.travelers_count ?? 1),
    pricingOptionLabel: String(row.pricing_option_label ?? ''),
    pricingOptionPrice: Number(row.pricing_option_price ?? 0),
    notes: String(row.notes ?? ''),
    language: row.language === 'ar' ? 'ar' : 'fr',
    privacyAccepted: row.privacy_accepted !== false,
    status: (row.status as BookingRequest['status']) || 'new',
    internalNotes: String(row.internal_notes ?? ''),
    emailStatus: (row.email_status as BookingRequest['emailStatus']) || 'pending',
    emailError: row.email_error ? String(row.email_error) : undefined,
    resendMessageId: row.resend_message_id ? String(row.resend_message_id) : undefined,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

function mapPrivateRequestRow(row: Record<string, unknown>): PrivateTripRequest {
  return {
    id: String(row.id),
    requestReference: String(row.request_reference ?? ''),
    idempotencyKey: row.idempotency_key ? String(row.idempotency_key) : undefined,
    fullName: String(row.full_name ?? ''),
    phone: String(row.phone ?? ''),
    email: String(row.email ?? ''),
    groupSize: Number(row.group_size ?? 1),
    desiredDestination: String(row.desired_destination ?? ''),
    preferredDates: String(row.preferred_dates ?? ''),
    budget: String(row.budget ?? ''),
    tripType: String(row.trip_type ?? ''),
    requirements: String(row.requirements ?? ''),
    language: row.language === 'ar' ? 'ar' : 'fr',
    status: (row.status as PrivateTripRequest['status']) || 'new',
    internalNotes: String(row.internal_notes ?? ''),
    emailStatus: (row.email_status as PrivateTripRequest['emailStatus']) || 'pending',
    emailError: row.email_error ? String(row.email_error) : undefined,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

function mapMediaAssetRow(row: Record<string, unknown>): MediaAsset {
  return {
    id: String(row.id),
    fileName: String(row.file_name ?? ''),
    storagePath: String(row.storage_path ?? ''),
    publicUrl: String(row.public_url ?? ''),
    thumbnailUrl: String(row.thumbnail_url ?? row.public_url ?? ''),
    folder: (row.folder as MediaAsset['folder']) || 'trips',
    altFr: String(row.alt_fr ?? ''),
    altAr: String(row.alt_ar ?? ''),
    mimeType: String(row.mime_type ?? 'image/webp'),
    sizeBytes: Number(row.size_bytes ?? 0),
    width: Number(row.width ?? 0),
    height: Number(row.height ?? 0),
    sha256Hash: String(row.sha256_hash ?? ''),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

function mapDepartureCityRow(row: Record<string, unknown>): DepartureCityRecord {
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    nameAr: String(row.name_ar ?? ''),
    normalizedName: String(row.normalized_name ?? ''),
    isActive: row.is_active !== false,
    sortOrder: Number(row.sort_order ?? 0),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

function mapMeetingPointRow(row: Record<string, unknown>): MeetingPointRecord {
  return {
    id: String(row.id),
    cityId: String(row.city_id ?? ''),
    cityName: String(row.city_name ?? ''),
    name: String(row.name ?? ''),
    nameAr: String(row.name_ar ?? ''),
    defaultTime: String(row.default_time ?? ''),
    normalizedKey: String(row.normalized_key ?? ''),
    isActive: row.is_active !== false,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

function assembleTrips(params: {
  tripRows: Record<string, unknown>[];
  pricingRows: Record<string, unknown>[];
  itineraryRows: Record<string, unknown>[];
  inclusionRows: Record<string, unknown>[];
  exclusionRows: Record<string, unknown>[];
  imageRows: Record<string, unknown>[];
  categories: TripCategory[];
  destinations: Destination[];
  extensions: Record<string, TripExtensionMeta> | undefined;
}): Trip[] {
  const catSlugById = new Map(params.categories.map((c) => [c.id, c.slug]));
  const destSlugById = new Map(params.destinations.map((d) => [d.id, d.slug]));

  const pricingByTrip = new Map<string, TripPricingOption[]>();
  for (const r of params.pricingRows) {
    const tid = String(r.trip_id);
    const list = pricingByTrip.get(tid) || [];
    list.push({
      id: String(r.id),
      labelFr: String(r.label_fr ?? ''),
      labelAr: String(r.label_ar ?? ''),
      descriptionFr: String(r.description_fr ?? ''),
      descriptionAr: String(r.description_ar ?? ''),
      price: Number(r.price ?? 0),
      previousPrice:
        r.previous_price != null && Number.isFinite(Number(r.previous_price))
          ? Number(r.previous_price)
          : null,
      isDefault: Boolean(r.is_default),
      benefitsFr: Array.isArray(r.benefits_fr) ? (r.benefits_fr as string[]) : [],
      benefitsAr: Array.isArray(r.benefits_ar) ? (r.benefits_ar as string[]) : [],
    });
    pricingByTrip.set(tid, list);
  }

  const itineraryByTrip = new Map<string, TripItineraryDay[]>();
  for (const r of params.itineraryRows) {
    const tid = String(r.trip_id);
    const list = itineraryByTrip.get(tid) || [];
    list.push({
      dayNumber: Number(r.day_number ?? list.length + 1),
      titleFr: String(r.title_fr ?? ''),
      titleAr: String(r.title_ar ?? ''),
      descriptionFr: String(r.description_fr ?? ''),
      descriptionAr: String(r.description_ar ?? ''),
    });
    itineraryByTrip.set(tid, list);
  }

  const inclusionsByTrip = new Map<string, { fr: string[]; ar: string[] }>();
  for (const r of params.inclusionRows) {
    const tid = String(r.trip_id);
    const entry = inclusionsByTrip.get(tid) || { fr: [], ar: [] };
    entry.fr.push(String(r.text_fr ?? ''));
    entry.ar.push(String(r.text_ar ?? ''));
    inclusionsByTrip.set(tid, entry);
  }

  const exclusionsByTrip = new Map<string, { fr: string[]; ar: string[] }>();
  for (const r of params.exclusionRows) {
    const tid = String(r.trip_id);
    const entry = exclusionsByTrip.get(tid) || { fr: [], ar: [] };
    entry.fr.push(String(r.text_fr ?? ''));
    entry.ar.push(String(r.text_ar ?? ''));
    exclusionsByTrip.set(tid, entry);
  }

  const imagesByTrip = new Map<string, TripGalleryImage[]>();
  for (const r of params.imageRows) {
    const tid = String(r.trip_id);
    const list = imagesByTrip.get(tid) || [];
    list.push({
      id: String(r.id),
      url: String(r.url ?? ''),
      thumbnailUrl: r.thumbnail_url ? String(r.thumbnail_url) : undefined,
      altFr: String(r.alt_fr ?? ''),
      altAr: String(r.alt_ar ?? ''),
    });
    imagesByTrip.set(tid, list);
  }

  return params.tripRows.map((row) => {
    const id = String(row.id);
    const ext = params.extensions?.[id] || {};
    const catId = row.category_id ? String(row.category_id) : '';
    const destId = row.destination_id ? String(row.destination_id) : '';
    const inc = inclusionsByTrip.get(id) || { fr: [], ar: [] };
    const exc = exclusionsByTrip.get(id) || { fr: [], ar: [] };
    const itinerary = (itineraryByTrip.get(id) || []).sort((a, b) => a.dayNumber - b.dayNumber);

    return {
      id,
      slug: String(row.slug ?? ''),
      categorySlug:
        (typeof row.category_slug === 'string' && row.category_slug) ||
        ext.categorySlug ||
        catSlugById.get(catId) ||
        '',
      destinationSlug:
        (typeof row.destination_slug === 'string' && row.destination_slug) ||
        ext.destinationSlug ||
        destSlugById.get(destId) ||
        '',
      destinationsList: Array.isArray(row.destinations_list)
        ? (row.destinations_list as TripDestinationStop[])
        : ext.destinationsList,
      regionKey: String(row.region_key ?? 'atlas'),
      status: row.status === 'published' ? 'published' : 'draft',
      hasBeenPublished:
        typeof row.has_been_published === 'boolean'
          ? row.has_been_published
          : ext.hasBeenPublished ?? row.status === 'published',
      isFeatured: Boolean(row.is_featured),
      isPopular: Boolean(row.is_popular),
      isAvailable: row.is_available !== false,
      nextDepartureDate: row.next_departure_date ? String(row.next_departure_date) : '',
      departureSchedule:
        (row.departure_schedule as TripDepartureSchedule | undefined) || ext.departureSchedule,
      imageDisplayMode: row.image_display_mode === 'contain' ? 'contain' : 'cover',
      titleFr: String(row.title_fr ?? ''),
      titleAr: String(row.title_ar ?? ''),
      locationLabelFr: String(row.location_label_fr ?? ''),
      locationLabelAr: String(row.location_label_ar ?? ''),
      shortDescriptionFr: String(row.short_description_fr ?? ''),
      shortDescriptionAr: String(row.short_description_ar ?? ''),
      fullDescriptionFr: String(row.full_description_fr ?? ''),
      fullDescriptionAr: String(row.full_description_ar ?? ''),
      durationDays:
        typeof row.duration_days === 'number' ? row.duration_days : (ext.durationDays ?? undefined),
      durationNights:
        typeof row.duration_nights === 'number'
          ? row.duration_nights
          : (ext.durationNights ?? undefined),
      durationAutoGenerate:
        typeof row.duration_auto_generate === 'boolean'
          ? row.duration_auto_generate
          : (ext.durationAutoGenerate ?? true),
      durationFr: String(row.duration_fr ?? ''),
      durationAr: String(row.duration_ar ?? ''),
      departureFrequencyFr: String(row.departure_frequency_fr ?? ''),
      departureFrequencyAr: String(row.departure_frequency_ar ?? ''),
      upcomingDates: Array.isArray(row.upcoming_dates)
        ? (row.upcoming_dates as string[])
        : ext.upcomingDates || [],
      departureCities: Array.isArray(row.departure_cities)
        ? (row.departure_cities as string[])
        : ['Casablanca', 'Rabat'],
      meetingPointAssignments: Array.isArray(row.meeting_point_assignments)
        ? (row.meeting_point_assignments as TripMeetingPointAssignment[])
        : [],
      meetingPointsAutoSync:
        typeof row.meeting_points_auto_sync === 'boolean'
          ? row.meeting_points_auto_sync
          : (ext.meetingPointsAutoSync ?? true),
      meetingPointsFr: String(row.meeting_points_fr ?? ''),
      meetingPointsAr: String(row.meeting_points_ar ?? ''),
      groupSizeLabelFr: String(row.group_size_label_fr ?? '1 à 45 personnes'),
      groupSizeLabelAr: String(row.group_size_label_ar ?? 'من 1 إلى 45 شخصاً'),
      maxCapacity: Number(row.max_capacity ?? 45),
      startingPrice: Number(row.starting_price ?? 0),
      previousPrice:
        row.previous_price != null && Number.isFinite(Number(row.previous_price))
          ? Number(row.previous_price)
          : null,
      currency: String(row.currency ?? 'MAD'),
      highlightsFr: Array.isArray(row.highlights_fr) ? (row.highlights_fr as string[]) : [],
      highlightsAr: Array.isArray(row.highlights_ar) ? (row.highlights_ar as string[]) : [],
      inclusionsFr: inc.fr,
      inclusionsAr: inc.ar,
      exclusionsFr: exc.fr,
      exclusionsAr: exc.ar,
      itinerary,
      programFr: row.program_fr != null ? String(row.program_fr) : undefined,
      programAr: row.program_ar != null ? String(row.program_ar) : undefined,
      pricingOptions: pricingByTrip.get(id) || [],
      accommodationFr: String(row.accommodation_fr ?? ''),
      accommodationAr: String(row.accommodation_ar ?? ''),
      accommodation: (row.accommodation_details as Trip['accommodation']) || undefined,
      transportFr: String(row.transport_fr ?? ''),
      transportAr: String(row.transport_ar ?? ''),
      transport: (row.transport_details as Trip['transport']) || undefined,
      cancellationPolicyFr: String(row.cancellation_policy_fr ?? ''),
      cancellationPolicyAr: String(row.cancellation_policy_ar ?? ''),
      useDefaultCancellationPolicy: row.use_default_cancellation_policy !== false,
      importantInfoFr: String(row.important_info_fr ?? ''),
      importantInfoAr: String(row.important_info_ar ?? ''),
      specialOfferFr: row.special_offer_fr ? String(row.special_offer_fr) : undefined,
      specialOfferAr: row.special_offer_ar ? String(row.special_offer_ar) : undefined,
      coverImageUrl: String(row.cover_image_url ?? ''),
      thumbnailUrl: String(row.thumbnail_url ?? row.cover_image_url ?? ''),
      gallery: imagesByTrip.get(id) || [],
      whatsappSlot: row.whatsapp_number_slot === 'secondary' ? 'secondary' : 'primary',
      seoTitleFr: String(row.seo_title_fr ?? ''),
      seoTitleAr: String(row.seo_title_ar ?? ''),
      seoDescriptionFr: String(row.seo_description_fr ?? ''),
      seoDescriptionAr: String(row.seo_description_ar ?? ''),
      viewCount: Number(row.view_count ?? 0),
      sortOrder: Number(row.sort_order ?? 0),
      createdAt: String(row.created_at ?? new Date().toISOString()),
      updatedAt: String(row.updated_at ?? new Date().toISOString()),
    };
  });
}

function assembleTravelSections(
  sectionRows: Record<string, unknown>[],
  joinRows: Record<string, unknown>[],
  allowedTripIds?: Set<string>,
): HomepageTravelSection[] {
  const tripsBySection = new Map<string, Array<{ tripId: string; sortOrder: number }>>();
  for (const j of joinRows) {
    const secId = String(j.section_id);
    const tid = String(j.trip_id);
    if (allowedTripIds && !allowedTripIds.has(tid)) continue;
    const list = tripsBySection.get(secId) || [];
    list.push({ tripId: tid, sortOrder: Number(j.sort_order ?? 0) });
    tripsBySection.set(secId, list);
  }

  return sectionRows
    .map((row) => {
      const id = String(row.id);
      const linked = (tripsBySection.get(id) || [])
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((x) => x.tripId);
      return {
        id,
        slug: String(row.slug ?? ''),
        titleFr: String(row.title_fr ?? ''),
        titleAr: String(row.title_ar ?? ''),
        subtitleFr: String(row.subtitle_fr ?? ''),
        subtitleAr: String(row.subtitle_ar ?? ''),
        isActive: row.is_active !== false,
        sortOrder: Number(row.sort_order ?? 0),
        sortMode: (row.sort_mode as HomepageTravelSection['sortMode']) || 'manual',
        maxVisible: Number(row.max_visible ?? 8),
        showViewAll: row.show_view_all !== false,
        viewAllLabelFr: String(row.view_all_label_fr ?? 'Voir tous les voyages'),
        viewAllLabelAr: String(row.view_all_label_ar ?? 'عرض جميع الرحلات'),
        viewAllHref: String(row.view_all_href ?? '/sejours'),
        scrollDirection: row.scroll_direction === 'rtl' ? 'rtl' : 'ltr',
        autoplayEnabled: row.autoplay_enabled !== false,
        autoplaySpeed: Number(row.autoplay_speed ?? 4200),
        cardImageFit:
          row.card_image_fit === 'cover' || row.card_image_fit === 'contain'
            ? row.card_image_fit
            : 'auto',
        presentation:
          row.presentation === 'featured_highlight' ? 'featured_highlight' : 'standard',
        backgroundColor: String(row.background_color ?? ''),
        tripIds: linked,
        viewCount: Number(row.view_count ?? 0),
        createdAt: String(row.created_at ?? new Date().toISOString()),
        updatedAt: String(row.updated_at ?? new Date().toISOString()),
      } as HomepageTravelSection;
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

async function fetchCmsModules(supa: SupabaseClient): Promise<CmsModulesMap> {
  const { data, error } = await supa
    .from('site_cms_modules')
    .select('module_key, payload');
  assertNoQueryError('fetchCmsModules', error);

  const modules: CmsModulesMap = {};
  for (const row of data || []) {
    const key = String(row.module_key) as keyof CmsModulesMap;
    (modules as Record<string, unknown>)[key] = row.payload;
  }
  return modules;
}

export async function saveCmsModuleToSupabase(
  moduleKey: keyof CmsModulesMap,
  payload: unknown,
): Promise<void> {
  const supa = requireSupabaseClient(`saveCmsModule:${moduleKey}`);
  const { error } = await supa.from('site_cms_modules').upsert(
    {
      module_key: moduleKey,
      payload,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'module_key' },
  );
  assertNoQueryError(`saveCmsModule:${moduleKey}`, error);
}

/**
 * Loads ONLY published/public content from Supabase PostgreSQL (compatible with migrations 001–005).
 * Never exposes draft trips, unapproved reviews, or booking customer PII.
 * Handles completely empty tables gracefully without crashing.
 */
export async function loadPublicBootstrapFromSupabase(): Promise<PublicSiteBootstrap> {
  const supa = requireSupabaseClient('loadPublicBootstrap');
  const defaults = getStructuralDefaults();

  const [
    settingsRes,
    modules,
    categoriesRes,
    destinationsRes,
    tripsRes,
    travelSectionsRes,
    travelSectionTripsRes,
    teamRes,
    testimonialsRes,
    faqsRes,
    galleryRes,
    legalRes,
    confirmedBookingsRes,
  ] = await Promise.all([
    supa.from('site_settings').select('*').eq('id', 1).maybeSingle(),
    fetchCmsModules(supa),
    supa.from('trip_categories').select('*').eq('is_visible', true).order('sort_order', { ascending: true }),
    supa.from('destinations').select('*').eq('is_published', true).order('sort_order', { ascending: true }),
    supa.from('trips').select('*').eq('status', 'published').order('sort_order', { ascending: true }),
    supa.from('homepage_travel_sections').select('*').eq('is_active', true).order('sort_order', { ascending: true }),
    supa.from('homepage_travel_section_trips').select('section_id, trip_id, sort_order').order('sort_order', { ascending: true }),
    supa.from('team_members').select('*').eq('is_published', true).order('sort_order', { ascending: true }),
    supa.from('testimonials').select('*').eq('is_approved', true).eq('is_published', true).order('created_at', { ascending: false }),
    supa.from('faq_items').select('*').eq('is_published', true).order('sort_order', { ascending: true }),
    supa.from('gallery_items').select('*').eq('is_published', true).order('sort_order', { ascending: true }),
    supa.from('legal_pages').select('*'),
    // Strictly select non-PII columns solely for per-departure seat availability calculation
    supa
      .from('booking_requests')
      .select('trip_id, preferred_departure, travelers_count, status')
      .eq('status', 'confirmed'),
  ]);

  assertNoQueryError('public.site_settings', settingsRes.error);
  assertNoQueryError('public.trip_categories', categoriesRes.error);
  assertNoQueryError('public.destinations', destinationsRes.error);
  assertNoQueryError('public.trips', tripsRes.error);
  assertNoQueryError('public.homepage_travel_sections', travelSectionsRes.error);
  assertNoQueryError('public.homepage_travel_section_trips', travelSectionTripsRes.error);
  assertNoQueryError('public.team_members', teamRes.error);
  assertNoQueryError('public.testimonials', testimonialsRes.error);
  assertNoQueryError('public.faq_items', faqsRes.error);
  assertNoQueryError('public.gallery_items', galleryRes.error);
  assertNoQueryError('public.legal_pages', legalRes.error);
  assertNoQueryError('public.booking_occupancy', confirmedBookingsRes.error);

  const publishedTripRows = (tripsRes.data || []) as Record<string, unknown>[];
  const publishedTripIds = publishedTripRows.map((r) => String(r.id));

  let pricingRows: Record<string, unknown>[] = [];
  let itineraryRows: Record<string, unknown>[] = [];
  let inclusionRows: Record<string, unknown>[] = [];
  let exclusionRows: Record<string, unknown>[] = [];
  let imageRows: Record<string, unknown>[] = [];

  if (publishedTripIds.length > 0) {
    const [pRes, itRes, incRes, excRes, imgRes] = await Promise.all([
      supa.from('trip_pricing_options').select('*').in('trip_id', publishedTripIds).order('sort_order', { ascending: true }),
      supa.from('trip_itinerary_days').select('*').in('trip_id', publishedTripIds).order('day_number', { ascending: true }),
      supa.from('trip_inclusions').select('*').in('trip_id', publishedTripIds).order('sort_order', { ascending: true }),
      supa.from('trip_exclusions').select('*').in('trip_id', publishedTripIds).order('sort_order', { ascending: true }),
      supa.from('trip_images').select('*').in('trip_id', publishedTripIds).order('sort_order', { ascending: true }),
    ]);
    assertNoQueryError('public.trip_pricing_options', pRes.error);
    assertNoQueryError('public.trip_itinerary_days', itRes.error);
    assertNoQueryError('public.trip_inclusions', incRes.error);
    assertNoQueryError('public.trip_exclusions', excRes.error);
    assertNoQueryError('public.trip_images', imgRes.error);
    pricingRows = (pRes.data || []) as Record<string, unknown>[];
    itineraryRows = (itRes.data || []) as Record<string, unknown>[];
    inclusionRows = (incRes.data || []) as Record<string, unknown>[];
    exclusionRows = (excRes.data || []) as Record<string, unknown>[];
    imageRows = (imgRes.data || []) as Record<string, unknown>[];
  }

  const categories = ((categoriesRes.data || []) as Record<string, unknown>[]).map(mapCategoryRow);
  const destinations = ((destinationsRes.data || []) as Record<string, unknown>[]).map(mapDestinationRow);
  const trips = assembleTrips({
    tripRows: publishedTripRows,
    pricingRows,
    itineraryRows,
    inclusionRows,
    exclusionRows,
    imageRows,
    categories,
    destinations,
    extensions: modules.trip_extensions,
  });
  const publishedTripIdSet = new Set(trips.map((t) => t.id));
  const travelSections = assembleTravelSections(
    (travelSectionsRes.data || []) as Record<string, unknown>[],
    (travelSectionTripsRes.data || []) as Record<string, unknown>[],
    publishedTripIdSet,
  );
  const regions =
    Array.isArray(modules.regions) && modules.regions.length > 0
      ? modules.regions.filter((r) => r.isVisible !== false).sort((a, b) => a.sortOrder - b.sortOrder)
      : defaults.regions;

  const occupancySource = ((confirmedBookingsRes.data || []) as Record<string, unknown>[])
    .filter((b) => Boolean(b.trip_id))
    .map((b) => ({
      tripId: String(b.trip_id),
      preferredDeparture: String(b.preferred_departure ?? ''),
      travelersCount: Number(b.travelers_count ?? 1),
      status: 'confirmed' as const,
    }));

  const settings = {
    ...mapSiteSettingsRow(
      (settingsRes.data as Record<string, unknown> | null) || null,
      modules.settings_extra,
      defaults.settings,
    ),
    notificationEmail: '',
  };
  const homepage: HomepageConfig =
    modules.homepage_config &&
    typeof modules.homepage_config === 'object' &&
    Array.isArray(modules.homepage_config.sectionOrder) &&
    modules.homepage_config.hero
      ? { ...defaults.homepage, ...modules.homepage_config }
      : defaults.homepage;
  const headerNav: HeaderNavConfig =
    modules.header_nav &&
    typeof modules.header_nav === 'object' &&
    Array.isArray(modules.header_nav.links)
      ? { ...defaults.headerNav, ...modules.header_nav }
      : defaults.headerNav;
  const team = ((teamRes.data || []) as Record<string, unknown>[]).map(mapTeamRow);
  const testimonials = ((testimonialsRes.data || []) as Record<string, unknown>[]).map(mapTestimonialRow);
  const faqs = ((faqsRes.data || []) as Record<string, unknown>[]).map(mapFaqRow);
  const gallery = ((galleryRes.data || []) as Record<string, unknown>[]).map((r) =>
    mapGalleryRow(r, modules.gallery_metrics),
  );
  const legalPages = ((legalRes.data || []) as Record<string, unknown>[]).map(mapLegalPageRow);

  const isEmptyDatabase =
    !settingsRes.data &&
    trips.length === 0 &&
    categories.length === 0 &&
    destinations.length === 0 &&
    team.length === 0 &&
    faqs.length === 0 &&
    gallery.length === 0;

  return {
    settings,
    homepage,
    headerNav,
    travelSections,
    categories,
    regions,
    destinations,
    trips,
    team,
    testimonials,
    faqs,
    gallery,
    legalPages,
    tripDepartureOccupancy: buildTripDepartureOccupancyMap(occupancySource as BookingRequest[]),
    meta: {
      dataSource: 'supabase',
      isEmptyDatabase,
    },
  };
}

/**
 * Loads the complete administrative dataset from Supabase PostgreSQL (migrations 001–005).
 */
export async function loadFullDatabaseFromSupabase(): Promise<PersistentDatabase> {
  const supa = requireSupabaseClient('loadFullDatabase');
  const defaults = getStructuralDefaults();

  const [
    settingsRes,
    modules,
    categoriesRes,
    destinationsRes,
    tripsRes,
    pricingRes,
    itineraryRes,
    inclusionsRes,
    exclusionsRes,
    imagesRes,
    travelSectionsRes,
    travelSectionTripsRes,
    teamRes,
    testimonialsRes,
    faqsRes,
    galleryRes,
    mediaRes,
    legalRes,
    bookingsRes,
    privateReqRes,
    citiesRes,
    meetingPointsRes,
    emailTplRes,
    dailyAnalyticsRes,
    searchTermsRes,
    logsRes,
    rolesRes,
    profilesRes,
  ] = await Promise.all([
    supa.from('site_settings').select('*').eq('id', 1).maybeSingle(),
    fetchCmsModules(supa),
    supa.from('trip_categories').select('*').order('sort_order', { ascending: true }),
    supa.from('destinations').select('*').order('sort_order', { ascending: true }),
    supa.from('trips').select('*').order('sort_order', { ascending: true }),
    supa.from('trip_pricing_options').select('*').order('sort_order', { ascending: true }),
    supa.from('trip_itinerary_days').select('*').order('day_number', { ascending: true }),
    supa.from('trip_inclusions').select('*').order('sort_order', { ascending: true }),
    supa.from('trip_exclusions').select('*').order('sort_order', { ascending: true }),
    supa.from('trip_images').select('*').order('sort_order', { ascending: true }),
    supa.from('homepage_travel_sections').select('*').order('sort_order', { ascending: true }),
    supa.from('homepage_travel_section_trips').select('*').order('sort_order', { ascending: true }),
    supa.from('team_members').select('*').order('sort_order', { ascending: true }),
    supa.from('testimonials').select('*').order('created_at', { ascending: false }),
    supa.from('faq_items').select('*').order('sort_order', { ascending: true }),
    supa.from('gallery_items').select('*').order('sort_order', { ascending: true }),
    supa.from('media_assets').select('*').order('created_at', { ascending: false }),
    supa.from('legal_pages').select('*'),
    supa.from('booking_requests').select('*').order('created_at', { ascending: false }),
    supa.from('private_trip_requests').select('*').order('created_at', { ascending: false }),
    supa.from('departure_cities').select('*').order('sort_order', { ascending: true }),
    supa.from('departure_meeting_points').select('*').order('created_at', { ascending: true }),
    supa.from('email_templates').select('*'),
    supa.from('site_analytics_daily').select('*').order('metric_date', { ascending: true }).limit(90),
    supa.from('popular_search_terms').select('*').order('search_count', { ascending: false }).limit(100),
    supa.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(250),
    supa.from('admin_roles').select('user_id, role, created_at'),
    supa.from('profiles').select('id, email, full_name, created_at'),
  ]);

  assertNoQueryError('admin.site_settings', settingsRes.error);
  assertNoQueryError('admin.trip_categories', categoriesRes.error);
  assertNoQueryError('admin.destinations', destinationsRes.error);
  assertNoQueryError('admin.trips', tripsRes.error);
  assertNoQueryError('admin.trip_pricing_options', pricingRes.error);
  assertNoQueryError('admin.trip_itinerary_days', itineraryRes.error);
  assertNoQueryError('admin.trip_inclusions', inclusionsRes.error);
  assertNoQueryError('admin.trip_exclusions', exclusionsRes.error);
  assertNoQueryError('admin.trip_images', imagesRes.error);
  assertNoQueryError('admin.homepage_travel_sections', travelSectionsRes.error);
  assertNoQueryError('admin.homepage_travel_section_trips', travelSectionTripsRes.error);
  assertNoQueryError('admin.team_members', teamRes.error);
  assertNoQueryError('admin.testimonials', testimonialsRes.error);
  assertNoQueryError('admin.faq_items', faqsRes.error);
  assertNoQueryError('admin.gallery_items', galleryRes.error);
  assertNoQueryError('admin.media_assets', mediaRes.error);
  assertNoQueryError('admin.legal_pages', legalRes.error);
  assertNoQueryError('admin.booking_requests', bookingsRes.error);
  assertNoQueryError('admin.private_trip_requests', privateReqRes.error);
  assertNoQueryError('admin.departure_cities', citiesRes.error);
  assertNoQueryError('admin.departure_meeting_points', meetingPointsRes.error);
  assertNoQueryError('admin.email_templates', emailTplRes.error);
  assertNoQueryError('admin.site_analytics_daily', dailyAnalyticsRes.error);
  assertNoQueryError('admin.popular_search_terms', searchTermsRes.error);
  assertNoQueryError('admin.activity_logs', logsRes.error);
  assertNoQueryError('admin.admin_roles', rolesRes.error);
  assertNoQueryError('admin.profiles', profilesRes.error);

  const categories = ((categoriesRes.data || []) as Record<string, unknown>[]).map(mapCategoryRow);
  const destinations = ((destinationsRes.data || []) as Record<string, unknown>[]).map(mapDestinationRow);
  const trips = assembleTrips({
    tripRows: (tripsRes.data || []) as Record<string, unknown>[],
    pricingRows: (pricingRes.data || []) as Record<string, unknown>[],
    itineraryRows: (itineraryRes.data || []) as Record<string, unknown>[],
    inclusionRows: (inclusionsRes.data || []) as Record<string, unknown>[],
    exclusionRows: (exclusionsRes.data || []) as Record<string, unknown>[],
    imageRows: (imagesRes.data || []) as Record<string, unknown>[],
    categories,
    destinations,
    extensions: modules.trip_extensions,
  });

  const travelSections = assembleTravelSections(
    (travelSectionsRes.data || []) as Record<string, unknown>[],
    (travelSectionTripsRes.data || []) as Record<string, unknown>[],
  );

  // Assemble email templates from key-value rows
  const emailTemplates: EmailTemplatesConfig = { ...defaults.emailTemplates };
  for (const row of (emailTplRes.data || []) as Record<string, unknown>[]) {
    const key = String(row.key);
    const tpl = {
      subjectFr: String(row.subject_fr ?? ''),
      subjectAr: String(row.subject_ar ?? ''),
      bodyFr: String(row.body_fr ?? ''),
      bodyAr: String(row.body_ar ?? ''),
    };
    if (key === 'agencyBooking') emailTemplates.agencyBooking = tpl;
    if (key === 'customerConfirmation') emailTemplates.customerConfirmation = tpl;
    if (key === 'privateQuote') emailTemplates.privateQuote = tpl;
    if (row.updated_at) emailTemplates.updatedAt = String(row.updated_at);
  }

  // Assemble analytics
  const dailyVisits = ((dailyAnalyticsRes.data || []) as Record<string, unknown>[]).map((r) => ({
    date: String(r.metric_date),
    visits: Number(r.page_visits ?? 0),
    bookings: Number(r.booking_submissions ?? 0),
  }));
  const summedVisits = dailyVisits.reduce((acc, d) => acc + d.visits, 0);
  const searchTerms = ((searchTermsRes.data || []) as Record<string, unknown>[]).map((r) => ({
    term: String(r.term),
    count: Number(r.search_count ?? 1),
    lastSearchedAt: String(r.last_searched_at ?? new Date().toISOString()),
  }));

  // Assemble admin users from admin_roles + profiles
  const profileById = new Map(
    ((profilesRes.data || []) as Record<string, unknown>[]).map((p) => [String(p.id), p]),
  );
  const adminUsers: AdminUserRecord[] = ((rolesRes.data || []) as Record<string, unknown>[]).map(
    (r) => {
      const uid = String(r.user_id);
      const prof = profileById.get(uid);
      return {
        id: uid,
        email: String(prof?.email ?? ''),
        fullName: String(prof?.full_name ?? prof?.email ?? 'Admin Smart Orga'),
        role: (r.role as AdminUserRecord['role']) || 'editor',
        status: 'active',
        createdAt: String(r.created_at ?? new Date().toISOString()),
      };
    },
  );

  const activityLogs: ActivityLog[] = ((logsRes.data || []) as Record<string, unknown>[]).map(
    (r) => ({
      id: String(r.id),
      actorEmail: String(r.actor_email ?? ''),
      action: String(r.action ?? ''),
      entityType: String(r.entity_type ?? ''),
      entityId: r.entity_id ? String(r.entity_id) : undefined,
      details: String(r.details ?? ''),
      createdAt: String(r.created_at ?? new Date().toISOString()),
    }),
  );

  return {
    settings: mapSiteSettingsRow(
      (settingsRes.data as Record<string, unknown> | null) || null,
      modules.settings_extra,
      defaults.settings,
    ),
    homepage:
      modules.homepage_config &&
      typeof modules.homepage_config === 'object' &&
      Array.isArray(modules.homepage_config.sectionOrder) &&
      modules.homepage_config.hero
        ? { ...defaults.homepage, ...modules.homepage_config }
        : defaults.homepage,
    headerNav:
      modules.header_nav &&
      typeof modules.header_nav === 'object' &&
      Array.isArray(modules.header_nav.links)
        ? { ...defaults.headerNav, ...modules.header_nav }
        : defaults.headerNav,
    travelSections,
    emailTemplates,
    imageOptimization: modules.image_optimization || defaults.imageOptimization,
    adminUsers,
    analytics: {
      totalVisits: Math.max(summedVisits, Number(modules.analytics_meta?.totalVisits ?? 0)),
      dailyVisits,
      searchTerms,
      updatedAt: new Date().toISOString(),
    },
    categories,
    regions:
      Array.isArray(modules.regions) && modules.regions.length > 0
        ? modules.regions
        : defaults.regions,
    destinations,
    trips,
    team: ((teamRes.data || []) as Record<string, unknown>[]).map(mapTeamRow),
    testimonials: ((testimonialsRes.data || []) as Record<string, unknown>[]).map(mapTestimonialRow),
    faqs: ((faqsRes.data || []) as Record<string, unknown>[]).map(mapFaqRow),
    gallery: ((galleryRes.data || []) as Record<string, unknown>[]).map((r) =>
      mapGalleryRow(r, modules.gallery_metrics),
    ),
    media: ((mediaRes.data || []) as Record<string, unknown>[]).map(mapMediaAssetRow),
    legalPages: ((legalRes.data || []) as Record<string, unknown>[]).map(mapLegalPageRow),
    bookings: ((bookingsRes.data || []) as Record<string, unknown>[]).map(mapBookingRow),
    privateRequests: ((privateReqRes.data || []) as Record<string, unknown>[]).map(
      mapPrivateRequestRow,
    ),
    departureCitiesLibrary: ((citiesRes.data || []) as Record<string, unknown>[]).map(
      mapDepartureCityRow,
    ),
    meetingPointsLibrary: ((meetingPointsRes.data || []) as Record<string, unknown>[]).map(
      mapMeetingPointRow,
    ),
    activityLogs,
    featuredSectionSeeded: Boolean(modules.analytics_meta?.featuredSectionSeeded),
  };
}

// ============================================================================
// AUTHORITATIVE SUPABASE WRITE OPERATIONS (Migrations 001–005 compatible)
// ============================================================================

export async function saveSettingsToSupabase(settings: SiteSettings): Promise<void> {
  const supa = requireSupabaseClient('saveSettings');
  const { error } = await supa.from('site_settings').upsert(
    {
      id: 1,
      company_name: settings.companyName || 'Smart Orga',
      logo_url: settings.logoUrl || null,
      favicon_url: settings.faviconUrl || null,
      default_language: settings.defaultLanguage === 'ar' ? 'ar' : 'fr',
      currency: settings.currency || 'MAD',
      primary_whatsapp: settings.primaryWhatsapp || '+212663400968',
      secondary_whatsapp: settings.secondaryWhatsapp || null,
      default_whatsapp_message_fr: settings.defaultWhatsappMessageFr || '',
      default_whatsapp_message_ar: settings.defaultWhatsappMessageAr || '',
      contact_email: settings.contactEmail || 'contact@smartorga.ma',
      notification_email: settings.notificationEmail || 'contact@smartorga.ma',
      send_customer_confirmation: Boolean(settings.sendCustomerConfirmation),
      instagram_url: settings.instagramUrl || '',
      facebook_url: settings.facebookUrl || '',
      tiktok_url: settings.tiktokUrl || '',
      address_fr: settings.addressFr || '',
      address_ar: settings.addressAr || '',
      top_bar_departure_fr: settings.topBarDepartureFr || '',
      top_bar_departure_ar: settings.topBarDepartureAr || '',
      top_bar_destinations_fr: settings.topBarDestinationsFr || '',
      top_bar_destinations_ar: settings.topBarDestinationsAr || '',
      seo_title_fr: settings.seoTitleFr || '',
      seo_title_ar: settings.seoTitleAr || '',
      seo_description_fr: settings.seoDescriptionFr || '',
      seo_description_ar: settings.seoDescriptionAr || '',
      seo_og_image: settings.seoOgImage || null,
      footer_description_fr: settings.footerDescriptionFr || '',
      footer_description_ar: settings.footerDescriptionAr || '',
      updated_at: settings.updatedAt || new Date().toISOString(),
    },
    { onConflict: 'id' },
  );
  assertNoQueryError('saveSettings', error);
  await saveCmsModuleToSupabase('settings_extra', {
    availableLanguages: settings.availableLanguages || ['fr', 'ar'],
    departureCities: settings.departureCities || DEFAULT_DEPARTURE_CITIES,
  });
}

export async function saveHomepageToSupabase(homepage: HomepageConfig): Promise<void> {
  await saveCmsModuleToSupabase('homepage_config', homepage);
}

export async function syncCategoriesToSupabase(categories: TripCategory[]): Promise<TripCategory[]> {
  const supa = requireSupabaseClient('syncCategories');
  const normalized = categories.map((c, idx) => ({
    ...c,
    id: ensureUuid(c.id, 'category'),
    sortOrder: typeof c.sortOrder === 'number' ? c.sortOrder : idx + 1,
  }));

  const { data: existing, error: listErr } = await supa.from('trip_categories').select('id');
  assertNoQueryError('syncCategories.list', listErr);
  const nextIds = new Set(normalized.map((c) => c.id));
  const toDelete = (existing || []).map((r) => String(r.id)).filter((id) => !nextIds.has(id));
  if (toDelete.length > 0) {
    const { error: delErr } = await supa.from('trip_categories').delete().in('id', toDelete);
    assertNoQueryError('syncCategories.delete', delErr);
  }
  if (normalized.length > 0) {
    const { error: upErr } = await supa.from('trip_categories').upsert(
      normalized.map((c) => ({
        id: c.id,
        slug: c.slug,
        name_fr: c.nameFr,
        name_ar: c.nameAr,
        icon: c.icon || 'compass',
        sort_order: c.sortOrder,
        is_visible: c.isVisible !== false,
      })),
      { onConflict: 'id' },
    );
    assertNoQueryError('syncCategories.upsert', upErr);
  }
  return normalized;
}

export async function syncDestinationsToSupabase(destinations: Destination[]): Promise<Destination[]> {
  const supa = requireSupabaseClient('syncDestinations');
  const normalized = destinations.map((d, idx) => ({
    ...d,
    id: ensureUuid(d.id, 'destination'),
    sortOrder: typeof d.sortOrder === 'number' ? d.sortOrder : idx + 1,
  }));

  const { data: existing, error: listErr } = await supa.from('destinations').select('id');
  assertNoQueryError('syncDestinations.list', listErr);
  const nextIds = new Set(normalized.map((d) => d.id));
  const toDelete = (existing || []).map((r) => String(r.id)).filter((id) => !nextIds.has(id));
  if (toDelete.length > 0) {
    const { error: delErr } = await supa.from('destinations').delete().in('id', toDelete);
    assertNoQueryError('syncDestinations.delete', delErr);
  }
  if (normalized.length > 0) {
    const { error: upErr } = await supa.from('destinations').upsert(
      normalized.map((d) => ({
        id: d.id,
        slug: d.slug,
        region_key: d.regionKey || 'atlas',
        name_fr: d.nameFr,
        name_ar: d.nameAr,
        description_fr: d.descriptionFr || '',
        description_ar: d.descriptionAr || '',
        cover_image_url: d.coverImageUrl || '',
        is_published: d.isPublished !== false,
        sort_order: d.sortOrder,
      })),
      { onConflict: 'id' },
    );
    assertNoQueryError('syncDestinations.upsert', upErr);
  }
  return normalized;
}

export async function upsertTripToSupabase(
  trip: Trip,
  categories: TripCategory[],
  destinations: Destination[],
): Promise<Trip> {
  const supa = requireSupabaseClient('upsertTrip');
  const tripId = ensureUuid(trip.id, 'trip');
  const matchedCat = categories.find((c) => c.slug === trip.categorySlug);
  const matchedDest = destinations.find((d) => d.slug === trip.destinationSlug);

  const nextDeparture =
    trip.nextDepartureDate && /^\d{4}-\d{2}-\d{2}$/.test(trip.nextDepartureDate)
      ? trip.nextDepartureDate
      : null;

  const { error: tripErr } = await supa.from('trips').upsert(
    {
      id: tripId,
      slug: trip.slug,
      category_id: matchedCat && isValidUuid(matchedCat.id) ? matchedCat.id : null,
      destination_id: matchedDest && isValidUuid(matchedDest.id) ? matchedDest.id : null,
      region_key: trip.regionKey || 'atlas',
      status: trip.status === 'published' ? 'published' : 'draft',
      is_featured: Boolean(trip.isFeatured),
      is_popular: Boolean(trip.isPopular),
      is_available: trip.isAvailable !== false,
      next_departure_date: nextDeparture,
      image_display_mode: trip.imageDisplayMode === 'contain' ? 'contain' : 'cover',
      title_fr: trip.titleFr || '',
      title_ar: trip.titleAr || '',
      location_label_fr: trip.locationLabelFr || '',
      location_label_ar: trip.locationLabelAr || '',
      short_description_fr: trip.shortDescriptionFr || '',
      short_description_ar: trip.shortDescriptionAr || '',
      full_description_fr: trip.fullDescriptionFr || '',
      full_description_ar: trip.fullDescriptionAr || '',
      duration_fr: trip.durationFr || '',
      duration_ar: trip.durationAr || '',
      departure_frequency_fr: trip.departureFrequencyFr || '',
      departure_frequency_ar: trip.departureFrequencyAr || '',
      departure_cities: trip.departureCities || ['Casablanca', 'Rabat'],
      meeting_points_fr: trip.meetingPointsFr || '',
      meeting_points_ar: trip.meetingPointsAr || '',
      meeting_point_assignments: trip.meetingPointAssignments || [],
      group_size_label_fr: trip.groupSizeLabelFr || '1 à 45 personnes',
      group_size_label_ar: trip.groupSizeLabelAr || 'من 1 إلى 45 شخصاً',
      max_capacity: Math.max(1, Number(trip.maxCapacity) || 45),
      starting_price: Math.max(0, Math.round(Number(trip.startingPrice) || 0)),
      previous_price:
        typeof trip.previousPrice === 'number' && trip.previousPrice >= 0
          ? Math.round(trip.previousPrice)
          : null,
      currency: trip.currency || 'MAD',
      highlights_fr: trip.highlightsFr || [],
      highlights_ar: trip.highlightsAr || [],
      program_fr: trip.programFr ?? null,
      program_ar: trip.programAr ?? null,
      accommodation_fr: trip.accommodationFr || '',
      accommodation_ar: trip.accommodationAr || '',
      accommodation_details: trip.accommodation ?? null,
      transport_fr: trip.transportFr || '',
      transport_ar: trip.transportAr || '',
      transport_details: trip.transport ?? null,
      cancellation_policy_fr: trip.cancellationPolicyFr || '',
      cancellation_policy_ar: trip.cancellationPolicyAr || '',
      use_default_cancellation_policy: trip.useDefaultCancellationPolicy !== false,
      important_info_fr: trip.importantInfoFr || '',
      important_info_ar: trip.importantInfoAr || '',
      special_offer_fr: trip.specialOfferFr || null,
      special_offer_ar: trip.specialOfferAr || null,
      cover_image_url: trip.coverImageUrl || '',
      thumbnail_url: trip.thumbnailUrl || trip.coverImageUrl || '',
      whatsapp_number_slot: trip.whatsappSlot === 'secondary' ? 'secondary' : 'primary',
      seo_title_fr: trip.seoTitleFr || '',
      seo_title_ar: trip.seoTitleAr || '',
      seo_description_fr: trip.seoDescriptionFr || '',
      seo_description_ar: trip.seoDescriptionAr || '',
      view_count: Number(trip.viewCount) || 0,
      sort_order: Number(trip.sortOrder) || 0,
      created_at: trip.createdAt || new Date().toISOString(),
      updated_at: trip.updatedAt || new Date().toISOString(),
    },
    { onConflict: 'id' },
  );
  assertNoQueryError('upsertTrip.main', tripErr);

  // Replace normalized child tables atomically per relation
  const [delP, delIt, delInc, delExc, delImg] = await Promise.all([
    supa.from('trip_pricing_options').delete().eq('trip_id', tripId),
    supa.from('trip_itinerary_days').delete().eq('trip_id', tripId),
    supa.from('trip_inclusions').delete().eq('trip_id', tripId),
    supa.from('trip_exclusions').delete().eq('trip_id', tripId),
    supa.from('trip_images').delete().eq('trip_id', tripId),
  ]);
  assertNoQueryError('upsertTrip.clearPricing', delP.error);
  assertNoQueryError('upsertTrip.clearItinerary', delIt.error);
  assertNoQueryError('upsertTrip.clearInclusions', delInc.error);
  assertNoQueryError('upsertTrip.clearExclusions', delExc.error);
  assertNoQueryError('upsertTrip.clearImages', delImg.error);

  const normalizedPricing = (trip.pricingOptions || []).map((opt, idx) => ({
    ...opt,
    id: ensureUuid(opt.id, `pricing:${tripId}:${idx}`),
  }));
  const normalizedGallery = (trip.gallery || []).map((img, idx) => ({
    ...img,
    id: ensureUuid(img.id, `trip_img:${tripId}:${idx}`),
  }));

  const maxInc = Math.max(trip.inclusionsFr?.length || 0, trip.inclusionsAr?.length || 0);
  const inclusionRows = Array.from({ length: maxInc }, (_, idx) => ({
    trip_id: tripId,
    text_fr: trip.inclusionsFr?.[idx] || '',
    text_ar: trip.inclusionsAr?.[idx] || '',
    sort_order: idx + 1,
  }));

  const maxExc = Math.max(trip.exclusionsFr?.length || 0, trip.exclusionsAr?.length || 0);
  const exclusionRows = Array.from({ length: maxExc }, (_, idx) => ({
    trip_id: tripId,
    text_fr: trip.exclusionsFr?.[idx] || '',
    text_ar: trip.exclusionsAr?.[idx] || '',
    sort_order: idx + 1,
  }));

  const childInserts: Array<PromiseLike<unknown>> = [];
  if (normalizedPricing.length > 0) {
    childInserts.push(
      supa
        .from('trip_pricing_options')
        .insert(
          normalizedPricing.map((opt, idx) => ({
            id: opt.id,
            trip_id: tripId,
            label_fr: opt.labelFr || '',
            label_ar: opt.labelAr || '',
            description_fr: opt.descriptionFr || '',
            description_ar: opt.descriptionAr || '',
            price: Math.max(0, Math.round(Number(opt.price) || 0)),
            previous_price:
              typeof opt.previousPrice === 'number' && opt.previousPrice >= 0
                ? Math.round(opt.previousPrice)
                : null,
            is_default: Boolean(opt.isDefault),
            benefits_fr: opt.benefitsFr || [],
            benefits_ar: opt.benefitsAr || [],
            sort_order: idx + 1,
          })),
        )
        .then((r) => assertNoQueryError('upsertTrip.insertPricing', r.error)),
    );
  }
  if ((trip.itinerary || []).length > 0) {
    childInserts.push(
      supa
        .from('trip_itinerary_days')
        .insert(
          trip.itinerary.map((day, idx) => ({
            trip_id: tripId,
            day_number: Math.max(1, Number(day.dayNumber) || idx + 1),
            title_fr: day.titleFr || '',
            title_ar: day.titleAr || '',
            description_fr: day.descriptionFr || '',
            description_ar: day.descriptionAr || '',
          })),
        )
        .then((r) => assertNoQueryError('upsertTrip.insertItinerary', r.error)),
    );
  }
  if (inclusionRows.length > 0) {
    childInserts.push(
      supa
        .from('trip_inclusions')
        .insert(inclusionRows)
        .then((r) => assertNoQueryError('upsertTrip.insertInclusions', r.error)),
    );
  }
  if (exclusionRows.length > 0) {
    childInserts.push(
      supa
        .from('trip_exclusions')
        .insert(exclusionRows)
        .then((r) => assertNoQueryError('upsertTrip.insertExclusions', r.error)),
    );
  }
  if (normalizedGallery.length > 0) {
    childInserts.push(
      supa
        .from('trip_images')
        .insert(
          normalizedGallery.map((img, idx) => ({
            id: img.id,
            trip_id: tripId,
            url: img.url,
            thumbnail_url: img.thumbnailUrl || img.url,
            alt_fr: img.altFr || '',
            alt_ar: img.altAr || '',
            sort_order: idx + 1,
          })),
        )
        .then((r) => assertNoQueryError('upsertTrip.insertImages', r.error)),
    );
  }
  await Promise.all(childInserts);

  // Persist extension metadata (fields beyond migrations 001–005) cleanly in site_cms_modules
  const modules = await fetchCmsModules(supa);
  const nextExt: Record<string, TripExtensionMeta> = {
    ...(modules.trip_extensions || {}),
    [tripId]: {
      categorySlug: trip.categorySlug,
      destinationSlug: trip.destinationSlug,
      destinationsList: trip.destinationsList,
      upcomingDates: trip.upcomingDates,
      departureSchedule: trip.departureSchedule,
      durationDays: trip.durationDays,
      durationNights: trip.durationNights,
      durationAutoGenerate: trip.durationAutoGenerate,
      hasBeenPublished: trip.hasBeenPublished,
      meetingPointsAutoSync: trip.meetingPointsAutoSync,
    },
  };
  await saveCmsModuleToSupabase('trip_extensions', nextExt);

  return {
    ...trip,
    id: tripId,
    pricingOptions: normalizedPricing,
    gallery: normalizedGallery,
  };
}

export async function deleteTripFromSupabase(tripId: string): Promise<void> {
  const supa = requireSupabaseClient('deleteTrip');
  const { error } = await supa.from('trips').delete().eq('id', tripId);
  assertNoQueryError('deleteTrip', error);

  const modules = await fetchCmsModules(supa);
  if (modules.trip_extensions && tripId in modules.trip_extensions) {
    const nextExt = { ...modules.trip_extensions };
    delete nextExt[tripId];
    await saveCmsModuleToSupabase('trip_extensions', nextExt);
  }
}

export async function incrementTripViewCountInSupabase(
  tripId: string,
  nextCount: number,
): Promise<void> {
  const supa = requireSupabaseClient('incrementTripView');
  const { error } = await supa
    .from('trips')
    .update({ view_count: nextCount })
    .eq('id', tripId);
  assertNoQueryError('incrementTripView', error);
}

export async function upsertTravelSectionToSupabase(
  section: HomepageTravelSection,
): Promise<HomepageTravelSection> {
  const supa = requireSupabaseClient('upsertTravelSection');
  const secId = ensureUuid(section.id, 'travel_section');
  const { error: secErr } = await supa.from('homepage_travel_sections').upsert(
    {
      id: secId,
      slug: section.slug,
      title_fr: section.titleFr,
      title_ar: section.titleAr,
      subtitle_fr: section.subtitleFr || '',
      subtitle_ar: section.subtitleAr || '',
      is_active: section.isActive !== false,
      sort_order: Number(section.sortOrder) || 0,
      sort_mode: section.sortMode || 'manual',
      max_visible: Math.max(1, Math.min(24, Number(section.maxVisible) || 8)),
      show_view_all: section.showViewAll !== false,
      view_all_label_fr: section.viewAllLabelFr || 'Voir tous les voyages',
      view_all_label_ar: section.viewAllLabelAr || 'عرض جميع الرحلات',
      view_all_href: section.viewAllHref || '/sejours',
      scroll_direction: section.scrollDirection === 'rtl' ? 'rtl' : 'ltr',
      autoplay_enabled: section.autoplayEnabled !== false,
      autoplay_speed: Math.max(1500, Math.min(15000, Number(section.autoplaySpeed) || 4200)),
      card_image_fit: section.cardImageFit || 'auto',
      presentation: section.presentation === 'featured_highlight' ? 'featured_highlight' : 'standard',
      background_color: section.backgroundColor || '',
      view_count: Number(section.viewCount) || 0,
      created_at: section.createdAt || new Date().toISOString(),
      updated_at: section.updatedAt || new Date().toISOString(),
    },
    { onConflict: 'id' },
  );
  assertNoQueryError('upsertTravelSection.main', secErr);

  const { error: clearErr } = await supa
    .from('homepage_travel_section_trips')
    .delete()
    .eq('section_id', secId);
  assertNoQueryError('upsertTravelSection.clearLinks', clearErr);

  const validTripIds = (section.tripIds || []).filter((tid) => isValidUuid(tid));
  if (validTripIds.length > 0) {
    const { error: linkErr } = await supa.from('homepage_travel_section_trips').insert(
      validTripIds.map((tid, idx) => ({
        section_id: secId,
        trip_id: tid,
        sort_order: idx + 1,
      })),
    );
    assertNoQueryError('upsertTravelSection.insertLinks', linkErr);
  }

  return { ...section, id: secId, tripIds: validTripIds };
}

export async function reorderTravelSectionsInSupabase(
  sections: HomepageTravelSection[],
): Promise<void> {
  const supa = requireSupabaseClient('reorderTravelSections');
  await Promise.all(
    sections.map(async (sec) => {
      const { error } = await supa
        .from('homepage_travel_sections')
        .update({ sort_order: sec.sortOrder, updated_at: sec.updatedAt })
        .eq('id', sec.id);
      assertNoQueryError('reorderTravelSections', error);
    }),
  );
}

export async function deleteTravelSectionFromSupabase(sectionId: string): Promise<void> {
  const supa = requireSupabaseClient('deleteTravelSection');
  const { error } = await supa.from('homepage_travel_sections').delete().eq('id', sectionId);
  assertNoQueryError('deleteTravelSection', error);
}

export async function insertBookingToSupabase(booking: BookingRequest): Promise<void> {
  const supa = requireSupabaseClient('insertBooking');
  const { error } = await supa.from('booking_requests').insert({
    id: ensureUuid(booking.id, 'booking'),
    booking_reference: booking.bookingReference,
    idempotency_key: booking.idempotencyKey || null,
    trip_id: isValidUuid(booking.tripId) ? booking.tripId : null,
    trip_slug: booking.tripSlug,
    trip_title: booking.tripTitle,
    full_name: booking.fullName,
    phone: booking.phone,
    email: booking.email,
    preferred_departure: booking.preferredDeparture,
    departure_city: booking.departureCity,
    meeting_point_id: booking.meetingPointId || null,
    meeting_point_name: booking.meetingPointName || null,
    travelers_count: booking.travelersCount,
    pricing_option_label: booking.pricingOptionLabel || null,
    pricing_option_price: booking.pricingOptionPrice ?? null,
    notes: booking.notes || '',
    language: booking.language,
    privacy_accepted: true,
    status: booking.status,
    internal_notes: booking.internalNotes || '',
    email_status: booking.emailStatus,
    email_error: booking.emailError || null,
    resend_message_id: booking.resendMessageId || null,
    created_at: booking.createdAt,
    updated_at: booking.updatedAt,
  });
  assertNoQueryError('insertBooking', error);
}

export async function updateBookingInSupabase(booking: BookingRequest): Promise<void> {
  const supa = requireSupabaseClient('updateBooking');
  const { error } = await supa
    .from('booking_requests')
    .update({
      status: booking.status,
      internal_notes: booking.internalNotes || '',
      email_status: booking.emailStatus,
      email_error: booking.emailError || null,
      resend_message_id: booking.resendMessageId || null,
      updated_at: booking.updatedAt,
    })
    .eq('id', booking.id);
  assertNoQueryError('updateBooking', error);
}

export async function deleteBookingFromSupabase(bookingId: string): Promise<void> {
  const supa = requireSupabaseClient('deleteBooking');
  const { error } = await supa.from('booking_requests').delete().eq('id', bookingId);
  assertNoQueryError('deleteBooking', error);
}

export async function insertPrivateRequestToSupabase(reqItem: PrivateTripRequest): Promise<void> {
  const supa = requireSupabaseClient('insertPrivateRequest');
  const { error } = await supa.from('private_trip_requests').insert({
    id: ensureUuid(reqItem.id, 'private_request'),
    request_reference: reqItem.requestReference,
    idempotency_key: reqItem.idempotencyKey || null,
    full_name: reqItem.fullName,
    phone: reqItem.phone,
    email: reqItem.email,
    group_size: reqItem.groupSize,
    desired_destination: reqItem.desiredDestination,
    preferred_dates: reqItem.preferredDates,
    budget: reqItem.budget || '',
    trip_type: reqItem.tripType,
    requirements: reqItem.requirements || '',
    language: reqItem.language,
    status: reqItem.status,
    internal_notes: reqItem.internalNotes || '',
    email_status: reqItem.emailStatus,
    email_error: reqItem.emailError || null,
    created_at: reqItem.createdAt,
    updated_at: reqItem.updatedAt,
  });
  assertNoQueryError('insertPrivateRequest', error);
}

export async function updatePrivateRequestInSupabase(reqItem: PrivateTripRequest): Promise<void> {
  const supa = requireSupabaseClient('updatePrivateRequest');
  const { error } = await supa
    .from('private_trip_requests')
    .update({
      status: reqItem.status,
      internal_notes: reqItem.internalNotes || '',
      email_status: reqItem.emailStatus,
      email_error: reqItem.emailError || null,
      updated_at: reqItem.updatedAt,
    })
    .eq('id', reqItem.id);
  assertNoQueryError('updatePrivateRequest', error);
}

export async function insertTestimonialToSupabase(review: Testimonial): Promise<void> {
  const supa = requireSupabaseClient('insertTestimonial');
  const { error } = await supa.from('testimonials').insert({
    id: ensureUuid(review.id, 'testimonial'),
    customer_name: review.customerName,
    city: review.city || '',
    rating: review.rating,
    review_text: review.reviewText,
    trip_slug: review.tripSlug || null,
    trip_reference: review.tripReference,
    review_date: review.reviewDate,
    avatar_url: review.avatarUrl || null,
    is_verified: Boolean(review.isVerified),
    is_approved: Boolean(review.isApproved),
    is_published: Boolean(review.isPublished),
    created_at: review.createdAt,
  });
  assertNoQueryError('insertTestimonial', error);
}

export async function syncTestimonialsToSupabase(items: Testimonial[]): Promise<Testimonial[]> {
  const supa = requireSupabaseClient('syncTestimonials');
  const normalized = items.map((t) => ({
    ...t,
    id: ensureUuid(t.id, 'testimonial'),
  }));
  const { data: existing, error: listErr } = await supa.from('testimonials').select('id');
  assertNoQueryError('syncTestimonials.list', listErr);
  const nextIds = new Set(normalized.map((t) => t.id));
  const toDelete = (existing || []).map((r) => String(r.id)).filter((id) => !nextIds.has(id));
  if (toDelete.length > 0) {
    const { error: delErr } = await supa.from('testimonials').delete().in('id', toDelete);
    assertNoQueryError('syncTestimonials.delete', delErr);
  }
  if (normalized.length > 0) {
    const { error: upErr } = await supa.from('testimonials').upsert(
      normalized.map((t) => ({
        id: t.id,
        customer_name: t.customerName,
        city: t.city || '',
        rating: t.rating,
        review_text: t.reviewText,
        trip_slug: t.tripSlug || null,
        trip_reference: t.tripReference,
        review_date: t.reviewDate,
        avatar_url: t.avatarUrl || null,
        is_verified: Boolean(t.isVerified),
        is_approved: Boolean(t.isApproved),
        is_published: Boolean(t.isPublished),
        created_at: t.createdAt || new Date().toISOString(),
      })),
      { onConflict: 'id' },
    );
    assertNoQueryError('syncTestimonials.upsert', upErr);
  }
  return normalized;
}

export async function syncTeamToSupabase(members: TeamMember[]): Promise<TeamMember[]> {
  const supa = requireSupabaseClient('syncTeam');
  const normalized = members.map((m, idx) => ({
    ...m,
    id: ensureUuid(m.id, 'team'),
    sortOrder: idx + 1,
  }));
  const { data: existing, error: listErr } = await supa.from('team_members').select('id');
  assertNoQueryError('syncTeam.list', listErr);
  const nextIds = new Set(normalized.map((m) => m.id));
  const toDelete = (existing || []).map((r) => String(r.id)).filter((id) => !nextIds.has(id));
  if (toDelete.length > 0) {
    const { error: delErr } = await supa.from('team_members').delete().in('id', toDelete);
    assertNoQueryError('syncTeam.delete', delErr);
  }
  if (normalized.length > 0) {
    const { error: upErr } = await supa.from('team_members').upsert(
      normalized.map((m) => ({
        id: m.id,
        full_name: m.fullName,
        role_fr: m.roleFr,
        role_ar: m.roleAr,
        bio_fr: m.bioFr,
        bio_ar: m.bioAr,
        photo_url: m.photoUrl || null,
        instagram_url: m.instagramUrl || null,
        is_published: m.isPublished !== false,
        sort_order: m.sortOrder,
      })),
      { onConflict: 'id' },
    );
    assertNoQueryError('syncTeam.upsert', upErr);
  }
  return normalized;
}

export async function syncFaqsToSupabase(faqs: FaqItem[]): Promise<FaqItem[]> {
  const supa = requireSupabaseClient('syncFaqs');
  const normalized = faqs.map((f, idx) => ({
    ...f,
    id: ensureUuid(f.id, 'faq'),
    sortOrder: typeof f.sortOrder === 'number' ? f.sortOrder : idx + 1,
  }));
  const { data: existing, error: listErr } = await supa.from('faq_items').select('id');
  assertNoQueryError('syncFaqs.list', listErr);
  const nextIds = new Set(normalized.map((f) => f.id));
  const toDelete = (existing || []).map((r) => String(r.id)).filter((id) => !nextIds.has(id));
  if (toDelete.length > 0) {
    const { error: delErr } = await supa.from('faq_items').delete().in('id', toDelete);
    assertNoQueryError('syncFaqs.delete', delErr);
  }
  if (normalized.length > 0) {
    const { error: upErr } = await supa.from('faq_items').upsert(
      normalized.map((f) => ({
        id: f.id,
        question_fr: f.questionFr,
        question_ar: f.questionAr,
        answer_fr: f.answerFr,
        answer_ar: f.answerAr,
        is_published: f.isPublished !== false,
        sort_order: f.sortOrder,
      })),
      { onConflict: 'id' },
    );
    assertNoQueryError('syncFaqs.upsert', upErr);
  }
  return normalized;
}

export async function syncGalleryToSupabase(items: GalleryItem[]): Promise<GalleryItem[]> {
  const supa = requireSupabaseClient('syncGallery');
  const normalized = items.map((g, idx) => ({
    ...g,
    id: ensureUuid(g.id, 'gallery'),
    sortOrder: idx + 1,
  }));
  const { data: existing, error: listErr } = await supa.from('gallery_items').select('id');
  assertNoQueryError('syncGallery.list', listErr);
  const nextIds = new Set(normalized.map((g) => g.id));
  const toDelete = (existing || []).map((r) => String(r.id)).filter((id) => !nextIds.has(id));
  if (toDelete.length > 0) {
    const { error: delErr } = await supa.from('gallery_items').delete().in('id', toDelete);
    assertNoQueryError('syncGallery.delete', delErr);
  }
  if (normalized.length > 0) {
    const { error: upErr } = await supa.from('gallery_items').upsert(
      normalized.map((g) => ({
        id: g.id,
        image_url: g.imageUrl,
        thumbnail_url: g.thumbnailUrl || g.imageUrl,
        caption_fr: g.captionFr || '',
        caption_ar: g.captionAr || '',
        instagram_link: g.instagramLink || '',
        is_published: g.isPublished !== false,
        sort_order: g.sortOrder,
      })),
      { onConflict: 'id' },
    );
    assertNoQueryError('syncGallery.upsert', upErr);
  }
  const metricsMap: Record<string, GalleryMetricMeta> = {};
  for (const g of normalized) {
    metricsMap[g.id] = {
      likesCount: g.likesCount ?? null,
      commentsCount: g.commentsCount ?? null,
    };
  }
  await saveCmsModuleToSupabase('gallery_metrics', metricsMap);
  return normalized;
}

export async function syncLegalPagesToSupabase(pages: LegalPage[]): Promise<void> {
  const supa = requireSupabaseClient('syncLegalPages');
  if (pages.length === 0) return;
  const { error } = await supa.from('legal_pages').upsert(
    pages.map((p) => ({
      slug: p.slug,
      title_fr: p.titleFr,
      title_ar: p.titleAr,
      content_fr: p.contentFr,
      content_ar: p.contentAr,
      updated_at: p.updatedAt || new Date().toISOString(),
    })),
    { onConflict: 'slug' },
  );
  assertNoQueryError('syncLegalPages', error);
}

export async function saveEmailTemplatesToSupabase(templates: EmailTemplatesConfig): Promise<void> {
  const supa = requireSupabaseClient('saveEmailTemplates');
  const now = templates.updatedAt || new Date().toISOString();
  const rows = [
    { key: 'agencyBooking', ...templates.agencyBooking },
    { key: 'customerConfirmation', ...templates.customerConfirmation },
    { key: 'privateQuote', ...templates.privateQuote },
  ].map((item) => ({
    key: item.key,
    subject_fr: item.subjectFr,
    subject_ar: item.subjectAr,
    body_fr: item.bodyFr,
    body_ar: item.bodyAr,
    updated_at: now,
  }));
  const { error } = await supa.from('email_templates').upsert(rows, { onConflict: 'key' });
  assertNoQueryError('saveEmailTemplates', error);
}

export async function insertMediaAssetToSupabase(asset: MediaAsset): Promise<void> {
  const supa = requireSupabaseClient('insertMediaAsset');
  const { error } = await supa.from('media_assets').upsert(
    {
      id: ensureUuid(asset.id, 'media'),
      file_name: asset.fileName,
      storage_path: asset.storagePath,
      public_url: asset.publicUrl,
      thumbnail_url: asset.thumbnailUrl || asset.publicUrl,
      folder: asset.folder,
      alt_fr: asset.altFr || '',
      alt_ar: asset.altAr || '',
      mime_type: asset.mimeType,
      size_bytes: asset.sizeBytes,
      width: asset.width || null,
      height: asset.height || null,
      sha256_hash: asset.sha256Hash || null,
      created_at: asset.createdAt || new Date().toISOString(),
    },
    { onConflict: 'id' },
  );
  assertNoQueryError('insertMediaAsset', error);
}

export async function updateMediaAssetInSupabase(asset: MediaAsset): Promise<void> {
  const supa = requireSupabaseClient('updateMediaAsset');
  const { error } = await supa
    .from('media_assets')
    .update({
      file_name: asset.fileName,
      storage_path: asset.storagePath,
      public_url: asset.publicUrl,
      thumbnail_url: asset.thumbnailUrl || asset.publicUrl,
      folder: asset.folder,
      alt_fr: asset.altFr || '',
      alt_ar: asset.altAr || '',
      mime_type: asset.mimeType,
      size_bytes: asset.sizeBytes,
      width: asset.width || null,
      height: asset.height || null,
      sha256_hash: asset.sha256Hash || null,
    })
    .eq('id', asset.id);
  assertNoQueryError('updateMediaAsset', error);
}

export async function deleteMediaAssetFromSupabase(assetId: string): Promise<void> {
  const supa = requireSupabaseClient('deleteMediaAsset');
  const { error } = await supa.from('media_assets').delete().eq('id', assetId);
  assertNoQueryError('deleteMediaAsset', error);
}

export async function upsertDepartureCityToSupabase(city: DepartureCityRecord): Promise<void> {
  const supa = requireSupabaseClient('upsertDepartureCity');
  const { error } = await supa.from('departure_cities').upsert(
    {
      id: city.id,
      name: city.name,
      name_ar: city.nameAr || '',
      normalized_name: city.normalizedName,
      is_active: city.isActive,
      sort_order: city.sortOrder,
      created_at: city.createdAt,
      updated_at: city.updatedAt,
    },
    { onConflict: 'id' },
  );
  assertNoQueryError('upsertDepartureCity', error);
}

export async function deleteDepartureCityFromSupabase(cityId: string): Promise<void> {
  const supa = requireSupabaseClient('deleteDepartureCity');
  const { error } = await supa.from('departure_cities').delete().eq('id', cityId);
  assertNoQueryError('deleteDepartureCity', error);
}

export async function upsertMeetingPointToSupabase(mp: MeetingPointRecord): Promise<void> {
  const supa = requireSupabaseClient('upsertMeetingPoint');
  const { error } = await supa.from('departure_meeting_points').upsert(
    {
      id: mp.id,
      city_id: mp.cityId,
      city_name: mp.cityName,
      name: mp.name,
      name_ar: mp.nameAr || '',
      default_time: mp.defaultTime || '',
      normalized_key: mp.normalizedKey,
      is_active: mp.isActive,
      created_at: mp.createdAt,
      updated_at: mp.updatedAt,
    },
    { onConflict: 'id' },
  );
  assertNoQueryError('upsertMeetingPoint', error);
}

export async function deleteMeetingPointFromSupabase(mpId: string): Promise<void> {
  const supa = requireSupabaseClient('deleteMeetingPoint');
  const { error } = await supa.from('departure_meeting_points').delete().eq('id', mpId);
  assertNoQueryError('deleteMeetingPoint', error);
}

export async function recordAnalyticsEventInSupabase(params: {
  type: 'visit' | 'section_view' | 'search' | 'booking';
  sectionId?: string;
  query?: string;
}): Promise<void> {
  const supa = requireSupabaseClient('recordAnalytics');
  const today = new Date().toISOString().slice(0, 10);

  if (params.type === 'visit' || params.type === 'booking') {
    const { data: existing, error: selErr } = await supa
      .from('site_analytics_daily')
      .select('page_visits, trip_views, section_views, booking_submissions')
      .eq('metric_date', today)
      .maybeSingle();
    assertNoQueryError('recordAnalytics.selectDaily', selErr);

    const nextVisits = Number(existing?.page_visits ?? 0) + (params.type === 'visit' ? 1 : 0);
    const nextBookings =
      Number(existing?.booking_submissions ?? 0) + (params.type === 'booking' ? 1 : 0);

    const { error: upErr } = await supa.from('site_analytics_daily').upsert(
      {
        metric_date: today,
        page_visits: nextVisits,
        trip_views: Number(existing?.trip_views ?? 0),
        section_views: Number(existing?.section_views ?? 0),
        booking_submissions: nextBookings,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'metric_date' },
    );
    assertNoQueryError('recordAnalytics.upsertDaily', upErr);
  } else if (params.type === 'section_view' && params.sectionId && isValidUuid(params.sectionId)) {
    const { data: sec } = await supa
      .from('homepage_travel_sections')
      .select('view_count')
      .eq('id', params.sectionId)
      .maybeSingle();
    if (sec) {
      await supa
        .from('homepage_travel_sections')
        .update({ view_count: Number(sec.view_count ?? 0) + 1 })
        .eq('id', params.sectionId);
    }
  } else if (params.type === 'search' && params.query) {
    const cleanTerm = params.query
      .toLowerCase()
      .replace(/[<>"'`]/g, '')
      .trim()
      .slice(0, 60);
    if (cleanTerm.length >= 2) {
      const { data: existing } = await supa
        .from('popular_search_terms')
        .select('search_count')
        .eq('term', cleanTerm)
        .maybeSingle();
      await supa.from('popular_search_terms').upsert(
        {
          term: cleanTerm,
          search_count: Number(existing?.search_count ?? 0) + 1,
          last_searched_at: new Date().toISOString(),
        },
        { onConflict: 'term' },
      );
    }
  }
}

export async function insertActivityLogToSupabase(entry: ActivityLog): Promise<void> {
  const supa = requireSupabaseClient('insertActivityLog');
  const { error } = await supa.from('activity_logs').insert({
    id: ensureUuid(entry.id, 'activity_log'),
    actor_email: entry.actorEmail,
    action: entry.action,
    entity_type: entry.entityType,
    entity_id: entry.entityId || null,
    details: entry.details,
    created_at: entry.createdAt,
  });
  assertNoQueryError('insertActivityLog', error);
}
