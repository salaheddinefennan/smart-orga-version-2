/**
 * Strictly non-destructive, 100% idempotent Smart Orga initial content restoration engine.
 *
 * Guarantees:
 * - Compatible with all 29 tables from migrations 001–005 (requires zero new SQL migrations).
 * - Never executes DELETE, TRUNCATE, DROP, or RLS/policy modifications during restoration.
 * - Uses deterministic RFC-4122 UUIDs (`ensureUuid`) + natural-key conflict guards (`slug`,
 *   `module_key`, `key`, `normalized_name`, `normalized_key`, `section_key`) so running
 *   the restoration multiple times inserts zero duplicates and preserves existing data.
 * - Enriches trips with `destinationsList`, `departureSchedule`, and duration fields
 *   matching local `ensureSchemaDefaults()` behavior.
 * - Optionally uploads the 17 local editorial images into Supabase Storage (`smartorga-media`)
 *   with `upsert: false` (never overwriting existing files) and rewrites referenced URLs.
 */
import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import type { SupabaseClient } from '@supabase/supabase-js';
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

export interface RestoreManifest {
  createdAt: string;
  bucket: string;
  uploadedStoragePaths: string[];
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
    travelSectionIds: string[];
    teamIds: string[];
    testimonialIds: string[];
    faqIds: string[];
    galleryIds: string[];
    mediaIds: string[];
  };
}

export interface RestoreSummary {
  dryRun: boolean;
  storageMode: 'uploaded' | 'skipped';
  bucket: string;
  uploadedImages: number;
  existingImages: number;
  warnings: string[];
  insertedCounts: Record<string, number>;
  skippedCounts: Record<string, number>;
  manifest: RestoreManifest;
}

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

function assertOk(
  step: string,
  error: { message?: string; code?: string } | null | undefined,
): void {
  if (!error) return;
  throw new Error(`[seed-restore:${step}] ${error.code || 'ERROR'}: ${error.message || 'Unknown error'}`);
}

export async function restoreSeedToSupabase(params: {
  client: SupabaseClient;
  rootDir?: string;
  bucket?: string;
  dryRun?: boolean;
  skipStorage?: boolean;
  overwriteSettings?: boolean;
}): Promise<RestoreSummary> {
  const {
    client,
    rootDir = process.cwd(),
    bucket = process.env.SUPABASE_STORAGE_BUCKET?.trim() || 'smartorga-media',
    dryRun = false,
    skipStorage = false,
    overwriteSettings = false,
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

  const manifest: RestoreManifest = {
    createdAt: new Date().toISOString(),
    bucket,
    uploadedStoragePaths: [],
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
      travelSectionIds: [],
      teamIds: [],
      testimonialIds: [],
      faqIds: [],
      galleryIds: [],
      mediaIds: [],
    },
  };

  const baseSeed = buildEnrichedSeedData();
  const urlMap = new Map<string, string>();
  const storagePathByLocalRef = new Map<string, string>();
  const uploadedMediaRows: MediaAsset[] = [];

  let uploadedImages = 0;
  let existingImages = 0;
  let storageMode: 'uploaded' | 'skipped' = skipStorage ? 'skipped' : 'uploaded';

  // 1. Optional non-destructive Storage upload to `smartorga-media`
  if (!skipStorage) {
    for (const img of LOCAL_EDITORIAL_IMAGES) {
      const absPath = path.resolve(rootDir, img.diskRelPath);
      let buffer: Buffer;
      try {
        buffer = await fs.readFile(absPath);
      } catch {
        warnings.push(`Missing local image file on disk: ${img.diskRelPath}`);
        continue;
      }

      const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

      if (dryRun) {
        const { data: pub } = client.storage.from(bucket).getPublicUrl(img.storagePath);
        urlMap.set(img.localRef, pub.publicUrl);
        storagePathByLocalRef.set(img.localRef, img.storagePath);
        uploadedImages += 1;
        continue;
      }

      const uploadRes = await client.storage.from(bucket).upload(img.storagePath, buffer, {
        contentType: img.mimeType,
        cacheControl: '31536000',
        upsert: false,
      });

      if (uploadRes.error) {
        const msg = (uploadRes.error.message || '').toLowerCase();
        const statusCode = Number((uploadRes.error as { statusCode?: string | number }).statusCode || 0);
        if (statusCode === 409 || msg.includes('already exists') || msg.includes('duplicate')) {
          existingImages += 1;
        } else if (msg.includes('bucket') && msg.includes('not found')) {
          warnings.push(
            `Storage bucket "${bucket}" introuvable dans Supabase Storage — images conservées sur les chemins statiques Vercel (créez le bucket public "${bucket}" puis relancez le script pour héberger les médias sur Storage).`,
          );
          storageMode = 'skipped';
          urlMap.clear();
          storagePathByLocalRef.clear();
          uploadedMediaRows.length = 0;
          break;
        } else {
          throw new Error(`[seed-restore:storage:${img.storagePath}] ${uploadRes.error.message}`);
        }
      } else {
        uploadedImages += 1;
        manifest.uploadedStoragePaths.push(img.storagePath);
      }

      const { data: pub } = client.storage.from(bucket).getPublicUrl(img.storagePath);
      urlMap.set(img.localRef, pub.publicUrl);
      storagePathByLocalRef.set(img.localRef, img.storagePath);

      uploadedMediaRows.push({
        id: ensureUuid(`editorial:${img.storagePath}`, 'media'),
        fileName: path.basename(img.storagePath),
        storagePath: img.storagePath,
        publicUrl: pub.publicUrl,
        thumbnailUrl: pub.publicUrl,
        folder: img.folder,
        altFr: img.altFr,
        altAr: img.altAr,
        mimeType: img.mimeType,
        sizeBytes: buffer.length,
        width: 0,
        height: 0,
        sha256Hash: sha256,
        createdAt: new Date().toISOString(),
      });
    }
  }

  const seed = applyImageUrlMap(baseSeed, urlMap, storagePathByLocalRef);

  // 2. site_settings (never overwrite existing row unless --overwrite-settings)
  const existingSettings = await client
    .from('site_settings')
    .select('id')
    .eq('id', 1)
    .maybeSingle();
  assertOk('site_settings.check', existingSettings.error);

  if (!existingSettings.data || overwriteSettings) {
    if (!dryRun) {
      const { error } = await client.from('site_settings').upsert(
        {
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
        },
        { onConflict: 'id' },
      );
      assertOk('site_settings.upsert', error);
    }
    if (!existingSettings.data) manifest.inserted.siteSettings = true;
    recordInsert('site_settings');
  } else {
    recordSkip('site_settings');
  }

  // 3. trip_categories (natural key: slug)
  const existingCatsRes = await client.from('trip_categories').select('id, slug');
  assertOk('trip_categories.list', existingCatsRes.error);
  const catIdBySlug = new Map<string, string>(
    (existingCatsRes.data || []).map((r) => [String(r.slug), String(r.id)]),
  );

  for (let idx = 0; idx < seed.categories.length; idx += 1) {
    const c = seed.categories[idx];
    if (catIdBySlug.has(c.slug)) {
      recordSkip('trip_categories');
      continue;
    }
    const id = ensureUuid(c.id, 'category');
    if (!dryRun) {
      const { error } = await client.from('trip_categories').upsert(
        {
          id,
          slug: c.slug,
          name_fr: c.nameFr,
          name_ar: c.nameAr,
          icon: c.icon || 'compass',
          sort_order: typeof c.sortOrder === 'number' ? c.sortOrder : idx + 1,
          is_visible: c.isVisible !== false,
        },
        { onConflict: 'slug', ignoreDuplicates: true },
      );
      assertOk(`trip_categories.${c.slug}`, error);
    }
    catIdBySlug.set(c.slug, id);
    manifest.inserted.categoryIds.push(id);
    recordInsert('trip_categories');
  }

  // 4. destinations (natural key: slug)
  const existingDestsRes = await client.from('destinations').select('id, slug');
  assertOk('destinations.list', existingDestsRes.error);
  const destIdBySlug = new Map<string, string>(
    (existingDestsRes.data || []).map((r) => [String(r.slug), String(r.id)]),
  );

  for (let idx = 0; idx < seed.destinations.length; idx += 1) {
    const d = seed.destinations[idx];
    if (destIdBySlug.has(d.slug)) {
      recordSkip('destinations');
      continue;
    }
    const id = ensureUuid(d.id, 'destination');
    if (!dryRun) {
      const { error } = await client.from('destinations').upsert(
        {
          id,
          slug: d.slug,
          region_key: d.regionKey || 'atlas',
          name_fr: d.nameFr,
          name_ar: d.nameAr,
          description_fr: d.descriptionFr || '',
          description_ar: d.descriptionAr || '',
          cover_image_url: d.coverImageUrl || '',
          is_published: d.isPublished !== false,
          sort_order: typeof d.sortOrder === 'number' ? d.sortOrder : idx + 1,
        },
        { onConflict: 'slug', ignoreDuplicates: true },
      );
      assertOk(`destinations.${d.slug}`, error);
    }
    destIdBySlug.set(d.slug, id);
    manifest.inserted.destinationIds.push(id);
    recordInsert('destinations');
  }

  // 5. departure_cities (natural key: normalized_name)
  const existingCitiesRes = await client
    .from('departure_cities')
    .select('id, normalized_name');
  assertOk('departure_cities.list', existingCitiesRes.error);
  const cityIdByNorm = new Map<string, string>(
    (existingCitiesRes.data || []).map((r) => [String(r.normalized_name), String(r.id)]),
  );
  const cityIdRemap = new Map<string, string>();

  for (const city of seed.departureCitiesLibrary) {
    const existingId = cityIdByNorm.get(city.normalizedName);
    if (existingId) {
      cityIdRemap.set(city.id, existingId);
      recordSkip('departure_cities');
      continue;
    }
    if (!dryRun) {
      const { error } = await client.from('departure_cities').upsert(
        {
          id: city.id,
          name: city.name,
          name_ar: city.nameAr || '',
          normalized_name: city.normalizedName,
          is_active: city.isActive !== false,
          sort_order: city.sortOrder,
          created_at: city.createdAt,
          updated_at: city.updatedAt,
        },
        { onConflict: 'normalized_name', ignoreDuplicates: true },
      );
      assertOk(`departure_cities.${city.id}`, error);
    }
    cityIdByNorm.set(city.normalizedName, city.id);
    cityIdRemap.set(city.id, city.id);
    manifest.inserted.departureCityIds.push(city.id);
    recordInsert('departure_cities');
  }

  // 6. departure_meeting_points (natural key: normalized_key)
  const existingMpRes = await client
    .from('departure_meeting_points')
    .select('id, normalized_key');
  assertOk('departure_meeting_points.list', existingMpRes.error);
  const existingMpKeys = new Set(
    (existingMpRes.data || []).map((r) => String(r.normalized_key)),
  );

  for (const mp of seed.meetingPointsLibrary) {
    if (existingMpKeys.has(mp.normalizedKey)) {
      recordSkip('departure_meeting_points');
      continue;
    }
    const targetCityId = cityIdRemap.get(mp.cityId) || mp.cityId;
    if (!dryRun) {
      const { error } = await client.from('departure_meeting_points').upsert(
        {
          id: mp.id,
          city_id: targetCityId,
          city_name: mp.cityName,
          name: mp.name,
          name_ar: mp.nameAr || '',
          default_time: mp.defaultTime || '',
          normalized_key: mp.normalizedKey,
          is_active: mp.isActive !== false,
          created_at: mp.createdAt,
          updated_at: mp.updatedAt,
        },
        { onConflict: 'normalized_key', ignoreDuplicates: true },
      );
      assertOk(`departure_meeting_points.${mp.id}`, error);
    }
    existingMpKeys.add(mp.normalizedKey);
    manifest.inserted.meetingPointIds.push(mp.id);
    recordInsert('departure_meeting_points');
  }

  // 7. trips + child tables (natural key: slug; never delete existing child rows)
  const existingTripsRes = await client.from('trips').select('id, slug');
  assertOk('trips.list', existingTripsRes.error);
  const tripIdBySlug = new Map<string, string>(
    (existingTripsRes.data || []).map((r) => [String(r.slug), String(r.id)]),
  );
  const tripIdRemap = new Map<string, string>();
  const tripExtensions: Record<string, unknown> = {};

  for (const trip of seed.trips) {
    const existingTripId = tripIdBySlug.get(trip.slug);
    const tripId = existingTripId || ensureUuid(trip.id, 'trip');
    tripIdRemap.set(trip.id, tripId);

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

    if (existingTripId) {
      recordSkip('trips');
      continue;
    }

    const nextDeparture =
      trip.nextDepartureDate && /^\d{4}-\d{2}-\d{2}$/.test(trip.nextDepartureDate)
        ? trip.nextDepartureDate
        : null;

    if (!dryRun) {
      const { error: tripErr } = await client.from('trips').upsert(
        {
          id: tripId,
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
        },
        { onConflict: 'slug', ignoreDuplicates: true },
      );
      assertOk(`trips.${trip.slug}`, tripErr);

      // Insert normalized child rows for newly created trip
      await insertTripChildren(client, tripId, trip);
    }

    manifest.inserted.tripIds.push(tripId);
    recordInsert('trips');
    recordInsert('trip_pricing_options', (trip.pricingOptions || []).length);
    recordInsert('trip_itinerary_days', (trip.itinerary || []).length);
    recordInsert('trip_inclusions', Math.max(trip.inclusionsFr?.length || 0, trip.inclusionsAr?.length || 0));
    recordInsert('trip_exclusions', Math.max(trip.exclusionsFr?.length || 0, trip.exclusionsAr?.length || 0));
    recordInsert('trip_images', (trip.gallery || []).length);
  }

  // 8. homepage_travel_sections + homepage_travel_section_trips (natural key: slug)
  const existingSecRes = await client.from('homepage_travel_sections').select('id, slug');
  assertOk('homepage_travel_sections.list', existingSecRes.error);
  const secIdBySlug = new Map<string, string>(
    (existingSecRes.data || []).map((r) => [String(r.slug), String(r.id)]),
  );

  for (const sec of seed.travelSections) {
    const existingSecId = secIdBySlug.get(sec.slug);
    const secId = existingSecId || ensureUuid(sec.id, 'travel_section');

    if (!existingSecId) {
      if (!dryRun) {
        const { error } = await client.from('homepage_travel_sections').upsert(
          {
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
          },
          { onConflict: 'slug', ignoreDuplicates: true },
        );
        assertOk(`homepage_travel_sections.${sec.slug}`, error);
      }
      secIdBySlug.set(sec.slug, secId);
      manifest.inserted.travelSectionIds.push(secId);
      recordInsert('homepage_travel_sections');

      const mappedTrips = (sec.tripIds || [])
        .map((oldId) => tripIdRemap.get(oldId) || ensureUuid(oldId, 'trip'))
        .filter(Boolean);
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
        }
        recordInsert('homepage_travel_section_trips', mappedTrips.length);
      }
    } else {
      recordSkip('homepage_travel_sections');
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
    if (!dryRun) {
      const { error } = await client.from('team_members').upsert(
        {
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
        },
        { onConflict: 'id', ignoreDuplicates: true },
      );
      assertOk(`team_members.${m.id}`, error);
    }
    manifest.inserted.teamIds.push(id);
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
    if (!dryRun) {
      const { error } = await client.from('testimonials').upsert(
        {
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
        },
        { onConflict: 'id', ignoreDuplicates: true },
      );
      assertOk(`testimonials.${t.id}`, error);
    }
    manifest.inserted.testimonialIds.push(id);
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
    if (!dryRun) {
      const { error } = await client.from('faq_items').upsert(
        {
          id,
          question_fr: f.questionFr,
          question_ar: f.questionAr,
          answer_fr: f.answerFr,
          answer_ar: f.answerAr,
          is_published: f.isPublished !== false,
          sort_order: typeof f.sortOrder === 'number' ? f.sortOrder : idx + 1,
        },
        { onConflict: 'id', ignoreDuplicates: true },
      );
      assertOk(`faq_items.${f.id}`, error);
    }
    manifest.inserted.faqIds.push(id);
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
    if (!dryRun) {
      const { error } = await client.from('gallery_items').upsert(
        {
          id,
          image_url: g.imageUrl,
          thumbnail_url: g.thumbnailUrl || g.imageUrl,
          caption_fr: g.captionFr || '',
          caption_ar: g.captionAr || '',
          instagram_link: g.instagramLink || '',
          is_published: g.isPublished !== false,
          sort_order: typeof g.sortOrder === 'number' ? g.sortOrder : idx + 1,
        },
        { onConflict: 'id', ignoreDuplicates: true },
      );
      assertOk(`gallery_items.${g.id}`, error);
    }
    manifest.inserted.galleryIds.push(id);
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
    if (!dryRun) {
      const { error } = await client.from('legal_pages').upsert(
        {
          slug: p.slug,
          title_fr: p.titleFr,
          title_ar: p.titleAr,
          content_fr: p.contentFr,
          content_ar: p.contentAr,
          updated_at: p.updatedAt || new Date().toISOString(),
        },
        { onConflict: 'slug', ignoreDuplicates: true },
      );
      assertOk(`legal_pages.${p.slug}`, error);
    }
    manifest.inserted.legalPageSlugs.push(p.slug);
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
    if (!dryRun) {
      const { error } = await client.from('email_templates').upsert(
        {
          key: tpl.key,
          subject_fr: tpl.subjectFr,
          subject_ar: tpl.subjectAr,
          body_fr: tpl.bodyFr,
          body_ar: tpl.bodyAr,
          updated_at: seed.emailTemplates.updatedAt || new Date().toISOString(),
        },
        { onConflict: 'key', ignoreDuplicates: true },
      );
      assertOk(`email_templates.${tpl.key}`, error);
    }
    manifest.inserted.emailTemplateKeys.push(tpl.key);
    recordInsert('email_templates');
  }

  // 15. media_assets (deterministic UUID)
  const existingMediaRes = await client.from('media_assets').select('id');
  assertOk('media_assets.list', existingMediaRes.error);
  const existingMediaIds = new Set((existingMediaRes.data || []).map((r) => String(r.id)));
  const mediaToSeed = uploadedMediaRows.length > 0 ? uploadedMediaRows : seed.media;

  for (const m of mediaToSeed) {
    const id = ensureUuid(m.id, 'media');
    if (existingMediaIds.has(id)) {
      recordSkip('media_assets');
      continue;
    }
    if (!dryRun) {
      const { error } = await client.from('media_assets').upsert(
        {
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
        },
        { onConflict: 'id', ignoreDuplicates: true },
      );
      assertOk(`media_assets.${m.fileName}`, error);
    }
    manifest.inserted.mediaIds.push(id);
    recordInsert('media_assets');
  }

  // 16. homepage_sections (migration 001 section registry, natural key: section_key)
  const existingHpSecRes = await client.from('homepage_sections').select('section_key');
  assertOk('homepage_sections.list', existingHpSecRes.error);
  const existingHpSecKeys = new Set(
    (existingHpSecRes.data || []).map((r) => String(r.section_key)),
  );
  const visibilityMap = (seed.homepage.sectionVisibility || {}) as Record<string, boolean>;

  for (let idx = 0; idx < seed.homepage.sectionOrder.length; idx += 1) {
    const key = seed.homepage.sectionOrder[idx];
    if (existingHpSecKeys.has(key)) {
      recordSkip('homepage_sections');
      continue;
    }
    if (!dryRun) {
      const { error } = await client.from('homepage_sections').upsert(
        {
          id: ensureUuid(key, 'homepage_section'),
          section_key: key,
          is_visible: visibilityMap[key] !== false,
          sort_order: idx + 1,
          content_fr: {},
          content_ar: {},
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'section_key', ignoreDuplicates: true },
      );
      assertOk(`homepage_sections.${key}`, error);
    }
    manifest.inserted.homepageSectionKeys.push(key);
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
    if (!dryRun) {
      const { error } = await client.from('site_cms_modules').upsert(
        {
          module_key: mod.key,
          payload: mod.payload,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'module_key', ignoreDuplicates: true },
      );
      assertOk(`site_cms_modules.${mod.key}`, error);
    }
    manifest.inserted.cmsModuleKeys.push(mod.key);
    recordInsert('site_cms_modules');
  }

  return {
    dryRun,
    storageMode,
    bucket,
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
): Promise<void> {
  const inserts: Array<PromiseLike<unknown>> = [];

  if ((trip.pricingOptions || []).length > 0) {
    inserts.push(
      client
        .from('trip_pricing_options')
        .upsert(
          trip.pricingOptions.map((opt, idx) => ({
            id: ensureUuid(opt.id, `pricing:${tripId}:${idx}`),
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
          { onConflict: 'id', ignoreDuplicates: true },
        )
        .then((r) => assertOk(`trip_pricing_options.${trip.slug}`, r.error)),
    );
  }

  if ((trip.itinerary || []).length > 0) {
    inserts.push(
      client
        .from('trip_itinerary_days')
        .upsert(
          trip.itinerary.map((day, idx) => ({
            id: ensureUuid(`${tripId}:day:${day.dayNumber || idx + 1}`, 'trip_day'),
            trip_id: tripId,
            day_number: Math.max(1, Number(day.dayNumber) || idx + 1),
            title_fr: day.titleFr || '',
            title_ar: day.titleAr || '',
            description_fr: day.descriptionFr || '',
            description_ar: day.descriptionAr || '',
          })),
          { onConflict: 'id', ignoreDuplicates: true },
        )
        .then((r) => assertOk(`trip_itinerary_days.${trip.slug}`, r.error)),
    );
  }

  const maxInc = Math.max(trip.inclusionsFr?.length || 0, trip.inclusionsAr?.length || 0);
  if (maxInc > 0) {
    inserts.push(
      client
        .from('trip_inclusions')
        .upsert(
          Array.from({ length: maxInc }, (_, idx) => ({
            id: ensureUuid(`${tripId}:inc:${idx + 1}`, 'trip_inc'),
            trip_id: tripId,
            text_fr: trip.inclusionsFr?.[idx] || '',
            text_ar: trip.inclusionsAr?.[idx] || '',
            sort_order: idx + 1,
          })),
          { onConflict: 'id', ignoreDuplicates: true },
        )
        .then((r) => assertOk(`trip_inclusions.${trip.slug}`, r.error)),
    );
  }

  const maxExc = Math.max(trip.exclusionsFr?.length || 0, trip.exclusionsAr?.length || 0);
  if (maxExc > 0) {
    inserts.push(
      client
        .from('trip_exclusions')
        .upsert(
          Array.from({ length: maxExc }, (_, idx) => ({
            id: ensureUuid(`${tripId}:exc:${idx + 1}`, 'trip_exc'),
            trip_id: tripId,
            text_fr: trip.exclusionsFr?.[idx] || '',
            text_ar: trip.exclusionsAr?.[idx] || '',
            sort_order: idx + 1,
          })),
          { onConflict: 'id', ignoreDuplicates: true },
        )
        .then((r) => assertOk(`trip_exclusions.${trip.slug}`, r.error)),
    );
  }

  if ((trip.gallery || []).length > 0) {
    inserts.push(
      client
        .from('trip_images')
        .upsert(
          trip.gallery.map((img, idx) => ({
            id: ensureUuid(img.id, `trip_img:${tripId}:${idx}`),
            trip_id: tripId,
            url: img.url,
            thumbnail_url: img.thumbnailUrl || img.url,
            alt_fr: img.altFr || '',
            alt_ar: img.altAr || '',
            sort_order: idx + 1,
          })),
          { onConflict: 'id', ignoreDuplicates: true },
        )
        .then((r) => assertOk(`trip_images.${trip.slug}`, r.error)),
    );
  }

  await Promise.all(inserts);
}

/**
 * Reverses ONLY the exact records and Storage objects created by a specific restoration run.
 */
export async function rollbackSeedFromManifest(
  client: SupabaseClient,
  manifest: RestoreManifest,
): Promise<void> {
  const { inserted } = manifest;
  if (inserted.travelSectionIds.length > 0) {
    assertOk(
      'rollback.homepage_travel_sections',
      (await client.from('homepage_travel_sections').delete().in('id', inserted.travelSectionIds)).error,
    );
  }
  if (inserted.tripIds.length > 0) {
    assertOk(
      'rollback.trips',
      (await client.from('trips').delete().in('id', inserted.tripIds)).error,
    );
  }
  if (inserted.meetingPointIds.length > 0) {
    assertOk(
      'rollback.departure_meeting_points',
      (await client.from('departure_meeting_points').delete().in('id', inserted.meetingPointIds)).error,
    );
  }
  if (inserted.departureCityIds.length > 0) {
    assertOk(
      'rollback.departure_cities',
      (await client.from('departure_cities').delete().in('id', inserted.departureCityIds)).error,
    );
  }
  if (inserted.destinationIds.length > 0) {
    assertOk(
      'rollback.destinations',
      (await client.from('destinations').delete().in('id', inserted.destinationIds)).error,
    );
  }
  if (inserted.categoryIds.length > 0) {
    assertOk(
      'rollback.trip_categories',
      (await client.from('trip_categories').delete().in('id', inserted.categoryIds)).error,
    );
  }
  if (inserted.teamIds.length > 0) {
    assertOk(
      'rollback.team_members',
      (await client.from('team_members').delete().in('id', inserted.teamIds)).error,
    );
  }
  if (inserted.testimonialIds.length > 0) {
    assertOk(
      'rollback.testimonials',
      (await client.from('testimonials').delete().in('id', inserted.testimonialIds)).error,
    );
  }
  if (inserted.faqIds.length > 0) {
    assertOk(
      'rollback.faq_items',
      (await client.from('faq_items').delete().in('id', inserted.faqIds)).error,
    );
  }
  if (inserted.galleryIds.length > 0) {
    assertOk(
      'rollback.gallery_items',
      (await client.from('gallery_items').delete().in('id', inserted.galleryIds)).error,
    );
  }
  if (inserted.mediaIds.length > 0) {
    assertOk(
      'rollback.media_assets',
      (await client.from('media_assets').delete().in('id', inserted.mediaIds)).error,
    );
  }
  if (inserted.legalPageSlugs.length > 0) {
    assertOk(
      'rollback.legal_pages',
      (await client.from('legal_pages').delete().in('slug', inserted.legalPageSlugs)).error,
    );
  }
  if (inserted.emailTemplateKeys.length > 0) {
    assertOk(
      'rollback.email_templates',
      (await client.from('email_templates').delete().in('key', inserted.emailTemplateKeys)).error,
    );
  }
  if (inserted.homepageSectionKeys.length > 0) {
    assertOk(
      'rollback.homepage_sections',
      (await client.from('homepage_sections').delete().in('section_key', inserted.homepageSectionKeys)).error,
    );
  }
  if (inserted.cmsModuleKeys.length > 0) {
    assertOk(
      'rollback.site_cms_modules',
      (await client.from('site_cms_modules').delete().in('module_key', inserted.cmsModuleKeys)).error,
    );
  }
  if (inserted.siteSettings) {
    assertOk(
      'rollback.site_settings',
      (await client.from('site_settings').delete().eq('id', 1)).error,
    );
  }
  if (manifest.uploadedStoragePaths.length > 0) {
    await client.storage.from(manifest.bucket).remove(manifest.uploadedStoragePaths);
  }
}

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
 * (`INSERT ... ON CONFLICT ... DO NOTHING` inside a single transaction)
 * for direct execution in the Supabase Dashboard SQL Editor.
 */
export function generateIdempotentRestoreSql(options?: {
  storagePublicBaseUrl?: string;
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

  const seed = applyImageUrlMap(baseSeed, urlMap, storagePathByLocalRef);
  const lines: string[] = [
    '-- ============================================================================',
    '-- SMART ORGA — Restauration idempotente du contenu initial (migrations 001–005)',
    '-- Strictement non destructif : aucun DELETE, DROP, TRUNCATE ou changement RLS.',
    '-- Ré-exécutable sans risque (ON CONFLICT ... DO NOTHING).',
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

  // 2. trip_categories
  const catIdBySlug = new Map<string, string>();
  seed.categories.forEach((c, idx) => {
    const id = ensureUuid(c.id, 'category');
    catIdBySlug.set(c.slug, id);
    lines.push(
      `INSERT INTO public.trip_categories (id, slug, name_fr, name_ar, icon, sort_order, is_visible) VALUES (${[
        sqlLit(id),
        sqlLit(c.slug),
        sqlLit(c.nameFr),
        sqlLit(c.nameAr),
        sqlLit(c.icon || 'compass'),
        sqlLit(typeof c.sortOrder === 'number' ? c.sortOrder : idx + 1),
        sqlLit(c.isVisible !== false),
      ].join(', ')}) ON CONFLICT (slug) DO NOTHING;`,
    );
  });
  lines.push('');

  // 3. destinations
  const destIdBySlug = new Map<string, string>();
  seed.destinations.forEach((d, idx) => {
    const id = ensureUuid(d.id, 'destination');
    destIdBySlug.set(d.slug, id);
    lines.push(
      `INSERT INTO public.destinations (id, slug, region_key, name_fr, name_ar, description_fr, description_ar, cover_image_url, is_published, sort_order) VALUES (${[
        sqlLit(id),
        sqlLit(d.slug),
        sqlLit(d.regionKey || 'atlas'),
        sqlLit(d.nameFr),
        sqlLit(d.nameAr),
        sqlLit(d.descriptionFr || ''),
        sqlLit(d.descriptionAr || ''),
        sqlLit(d.coverImageUrl || ''),
        sqlLit(d.isPublished !== false),
        sqlLit(typeof d.sortOrder === 'number' ? d.sortOrder : idx + 1),
      ].join(', ')}) ON CONFLICT (slug) DO NOTHING;`,
    );
  });
  lines.push('');

  // 4. departure_cities & departure_meeting_points
  for (const city of seed.departureCitiesLibrary) {
    lines.push(
      `INSERT INTO public.departure_cities (id, name, name_ar, normalized_name, is_active, sort_order, created_at, updated_at) VALUES (${[
        sqlLit(city.id),
        sqlLit(city.name),
        sqlLit(city.nameAr || ''),
        sqlLit(city.normalizedName),
        sqlLit(city.isActive !== false),
        sqlLit(city.sortOrder),
        sqlLit(city.createdAt),
        sqlLit(city.updatedAt),
      ].join(', ')}) ON CONFLICT (normalized_name) DO NOTHING;`,
    );
  }
  for (const mp of seed.meetingPointsLibrary) {
    lines.push(
      `INSERT INTO public.departure_meeting_points (id, city_id, city_name, name, name_ar, default_time, normalized_key, is_active, created_at, updated_at) VALUES (${[
        sqlLit(mp.id),
        sqlLit(mp.cityId),
        sqlLit(mp.cityName),
        sqlLit(mp.name),
        sqlLit(mp.nameAr || ''),
        sqlLit(mp.defaultTime || ''),
        sqlLit(mp.normalizedKey),
        sqlLit(mp.isActive !== false),
        sqlLit(mp.createdAt),
        sqlLit(mp.updatedAt),
      ].join(', ')}) ON CONFLICT (normalized_key) DO NOTHING;`,
    );
  }
  lines.push('');

  // 5. trips + children
  const tripIdRemap = new Map<string, string>();
  const tripExtensions: Record<string, unknown> = {};
  for (const trip of seed.trips) {
    const tripId = ensureUuid(trip.id, 'trip');
    tripIdRemap.set(trip.id, tripId);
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
        ? trip.nextDepartureDate
        : null;

    lines.push(
      `INSERT INTO public.trips (id, slug, category_id, destination_id, region_key, status, is_featured, is_popular, is_available, next_departure_date, image_display_mode, title_fr, title_ar, location_label_fr, location_label_ar, short_description_fr, short_description_ar, full_description_fr, full_description_ar, duration_fr, duration_ar, departure_frequency_fr, departure_frequency_ar, departure_cities, meeting_points_fr, meeting_points_ar, meeting_point_assignments, group_size_label_fr, group_size_label_ar, max_capacity, starting_price, previous_price, currency, highlights_fr, highlights_ar, program_fr, program_ar, accommodation_fr, accommodation_ar, accommodation_details, transport_fr, transport_ar, transport_details, cancellation_policy_fr, cancellation_policy_ar, use_default_cancellation_policy, important_info_fr, important_info_ar, special_offer_fr, special_offer_ar, cover_image_url, thumbnail_url, whatsapp_number_slot, seo_title_fr, seo_title_ar, seo_description_fr, seo_description_ar, view_count, sort_order, created_at, updated_at) VALUES (${[
        sqlLit(tripId),
        sqlLit(trip.slug),
        sqlLit(catIdBySlug.get(trip.categorySlug) || null),
        sqlLit(destIdBySlug.get(trip.destinationSlug) || null),
        sqlLit(trip.regionKey || 'atlas'),
        sqlLit(trip.status === 'published' ? 'published' : 'draft'),
        sqlLit(Boolean(trip.isFeatured)),
        sqlLit(Boolean(trip.isPopular)),
        sqlLit(trip.isAvailable !== false),
        sqlLit(nextDep),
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
        sqlLit(trip.createdAt || new Date().toISOString()),
        sqlLit(trip.updatedAt || new Date().toISOString()),
      ].join(', ')}) ON CONFLICT (slug) DO NOTHING;`,
    );

    (trip.pricingOptions || []).forEach((opt, idx) => {
      lines.push(
        `INSERT INTO public.trip_pricing_options (id, trip_id, label_fr, label_ar, description_fr, description_ar, price, previous_price, is_default, benefits_fr, benefits_ar, sort_order) VALUES (${[
          sqlLit(ensureUuid(opt.id, `pricing:${tripId}:${idx}`)),
          sqlLit(tripId),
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
        ].join(', ')}) ON CONFLICT (id) DO NOTHING;`,
      );
    });

    (trip.itinerary || []).forEach((day, idx) => {
      lines.push(
        `INSERT INTO public.trip_itinerary_days (id, trip_id, day_number, title_fr, title_ar, description_fr, description_ar) VALUES (${[
          sqlLit(ensureUuid(`${tripId}:day:${day.dayNumber || idx + 1}`, 'trip_day')),
          sqlLit(tripId),
          sqlLit(Math.max(1, Number(day.dayNumber) || idx + 1)),
          sqlLit(day.titleFr || ''),
          sqlLit(day.titleAr || ''),
          sqlLit(day.descriptionFr || ''),
          sqlLit(day.descriptionAr || ''),
        ].join(', ')}) ON CONFLICT (id) DO NOTHING;`,
      );
    });

    const maxInc = Math.max(trip.inclusionsFr?.length || 0, trip.inclusionsAr?.length || 0);
    for (let idx = 0; idx < maxInc; idx += 1) {
      lines.push(
        `INSERT INTO public.trip_inclusions (id, trip_id, text_fr, text_ar, sort_order) VALUES (${[
          sqlLit(ensureUuid(`${tripId}:inc:${idx + 1}`, 'trip_inc')),
          sqlLit(tripId),
          sqlLit(trip.inclusionsFr?.[idx] || ''),
          sqlLit(trip.inclusionsAr?.[idx] || ''),
          sqlLit(idx + 1),
        ].join(', ')}) ON CONFLICT (id) DO NOTHING;`,
      );
    }

    const maxExc = Math.max(trip.exclusionsFr?.length || 0, trip.exclusionsAr?.length || 0);
    for (let idx = 0; idx < maxExc; idx += 1) {
      lines.push(
        `INSERT INTO public.trip_exclusions (id, trip_id, text_fr, text_ar, sort_order) VALUES (${[
          sqlLit(ensureUuid(`${tripId}:exc:${idx + 1}`, 'trip_exc')),
          sqlLit(tripId),
          sqlLit(trip.exclusionsFr?.[idx] || ''),
          sqlLit(trip.exclusionsAr?.[idx] || ''),
          sqlLit(idx + 1),
        ].join(', ')}) ON CONFLICT (id) DO NOTHING;`,
      );
    }

    (trip.gallery || []).forEach((img, idx) => {
      lines.push(
        `INSERT INTO public.trip_images (id, trip_id, url, thumbnail_url, alt_fr, alt_ar, sort_order) VALUES (${[
          sqlLit(ensureUuid(img.id, `trip_img:${tripId}:${idx}`)),
          sqlLit(tripId),
          sqlLit(img.url),
          sqlLit(img.thumbnailUrl || img.url),
          sqlLit(img.altFr || ''),
          sqlLit(img.altAr || ''),
          sqlLit(idx + 1),
        ].join(', ')}) ON CONFLICT (id) DO NOTHING;`,
      );
    });
  }
  lines.push('');

  // 6. homepage_travel_sections & join table
  for (const sec of seed.travelSections) {
    const secId = ensureUuid(sec.id, 'travel_section');
    lines.push(
      `INSERT INTO public.homepage_travel_sections (id, slug, title_fr, title_ar, subtitle_fr, subtitle_ar, is_active, sort_order, sort_mode, max_visible, show_view_all, view_all_label_fr, view_all_label_ar, view_all_href, scroll_direction, autoplay_enabled, autoplay_speed, card_image_fit, presentation, background_color, view_count, created_at, updated_at) VALUES (${[
        sqlLit(secId),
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
        sqlLit(sec.createdAt || new Date().toISOString()),
        sqlLit(sec.updatedAt || new Date().toISOString()),
      ].join(', ')}) ON CONFLICT (slug) DO NOTHING;`,
    );
    (sec.tripIds || []).forEach((oldId, idx) => {
      const tid = tripIdRemap.get(oldId) || ensureUuid(oldId, 'trip');
      lines.push(
        `INSERT INTO public.homepage_travel_section_trips (section_id, trip_id, sort_order) VALUES (${sqlLit(secId)}, ${sqlLit(tid)}, ${idx + 1}) ON CONFLICT (section_id, trip_id) DO NOTHING;`,
      );
    });
  }
  lines.push('');

  // 7. team_members, testimonials, faq_items, gallery_items, legal_pages, email_templates, media_assets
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

  seed.media.forEach((m) => {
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
    lines.push(
      `INSERT INTO public.homepage_sections (id, section_key, is_visible, sort_order, content_fr, content_ar, updated_at) VALUES (${[
        sqlLit(ensureUuid(key, 'homepage_section')),
        sqlLit(key),
        sqlLit(visMap[key] !== false),
        sqlLit(idx + 1),
        sqlJsonb({}),
        sqlJsonb({}),
        sqlLit(new Date().toISOString()),
      ].join(', ')}) ON CONFLICT (section_key) DO NOTHING;`,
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
