/**
 * Hardened, strictly non-destructive, 100% idempotent Smart Orga initial content
 * restoration engine for Supabase (compatible with migrations 001–005).
 *
 * Security & Integrity Guarantees:
 * - Zero schema changes, zero RLS changes, zero DELETE/DROP/TRUNCATE/UPDATE during restore.
 * - Mandatory Storage bucket pre-flight check (existence, `public === true`, file size limit,
 *   MIME allowlist) BEFORE any upload or database write, in BOTH normal and `--dry-run` modes.
 * - Strictly non-destructive `site_settings` insertion (`onConflict: 'id', ignoreDuplicates: true`).
 * - Double-key conflict detection (`id` AND natural key) + UUID remapping for pre-existing rows.
 * - Partial-failure manifest preservation via `SeedRestoreError` (never loses track of partial writes).
 * - Ownership-verified rollback (`rollbackSeedFromManifest`): verifies SHA-256 content fingerprints,
 *   never deletes customer bookings or detaches `booking_requests.trip_id`, never deletes
 *   admin-modified rows or rows referenced by post-seed admin content, verifies Storage removal
 *   errors, and never deletes records whose seed ownership cannot be verified.
 * - Transactional `--emit-sql` generator (`BEGIN; ... COMMIT;`) safe on BOTH empty and
 *   partially populated databases, including all 17 editorial `media_assets` entries.
 */
import crypto from 'crypto';
import fsSync from 'fs';
import fs from 'fs/promises';
import path from 'path';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  buildMeetingPointNormalizedKey,
  normalizeLibraryText,
} from '../src/lib/departureLibrary.ts';
import {
  DEFAULT_DEPARTURE_CITIES,
  extractDurationNumbersFromText,
  getOrderedDestinations,
  inferScheduleFromLegacyTrip,
} from '../src/lib/tripScheduling.ts';
import type { MediaAsset, MediaFolder, Trip } from '../src/types/smartorga.ts';
import { createInitialSeedData, type PersistentDatabase } from './seedData.ts';
import { ensureUuid } from './supabaseStore.ts';

export interface EditorialImageSpec {
  localRef: string;
  diskRelPath: string;
  storagePath: string;
  folder: MediaFolder;
  mimeType: string;
  altFr: string;
  altAr: string;
}

export const LOCAL_EDITORIAL_IMAGES: EditorialImageSpec[] = [
  {
    localRef: '/src/assets/images/hero_imlil_agafay_1796692158384.jpg',
    diskRelPath: 'src/assets/images/hero_imlil_agafay_1796692158384.jpg',
    storagePath: 'trips/hero_imlil_agafay_1796692158384.jpg',
    folder: 'trips',
    mimeType: 'image/jpeg',
    altFr: 'Vallée d’Imlil et désert d’Agafay — Smart Orga',
    altAr: 'وادي إمليل وصحراء أكافاي — سمارت أورغا',
  },
  {
    localRef: '/src/assets/images/trip_ouzoud_waterfalls_1796692159827.jpg',
    diskRelPath: 'src/assets/images/trip_ouzoud_waterfalls_1796692159827.jpg',
    storagePath: 'trips/trip_ouzoud_waterfalls_1796692159827.jpg',
    folder: 'trips',
    mimeType: 'image/jpeg',
    altFr: 'Cascades d’Ouzoud et Bin El Ouidane',
    altAr: 'شلالات أوزود وبين الويدان',
  },
  {
    localRef: '/src/assets/images/trip_merzouga_sahara_1796692160073.jpg',
    diskRelPath: 'src/assets/images/trip_merzouga_sahara_1796692160073.jpg',
    storagePath: 'trips/trip_merzouga_sahara_1796692160073.jpg',
    folder: 'trips',
    mimeType: 'image/jpeg',
    altFr: 'Dunes dorées de Merzouga — Sahara Maroc',
    altAr: 'كثبان مرزوكة الذهبية — صحراء المغرب',
  },
  {
    localRef: '/src/assets/images/trip_ouarzazate_aitbenhaddou_1796692160770.jpg',
    diskRelPath: 'src/assets/images/trip_ouarzazate_aitbenhaddou_1796692160770.jpg',
    storagePath: 'trips/trip_ouarzazate_aitbenhaddou_1796692160770.jpg',
    folder: 'trips',
    mimeType: 'image/jpeg',
    altFr: 'Ouarzazate et Kasbah Aït Ben Haddou',
    altAr: 'ورزازات وقصبة آيت بن حدو',
  },
  {
    localRef: '/src/assets/images/trip_dakhla_lagoon_1796692159794.jpg',
    diskRelPath: 'src/assets/images/trip_dakhla_lagoon_1796692159794.jpg',
    storagePath: 'trips/trip_dakhla_lagoon_1796692159794.jpg',
    folder: 'trips',
    mimeType: 'image/jpeg',
    altFr: 'Lagune de Dakhla et Dune Blanche',
    altAr: 'بحيرة الداخلة والكثيب الأبيض',
  },
  {
    localRef: '/src/assets/images/trip_chefchaouen_belyounech_1796692164715.jpg',
    diskRelPath: 'src/assets/images/trip_chefchaouen_belyounech_1796692164715.jpg',
    storagePath: 'trips/trip_chefchaouen_belyounech_1796692164715.jpg',
    folder: 'trips',
    mimeType: 'image/jpeg',
    altFr: 'Chefchaouen, Tanger, Belyounech et Akchour',
    altAr: 'شفشاون وطنجة وبليونش وأقشور',
  },
  {
    localRef: '/assets/team/salaheddine-fennan.jpg',
    diskRelPath: 'public/assets/team/salaheddine-fennan.jpg',
    storagePath: 'team/salaheddine-fennan.jpg',
    folder: 'team',
    mimeType: 'image/jpeg',
    altFr: 'Salaheddine Fennan — Fondateur Smart Orga',
    altAr: 'صلاح الدين فنان — مؤسس سمارت أورغا',
  },
  {
    localRef: '/assets/team/chaimaa-ouardi.jpg',
    diskRelPath: 'public/assets/team/chaimaa-ouardi.jpg',
    storagePath: 'team/chaimaa-ouardi.jpg',
    folder: 'team',
    mimeType: 'image/jpeg',
    altFr: 'Chaimaa Ouardi — Co-fondatrice Smart Orga',
    altAr: 'شيماء الوردي — مؤسسة مشاركة',
  },
  {
    localRef: '/assets/team/hatim-benziti.jpg',
    diskRelPath: 'public/assets/team/hatim-benziti.jpg',
    storagePath: 'team/hatim-benziti.jpg',
    folder: 'team',
    mimeType: 'image/jpeg',
    altFr: 'Hatim Benziti — Graphiste & Photographe',
    altAr: 'حاتم بنزيتي — مصمم ومصور',
  },
  {
    localRef: '/assets/team/wissal-belachqer.jpg',
    diskRelPath: 'public/assets/team/wissal-belachqer.jpg',
    storagePath: 'team/wissal-belachqer.jpg',
    folder: 'team',
    mimeType: 'image/jpeg',
    altFr: 'Wissal Belachqer — Animatrice Smart Orga',
    altAr: 'وصال بلعشقر — منشطة ومرافقة',
  },
  {
    localRef: '/assets/team/reda-chabal.jpg',
    diskRelPath: 'public/assets/team/reda-chabal.jpg',
    storagePath: 'team/reda-chabal.jpg',
    folder: 'team',
    mimeType: 'image/jpeg',
    altFr: 'Reda Chabal — Animateur Smart Orga',
    altAr: 'رضا شبال — منشط ومرافق',
  },
  {
    localRef: '/assets/gallery/gal-1-karaoke.jpg',
    diskRelPath: 'public/assets/gallery/gal-1-karaoke.jpg',
    storagePath: 'gallery/gal-1-karaoke.jpg',
    folder: 'gallery',
    mimeType: 'image/jpeg',
    altFr: 'Soirée conviviale en groupe Smart Orga',
    altAr: 'أمسية جماعية مع سمارت أورغا',
  },
  {
    localRef: '/assets/gallery/gal-2-chefchaouen.jpg',
    diskRelPath: 'public/assets/gallery/gal-2-chefchaouen.jpg',
    storagePath: 'gallery/gal-2-chefchaouen.jpg',
    folder: 'gallery',
    mimeType: 'image/jpeg',
    altFr: 'Escapade à Chefchaouen — Smart Orga',
    altAr: 'رحلة شفشاون — سمارت أورغا',
  },
  {
    localRef: '/assets/gallery/gal-3-akchour-bridge.jpg',
    diskRelPath: 'public/assets/gallery/gal-3-akchour-bridge.jpg',
    storagePath: 'gallery/gal-3-akchour-bridge.jpg',
    folder: 'gallery',
    mimeType: 'image/jpeg',
    altFr: 'Pont de Dieu et cascades d’Akchour',
    altAr: 'قنطرة ربي وشلالات أقشور',
  },
  {
    localRef: '/assets/gallery/gal-4-merzouga-dune.jpg',
    diskRelPath: 'public/assets/gallery/gal-4-merzouga-dune.jpg',
    storagePath: 'gallery/gal-4-merzouga-dune.jpg',
    folder: 'gallery',
    mimeType: 'image/jpeg',
    altFr: 'Coucher de soleil sur les dunes de Merzouga',
    altAr: 'غروب الشمس فوق كثبان مرزوكة',
  },
  {
    localRef: '/assets/gallery/gal-5-snow-sled.jpg',
    diskRelPath: 'public/assets/gallery/gal-5-snow-sled.jpg',
    storagePath: 'gallery/gal-5-snow-sled.jpg',
    folder: 'gallery',
    mimeType: 'image/jpeg',
    altFr: 'Sortie neige et montagne Smart Orga',
    altAr: 'رحلة الثلوج والجبال مع سمارت أورغا',
  },
  {
    localRef: '/assets/gallery/gal-6-akchour-heart.jpg',
    diskRelPath: 'public/assets/gallery/gal-6-akchour-heart.jpg',
    storagePath: 'gallery/gal-6-akchour-heart.jpg',
    folder: 'gallery',
    mimeType: 'image/jpeg',
    altFr: 'Souvenirs de groupe à Akchour',
    altAr: 'ذكريات المجموعة في أقشور',
  },
];

export interface TripChildManifestIds {
  pricingOptionIds: string[];
  itineraryDayIds: string[];
  inclusionIds: string[];
  exclusionIds: string[];
  tripImageIds: string[];
}

export interface RestoreManifest {
  version: 2;
  status: 'in_progress' | 'completed' | 'partial_failed';
  createdAt: string;
  updatedAt: string;
  failedStep?: string;
  errorMessage?: string;
  bucket: string;
  uploadedStoragePaths: string[];
  uploadedStorageUrls: Record<string, string>;
  inserted: {
    siteSettings: boolean;
    cmsModuleKeys: string[];
    homepageSectionKeys: string[];
    emailTemplateKeys: string[];
    legalPageSlugs: string[];
    categoryIds: string[];
    destinationIds: string[];
    departureCityIds: string[];
    meetingPointIds: string[];
    tripIds: string[];
    tripChildren: Record<string, TripChildManifestIds>;
    travelSectionIds: string[];
    travelSectionTripLinks: Record<string, string[]>;
    teamIds: string[];
    testimonialIds: string[];
    faqIds: string[];
    galleryIds: string[];
    mediaIds: string[];
  };
  /**
   * SHA-256 ownership fingerprints recorded at insert time for every seeded row.
   * Rollback compares current DB rows against these fingerprints and REFUSES
   * to delete any row whose content was modified after seeding or whose ownership
   * cannot be verified.
   */
  fingerprints: Record<string, Record<string, string>>;
}

export interface BucketPreflightInfo {
  checked: boolean;
  bucket: string;
  exists: boolean;
  isPublic: boolean;
  fileSizeLimit: number | null;
  allowedMimeTypes: string[] | null;
  maxLocalImageBytes: number;
}

export interface RestoreSummary {
  dryRun: boolean;
  storageMode: 'uploaded' | 'skipped';
  bucket: string;
  bucketPreflight: BucketPreflightInfo;
  uploadedImages: number;
  existingImages: number;
  warnings: string[];
  insertedCounts: Record<string, number>;
  skippedCounts: Record<string, number>;
  manifest: RestoreManifest;
}

export interface ProtectedRecordNotice {
  table: string;
  key: string;
  reason: string;
}

export interface RollbackReport {
  deletedCounts: Record<string, number>;
  protectedRecords: ProtectedRecordNotice[];
  skippedMissing: Record<string, number>;
  removedStoragePaths: string[];
  protectedStoragePaths: Array<{ path: string; reason: string }>;
  storageErrors: string[];
}

export class SeedRestoreError extends Error {
  readonly step: string;
  readonly manifest: RestoreManifest;
  readonly insertedCounts: Record<string, number>;
  readonly skippedCounts: Record<string, number>;
  readonly warnings: string[];

  constructor(params: {
    step: string;
    message: string;
    manifest: RestoreManifest;
    insertedCounts: Record<string, number>;
    skippedCounts: Record<string, number>;
    warnings: string[];
  }) {
    super(`[seed-restore:${params.step}] ${params.message}`);
    this.name = 'SeedRestoreError';
    this.step = params.step;
    this.manifest = params.manifest;
    this.insertedCounts = params.insertedCounts;
    this.skippedCounts = params.skippedCounts;
    this.warnings = params.warnings;
  }
}

export function hasAnyManifestWrites(manifest: RestoreManifest): boolean {
  if (manifest.uploadedStoragePaths.length > 0) return true;
  if (manifest.inserted.siteSettings) return true;
  const arrayFields: Array<string[]> = [
    manifest.inserted.cmsModuleKeys,
    manifest.inserted.homepageSectionKeys,
    manifest.inserted.emailTemplateKeys,
    manifest.inserted.legalPageSlugs,
    manifest.inserted.categoryIds,
    manifest.inserted.destinationIds,
    manifest.inserted.departureCityIds,
    manifest.inserted.meetingPointIds,
    manifest.inserted.tripIds,
    manifest.inserted.travelSectionIds,
    manifest.inserted.teamIds,
    manifest.inserted.testimonialIds,
    manifest.inserted.faqIds,
    manifest.inserted.galleryIds,
    manifest.inserted.mediaIds,
  ];
  return arrayFields.some((arr) => arr.length > 0);
}

// ============================================================================
// Deterministic Canonical Fingerprinting (for post-seed ownership verification)
// ============================================================================

const FINGERPRINT_COLUMNS: Record<string, string[]> = {
  site_settings: [
    'company_name',
    'logo_url',
    'favicon_url',
    'default_language',
    'currency',
    'primary_whatsapp',
    'secondary_whatsapp',
    'default_whatsapp_message_fr',
    'default_whatsapp_message_ar',
    'contact_email',
    'notification_email',
    'send_customer_confirmation',
    'instagram_url',
    'facebook_url',
    'tiktok_url',
    'address_fr',
    'address_ar',
    'top_bar_departure_fr',
    'top_bar_departure_ar',
    'top_bar_destinations_fr',
    'top_bar_destinations_ar',
    'seo_title_fr',
    'seo_title_ar',
    'seo_description_fr',
    'seo_description_ar',
    'seo_og_image',
    'footer_description_fr',
    'footer_description_ar',
  ],
  trip_categories: ['slug', 'name_fr', 'name_ar', 'icon', 'sort_order', 'is_visible'],
  destinations: [
    'slug',
    'region_key',
    'name_fr',
    'name_ar',
    'description_fr',
    'description_ar',
    'cover_image_url',
    'is_published',
    'sort_order',
  ],
  departure_cities: ['name', 'name_ar', 'normalized_name', 'is_active', 'sort_order'],
  departure_meeting_points: [
    'city_id',
    'city_name',
    'name',
    'name_ar',
    'default_time',
    'normalized_key',
    'is_active',
  ],
  trips: [
    'slug',
    'category_id',
    'destination_id',
    'region_key',
    'status',
    'is_featured',
    'is_popular',
    'is_available',
    'image_display_mode',
    'title_fr',
    'title_ar',
    'location_label_fr',
    'location_label_ar',
    'short_description_fr',
    'short_description_ar',
    'full_description_fr',
    'full_description_ar',
    'duration_fr',
    'duration_ar',
    'departure_frequency_fr',
    'departure_frequency_ar',
    'departure_cities',
    'meeting_points_fr',
    'meeting_points_ar',
    'meeting_point_assignments',
    'max_capacity',
    'starting_price',
    'previous_price',
    'currency',
    'highlights_fr',
    'highlights_ar',
    'cover_image_url',
    'thumbnail_url',
    'sort_order',
  ],
  homepage_travel_sections: [
    'slug',
    'title_fr',
    'title_ar',
    'subtitle_fr',
    'subtitle_ar',
    'is_active',
    'sort_order',
    'sort_mode',
    'max_visible',
    'presentation',
    'background_color',
  ],
  team_members: [
    'full_name',
    'role_fr',
    'role_ar',
    'bio_fr',
    'bio_ar',
    'photo_url',
    'instagram_url',
    'is_published',
    'sort_order',
  ],
  testimonials: [
    'customer_name',
    'city',
    'rating',
    'review_text',
    'trip_slug',
    'trip_reference',
    'review_date',
    'is_verified',
    'is_approved',
    'is_published',
  ],
  faq_items: ['question_fr', 'question_ar', 'answer_fr', 'answer_ar', 'is_published', 'sort_order'],
  gallery_items: [
    'image_url',
    'thumbnail_url',
    'caption_fr',
    'caption_ar',
    'instagram_link',
    'is_published',
    'sort_order',
  ],
  legal_pages: ['slug', 'title_fr', 'title_ar', 'content_fr', 'content_ar'],
  email_templates: ['key', 'subject_fr', 'subject_ar', 'body_fr', 'body_ar'],
  media_assets: ['file_name', 'storage_path', 'public_url', 'folder', 'mime_type', 'size_bytes'],
  homepage_sections: ['section_key', 'is_visible', 'sort_order'],
  site_cms_modules: ['module_key', 'payload'],
};

function stableNormalize(value: unknown): unknown {
  if (value === undefined || value === null) return null;
  if (Array.isArray(value)) return value.map(stableNormalize);
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const normalized = stableNormalize((value as Record<string, unknown>)[key]);
      if (normalized !== undefined) out[key] = normalized;
    }
    return out;
  }
  return value;
}

export function computeRowFingerprint(table: string, row: Record<string, unknown>): string {
  const cols = FINGERPRINT_COLUMNS[table];
  const projected: Record<string, unknown> = {};
  if (cols) {
    for (const col of cols) {
      projected[col] = stableNormalize(row[col]);
    }
  } else {
    Object.assign(projected, stableNormalize(row) as Record<string, unknown>);
  }
  return crypto.createHash('sha256').update(JSON.stringify(projected)).digest('hex');
}

function recordFingerprint(
  manifest: RestoreManifest,
  table: string,
  key: string,
  row: Record<string, unknown>,
): void {
  if (!manifest.fingerprints[table]) manifest.fingerprints[table] = {};
  manifest.fingerprints[table][key] = computeRowFingerprint(table, row);
}

// ============================================================================
// Seed Enrichment & Image Mapping
// ============================================================================

/**
 * Produces the exact local dataset enriched with `destinationsList`, `departureSchedule`,
 * and duration fields matching local `ensureSchemaDefaults()`.
 */
export function buildEnrichedSeedData(): PersistentDatabase {
  const seed = createInitialSeedData();
  seed.trips = seed.trips.map((trip) => {
    const hydratedStops =
      Array.isArray(trip.destinationsList) && trip.destinationsList.length > 0
        ? trip.destinationsList
        : getOrderedDestinations(trip, seed.destinations);
    const schedule = trip.departureSchedule || inferScheduleFromLegacyTrip(trip);
    const parsedDur = extractDurationNumbersFromText(trip.durationFr, trip.durationAr);
    return {
      ...trip,
      imageDisplayMode: trip.imageDisplayMode || 'cover',
      isAvailable: trip.isAvailable !== false,
      destinationsList: hydratedStops.length > 0 ? hydratedStops : undefined,
      departureSchedule: schedule,
      durationDays: trip.durationDays ?? parsedDur.days,
      durationNights: trip.durationNights ?? parsedDur.nights,
      durationAutoGenerate: trip.durationAutoGenerate ?? true,
      hasBeenPublished: trip.hasBeenPublished ?? trip.status === 'published',
    };
  });
  return seed;
}

/**
 * Replaces every local image reference found in `urlMap` across the entire seed dataset.
 */
export function applyImageUrlMap(
  seed: PersistentDatabase,
  urlMap: Map<string, string>,
  storagePathByLocalRef?: Map<string, string>,
): PersistentDatabase {
  const mapUrl = (val: string | undefined): string => {
    if (!val) return val || '';
    return urlMap.get(val) || val;
  };

  return {
    ...seed,
    settings: {
      ...seed.settings,
      logoUrl: mapUrl(seed.settings.logoUrl),
      seoOgImage: mapUrl(seed.settings.seoOgImage),
    },
    homepage: {
      ...seed.homepage,
      hero: {
        ...seed.homepage.hero,
        heroImageUrl: mapUrl(seed.homepage.hero.heroImageUrl),
        mobileHeroImageUrl: mapUrl(seed.homepage.hero.mobileHeroImageUrl),
        mobileHeroImageUrlAr: mapUrl(seed.homepage.hero.mobileHeroImageUrlAr),
      },
    },
    destinations: seed.destinations.map((d) => ({
      ...d,
      coverImageUrl: mapUrl(d.coverImageUrl),
    })),
    trips: seed.trips.map((t) => ({
      ...t,
      coverImageUrl: mapUrl(t.coverImageUrl),
      thumbnailUrl: mapUrl(t.thumbnailUrl || t.coverImageUrl),
      gallery: (t.gallery || []).map((g) => ({
        ...g,
        url: mapUrl(g.url),
        thumbnailUrl: g.thumbnailUrl ? mapUrl(g.thumbnailUrl) : mapUrl(g.url),
      })),
    })),
    team: seed.team.map((m) => ({
      ...m,
      photoUrl: mapUrl(m.photoUrl),
    })),
    gallery: seed.gallery.map((g) => ({
      ...g,
      imageUrl: mapUrl(g.imageUrl),
      thumbnailUrl: mapUrl(g.thumbnailUrl || g.imageUrl),
    })),
    media: seed.media.map((m) => ({
      ...m,
      storagePath: storagePathByLocalRef?.get(m.publicUrl) || m.storagePath,
      publicUrl: mapUrl(m.publicUrl),
      thumbnailUrl: mapUrl(m.thumbnailUrl || m.publicUrl),
    })),
  };
}

interface LoadedEditorialImage {
  spec: EditorialImageSpec;
  buffer: Buffer;
  sha256: string;
}

async function loadLocalEditorialImages(rootDir: string): Promise<LoadedEditorialImage[]> {
  const loaded: LoadedEditorialImage[] = [];
  const missing: string[] = [];

  for (const spec of LOCAL_EDITORIAL_IMAGES) {
    const absPath = path.resolve(rootDir, spec.diskRelPath);
    try {
      const buffer = await fs.readFile(absPath);
      if (buffer.length === 0) {
        missing.push(`${spec.diskRelPath} (empty file)`);
        continue;
      }
      const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
      loaded.push({ spec, buffer, sha256 });
    } catch {
      missing.push(spec.diskRelPath);
    }
  }

  if (missing.length > 0) {
    throw new Error(
      `Fichiers images locaux manquants ou vides (${missing.length}/${LOCAL_EDITORIAL_IMAGES.length}) : ${missing.join(', ')}`,
    );
  }

  return loaded;
}

function buildEditorialMediaRows(params: {
  loadedImages?: LoadedEditorialImage[];
  rootDir?: string;
  urlMap?: Map<string, string>;
}): MediaAsset[] {
  const { loadedImages, rootDir, urlMap } = params;
  const nowIso = new Date().toISOString();

  return LOCAL_EDITORIAL_IMAGES.map((spec) => {
    const preloaded = loadedImages?.find((item) => item.spec.storagePath === spec.storagePath);
    let sizeBytes = preloaded?.buffer.length ?? 0;
    let sha256 = preloaded?.sha256 ?? null;

    if (!preloaded && rootDir) {
      try {
        const absPath = path.resolve(rootDir, spec.diskRelPath);
        const buf = fsSync.readFileSync(absPath);
        sizeBytes = buf.length;
        sha256 = crypto.createHash('sha256').update(buf).digest('hex');
      } catch {
        // Fallback when running outside repo root without local image files
      }
    }

    const publicUrl = urlMap?.get(spec.localRef) || spec.localRef;
    return {
      id: ensureUuid(`editorial:${spec.storagePath}`, 'media'),
      fileName: path.basename(spec.storagePath),
      storagePath: spec.storagePath,
      publicUrl,
      thumbnailUrl: publicUrl,
      folder: spec.folder,
      altFr: spec.altFr,
      altAr: spec.altAr,
      mimeType: spec.mimeType,
      sizeBytes,
      width: 0,
      height: 0,
      sha256Hash: sha256 || '',
      createdAt: nowIso,
    };
  });
}

function mimeMatchesAllowed(mime: string, allowed: string[]): boolean {
  const normalized = mime.toLowerCase();
  const [major] = normalized.split('/');
  return allowed.some((entry) => {
    const clean = String(entry || '').trim().toLowerCase();
    return clean === '*/*' || clean === normalized || clean === `${major}/*`;
  });
}

async function verifyStorageBucketPreflight(params: {
  client: SupabaseClient;
  bucket: string;
  maxLocalImageBytes: number;
}): Promise<BucketPreflightInfo> {
  const { client, bucket, maxLocalImageBytes } = params;
  const res = await client.storage.getBucket(bucket);

  if (res.error || !res.data) {
    const rawMsg = res.error?.message || 'Bucket introuvable';
    throw new Error(
      `Bucket Storage "${bucket}" absent ou inaccessible (${rawMsg}). Créez le bucket public "${bucket}" dans Supabase Dashboard → Storage (taille max ≥ 5 Mo, MIME image/jpeg) avant de relancer, ou utilisez --skip-storage.`,
    );
  }

  const bucketData = res.data as {
    id?: string;
    name?: string;
    public?: boolean;
    file_size_limit?: number | null;
    allowed_mime_types?: string[] | null;
  };

  const isPublic = bucketData.public === true;
  const fileSizeLimit =
    typeof bucketData.file_size_limit === 'number' && Number.isFinite(bucketData.file_size_limit)
      ? bucketData.file_size_limit
      : null;
  const allowedMimeTypes = Array.isArray(bucketData.allowed_mime_types)
    ? bucketData.allowed_mime_types
    : null;

  if (!isPublic) {
    throw new Error(
      `Bucket Storage "${bucket}" est PRIVÉ (public = false). L'écriture d'URLs publiques casserait toutes les images sur le site. Passez le bucket "${bucket}" en PUBLIC dans Supabase Dashboard → Storage avant de relancer (ou utilisez --skip-storage).`,
    );
  }

  if (fileSizeLimit !== null && fileSizeLimit > 0 && fileSizeLimit < maxLocalImageBytes) {
    const requiredMb = (maxLocalImageBytes / (1024 * 1024)).toFixed(2);
    const limitMb = (fileSizeLimit / (1024 * 1024)).toFixed(2);
    throw new Error(
      `Bucket Storage "${bucket}" impose une limite de taille (${limitMb} Mo / ${fileSizeLimit} octets) inférieure à la plus grande image éditoriale (${requiredMb} Mo / ${maxLocalImageBytes} octets). Augmentez file_size_limit à au moins 5 Mo avant de relancer.`,
    );
  }

  if (allowedMimeTypes && allowedMimeTypes.length > 0 && !mimeMatchesAllowed('image/jpeg', allowedMimeTypes)) {
    throw new Error(
      `Bucket Storage "${bucket}" n'autorise pas le type MIME image/jpeg (autorisés : ${allowedMimeTypes.join(', ')}). Autorisez image/jpeg dans Supabase Dashboard → Storage avant de relancer.`,
    );
  }

  return {
    checked: true,
    bucket,
    exists: true,
    isPublic,
    fileSizeLimit,
    allowedMimeTypes,
    maxLocalImageBytes,
  };
}

async function listExistingStorageObjects(
  client: SupabaseClient,
  bucket: string,
  folders: string[],
): Promise<Set<string>> {
  const existing = new Set<string>();
  for (const folder of folders) {
    const res = await client.storage.from(bucket).list(folder, { limit: 1000 });
    if (res.error) {
      throw new Error(
        `Impossible de lister le dossier Storage "${bucket}/${folder}" en dry-run : ${res.error.message}`,
      );
    }
    for (const obj of res.data || []) {
      if (obj?.name) {
        existing.add(`${folder}/${obj.name}`);
      }
    }
  }
  return existing;
}

// ============================================================================
// Main Non-Destructive Idempotent Restoration Engine
// ============================================================================

export async function restoreSeedToSupabase(params: {
  client: SupabaseClient;
  rootDir?: string;
  bucket?: string;
  dryRun?: boolean;
  skipStorage?: boolean;
}): Promise<RestoreSummary> {
  const {
    client,
    rootDir = process.cwd(),
    bucket = process.env.SUPABASE_STORAGE_BUCKET?.trim() || 'smartorga-media',
    dryRun = false,
    skipStorage = false,
  } = params;

  const warnings: string[] = [];
  const insertedCounts: Record<string, number> = {};
  const skippedCounts: Record<string, number> = {};
  const recordInsert = (table: string, count = 1) => {
    insertedCounts[table] = (insertedCounts[table] || 0) + count;
  };
  const recordSkip = (table: string, count = 1) => {
    skippedCounts[table] = (skippedCounts[table] || 0) + count;
  };

  const nowIso = new Date().toISOString();
  const manifest: RestoreManifest = {
    version: 2,
    status: 'in_progress',
    createdAt: nowIso,
    updatedAt: nowIso,
    bucket,
    uploadedStoragePaths: [],
    uploadedStorageUrls: {},
    inserted: {
      siteSettings: false,
      cmsModuleKeys: [],
      homepageSectionKeys: [],
      emailTemplateKeys: [],
      legalPageSlugs: [],
      categoryIds: [],
      destinationIds: [],
      departureCityIds: [],
      meetingPointIds: [],
      tripIds: [],
      tripChildren: {},
      travelSectionIds: [],
      travelSectionTripLinks: {},
      teamIds: [],
      testimonialIds: [],
      faqIds: [],
      galleryIds: [],
      mediaIds: [],
    },
    fingerprints: {},
  };

  const failStep = (step: string, message: string): never => {
    manifest.status = 'partial_failed';
    manifest.failedStep = step;
    manifest.errorMessage = message;
    manifest.updatedAt = new Date().toISOString();
    throw new SeedRestoreError({
      step,
      message,
      manifest,
      insertedCounts,
      skippedCounts,
      warnings,
    });
  };

  const assertOk = (
    step: string,
    error: { message?: string; code?: string } | null | undefined,
  ): void => {
    if (!error) return;
    failStep(step, `${error.code || 'ERROR'}: ${error.message || 'Unknown error'}`);
  };

  const baseSeed = buildEnrichedSeedData();
  const urlMap = new Map<string, string>();
  const storagePathByLocalRef = new Map<string, string>();

  let loadedImages: LoadedEditorialImage[] = [];
  let uploadedImages = 0;
  let existingImages = 0;
  let storageMode: 'uploaded' | 'skipped' = skipStorage ? 'skipped' : 'uploaded';
  let bucketPreflight: BucketPreflightInfo = {
    checked: false,
    bucket,
    exists: false,
    isPublic: false,
    fileSizeLimit: null,
    allowedMimeTypes: null,
    maxLocalImageBytes: 0,
  };

  // 1. Pre-flight verification + non-destructive Storage upload (strictly BEFORE any DB write)
  if (!skipStorage) {
    try {
      loadedImages = await loadLocalEditorialImages(rootDir);
    } catch (err) {
      failStep('storage.local_files', err instanceof Error ? err.message : String(err));
    }

    const maxLocalImageBytes = Math.max(...loadedImages.map((item) => item.buffer.length), 0);

    try {
      bucketPreflight = await verifyStorageBucketPreflight({
        client,
        bucket,
        maxLocalImageBytes,
      });
    } catch (err) {
      failStep('storage.preflight', err instanceof Error ? err.message : String(err));
    }

    if (dryRun) {
      let existingStoragePaths: Set<string>;
      try {
        const folders = Array.from(new Set(LOCAL_EDITORIAL_IMAGES.map((i) => i.folder)));
        existingStoragePaths = await listExistingStorageObjects(client, bucket, folders);
      } catch (err) {
        failStep('storage.dry_run_list', err instanceof Error ? err.message : String(err));
      }

      for (const item of loadedImages) {
        const { data: pub } = client.storage.from(bucket).getPublicUrl(item.spec.storagePath);
        urlMap.set(item.spec.localRef, pub.publicUrl);
        storagePathByLocalRef.set(item.spec.localRef, item.spec.storagePath);
        if (existingStoragePaths!.has(item.spec.storagePath)) {
          existingImages += 1;
        } else {
          uploadedImages += 1;
        }
      }
    } else {
      for (const item of loadedImages) {
        const { spec, buffer } = item;
        const uploadRes = await client.storage.from(bucket).upload(spec.storagePath, buffer, {
          contentType: spec.mimeType,
          cacheControl: '31536000',
          upsert: false,
        });

        if (uploadRes.error) {
          const msg = (uploadRes.error.message || '').toLowerCase();
          const statusCode = Number(
            (uploadRes.error as { statusCode?: string | number }).statusCode || 0,
          );
          if (statusCode === 409 || msg.includes('already exists') || msg.includes('duplicate')) {
            existingImages += 1;
          } else {
            failStep(
              `storage.upload:${spec.storagePath}`,
              uploadRes.error.message || `Storage upload failed (${statusCode || 'unknown'})`,
            );
          }
        } else {
          uploadedImages += 1;
          manifest.uploadedStoragePaths.push(spec.storagePath);
        }

        const { data: pub } = client.storage.from(bucket).getPublicUrl(spec.storagePath);
        urlMap.set(spec.localRef, pub.publicUrl);
        storagePathByLocalRef.set(spec.localRef, spec.storagePath);
        if (manifest.uploadedStoragePaths.includes(spec.storagePath)) {
          manifest.uploadedStorageUrls[spec.storagePath] = pub.publicUrl;
        }
      }
    }
  } else {
    try {
      loadedImages = await loadLocalEditorialImages(rootDir);
    } catch {
      // Optional when skipping storage
    }
  }

  const editorialMediaRows = buildEditorialMediaRows({
    loadedImages: loadedImages.length > 0 ? loadedImages : undefined,
    rootDir,
    urlMap: urlMap.size > 0 ? urlMap : undefined,
  });

  const seed = applyImageUrlMap(baseSeed, urlMap, storagePathByLocalRef);

  // 2. site_settings (STRICTLY non-destructive: SELECT guard + ON CONFLICT (id) DO NOTHING)
  const existingSettings = await client
    .from('site_settings')
    .select('id')
    .eq('id', 1)
    .maybeSingle();
  assertOk('site_settings.check', existingSettings.error);

  if (!existingSettings.data) {
    const settingsRow = {
      id: 1,
      company_name: seed.settings.companyName,
      logo_url: seed.settings.logoUrl || null,
      favicon_url: seed.settings.faviconUrl || null,
      default_language: seed.settings.defaultLanguage === 'ar' ? 'ar' : 'fr',
      currency: seed.settings.currency || 'MAD',
      primary_whatsapp: seed.settings.primaryWhatsapp,
      secondary_whatsapp: seed.settings.secondaryWhatsapp || null,
      default_whatsapp_message_fr: seed.settings.defaultWhatsappMessageFr,
      default_whatsapp_message_ar: seed.settings.defaultWhatsappMessageAr,
      contact_email: seed.settings.contactEmail,
      notification_email: seed.settings.notificationEmail,
      send_customer_confirmation: Boolean(seed.settings.sendCustomerConfirmation),
      instagram_url: seed.settings.instagramUrl || '',
      facebook_url: seed.settings.facebookUrl || '',
      tiktok_url: seed.settings.tiktokUrl || '',
      address_fr: seed.settings.addressFr || '',
      address_ar: seed.settings.addressAr || '',
      top_bar_departure_fr: seed.settings.topBarDepartureFr,
      top_bar_departure_ar: seed.settings.topBarDepartureAr,
      top_bar_destinations_fr: seed.settings.topBarDestinationsFr,
      top_bar_destinations_ar: seed.settings.topBarDestinationsAr,
      seo_title_fr: seed.settings.seoTitleFr,
      seo_title_ar: seed.settings.seoTitleAr,
      seo_description_fr: seed.settings.seoDescriptionFr,
      seo_description_ar: seed.settings.seoDescriptionAr,
      seo_og_image: seed.settings.seoOgImage || null,
      footer_description_fr: seed.settings.footerDescriptionFr || '',
      footer_description_ar: seed.settings.footerDescriptionAr || '',
      updated_at: seed.settings.updatedAt || new Date().toISOString(),
    };
    if (!dryRun) {
      const { error } = await client
        .from('site_settings')
        .upsert(settingsRow, { onConflict: 'id', ignoreDuplicates: true });
      assertOk('site_settings.upsert', error);
      manifest.inserted.siteSettings = true;
      recordFingerprint(manifest, 'site_settings', '1', settingsRow);
    }
    recordInsert('site_settings');
  } else {
    recordSkip('site_settings');
  }

  // 3. trip_categories (double-key guard: slug OR id)
  const existingCatsRes = await client.from('trip_categories').select('id, slug');
  assertOk('trip_categories.list', existingCatsRes.error);
  const catIdBySlug = new Map<string, string>(
    (existingCatsRes.data || []).map((r) => [String(r.slug), String(r.id)]),
  );
  const existingCatIds = new Set((existingCatsRes.data || []).map((r) => String(r.id)));

  for (let idx = 0; idx < seed.categories.length; idx += 1) {
    const c = seed.categories[idx];
    const deterministicId = ensureUuid(c.id, 'category');
    if (catIdBySlug.has(c.slug)) {
      recordSkip('trip_categories');
      continue;
    }
    if (existingCatIds.has(deterministicId)) {
      // Seeded row had its slug renamed by admin — never collide on PK
      catIdBySlug.set(c.slug, deterministicId);
      recordSkip('trip_categories');
      continue;
    }
    const row = {
      id: deterministicId,
      slug: c.slug,
      name_fr: c.nameFr,
      name_ar: c.nameAr,
      icon: c.icon || 'compass',
      sort_order: typeof c.sortOrder === 'number' ? c.sortOrder : idx + 1,
      is_visible: c.isVisible !== false,
    };
    if (!dryRun) {
      const { error } = await client
        .from('trip_categories')
        .upsert(row, { onConflict: 'slug', ignoreDuplicates: true });
      assertOk(`trip_categories.${c.slug}`, error);
      manifest.inserted.categoryIds.push(deterministicId);
      recordFingerprint(manifest, 'trip_categories', deterministicId, row);
    }
    catIdBySlug.set(c.slug, deterministicId);
    existingCatIds.add(deterministicId);
    recordInsert('trip_categories');
  }

  // 4. destinations (double-key guard: slug OR id)
  const existingDestsRes = await client.from('destinations').select('id, slug');
  assertOk('destinations.list', existingDestsRes.error);
  const destIdBySlug = new Map<string, string>(
    (existingDestsRes.data || []).map((r) => [String(r.slug), String(r.id)]),
  );
  const existingDestIds = new Set((existingDestsRes.data || []).map((r) => String(r.id)));

  for (let idx = 0; idx < seed.destinations.length; idx += 1) {
    const d = seed.destinations[idx];
    const deterministicId = ensureUuid(d.id, 'destination');
    if (destIdBySlug.has(d.slug)) {
      recordSkip('destinations');
      continue;
    }
    if (existingDestIds.has(deterministicId)) {
      destIdBySlug.set(d.slug, deterministicId);
      recordSkip('destinations');
      continue;
    }
    const row = {
      id: deterministicId,
      slug: d.slug,
      region_key: d.regionKey || 'atlas',
      name_fr: d.nameFr,
      name_ar: d.nameAr,
      description_fr: d.descriptionFr || '',
      description_ar: d.descriptionAr || '',
      cover_image_url: d.coverImageUrl || '',
      is_published: d.isPublished !== false,
      sort_order: typeof d.sortOrder === 'number' ? d.sortOrder : idx + 1,
    };
    if (!dryRun) {
      const { error } = await client
        .from('destinations')
        .upsert(row, { onConflict: 'slug', ignoreDuplicates: true });
      assertOk(`destinations.${d.slug}`, error);
      manifest.inserted.destinationIds.push(deterministicId);
      recordFingerprint(manifest, 'destinations', deterministicId, row);
    }
    destIdBySlug.set(d.slug, deterministicId);
    existingDestIds.add(deterministicId);
    recordInsert('destinations');
  }

  // 5. departure_cities (double-key guard: normalized_name OR id)
  const existingCitiesRes = await client
    .from('departure_cities')
    .select('id, normalized_name');
  assertOk('departure_cities.list', existingCitiesRes.error);
  const cityIdByNorm = new Map<string, string>(
    (existingCitiesRes.data || []).map((r) => [String(r.normalized_name), String(r.id)]),
  );
  const existingCityIds = new Set((existingCitiesRes.data || []).map((r) => String(r.id)));
  const cityIdRemap = new Map<string, string>();

  for (const city of seed.departureCitiesLibrary) {
    const existingByNorm = cityIdByNorm.get(city.normalizedName);
    if (existingByNorm) {
      cityIdRemap.set(city.id, existingByNorm);
      recordSkip('departure_cities');
      continue;
    }
    if (existingCityIds.has(city.id)) {
      cityIdRemap.set(city.id, city.id);
      recordSkip('departure_cities');
      continue;
    }
    const row = {
      id: city.id,
      name: city.name,
      name_ar: city.nameAr || '',
      normalized_name: city.normalizedName,
      is_active: city.isActive !== false,
      sort_order: city.sortOrder,
      created_at: city.createdAt,
      updated_at: city.updatedAt,
    };
    if (!dryRun) {
      const { error } = await client
        .from('departure_cities')
        .upsert(row, { onConflict: 'normalized_name', ignoreDuplicates: true });
      assertOk(`departure_cities.${city.id}`, error);
      manifest.inserted.departureCityIds.push(city.id);
      recordFingerprint(manifest, 'departure_cities', city.id, row);
    }
    cityIdByNorm.set(city.normalizedName, city.id);
    existingCityIds.add(city.id);
    cityIdRemap.set(city.id, city.id);
    recordInsert('departure_cities');
  }

  // 6. departure_meeting_points (remapped city_id + recomputed normalized_key + double-key guard)
  const existingMpRes = await client
    .from('departure_meeting_points')
    .select('id, normalized_key');
  assertOk('departure_meeting_points.list', existingMpRes.error);
  const existingMpKeys = new Set(
    (existingMpRes.data || []).map((r) => String(r.normalized_key)),
  );
  const existingMpIds = new Set((existingMpRes.data || []).map((r) => String(r.id)));

  for (const mp of seed.meetingPointsLibrary) {
    const targetCityId = cityIdRemap.get(mp.cityId) || mp.cityId;
    const targetNormalizedKey = buildMeetingPointNormalizedKey(targetCityId, mp.name);
    if (
      existingMpKeys.has(targetNormalizedKey) ||
      existingMpKeys.has(mp.normalizedKey) ||
      existingMpIds.has(mp.id)
    ) {
      recordSkip('departure_meeting_points');
      continue;
    }
    const row = {
      id: mp.id,
      city_id: targetCityId,
      city_name: mp.cityName,
      name: mp.name,
      name_ar: mp.nameAr || '',
      default_time: mp.defaultTime || '',
      normalized_key: targetNormalizedKey,
      is_active: mp.isActive !== false,
      created_at: mp.createdAt,
      updated_at: mp.updatedAt,
    };
    if (!dryRun) {
      const { error } = await client
        .from('departure_meeting_points')
        .upsert(row, { onConflict: 'normalized_key', ignoreDuplicates: true });
      assertOk(`departure_meeting_points.${mp.id}`, error);
      manifest.inserted.meetingPointIds.push(mp.id);
      recordFingerprint(manifest, 'departure_meeting_points', mp.id, row);
    }
    existingMpKeys.add(targetNormalizedKey);
    existingMpIds.add(mp.id);
    recordInsert('departure_meeting_points');
  }

  // 7. trips + normalized children (double-key guard: slug OR id; never modify existing trips)
  const existingTripsRes = await client.from('trips').select('id, slug');
  assertOk('trips.list', existingTripsRes.error);
  const tripIdBySlug = new Map<string, string>(
    (existingTripsRes.data || []).map((r) => [String(r.slug), String(r.id)]),
  );
  const existingTripIds = new Set((existingTripsRes.data || []).map((r) => String(r.id)));
  const tripIdRemap = new Map<string, string>();
  const tripExtensions: Record<string, unknown> = {};

  for (const trip of seed.trips) {
    const deterministicTripId = ensureUuid(trip.id, 'trip');
    const existingBySlug = tripIdBySlug.get(trip.slug);
    const alreadyExists = Boolean(existingBySlug || existingTripIds.has(deterministicTripId));
    const resolvedTripId = existingBySlug || deterministicTripId;
    tripIdRemap.set(trip.id, resolvedTripId);

    tripExtensions[resolvedTripId] = {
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
    };

    if (alreadyExists) {
      recordSkip('trips');
      continue;
    }

    const nextDeparture =
      trip.nextDepartureDate && /^\d{4}-\d{2}-\d{2}$/.test(trip.nextDepartureDate)
        ? trip.nextDepartureDate
        : null;

    const tripRow = {
      id: resolvedTripId,
      slug: trip.slug,
      category_id: catIdBySlug.get(trip.categorySlug) || null,
      destination_id: destIdBySlug.get(trip.destinationSlug) || null,
      region_key: trip.regionKey || 'atlas',
      status: trip.status === 'published' ? 'published' : 'draft',
      is_featured: Boolean(trip.isFeatured),
      is_popular: Boolean(trip.isPopular),
      is_available: trip.isAvailable !== false,
      next_departure_date: nextDeparture,
      image_display_mode: trip.imageDisplayMode === 'contain' ? 'contain' : 'cover',
      title_fr: trip.titleFr,
      title_ar: trip.titleAr,
      location_label_fr: trip.locationLabelFr,
      location_label_ar: trip.locationLabelAr,
      short_description_fr: trip.shortDescriptionFr,
      short_description_ar: trip.shortDescriptionAr,
      full_description_fr: trip.fullDescriptionFr,
      full_description_ar: trip.fullDescriptionAr,
      duration_fr: trip.durationFr,
      duration_ar: trip.durationAr,
      departure_frequency_fr: trip.departureFrequencyFr,
      departure_frequency_ar: trip.departureFrequencyAr,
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
      cover_image_url: trip.coverImageUrl,
      thumbnail_url: trip.thumbnailUrl || trip.coverImageUrl,
      whatsapp_number_slot: trip.whatsappSlot === 'secondary' ? 'secondary' : 'primary',
      seo_title_fr: trip.seoTitleFr || '',
      seo_title_ar: trip.seoTitleAr || '',
      seo_description_fr: trip.seoDescriptionFr || '',
      seo_description_ar: trip.seoDescriptionAr || '',
      view_count: Number(trip.viewCount) || 0,
      sort_order: Number(trip.sortOrder) || 0,
      created_at: trip.createdAt || new Date().toISOString(),
      updated_at: trip.updatedAt || new Date().toISOString(),
    };

    if (!dryRun) {
      const { error: tripErr } = await client
        .from('trips')
        .upsert(tripRow, { onConflict: 'slug', ignoreDuplicates: true });
      assertOk(`trips.${trip.slug}`, tripErr);

      manifest.inserted.tripIds.push(resolvedTripId);
      recordFingerprint(manifest, 'trips', resolvedTripId, tripRow);

      const childIds = await insertTripChildren(client, resolvedTripId, trip, assertOk);
      manifest.inserted.tripChildren[resolvedTripId] = childIds;
    }

    tripIdBySlug.set(trip.slug, resolvedTripId);
    existingTripIds.add(resolvedTripId);
    recordInsert('trips');
    recordInsert('trip_pricing_options', (trip.pricingOptions || []).length);
    recordInsert('trip_itinerary_days', (trip.itinerary || []).length);
    recordInsert('trip_inclusions', Math.max(trip.inclusionsFr?.length || 0, trip.inclusionsAr?.length || 0));
    recordInsert('trip_exclusions', Math.max(trip.exclusionsFr?.length || 0, trip.exclusionsAr?.length || 0));
    recordInsert('trip_images', (trip.gallery || []).length);
  }

  // 8. homepage_travel_sections + homepage_travel_section_trips (double-key guard: slug OR id)
  const existingSecRes = await client.from('homepage_travel_sections').select('id, slug');
  assertOk('homepage_travel_sections.list', existingSecRes.error);
  const secIdBySlug = new Map<string, string>(
    (existingSecRes.data || []).map((r) => [String(r.slug), String(r.id)]),
  );
  const existingSecIds = new Set((existingSecRes.data || []).map((r) => String(r.id)));

  for (const sec of seed.travelSections) {
    const deterministicSecId = ensureUuid(sec.id, 'travel_section');
    const existingBySlug = secIdBySlug.get(sec.slug);
    const alreadyExists = Boolean(existingBySlug || existingSecIds.has(deterministicSecId));
    const secId = existingBySlug || deterministicSecId;

    if (alreadyExists) {
      recordSkip('homepage_travel_sections');
      continue;
    }

    const secRow = {
      id: secId,
      slug: sec.slug,
      title_fr: sec.titleFr,
      title_ar: sec.titleAr,
      subtitle_fr: sec.subtitleFr || '',
      subtitle_ar: sec.subtitleAr || '',
      is_active: sec.isActive !== false,
      sort_order: Number(sec.sortOrder) || 0,
      sort_mode: sec.sortMode || 'manual',
      max_visible: Math.max(1, Math.min(24, Number(sec.maxVisible) || 8)),
      show_view_all: sec.showViewAll !== false,
      view_all_label_fr: sec.viewAllLabelFr || 'Voir tous les voyages',
      view_all_label_ar: sec.viewAllLabelAr || 'عرض جميع الرحلات',
      view_all_href: sec.viewAllHref || '/sejours',
      scroll_direction: sec.scrollDirection === 'rtl' ? 'rtl' : 'ltr',
      autoplay_enabled: sec.autoplayEnabled !== false,
      autoplay_speed: Math.max(1500, Math.min(15000, Number(sec.autoplaySpeed) || 4200)),
      card_image_fit: sec.cardImageFit || 'auto',
      presentation: sec.presentation === 'featured_highlight' ? 'featured_highlight' : 'standard',
      background_color: sec.backgroundColor || '',
      view_count: Number(sec.viewCount) || 0,
      created_at: sec.createdAt || new Date().toISOString(),
      updated_at: sec.updatedAt || new Date().toISOString(),
    };

    if (!dryRun) {
      const { error } = await client
        .from('homepage_travel_sections')
        .upsert(secRow, { onConflict: 'slug', ignoreDuplicates: true });
      assertOk(`homepage_travel_sections.${sec.slug}`, error);
      manifest.inserted.travelSectionIds.push(secId);
      recordFingerprint(manifest, 'homepage_travel_sections', secId, secRow);
    }

    secIdBySlug.set(sec.slug, secId);
    existingSecIds.add(secId);
    recordInsert('homepage_travel_sections');

    const mappedTrips = Array.from(
      new Set(
        (sec.tripIds || [])
          .map((oldId) => tripIdRemap.get(oldId) || ensureUuid(oldId, 'trip'))
          .filter(Boolean),
      ),
    );
    if (mappedTrips.length > 0) {
      if (!dryRun) {
        const { error: linkErr } = await client
          .from('homepage_travel_section_trips')
          .upsert(
            mappedTrips.map((tid, idx) => ({
              section_id: secId,
              trip_id: tid,
              sort_order: idx + 1,
            })),
            { onConflict: 'section_id,trip_id', ignoreDuplicates: true },
          );
        assertOk(`homepage_travel_section_trips.${sec.slug}`, linkErr);
        manifest.inserted.travelSectionTripLinks[secId] = mappedTrips;
      }
      recordInsert('homepage_travel_section_trips', mappedTrips.length);
    }
  }

  // 9. team_members (deterministic UUID)
  const existingTeamRes = await client.from('team_members').select('id');
  assertOk('team_members.list', existingTeamRes.error);
  const existingTeamIds = new Set((existingTeamRes.data || []).map((r) => String(r.id)));

  for (let idx = 0; idx < seed.team.length; idx += 1) {
    const m = seed.team[idx];
    const id = ensureUuid(m.id, 'team');
    if (existingTeamIds.has(id)) {
      recordSkip('team_members');
      continue;
    }
    const row = {
      id,
      full_name: m.fullName,
      role_fr: m.roleFr,
      role_ar: m.roleAr,
      bio_fr: m.bioFr,
      bio_ar: m.bioAr,
      photo_url: m.photoUrl || null,
      instagram_url: m.instagramUrl || null,
      is_published: m.isPublished !== false,
      sort_order: typeof m.sortOrder === 'number' ? m.sortOrder : idx + 1,
    };
    if (!dryRun) {
      const { error } = await client
        .from('team_members')
        .upsert(row, { onConflict: 'id', ignoreDuplicates: true });
      assertOk(`team_members.${m.id}`, error);
      manifest.inserted.teamIds.push(id);
      recordFingerprint(manifest, 'team_members', id, row);
    }
    recordInsert('team_members');
  }

  // 10. testimonials (deterministic UUID)
  const existingRevRes = await client.from('testimonials').select('id');
  assertOk('testimonials.list', existingRevRes.error);
  const existingRevIds = new Set((existingRevRes.data || []).map((r) => String(r.id)));

  for (const t of seed.testimonials) {
    const id = ensureUuid(t.id, 'testimonial');
    if (existingRevIds.has(id)) {
      recordSkip('testimonials');
      continue;
    }
    const row = {
      id,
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
    };
    if (!dryRun) {
      const { error } = await client
        .from('testimonials')
        .upsert(row, { onConflict: 'id', ignoreDuplicates: true });
      assertOk(`testimonials.${t.id}`, error);
      manifest.inserted.testimonialIds.push(id);
      recordFingerprint(manifest, 'testimonials', id, row);
    }
    recordInsert('testimonials');
  }

  // 11. faq_items (deterministic UUID)
  const existingFaqRes = await client.from('faq_items').select('id');
  assertOk('faq_items.list', existingFaqRes.error);
  const existingFaqIds = new Set((existingFaqRes.data || []).map((r) => String(r.id)));

  for (let idx = 0; idx < seed.faqs.length; idx += 1) {
    const f = seed.faqs[idx];
    const id = ensureUuid(f.id, 'faq');
    if (existingFaqIds.has(id)) {
      recordSkip('faq_items');
      continue;
    }
    const row = {
      id,
      question_fr: f.questionFr,
      question_ar: f.questionAr,
      answer_fr: f.answerFr,
      answer_ar: f.answerAr,
      is_published: f.isPublished !== false,
      sort_order: typeof f.sortOrder === 'number' ? f.sortOrder : idx + 1,
    };
    if (!dryRun) {
      const { error } = await client
        .from('faq_items')
        .upsert(row, { onConflict: 'id', ignoreDuplicates: true });
      assertOk(`faq_items.${f.id}`, error);
      manifest.inserted.faqIds.push(id);
      recordFingerprint(manifest, 'faq_items', id, row);
    }
    recordInsert('faq_items');
  }

  // 12. gallery_items (deterministic UUID)
  const existingGalRes = await client.from('gallery_items').select('id');
  assertOk('gallery_items.list', existingGalRes.error);
  const existingGalIds = new Set((existingGalRes.data || []).map((r) => String(r.id)));
  const galleryMetrics: Record<string, { likesCount: number | null; commentsCount: number | null }> = {};

  for (let idx = 0; idx < seed.gallery.length; idx += 1) {
    const g = seed.gallery[idx];
    const id = ensureUuid(g.id, 'gallery');
    galleryMetrics[id] = {
      likesCount: g.likesCount ?? null,
      commentsCount: g.commentsCount ?? null,
    };
    if (existingGalIds.has(id)) {
      recordSkip('gallery_items');
      continue;
    }
    const row = {
      id,
      image_url: g.imageUrl,
      thumbnail_url: g.thumbnailUrl || g.imageUrl,
      caption_fr: g.captionFr || '',
      caption_ar: g.captionAr || '',
      instagram_link: g.instagramLink || '',
      is_published: g.isPublished !== false,
      sort_order: typeof g.sortOrder === 'number' ? g.sortOrder : idx + 1,
    };
    if (!dryRun) {
      const { error } = await client
        .from('gallery_items')
        .upsert(row, { onConflict: 'id', ignoreDuplicates: true });
      assertOk(`gallery_items.${g.id}`, error);
      manifest.inserted.galleryIds.push(id);
      recordFingerprint(manifest, 'gallery_items', id, row);
    }
    recordInsert('gallery_items');
  }

  // 13. legal_pages (natural key: slug)
  const existingLegalRes = await client.from('legal_pages').select('slug');
  assertOk('legal_pages.list', existingLegalRes.error);
  const existingLegalSlugs = new Set((existingLegalRes.data || []).map((r) => String(r.slug)));

  for (const p of seed.legalPages) {
    if (existingLegalSlugs.has(p.slug)) {
      recordSkip('legal_pages');
      continue;
    }
    const row = {
      slug: p.slug,
      title_fr: p.titleFr,
      title_ar: p.titleAr,
      content_fr: p.contentFr,
      content_ar: p.contentAr,
      updated_at: p.updatedAt || new Date().toISOString(),
    };
    if (!dryRun) {
      const { error } = await client
        .from('legal_pages')
        .upsert(row, { onConflict: 'slug', ignoreDuplicates: true });
      assertOk(`legal_pages.${p.slug}`, error);
      manifest.inserted.legalPageSlugs.push(p.slug);
      recordFingerprint(manifest, 'legal_pages', p.slug, row);
    }
    recordInsert('legal_pages');
  }

  // 14. email_templates (natural key: key)
  const existingTplRes = await client.from('email_templates').select('key');
  assertOk('email_templates.list', existingTplRes.error);
  const existingTplKeys = new Set((existingTplRes.data || []).map((r) => String(r.key)));
  const emailEntries = [
    { key: 'agencyBooking', ...seed.emailTemplates.agencyBooking },
    { key: 'customerConfirmation', ...seed.emailTemplates.customerConfirmation },
    { key: 'privateQuote', ...seed.emailTemplates.privateQuote },
  ];

  for (const tpl of emailEntries) {
    if (existingTplKeys.has(tpl.key)) {
      recordSkip('email_templates');
      continue;
    }
    const row = {
      key: tpl.key,
      subject_fr: tpl.subjectFr,
      subject_ar: tpl.subjectAr,
      body_fr: tpl.bodyFr,
      body_ar: tpl.bodyAr,
      updated_at: seed.emailTemplates.updatedAt || new Date().toISOString(),
    };
    if (!dryRun) {
      const { error } = await client
        .from('email_templates')
        .upsert(row, { onConflict: 'key', ignoreDuplicates: true });
      assertOk(`email_templates.${tpl.key}`, error);
      manifest.inserted.emailTemplateKeys.push(tpl.key);
      recordFingerprint(manifest, 'email_templates', tpl.key, row);
    }
    recordInsert('email_templates');
  }

  // 15. media_assets (always uses the complete 17 editorial image catalog in both dry-run and normal mode)
  const existingMediaRes = await client.from('media_assets').select('id');
  assertOk('media_assets.list', existingMediaRes.error);
  const existingMediaIds = new Set((existingMediaRes.data || []).map((r) => String(r.id)));

  for (const m of editorialMediaRows) {
    const id = ensureUuid(m.id, 'media');
    if (existingMediaIds.has(id)) {
      recordSkip('media_assets');
      continue;
    }
    const row = {
      id,
      file_name: m.fileName,
      storage_path: m.storagePath,
      public_url: m.publicUrl,
      thumbnail_url: m.thumbnailUrl || m.publicUrl,
      folder: m.folder,
      alt_fr: m.altFr || '',
      alt_ar: m.altAr || '',
      mime_type: m.mimeType,
      size_bytes: m.sizeBytes,
      width: m.width || null,
      height: m.height || null,
      sha256_hash: m.sha256Hash || null,
      created_at: m.createdAt || new Date().toISOString(),
    };
    if (!dryRun) {
      const { error } = await client
        .from('media_assets')
        .upsert(row, { onConflict: 'id', ignoreDuplicates: true });
      assertOk(`media_assets.${m.fileName}`, error);
      manifest.inserted.mediaIds.push(id);
      recordFingerprint(manifest, 'media_assets', id, row);
    }
    recordInsert('media_assets');
  }

  // 16. homepage_sections (double-key guard: section_key OR id)
  const existingHpSecRes = await client.from('homepage_sections').select('id, section_key');
  assertOk('homepage_sections.list', existingHpSecRes.error);
  const existingHpSecKeys = new Set(
    (existingHpSecRes.data || []).map((r) => String(r.section_key)),
  );
  const existingHpSecIds = new Set((existingHpSecRes.data || []).map((r) => String(r.id)));
  const visibilityMap = (seed.homepage.sectionVisibility || {}) as Record<string, boolean>;

  for (let idx = 0; idx < seed.homepage.sectionOrder.length; idx += 1) {
    const key = seed.homepage.sectionOrder[idx];
    const id = ensureUuid(key, 'homepage_section');
    if (existingHpSecKeys.has(key) || existingHpSecIds.has(id)) {
      recordSkip('homepage_sections');
      continue;
    }
    const row = {
      id,
      section_key: key,
      is_visible: visibilityMap[key] !== false,
      sort_order: idx + 1,
      content_fr: {},
      content_ar: {},
      updated_at: new Date().toISOString(),
    };
    if (!dryRun) {
      const { error } = await client
        .from('homepage_sections')
        .upsert(row, { onConflict: 'section_key', ignoreDuplicates: true });
      assertOk(`homepage_sections.${key}`, error);
      manifest.inserted.homepageSectionKeys.push(key);
      recordFingerprint(manifest, 'homepage_sections', key, row);
    }
    recordInsert('homepage_sections');
  }

  // 17. site_cms_modules (natural key: module_key; never overwrite existing modules)
  const existingModsRes = await client.from('site_cms_modules').select('module_key');
  assertOk('site_cms_modules.list', existingModsRes.error);
  const existingModKeys = new Set((existingModsRes.data || []).map((r) => String(r.module_key)));

  const cmsModules: Array<{ key: string; payload: unknown }> = [
    {
      key: 'settings_extra',
      payload: {
        availableLanguages: seed.settings.availableLanguages || ['fr', 'ar'],
        departureCities: seed.settings.departureCities || DEFAULT_DEPARTURE_CITIES,
      },
    },
    { key: 'homepage_config', payload: seed.homepage },
    { key: 'header_nav', payload: seed.headerNav },
    { key: 'image_optimization', payload: seed.imageOptimization },
    { key: 'regions', payload: seed.regions },
    { key: 'trip_extensions', payload: tripExtensions },
    { key: 'gallery_metrics', payload: galleryMetrics },
    {
      key: 'analytics_meta',
      payload: { totalVisits: 0, featuredSectionSeeded: true },
    },
  ];

  for (const mod of cmsModules) {
    if (existingModKeys.has(mod.key)) {
      recordSkip('site_cms_modules');
      continue;
    }
    const row = {
      module_key: mod.key,
      payload: mod.payload,
      updated_at: new Date().toISOString(),
    };
    if (!dryRun) {
      const { error } = await client
        .from('site_cms_modules')
        .upsert(row, { onConflict: 'module_key', ignoreDuplicates: true });
      assertOk(`site_cms_modules.${mod.key}`, error);
      manifest.inserted.cmsModuleKeys.push(mod.key);
      recordFingerprint(manifest, 'site_cms_modules', mod.key, row);
    }
    recordInsert('site_cms_modules');
  }

  manifest.status = 'completed';
  manifest.updatedAt = new Date().toISOString();

  return {
    dryRun,
    storageMode,
    bucket,
    bucketPreflight,
    uploadedImages,
    existingImages,
    warnings,
    insertedCounts,
    skippedCounts,
    manifest,
  };
}

async function insertTripChildren(
  client: SupabaseClient,
  tripId: string,
  trip: Trip,
  assertOk: (step: string, error: { message?: string; code?: string } | null | undefined) => void,
): Promise<TripChildManifestIds> {
  const childIds: TripChildManifestIds = {
    pricingOptionIds: [],
    itineraryDayIds: [],
    inclusionIds: [],
    exclusionIds: [],
    tripImageIds: [],
  };

  if ((trip.pricingOptions || []).length > 0) {
    const rows = trip.pricingOptions.map((opt, idx) => {
      const id = ensureUuid(opt.id, `pricing:${tripId}:${idx}`);
      childIds.pricingOptionIds.push(id);
      return {
        id,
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
      };
    });
    const res = await client
      .from('trip_pricing_options')
      .upsert(rows, { onConflict: 'id', ignoreDuplicates: true });
    assertOk(`trip_pricing_options.${trip.slug}`, res.error);
  }

  if ((trip.itinerary || []).length > 0) {
    const rows = trip.itinerary.map((day, idx) => {
      const id = ensureUuid(`${tripId}:day:${day.dayNumber || idx + 1}`, 'trip_day');
      childIds.itineraryDayIds.push(id);
      return {
        id,
        trip_id: tripId,
        day_number: Math.max(1, Number(day.dayNumber) || idx + 1),
        title_fr: day.titleFr || '',
        title_ar: day.titleAr || '',
        description_fr: day.descriptionFr || '',
        description_ar: day.descriptionAr || '',
      };
    });
    const res = await client
      .from('trip_itinerary_days')
      .upsert(rows, { onConflict: 'id', ignoreDuplicates: true });
    assertOk(`trip_itinerary_days.${trip.slug}`, res.error);
  }

  const maxInc = Math.max(trip.inclusionsFr?.length || 0, trip.inclusionsAr?.length || 0);
  if (maxInc > 0) {
    const rows = Array.from({ length: maxInc }, (_, idx) => {
      const id = ensureUuid(`${tripId}:inc:${idx + 1}`, 'trip_inc');
      childIds.inclusionIds.push(id);
      return {
        id,
        trip_id: tripId,
        text_fr: trip.inclusionsFr?.[idx] || '',
        text_ar: trip.inclusionsAr?.[idx] || '',
        sort_order: idx + 1,
      };
    });
    const res = await client
      .from('trip_inclusions')
      .upsert(rows, { onConflict: 'id', ignoreDuplicates: true });
    assertOk(`trip_inclusions.${trip.slug}`, res.error);
  }

  const maxExc = Math.max(trip.exclusionsFr?.length || 0, trip.exclusionsAr?.length || 0);
  if (maxExc > 0) {
    const rows = Array.from({ length: maxExc }, (_, idx) => {
      const id = ensureUuid(`${tripId}:exc:${idx + 1}`, 'trip_exc');
      childIds.exclusionIds.push(id);
      return {
        id,
        trip_id: tripId,
        text_fr: trip.exclusionsFr?.[idx] || '',
        text_ar: trip.exclusionsAr?.[idx] || '',
        sort_order: idx + 1,
      };
    });
    const res = await client
      .from('trip_exclusions')
      .upsert(rows, { onConflict: 'id', ignoreDuplicates: true });
    assertOk(`trip_exclusions.${trip.slug}`, res.error);
  }

  if ((trip.gallery || []).length > 0) {
    const rows = trip.gallery.map((img, idx) => {
      const id = ensureUuid(img.id, `trip_img:${tripId}:${idx}`);
      childIds.tripImageIds.push(id);
      return {
        id,
        trip_id: tripId,
        url: img.url,
        thumbnail_url: img.thumbnailUrl || img.url,
        alt_fr: img.altFr || '',
        alt_ar: img.altAr || '',
        sort_order: idx + 1,
      };
    });
    const res = await client
      .from('trip_images')
      .upsert(rows, { onConflict: 'id', ignoreDuplicates: true });
    assertOk(`trip_images.${trip.slug}`, res.error);
  }

  return childIds;
}

// ============================================================================
// Ownership-Verified, Post-Seed-Safe Rollback
// ============================================================================

function validateManifestForRollback(manifest: unknown): RestoreManifest {
  if (!manifest || typeof manifest !== 'object') {
    throw new Error('[rollback] Invalid manifest: expected a JSON object.');
  }
  const m = manifest as Partial<RestoreManifest>;
  if (m.version !== 2 || !m.inserted || typeof m.inserted !== 'object' || !m.fingerprints || typeof m.fingerprints !== 'object') {
    throw new Error(
      '[rollback] Refused: manifest does not contain v2 ownership fingerprints. Rollback never deletes records whose seed ownership cannot be verified.',
    );
  }
  if (typeof m.bucket !== 'string' || !m.bucket.trim()) {
    throw new Error('[rollback] Invalid manifest: missing bucket name.');
  }
  return m as RestoreManifest;
}

function assertRollbackOk(
  step: string,
  error: { message?: string; code?: string } | null | undefined,
): void {
  if (!error) return;
  throw new Error(`[rollback:${step}] ${error.code || 'ERROR'}: ${error.message || 'Unknown error'}`);
}

/**
 * Safely reverses ONLY unmodified, unreferenced records whose seed ownership is
 * cryptographically verified via SHA-256 content fingerprints in the manifest.
 *
 * Guarantees:
 * - Never deletes any customer booking (`booking_requests`) or detaches `booking_requests.trip_id`.
 * - Never deletes any seeded row modified by an administrator after seeding.
 * - Never deletes any seeded trip with post-seed child rows (pricing/itinerary/inclusions/exclusions/images).
 * - Never deletes any seeded city, category, destination, or travel section referenced by post-seed admin data.
 * - Never deletes any Storage file still referenced by a remaining DB row, and strictly reports Storage errors.
 */
export async function rollbackSeedFromManifest(
  client: SupabaseClient,
  rawManifest: RestoreManifest,
): Promise<RollbackReport> {
  const manifest = validateManifestForRollback(rawManifest);
  const { inserted, fingerprints } = manifest;

  const report: RollbackReport = {
    deletedCounts: {},
    protectedRecords: [],
    skippedMissing: {},
    removedStoragePaths: [],
    protectedStoragePaths: [],
    storageErrors: [],
  };

  const addDeleted = (table: string, count = 1) => {
    report.deletedCounts[table] = (report.deletedCounts[table] || 0) + count;
  };
  const addProtected = (table: string, key: string, reason: string) => {
    report.protectedRecords.push({ table, key, reason });
  };
  const addMissing = (table: string, count = 1) => {
    report.skippedMissing[table] = (report.skippedMissing[table] || 0) + count;
  };

  const isOwnedAndUnmodified = (
    table: string,
    key: string,
    currentRow: Record<string, unknown>,
  ): { ok: true } | { ok: false; reason: string } => {
    const expectedHash = fingerprints[table]?.[key];
    if (!expectedHash) {
      return { ok: false, reason: 'ownership_unverified_missing_fingerprint' };
    }
    const actualHash = computeRowFingerprint(table, currentRow);
    if (actualHash !== expectedHash) {
      return { ok: false, reason: 'modified_after_seed' };
    }
    return { ok: true };
  };

  const manifestTripIdSet = new Set(inserted.tripIds || []);
  const manifestMeetingPointIdSet = new Set(inserted.meetingPointIds || []);

  // 1. Evaluate & delete safe homepage_travel_sections (protect modified sections or sections with post-seed trip links)
  if ((inserted.travelSectionIds || []).length > 0) {
    const secRes = await client
      .from('homepage_travel_sections')
      .select('*')
      .in('id', inserted.travelSectionIds);
    assertRollbackOk('homepage_travel_sections.fetch', secRes.error);
    const secById = new Map<string, Record<string, unknown>>(
      (secRes.data || []).map((r) => [String(r.id), r as Record<string, unknown>]),
    );

    const linksRes = await client
      .from('homepage_travel_section_trips')
      .select('section_id, trip_id')
      .in('section_id', inserted.travelSectionIds);
    assertRollbackOk('homepage_travel_section_trips.fetch', linksRes.error);
    const linksBySec = new Map<string, string[]>();
    for (const l of linksRes.data || []) {
      const sid = String(l.section_id);
      const arr = linksBySec.get(sid) || [];
      arr.push(String(l.trip_id));
      linksBySec.set(sid, arr);
    }

    const deletableSecIds: string[] = [];
    for (const secId of inserted.travelSectionIds) {
      const row = secById.get(secId);
      if (!row) {
        addMissing('homepage_travel_sections');
        continue;
      }
      const own = isOwnedAndUnmodified('homepage_travel_sections', secId, row);
      if (!own.ok) {
        addProtected('homepage_travel_sections', secId, own.reason);
        continue;
      }
      const allowedLinks = new Set(inserted.travelSectionTripLinks?.[secId] || []);
      const currentLinks = linksBySec.get(secId) || [];
      const hasPostSeedLink = currentLinks.some((tid) => !allowedLinks.has(tid));
      if (hasPostSeedLink) {
        addProtected('homepage_travel_sections', secId, 'contains_post_seed_trip_links');
        continue;
      }
      deletableSecIds.push(secId);
    }

    if (deletableSecIds.length > 0) {
      const del = await client
        .from('homepage_travel_sections')
        .delete()
        .in('id', deletableSecIds);
      assertRollbackOk('homepage_travel_sections.delete', del.error);
      addDeleted('homepage_travel_sections', deletableSecIds.length);
    }
  }

  // 2. Evaluate & delete safe trips (protect trips referenced by bookings, modified after seed, or with post-seed children)
  const deletedTripIdSet = new Set<string>();
  if ((inserted.tripIds || []).length > 0) {
    const tripsRes = await client.from('trips').select('*').in('id', inserted.tripIds);
    assertRollbackOk('trips.fetch', tripsRes.error);
    const tripById = new Map<string, Record<string, unknown>>(
      (tripsRes.data || []).map((r) => [String(r.id), r as Record<string, unknown>]),
    );

    // Check customer bookings referencing any seeded trip
    const bookingsRes = await client
      .from('booking_requests')
      .select('id, trip_id')
      .in('trip_id', inserted.tripIds);
    assertRollbackOk('booking_requests.check', bookingsRes.error);
    const bookedTripIds = new Set(
      (bookingsRes.data || []).map((b) => String(b.trip_id || '')).filter(Boolean),
    );

    // Check child rows across all 5 child tables to detect post-seed admin additions
    const [pricingRes, daysRes, incRes, excRes, imgRes] = await Promise.all([
      client.from('trip_pricing_options').select('id, trip_id').in('trip_id', inserted.tripIds),
      client.from('trip_itinerary_days').select('id, trip_id').in('trip_id', inserted.tripIds),
      client.from('trip_inclusions').select('id, trip_id').in('trip_id', inserted.tripIds),
      client.from('trip_exclusions').select('id, trip_id').in('trip_id', inserted.tripIds),
      client.from('trip_images').select('id, trip_id').in('trip_id', inserted.tripIds),
    ]);
    assertRollbackOk('trip_pricing_options.check', pricingRes.error);
    assertRollbackOk('trip_itinerary_days.check', daysRes.error);
    assertRollbackOk('trip_inclusions.check', incRes.error);
    assertRollbackOk('trip_exclusions.check', excRes.error);
    assertRollbackOk('trip_images.check', imgRes.error);

    const groupByTrip = (rows: Array<{ id: unknown; trip_id: unknown }> | null) => {
      const m = new Map<string, string[]>();
      for (const r of rows || []) {
        const tid = String(r.trip_id);
        const list = m.get(tid) || [];
        list.push(String(r.id));
        m.set(tid, list);
      }
      return m;
    };

    const pricingByTrip = groupByTrip(pricingRes.data);
    const daysByTrip = groupByTrip(daysRes.data);
    const incByTrip = groupByTrip(incRes.data);
    const excByTrip = groupByTrip(excRes.data);
    const imgByTrip = groupByTrip(imgRes.data);

    const deletableTripIds: string[] = [];
    for (const tripId of inserted.tripIds) {
      const row = tripById.get(tripId);
      if (!row) {
        addMissing('trips');
        continue;
      }
      if (bookedTripIds.has(tripId)) {
        addProtected('trips', tripId, 'referenced_by_booking_requests');
        continue;
      }
      const own = isOwnedAndUnmodified('trips', tripId, row);
      if (!own.ok) {
        addProtected('trips', tripId, own.reason);
        continue;
      }

      const expectedChildren = inserted.tripChildren?.[tripId];
      if (!expectedChildren) {
        addProtected('trips', tripId, 'ownership_unverified_missing_children_manifest');
        continue;
      }

      const hasExtraChild =
        (pricingByTrip.get(tripId) || []).some((id) => !expectedChildren.pricingOptionIds.includes(id)) ||
        (daysByTrip.get(tripId) || []).some((id) => !expectedChildren.itineraryDayIds.includes(id)) ||
        (incByTrip.get(tripId) || []).some((id) => !expectedChildren.inclusionIds.includes(id)) ||
        (excByTrip.get(tripId) || []).some((id) => !expectedChildren.exclusionIds.includes(id)) ||
        (imgByTrip.get(tripId) || []).some((id) => !expectedChildren.tripImageIds.includes(id));

      if (hasExtraChild) {
        addProtected('trips', tripId, 'has_post_seed_admin_child_records');
        continue;
      }

      deletableTripIds.push(tripId);
    }

    if (deletableTripIds.length > 0) {
      const del = await client.from('trips').delete().in('id', deletableTripIds);
      assertRollbackOk('trips.delete', del.error);
      for (const id of deletableTripIds) deletedTripIdSet.add(id);
      addDeleted('trips', deletableTripIds.length);
    }
  }

  // 3. Evaluate & delete safe departure_meeting_points
  const deletedMeetingPointIdSet = new Set<string>();
  if ((inserted.meetingPointIds || []).length > 0) {
    const mpRes = await client
      .from('departure_meeting_points')
      .select('*')
      .in('id', inserted.meetingPointIds);
    assertRollbackOk('departure_meeting_points.fetch', mpRes.error);
    const mpById = new Map<string, Record<string, unknown>>(
      (mpRes.data || []).map((r) => [String(r.id), r as Record<string, unknown>]),
    );

    // Check if any booking references a seeded meeting point
    const mpBookingsRes = await client
      .from('booking_requests')
      .select('id, meeting_point_id')
      .in('meeting_point_id', inserted.meetingPointIds);
    assertRollbackOk('booking_requests.mp_check', mpBookingsRes.error);
    const bookedMpIds = new Set(
      (mpBookingsRes.data || []).map((b) => String(b.meeting_point_id || '')).filter(Boolean),
    );

    const deletableMpIds: string[] = [];
    for (const mpId of inserted.meetingPointIds) {
      const row = mpById.get(mpId);
      if (!row) {
        addMissing('departure_meeting_points');
        continue;
      }
      if (bookedMpIds.has(mpId)) {
        addProtected('departure_meeting_points', mpId, 'referenced_by_booking_requests');
        continue;
      }
      const own = isOwnedAndUnmodified('departure_meeting_points', mpId, row);
      if (!own.ok) {
        addProtected('departure_meeting_points', mpId, own.reason);
        continue;
      }
      deletableMpIds.push(mpId);
    }

    if (deletableMpIds.length > 0) {
      const del = await client
        .from('departure_meeting_points')
        .delete()
        .in('id', deletableMpIds);
      assertRollbackOk('departure_meeting_points.delete', del.error);
      for (const id of deletableMpIds) deletedMeetingPointIdSet.add(id);
      addDeleted('departure_meeting_points', deletableMpIds.length);
    }
  }

  // 4. Evaluate & delete safe departure_cities (protect if ANY meeting point still references city_id)
  if ((inserted.departureCityIds || []).length > 0) {
    const citiesRes = await client
      .from('departure_cities')
      .select('*')
      .in('id', inserted.departureCityIds);
    assertRollbackOk('departure_cities.fetch', citiesRes.error);
    const cityById = new Map<string, Record<string, unknown>>(
      (citiesRes.data || []).map((r) => [String(r.id), r as Record<string, unknown>]),
    );

    const remainingMpRes = await client
      .from('departure_meeting_points')
      .select('id, city_id')
      .in('city_id', inserted.departureCityIds);
    assertRollbackOk('departure_meeting_points.city_check', remainingMpRes.error);
    const citiesWithRemainingMp = new Set(
      (remainingMpRes.data || [])
        .filter((r) => !deletedMeetingPointIdSet.has(String(r.id)) || !manifestMeetingPointIdSet.has(String(r.id)))
        .map((r) => String(r.city_id)),
    );

    const deletableCityIds: string[] = [];
    for (const cityId of inserted.departureCityIds) {
      const row = cityById.get(cityId);
      if (!row) {
        addMissing('departure_cities');
        continue;
      }
      if (citiesWithRemainingMp.has(cityId)) {
        addProtected('departure_cities', cityId, 'referenced_by_remaining_meeting_points');
        continue;
      }
      const own = isOwnedAndUnmodified('departure_cities', cityId, row);
      if (!own.ok) {
        addProtected('departure_cities', cityId, own.reason);
        continue;
      }
      deletableCityIds.push(cityId);
    }

    if (deletableCityIds.length > 0) {
      const del = await client.from('departure_cities').delete().in('id', deletableCityIds);
      assertRollbackOk('departure_cities.delete', del.error);
      addDeleted('departure_cities', deletableCityIds.length);
    }
  }

  // 5. Evaluate & delete safe destinations (protect if ANY remaining trip references destination_id)
  if ((inserted.destinationIds || []).length > 0) {
    const destRes = await client
      .from('destinations')
      .select('*')
      .in('id', inserted.destinationIds);
    assertRollbackOk('destinations.fetch', destRes.error);
    const destById = new Map<string, Record<string, unknown>>(
      (destRes.data || []).map((r) => [String(r.id), r as Record<string, unknown>]),
    );

    const refTripsRes = await client
      .from('trips')
      .select('id, destination_id')
      .in('destination_id', inserted.destinationIds);
    assertRollbackOk('trips.dest_check', refTripsRes.error);
    const referencedDestIds = new Set(
      (refTripsRes.data || [])
        .filter((t) => !deletedTripIdSet.has(String(t.id)))
        .map((t) => String(t.destination_id)),
    );

    const deletableDestIds: string[] = [];
    for (const destId of inserted.destinationIds) {
      const row = destById.get(destId);
      if (!row) {
        addMissing('destinations');
        continue;
      }
      if (referencedDestIds.has(destId)) {
        addProtected('destinations', destId, 'referenced_by_remaining_trips');
        continue;
      }
      const own = isOwnedAndUnmodified('destinations', destId, row);
      if (!own.ok) {
        addProtected('destinations', destId, own.reason);
        continue;
      }
      deletableDestIds.push(destId);
    }

    if (deletableDestIds.length > 0) {
      const del = await client.from('destinations').delete().in('id', deletableDestIds);
      assertRollbackOk('destinations.delete', del.error);
      addDeleted('destinations', deletableDestIds.length);
    }
  }

  // 6. Evaluate & delete safe trip_categories (protect if ANY remaining trip references category_id)
  if ((inserted.categoryIds || []).length > 0) {
    const catRes = await client
      .from('trip_categories')
      .select('*')
      .in('id', inserted.categoryIds);
    assertRollbackOk('trip_categories.fetch', catRes.error);
    const catById = new Map<string, Record<string, unknown>>(
      (catRes.data || []).map((r) => [String(r.id), r as Record<string, unknown>]),
    );

    const refTripsRes = await client
      .from('trips')
      .select('id, category_id')
      .in('category_id', inserted.categoryIds);
    assertRollbackOk('trips.cat_check', refTripsRes.error);
    const referencedCatIds = new Set(
      (refTripsRes.data || [])
        .filter((t) => !deletedTripIdSet.has(String(t.id)))
        .map((t) => String(t.category_id)),
    );

    const deletableCatIds: string[] = [];
    for (const catId of inserted.categoryIds) {
      const row = catById.get(catId);
      if (!row) {
        addMissing('trip_categories');
        continue;
      }
      if (referencedCatIds.has(catId)) {
        addProtected('trip_categories', catId, 'referenced_by_remaining_trips');
        continue;
      }
      const own = isOwnedAndUnmodified('trip_categories', catId, row);
      if (!own.ok) {
        addProtected('trip_categories', catId, own.reason);
        continue;
      }
      deletableCatIds.push(catId);
    }

    if (deletableCatIds.length > 0) {
      const del = await client.from('trip_categories').delete().in('id', deletableCatIds);
      assertRollbackOk('trip_categories.delete', del.error);
      addDeleted('trip_categories', deletableCatIds.length);
    }
  }

  // 7. Fingerprint-verified deletions for standalone tables
  const standaloneIdTables: Array<{
    table: 'team_members' | 'testimonials' | 'faq_items' | 'gallery_items' | 'media_assets';
    ids: string[];
  }> = [
    { table: 'team_members', ids: inserted.teamIds || [] },
    { table: 'testimonials', ids: inserted.testimonialIds || [] },
    { table: 'faq_items', ids: inserted.faqIds || [] },
    { table: 'gallery_items', ids: inserted.galleryIds || [] },
    { table: 'media_assets', ids: inserted.mediaIds || [] },
  ];

  for (const spec of standaloneIdTables) {
    if (spec.ids.length === 0) continue;
    const res = await client.from(spec.table).select('*').in('id', spec.ids);
    assertRollbackOk(`${spec.table}.fetch`, res.error);
    const byId = new Map<string, Record<string, unknown>>(
      (res.data || []).map((r) => [String(r.id), r as Record<string, unknown>]),
    );

    const deletableIds: string[] = [];
    for (const id of spec.ids) {
      const row = byId.get(id);
      if (!row) {
        addMissing(spec.table);
        continue;
      }
      const own = isOwnedAndUnmodified(spec.table, id, row);
      if (!own.ok) {
        addProtected(spec.table, id, own.reason);
        continue;
      }
      deletableIds.push(id);
    }

    if (deletableIds.length > 0) {
      const del = await client.from(spec.table).delete().in('id', deletableIds);
      assertRollbackOk(`${spec.table}.delete`, del.error);
      addDeleted(spec.table, deletableIds.length);
    }
  }

  // 8. Fingerprint-verified deletions for natural-key singleton/module tables
  if ((inserted.legalPageSlugs || []).length > 0) {
    const res = await client.from('legal_pages').select('*').in('slug', inserted.legalPageSlugs);
    assertRollbackOk('legal_pages.fetch', res.error);
    const bySlug = new Map<string, Record<string, unknown>>(
      (res.data || []).map((r) => [String(r.slug), r as Record<string, unknown>]),
    );
    const deletable: string[] = [];
    for (const slug of inserted.legalPageSlugs) {
      const row = bySlug.get(slug);
      if (!row) {
        addMissing('legal_pages');
        continue;
      }
      const own = isOwnedAndUnmodified('legal_pages', slug, row);
      if (!own.ok) {
        addProtected('legal_pages', slug, own.reason);
        continue;
      }
      deletable.push(slug);
    }
    if (deletable.length > 0) {
      const del = await client.from('legal_pages').delete().in('slug', deletable);
      assertRollbackOk('legal_pages.delete', del.error);
      addDeleted('legal_pages', deletable.length);
    }
  }

  if ((inserted.emailTemplateKeys || []).length > 0) {
    const res = await client
      .from('email_templates')
      .select('*')
      .in('key', inserted.emailTemplateKeys);
    assertRollbackOk('email_templates.fetch', res.error);
    const byKey = new Map<string, Record<string, unknown>>(
      (res.data || []).map((r) => [String(r.key), r as Record<string, unknown>]),
    );
    const deletable: string[] = [];
    for (const key of inserted.emailTemplateKeys) {
      const row = byKey.get(key);
      if (!row) {
        addMissing('email_templates');
        continue;
      }
      const own = isOwnedAndUnmodified('email_templates', key, row);
      if (!own.ok) {
        addProtected('email_templates', key, own.reason);
        continue;
      }
      deletable.push(key);
    }
    if (deletable.length > 0) {
      const del = await client.from('email_templates').delete().in('key', deletable);
      assertRollbackOk('email_templates.delete', del.error);
      addDeleted('email_templates', deletable.length);
    }
  }

  if ((inserted.homepageSectionKeys || []).length > 0) {
    const res = await client
      .from('homepage_sections')
      .select('*')
      .in('section_key', inserted.homepageSectionKeys);
    assertRollbackOk('homepage_sections.fetch', res.error);
    const byKey = new Map<string, Record<string, unknown>>(
      (res.data || []).map((r) => [String(r.section_key), r as Record<string, unknown>]),
    );
    const deletable: string[] = [];
    for (const key of inserted.homepageSectionKeys) {
      const row = byKey.get(key);
      if (!row) {
        addMissing('homepage_sections');
        continue;
      }
      const own = isOwnedAndUnmodified('homepage_sections', key, row);
      if (!own.ok) {
        addProtected('homepage_sections', key, own.reason);
        continue;
      }
      deletable.push(key);
    }
    if (deletable.length > 0) {
      const del = await client.from('homepage_sections').delete().in('section_key', deletable);
      assertRollbackOk('homepage_sections.delete', del.error);
      addDeleted('homepage_sections', deletable.length);
    }
  }

  if ((inserted.cmsModuleKeys || []).length > 0) {
    const res = await client
      .from('site_cms_modules')
      .select('*')
      .in('module_key', inserted.cmsModuleKeys);
    assertRollbackOk('site_cms_modules.fetch', res.error);
    const byKey = new Map<string, Record<string, unknown>>(
      (res.data || []).map((r) => [String(r.module_key), r as Record<string, unknown>]),
    );

    // Protect `trip_extensions` if any remaining trip still exists (including post-seed or protected trips)
    const remainingTripsRes = await client.from('trips').select('id');
    assertRollbackOk('trips.remaining_check', remainingTripsRes.error);
    const remainingTripsCount = (remainingTripsRes.data || []).filter(
      (t) => !deletedTripIdSet.has(String(t.id)) || !manifestTripIdSet.has(String(t.id)),
    ).length;

    const deletable: string[] = [];
    for (const key of inserted.cmsModuleKeys) {
      const row = byKey.get(key);
      if (!row) {
        addMissing('site_cms_modules');
        continue;
      }
      const own = isOwnedAndUnmodified('site_cms_modules', key, row);
      if (!own.ok) {
        addProtected('site_cms_modules', key, own.reason);
        continue;
      }
      if (key === 'trip_extensions' && remainingTripsCount > 0) {
        addProtected('site_cms_modules', key, 'referenced_by_remaining_trips');
        continue;
      }
      deletable.push(key);
    }
    if (deletable.length > 0) {
      const del = await client.from('site_cms_modules').delete().in('module_key', deletable);
      assertRollbackOk('site_cms_modules.delete', del.error);
      addDeleted('site_cms_modules', deletable.length);
    }
  }

  if (inserted.siteSettings) {
    const res = await client.from('site_settings').select('*').eq('id', 1).maybeSingle();
    assertRollbackOk('site_settings.fetch', res.error);
    if (!res.data) {
      addMissing('site_settings');
    } else {
      const own = isOwnedAndUnmodified('site_settings', '1', res.data as Record<string, unknown>);
      if (!own.ok) {
        addProtected('site_settings', '1', own.reason);
      } else {
        const del = await client.from('site_settings').delete().eq('id', 1);
        assertRollbackOk('site_settings.delete', del.error);
        addDeleted('site_settings');
      }
    }
  }

  // 9. Safe Storage cleanup: never remove files still referenced by ANY remaining DB row,
  //    and ALWAYS verify and surface Storage errors.
  if ((manifest.uploadedStoragePaths || []).length > 0) {
    const [remTrips, remDests, remTeam, remGallery, remSettings, remMods] = await Promise.all([
      client.from('trips').select('cover_image_url, thumbnail_url'),
      client.from('destinations').select('cover_image_url'),
      client.from('team_members').select('photo_url'),
      client.from('gallery_items').select('image_url, thumbnail_url'),
      client.from('site_settings').select('logo_url, seo_og_image'),
      client.from('site_cms_modules').select('module_key, payload'),
    ]);
    assertRollbackOk('storage.ref_trips', remTrips.error);
    assertRollbackOk('storage.ref_destinations', remDests.error);
    assertRollbackOk('storage.ref_team', remTeam.error);
    assertRollbackOk('storage.ref_gallery', remGallery.error);
    assertRollbackOk('storage.ref_settings', remSettings.error);
    assertRollbackOk('storage.ref_cms', remMods.error);

    const remainingBlob = JSON.stringify([
      remTrips.data || [],
      remDests.data || [],
      remTeam.data || [],
      remGallery.data || [],
      remSettings.data || [],
      remMods.data || [],
    ]);

    const pathsToRemove: string[] = [];
    for (const storagePath of manifest.uploadedStoragePaths) {
      const publicUrl = manifest.uploadedStorageUrls?.[storagePath] || storagePath;
      if (remainingBlob.includes(storagePath) || remainingBlob.includes(publicUrl)) {
        report.protectedStoragePaths.push({
          path: storagePath,
          reason: 'still_referenced_by_remaining_db_records',
        });
      } else {
        pathsToRemove.push(storagePath);
      }
    }

    if (pathsToRemove.length > 0) {
      const rmRes = await client.storage.from(manifest.bucket).remove(pathsToRemove);
      if (rmRes.error) {
        const errMsg = `[rollback:storage.remove] ${rmRes.error.message || 'Storage remove failed'}`;
        report.storageErrors.push(errMsg);
      } else {
        report.removedStoragePaths.push(...pathsToRemove);
      }
    }
  }

  return report;
}

// ============================================================================
// Transactional, Pre-Existing-Data-Safe SQL Generator (`--emit-sql`)
// ============================================================================

function sqlLit(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL';
  return `'${String(value).replace(/'/g, "''")}'`;
}

function sqlJsonb(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  return `${sqlLit(JSON.stringify(value))}::jsonb`;
}

/**
 * Emits a strictly idempotent, non-destructive PostgreSQL restoration script
 * (`BEGIN; ... ON CONFLICT (...) DO NOTHING; ... COMMIT;`) safe on BOTH empty
 * databases AND databases already containing records with different UUIDs.
 */
export function generateIdempotentRestoreSql(options?: {
  storagePublicBaseUrl?: string;
  rootDir?: string;
}): string {
  const baseSeed = buildEnrichedSeedData();
  const urlMap = new Map<string, string>();
  const storagePathByLocalRef = new Map<string, string>();

  const cleanBase = options?.storagePublicBaseUrl?.trim().replace(/\/+$/, '');
  if (cleanBase) {
    for (const img of LOCAL_EDITORIAL_IMAGES) {
      urlMap.set(img.localRef, `${cleanBase}/${img.storagePath}`);
      storagePathByLocalRef.set(img.localRef, img.storagePath);
    }
  }

  const editorialMediaRows = buildEditorialMediaRows({
    rootDir: options?.rootDir || process.cwd(),
    urlMap: urlMap.size > 0 ? urlMap : undefined,
  });

  const seed = applyImageUrlMap(baseSeed, urlMap, storagePathByLocalRef);
  const lines: string[] = [
    '-- ============================================================================',
    '-- SMART ORGA — Restauration idempotente du contenu initial (migrations 001–005)',
    '-- Strictement non destructif : aucune suppression, aucun écrasement, aucun changement RLS.',
    '-- Compatible base vide ET base contenant déjà des enregistrements avec d’autres UUID.',
    '-- ============================================================================',
    'BEGIN;',
    '',
  ];

  // 1. site_settings
  lines.push(
    `INSERT INTO public.site_settings (id, company_name, logo_url, favicon_url, default_language, currency, primary_whatsapp, secondary_whatsapp, default_whatsapp_message_fr, default_whatsapp_message_ar, contact_email, notification_email, send_customer_confirmation, instagram_url, facebook_url, tiktok_url, address_fr, address_ar, top_bar_departure_fr, top_bar_departure_ar, top_bar_destinations_fr, top_bar_destinations_ar, seo_title_fr, seo_title_ar, seo_description_fr, seo_description_ar, seo_og_image, footer_description_fr, footer_description_ar, updated_at) VALUES (${[
      1,
      sqlLit(seed.settings.companyName),
      sqlLit(seed.settings.logoUrl || null),
      sqlLit(seed.settings.faviconUrl || null),
      sqlLit(seed.settings.defaultLanguage === 'ar' ? 'ar' : 'fr'),
      sqlLit(seed.settings.currency || 'MAD'),
      sqlLit(seed.settings.primaryWhatsapp),
      sqlLit(seed.settings.secondaryWhatsapp || null),
      sqlLit(seed.settings.defaultWhatsappMessageFr),
      sqlLit(seed.settings.defaultWhatsappMessageAr),
      sqlLit(seed.settings.contactEmail),
      sqlLit(seed.settings.notificationEmail),
      sqlLit(Boolean(seed.settings.sendCustomerConfirmation)),
      sqlLit(seed.settings.instagramUrl || ''),
      sqlLit(seed.settings.facebookUrl || ''),
      sqlLit(seed.settings.tiktokUrl || ''),
      sqlLit(seed.settings.addressFr || ''),
      sqlLit(seed.settings.addressAr || ''),
      sqlLit(seed.settings.topBarDepartureFr),
      sqlLit(seed.settings.topBarDepartureAr),
      sqlLit(seed.settings.topBarDestinationsFr),
      sqlLit(seed.settings.topBarDestinationsAr),
      sqlLit(seed.settings.seoTitleFr),
      sqlLit(seed.settings.seoTitleAr),
      sqlLit(seed.settings.seoDescriptionFr),
      sqlLit(seed.settings.seoDescriptionAr),
      sqlLit(seed.settings.seoOgImage || null),
      sqlLit(seed.settings.footerDescriptionFr || ''),
      sqlLit(seed.settings.footerDescriptionAr || ''),
      sqlLit(seed.settings.updatedAt || new Date().toISOString()),
    ].join(', ')}) ON CONFLICT (id) DO NOTHING;`,
    '',
  );

  // 2. trip_categories (double-key safe: neither id nor slug can collide)
  seed.categories.forEach((c, idx) => {
    const id = ensureUuid(c.id, 'category');
    lines.push(
      `INSERT INTO public.trip_categories (id, slug, name_fr, name_ar, icon, sort_order, is_visible) SELECT ${[
        `${sqlLit(id)}::uuid`,
        sqlLit(c.slug),
        sqlLit(c.nameFr),
        sqlLit(c.nameAr),
        sqlLit(c.icon || 'compass'),
        sqlLit(typeof c.sortOrder === 'number' ? c.sortOrder : idx + 1),
        sqlLit(c.isVisible !== false),
      ].join(', ')} WHERE NOT EXISTS (SELECT 1 FROM public.trip_categories WHERE id = ${sqlLit(id)}::uuid OR slug = ${sqlLit(c.slug)}) ON CONFLICT (slug) DO NOTHING;`,
    );
  });
  lines.push('');

  // 3. destinations (double-key safe: neither id nor slug can collide)
  seed.destinations.forEach((d, idx) => {
    const id = ensureUuid(d.id, 'destination');
    lines.push(
      `INSERT INTO public.destinations (id, slug, region_key, name_fr, name_ar, description_fr, description_ar, cover_image_url, is_published, sort_order) SELECT ${[
        `${sqlLit(id)}::uuid`,
        sqlLit(d.slug),
        sqlLit(d.regionKey || 'atlas'),
        sqlLit(d.nameFr),
        sqlLit(d.nameAr),
        sqlLit(d.descriptionFr || ''),
        sqlLit(d.descriptionAr || ''),
        sqlLit(d.coverImageUrl || ''),
        sqlLit(d.isPublished !== false),
        sqlLit(typeof d.sortOrder === 'number' ? d.sortOrder : idx + 1),
      ].join(', ')} WHERE NOT EXISTS (SELECT 1 FROM public.destinations WHERE id = ${sqlLit(id)}::uuid OR slug = ${sqlLit(d.slug)}) ON CONFLICT (slug) DO NOTHING;`,
    );
  });
  lines.push('');

  // 4. departure_cities & departure_meeting_points (dynamic city_id resolution by normalized_name)
  const cityNormById = new Map<string, string>();
  for (const city of seed.departureCitiesLibrary) {
    cityNormById.set(city.id, city.normalizedName);
    lines.push(
      `INSERT INTO public.departure_cities (id, name, name_ar, normalized_name, is_active, sort_order, created_at, updated_at) SELECT ${[
        sqlLit(city.id),
        sqlLit(city.name),
        sqlLit(city.nameAr || ''),
        sqlLit(city.normalizedName),
        sqlLit(city.isActive !== false),
        sqlLit(city.sortOrder),
        `${sqlLit(city.createdAt)}::timestamptz`,
        `${sqlLit(city.updatedAt)}::timestamptz`,
      ].join(', ')} WHERE NOT EXISTS (SELECT 1 FROM public.departure_cities WHERE id = ${sqlLit(city.id)} OR normalized_name = ${sqlLit(city.normalizedName)}) ON CONFLICT (normalized_name) DO NOTHING;`,
    );
  }
  for (const mp of seed.meetingPointsLibrary) {
    const cityNorm = cityNormById.get(mp.cityId) || normalizeLibraryText(mp.cityName);
    const normPointName = normalizeLibraryText(mp.name);
    lines.push(
      `INSERT INTO public.departure_meeting_points (id, city_id, city_name, name, name_ar, default_time, normalized_key, is_active, created_at, updated_at) SELECT ${[
        sqlLit(mp.id),
        'c.id',
        sqlLit(mp.cityName),
        sqlLit(mp.name),
        sqlLit(mp.nameAr || ''),
        sqlLit(mp.defaultTime || ''),
        `c.id || '::' || ${sqlLit(normPointName)}`,
        sqlLit(mp.isActive !== false),
        `${sqlLit(mp.createdAt)}::timestamptz`,
        `${sqlLit(mp.updatedAt)}::timestamptz`,
      ].join(', ')} FROM public.departure_cities c WHERE c.normalized_name = ${sqlLit(cityNorm)} AND NOT EXISTS (SELECT 1 FROM public.departure_meeting_points m WHERE m.id = ${sqlLit(mp.id)} OR m.normalized_key = (c.id || '::' || ${sqlLit(normPointName)})) ON CONFLICT (normalized_key) DO NOTHING;`,
    );
  }
  lines.push('');

  // 5. trips + normalized children (dynamic category/destination lookup; children only attached to seed trip UUID)
  const tripSlugByOldId = new Map<string, string>();
  const tripExtensions: Record<string, unknown> = {};
  for (const trip of seed.trips) {
    const tripId = ensureUuid(trip.id, 'trip');
    tripSlugByOldId.set(trip.id, trip.slug);
    tripExtensions[tripId] = {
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
    };

    const nextDep =
      trip.nextDepartureDate && /^\d{4}-\d{2}-\d{2}$/.test(trip.nextDepartureDate)
        ? `${sqlLit(trip.nextDepartureDate)}::date`
        : 'NULL';

    const catSubquery = trip.categorySlug
      ? `(SELECT id FROM public.trip_categories WHERE slug = ${sqlLit(trip.categorySlug)} LIMIT 1)`
      : 'NULL';
    const destSubquery = trip.destinationSlug
      ? `(SELECT id FROM public.destinations WHERE slug = ${sqlLit(trip.destinationSlug)} LIMIT 1)`
      : 'NULL';

    lines.push(
      `INSERT INTO public.trips (id, slug, category_id, destination_id, region_key, status, is_featured, is_popular, is_available, next_departure_date, image_display_mode, title_fr, title_ar, location_label_fr, location_label_ar, short_description_fr, short_description_ar, full_description_fr, full_description_ar, duration_fr, duration_ar, departure_frequency_fr, departure_frequency_ar, departure_cities, meeting_points_fr, meeting_points_ar, meeting_point_assignments, group_size_label_fr, group_size_label_ar, max_capacity, starting_price, previous_price, currency, highlights_fr, highlights_ar, program_fr, program_ar, accommodation_fr, accommodation_ar, accommodation_details, transport_fr, transport_ar, transport_details, cancellation_policy_fr, cancellation_policy_ar, use_default_cancellation_policy, important_info_fr, important_info_ar, special_offer_fr, special_offer_ar, cover_image_url, thumbnail_url, whatsapp_number_slot, seo_title_fr, seo_title_ar, seo_description_fr, seo_description_ar, view_count, sort_order, created_at, updated_at) SELECT ${[
        `${sqlLit(tripId)}::uuid`,
        sqlLit(trip.slug),
        catSubquery,
        destSubquery,
        sqlLit(trip.regionKey || 'atlas'),
        sqlLit(trip.status === 'published' ? 'published' : 'draft'),
        sqlLit(Boolean(trip.isFeatured)),
        sqlLit(Boolean(trip.isPopular)),
        sqlLit(trip.isAvailable !== false),
        nextDep,
        sqlLit(trip.imageDisplayMode === 'contain' ? 'contain' : 'cover'),
        sqlLit(trip.titleFr),
        sqlLit(trip.titleAr),
        sqlLit(trip.locationLabelFr),
        sqlLit(trip.locationLabelAr),
        sqlLit(trip.shortDescriptionFr),
        sqlLit(trip.shortDescriptionAr),
        sqlLit(trip.fullDescriptionFr),
        sqlLit(trip.fullDescriptionAr),
        sqlLit(trip.durationFr),
        sqlLit(trip.durationAr),
        sqlLit(trip.departureFrequencyFr),
        sqlLit(trip.departureFrequencyAr),
        sqlJsonb(trip.departureCities || ['Casablanca', 'Rabat']),
        sqlLit(trip.meetingPointsFr || ''),
        sqlLit(trip.meetingPointsAr || ''),
        sqlJsonb(trip.meetingPointAssignments || []),
        sqlLit(trip.groupSizeLabelFr || '1 à 45 personnes'),
        sqlLit(trip.groupSizeLabelAr || 'من 1 إلى 45 شخصاً'),
        sqlLit(Math.max(1, Number(trip.maxCapacity) || 45)),
        sqlLit(Math.max(0, Math.round(Number(trip.startingPrice) || 0))),
        sqlLit(
          typeof trip.previousPrice === 'number' && trip.previousPrice >= 0
            ? Math.round(trip.previousPrice)
            : null,
        ),
        sqlLit(trip.currency || 'MAD'),
        sqlJsonb(trip.highlightsFr || []),
        sqlJsonb(trip.highlightsAr || []),
        sqlLit(trip.programFr ?? null),
        sqlLit(trip.programAr ?? null),
        sqlLit(trip.accommodationFr || ''),
        sqlLit(trip.accommodationAr || ''),
        sqlJsonb(trip.accommodation ?? null),
        sqlLit(trip.transportFr || ''),
        sqlLit(trip.transportAr || ''),
        sqlJsonb(trip.transport ?? null),
        sqlLit(trip.cancellationPolicyFr || ''),
        sqlLit(trip.cancellationPolicyAr || ''),
        sqlLit(trip.useDefaultCancellationPolicy !== false),
        sqlLit(trip.importantInfoFr || ''),
        sqlLit(trip.importantInfoAr || ''),
        sqlLit(trip.specialOfferFr || null),
        sqlLit(trip.specialOfferAr || null),
        sqlLit(trip.coverImageUrl),
        sqlLit(trip.thumbnailUrl || trip.coverImageUrl),
        sqlLit(trip.whatsappSlot === 'secondary' ? 'secondary' : 'primary'),
        sqlLit(trip.seoTitleFr || ''),
        sqlLit(trip.seoTitleAr || ''),
        sqlLit(trip.seoDescriptionFr || ''),
        sqlLit(trip.seoDescriptionAr || ''),
        sqlLit(Number(trip.viewCount) || 0),
        sqlLit(Number(trip.sortOrder) || 0),
        `${sqlLit(trip.createdAt || new Date().toISOString())}::timestamptz`,
        `${sqlLit(trip.updatedAt || new Date().toISOString())}::timestamptz`,
      ].join(', ')} WHERE NOT EXISTS (SELECT 1 FROM public.trips WHERE id = ${sqlLit(tripId)}::uuid OR slug = ${sqlLit(trip.slug)}) ON CONFLICT (slug) DO NOTHING;`,
    );

    // Child tables only insert when the seed trip UUID actually exists (zero FK 23503 on pre-existing trips!)
    const childTripGuard = `FROM public.trips t WHERE t.id = ${sqlLit(tripId)}::uuid AND t.slug = ${sqlLit(trip.slug)}`;

    (trip.pricingOptions || []).forEach((opt, idx) => {
      lines.push(
        `INSERT INTO public.trip_pricing_options (id, trip_id, label_fr, label_ar, description_fr, description_ar, price, previous_price, is_default, benefits_fr, benefits_ar, sort_order) SELECT ${[
          `${sqlLit(ensureUuid(opt.id, `pricing:${tripId}:${idx}`))}::uuid`,
          't.id',
          sqlLit(opt.labelFr || ''),
          sqlLit(opt.labelAr || ''),
          sqlLit(opt.descriptionFr || ''),
          sqlLit(opt.descriptionAr || ''),
          sqlLit(Math.max(0, Math.round(Number(opt.price) || 0))),
          sqlLit(
            typeof opt.previousPrice === 'number' && opt.previousPrice >= 0
              ? Math.round(opt.previousPrice)
              : null,
          ),
          sqlLit(Boolean(opt.isDefault)),
          sqlJsonb(opt.benefitsFr || []),
          sqlJsonb(opt.benefitsAr || []),
          sqlLit(idx + 1),
        ].join(', ')} ${childTripGuard} ON CONFLICT (id) DO NOTHING;`,
      );
    });

    (trip.itinerary || []).forEach((day, idx) => {
      lines.push(
        `INSERT INTO public.trip_itinerary_days (id, trip_id, day_number, title_fr, title_ar, description_fr, description_ar) SELECT ${[
          `${sqlLit(ensureUuid(`${tripId}:day:${day.dayNumber || idx + 1}`, 'trip_day'))}::uuid`,
          't.id',
          sqlLit(Math.max(1, Number(day.dayNumber) || idx + 1)),
          sqlLit(day.titleFr || ''),
          sqlLit(day.titleAr || ''),
          sqlLit(day.descriptionFr || ''),
          sqlLit(day.descriptionAr || ''),
        ].join(', ')} ${childTripGuard} ON CONFLICT (id) DO NOTHING;`,
      );
    });

    const maxInc = Math.max(trip.inclusionsFr?.length || 0, trip.inclusionsAr?.length || 0);
    for (let idx = 0; idx < maxInc; idx += 1) {
      lines.push(
        `INSERT INTO public.trip_inclusions (id, trip_id, text_fr, text_ar, sort_order) SELECT ${[
          `${sqlLit(ensureUuid(`${tripId}:inc:${idx + 1}`, 'trip_inc'))}::uuid`,
          't.id',
          sqlLit(trip.inclusionsFr?.[idx] || ''),
          sqlLit(trip.inclusionsAr?.[idx] || ''),
          sqlLit(idx + 1),
        ].join(', ')} ${childTripGuard} ON CONFLICT (id) DO NOTHING;`,
      );
    }

    const maxExc = Math.max(trip.exclusionsFr?.length || 0, trip.exclusionsAr?.length || 0);
    for (let idx = 0; idx < maxExc; idx += 1) {
      lines.push(
        `INSERT INTO public.trip_exclusions (id, trip_id, text_fr, text_ar, sort_order) SELECT ${[
          `${sqlLit(ensureUuid(`${tripId}:exc:${idx + 1}`, 'trip_exc'))}::uuid`,
          't.id',
          sqlLit(trip.exclusionsFr?.[idx] || ''),
          sqlLit(trip.exclusionsAr?.[idx] || ''),
          sqlLit(idx + 1),
        ].join(', ')} ${childTripGuard} ON CONFLICT (id) DO NOTHING;`,
      );
    }

    (trip.gallery || []).forEach((img, idx) => {
      lines.push(
        `INSERT INTO public.trip_images (id, trip_id, url, thumbnail_url, alt_fr, alt_ar, sort_order) SELECT ${[
          `${sqlLit(ensureUuid(img.id, `trip_img:${tripId}:${idx}`))}::uuid`,
          't.id',
          sqlLit(img.url),
          sqlLit(img.thumbnailUrl || img.url),
          sqlLit(img.altFr || ''),
          sqlLit(img.altAr || ''),
          sqlLit(idx + 1),
        ].join(', ')} ${childTripGuard} ON CONFLICT (id) DO NOTHING;`,
      );
    });
  }
  lines.push('');

  // 6. homepage_travel_sections & join table (resolves trips dynamically by slug; skips pre-existing sections)
  for (const sec of seed.travelSections) {
    const secId = ensureUuid(sec.id, 'travel_section');
    lines.push(
      `INSERT INTO public.homepage_travel_sections (id, slug, title_fr, title_ar, subtitle_fr, subtitle_ar, is_active, sort_order, sort_mode, max_visible, show_view_all, view_all_label_fr, view_all_label_ar, view_all_href, scroll_direction, autoplay_enabled, autoplay_speed, card_image_fit, presentation, background_color, view_count, created_at, updated_at) SELECT ${[
        `${sqlLit(secId)}::uuid`,
        sqlLit(sec.slug),
        sqlLit(sec.titleFr),
        sqlLit(sec.titleAr),
        sqlLit(sec.subtitleFr || ''),
        sqlLit(sec.subtitleAr || ''),
        sqlLit(sec.isActive !== false),
        sqlLit(Number(sec.sortOrder) || 0),
        sqlLit(sec.sortMode || 'manual'),
        sqlLit(Math.max(1, Math.min(24, Number(sec.maxVisible) || 8))),
        sqlLit(sec.showViewAll !== false),
        sqlLit(sec.viewAllLabelFr || 'Voir tous les voyages'),
        sqlLit(sec.viewAllLabelAr || 'عرض جميع الرحلات'),
        sqlLit(sec.viewAllHref || '/sejours'),
        sqlLit(sec.scrollDirection === 'rtl' ? 'rtl' : 'ltr'),
        sqlLit(sec.autoplayEnabled !== false),
        sqlLit(Math.max(1500, Math.min(15000, Number(sec.autoplaySpeed) || 4200))),
        sqlLit(sec.cardImageFit || 'auto'),
        sqlLit(sec.presentation === 'featured_highlight' ? 'featured_highlight' : 'standard'),
        sqlLit(sec.backgroundColor || ''),
        sqlLit(Number(sec.viewCount) || 0),
        `${sqlLit(sec.createdAt || new Date().toISOString())}::timestamptz`,
        `${sqlLit(sec.updatedAt || new Date().toISOString())}::timestamptz`,
      ].join(', ')} WHERE NOT EXISTS (SELECT 1 FROM public.homepage_travel_sections WHERE id = ${sqlLit(secId)}::uuid OR slug = ${sqlLit(sec.slug)}) ON CONFLICT (slug) DO NOTHING;`,
    );
    (sec.tripIds || []).forEach((oldId, idx) => {
      const tripSlug = tripSlugByOldId.get(oldId);
      if (!tripSlug) return;
      lines.push(
        `INSERT INTO public.homepage_travel_section_trips (section_id, trip_id, sort_order) SELECT s.id, t.id, ${idx + 1} FROM public.homepage_travel_sections s JOIN public.trips t ON t.slug = ${sqlLit(tripSlug)} WHERE s.id = ${sqlLit(secId)}::uuid AND s.slug = ${sqlLit(sec.slug)} ON CONFLICT (section_id, trip_id) DO NOTHING;`,
      );
    });
  }
  lines.push('');

  // 7. team_members, testimonials, faq_items, gallery_items, legal_pages, email_templates, media_assets (all 17)
  seed.team.forEach((m, idx) => {
    lines.push(
      `INSERT INTO public.team_members (id, full_name, role_fr, role_ar, bio_fr, bio_ar, photo_url, instagram_url, is_published, sort_order) VALUES (${[
        sqlLit(ensureUuid(m.id, 'team')),
        sqlLit(m.fullName),
        sqlLit(m.roleFr),
        sqlLit(m.roleAr),
        sqlLit(m.bioFr),
        sqlLit(m.bioAr),
        sqlLit(m.photoUrl || null),
        sqlLit(m.instagramUrl || null),
        sqlLit(m.isPublished !== false),
        sqlLit(typeof m.sortOrder === 'number' ? m.sortOrder : idx + 1),
      ].join(', ')}) ON CONFLICT (id) DO NOTHING;`,
    );
  });

  seed.testimonials.forEach((t) => {
    lines.push(
      `INSERT INTO public.testimonials (id, customer_name, city, rating, review_text, trip_slug, trip_reference, review_date, avatar_url, is_verified, is_approved, is_published, created_at) VALUES (${[
        sqlLit(ensureUuid(t.id, 'testimonial')),
        sqlLit(t.customerName),
        sqlLit(t.city || ''),
        sqlLit(t.rating),
        sqlLit(t.reviewText),
        sqlLit(t.tripSlug || null),
        sqlLit(t.tripReference),
        sqlLit(t.reviewDate),
        sqlLit(t.avatarUrl || null),
        sqlLit(Boolean(t.isVerified)),
        sqlLit(Boolean(t.isApproved)),
        sqlLit(Boolean(t.isPublished)),
        sqlLit(t.createdAt || new Date().toISOString()),
      ].join(', ')}) ON CONFLICT (id) DO NOTHING;`,
    );
  });

  seed.faqs.forEach((f, idx) => {
    lines.push(
      `INSERT INTO public.faq_items (id, question_fr, question_ar, answer_fr, answer_ar, is_published, sort_order) VALUES (${[
        sqlLit(ensureUuid(f.id, 'faq')),
        sqlLit(f.questionFr),
        sqlLit(f.questionAr),
        sqlLit(f.answerFr),
        sqlLit(f.answerAr),
        sqlLit(f.isPublished !== false),
        sqlLit(typeof f.sortOrder === 'number' ? f.sortOrder : idx + 1),
      ].join(', ')}) ON CONFLICT (id) DO NOTHING;`,
    );
  });

  const galleryMetrics: Record<string, { likesCount: number | null; commentsCount: number | null }> = {};
  seed.gallery.forEach((g, idx) => {
    const id = ensureUuid(g.id, 'gallery');
    galleryMetrics[id] = { likesCount: g.likesCount ?? null, commentsCount: g.commentsCount ?? null };
    lines.push(
      `INSERT INTO public.gallery_items (id, image_url, thumbnail_url, caption_fr, caption_ar, instagram_link, is_published, sort_order) VALUES (${[
        sqlLit(id),
        sqlLit(g.imageUrl),
        sqlLit(g.thumbnailUrl || g.imageUrl),
        sqlLit(g.captionFr || ''),
        sqlLit(g.captionAr || ''),
        sqlLit(g.instagramLink || ''),
        sqlLit(g.isPublished !== false),
        sqlLit(typeof g.sortOrder === 'number' ? g.sortOrder : idx + 1),
      ].join(', ')}) ON CONFLICT (id) DO NOTHING;`,
    );
  });

  seed.legalPages.forEach((p) => {
    lines.push(
      `INSERT INTO public.legal_pages (slug, title_fr, title_ar, content_fr, content_ar, updated_at) VALUES (${[
        sqlLit(p.slug),
        sqlLit(p.titleFr),
        sqlLit(p.titleAr),
        sqlLit(p.contentFr),
        sqlLit(p.contentAr),
        sqlLit(p.updatedAt || new Date().toISOString()),
      ].join(', ')}) ON CONFLICT (slug) DO NOTHING;`,
    );
  });

  [
    { key: 'agencyBooking', ...seed.emailTemplates.agencyBooking },
    { key: 'customerConfirmation', ...seed.emailTemplates.customerConfirmation },
    { key: 'privateQuote', ...seed.emailTemplates.privateQuote },
  ].forEach((tpl) => {
    lines.push(
      `INSERT INTO public.email_templates (key, subject_fr, subject_ar, body_fr, body_ar, updated_at) VALUES (${[
        sqlLit(tpl.key),
        sqlLit(tpl.subjectFr),
        sqlLit(tpl.subjectAr),
        sqlLit(tpl.bodyFr),
        sqlLit(tpl.bodyAr),
        sqlLit(seed.emailTemplates.updatedAt || new Date().toISOString()),
      ].join(', ')}) ON CONFLICT (key) DO NOTHING;`,
    );
  });

  // All 17 editorial media assets (matching CLI mode 1-to-1)
  editorialMediaRows.forEach((m) => {
    lines.push(
      `INSERT INTO public.media_assets (id, file_name, storage_path, public_url, thumbnail_url, folder, alt_fr, alt_ar, mime_type, size_bytes, width, height, sha256_hash, created_at) VALUES (${[
        sqlLit(ensureUuid(m.id, 'media')),
        sqlLit(m.fileName),
        sqlLit(m.storagePath),
        sqlLit(m.publicUrl),
        sqlLit(m.thumbnailUrl || m.publicUrl),
        sqlLit(m.folder),
        sqlLit(m.altFr || ''),
        sqlLit(m.altAr || ''),
        sqlLit(m.mimeType),
        sqlLit(m.sizeBytes),
        sqlLit(m.width || null),
        sqlLit(m.height || null),
        sqlLit(m.sha256Hash || null),
        sqlLit(m.createdAt || new Date().toISOString()),
      ].join(', ')}) ON CONFLICT (id) DO NOTHING;`,
    );
  });

  // 8. homepage_sections & site_cms_modules
  const visMap = (seed.homepage.sectionVisibility || {}) as Record<string, boolean>;
  seed.homepage.sectionOrder.forEach((key, idx) => {
    const id = ensureUuid(key, 'homepage_section');
    lines.push(
      `INSERT INTO public.homepage_sections (id, section_key, is_visible, sort_order, content_fr, content_ar, updated_at) SELECT ${[
        `${sqlLit(id)}::uuid`,
        sqlLit(key),
        sqlLit(visMap[key] !== false),
        sqlLit(idx + 1),
        sqlJsonb({}),
        sqlJsonb({}),
        `${sqlLit(new Date().toISOString())}::timestamptz`,
      ].join(', ')} WHERE NOT EXISTS (SELECT 1 FROM public.homepage_sections WHERE id = ${sqlLit(id)}::uuid OR section_key = ${sqlLit(key)}) ON CONFLICT (section_key) DO NOTHING;`,
    );
  });

  const cmsModules: Array<{ key: string; payload: unknown }> = [
    {
      key: 'settings_extra',
      payload: {
        availableLanguages: seed.settings.availableLanguages || ['fr', 'ar'],
        departureCities: seed.settings.departureCities || DEFAULT_DEPARTURE_CITIES,
      },
    },
    { key: 'homepage_config', payload: seed.homepage },
    { key: 'header_nav', payload: seed.headerNav },
    { key: 'image_optimization', payload: seed.imageOptimization },
    { key: 'regions', payload: seed.regions },
    { key: 'trip_extensions', payload: tripExtensions },
    { key: 'gallery_metrics', payload: galleryMetrics },
    { key: 'analytics_meta', payload: { totalVisits: 0, featuredSectionSeeded: true } },
  ];
  for (const mod of cmsModules) {
    lines.push(
      `INSERT INTO public.site_cms_modules (module_key, payload, updated_at) VALUES (${sqlLit(mod.key)}, ${sqlJsonb(mod.payload)}, ${sqlLit(new Date().toISOString())}) ON CONFLICT (module_key) DO NOTHING;`,
    );
  }

  lines.push('', 'COMMIT;', '');
  return lines.join('\n');
}
