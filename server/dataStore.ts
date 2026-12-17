import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  ActivityLog,
  IntegrationStatus,
  MediaAsset,
  MediaFolder,
} from '../src/types/smartorga.ts';
import {
  SupabaseStoreError,
  getSupabaseAdminClient as getSupabaseClientInternal,
  insertActivityLogToSupabase,
  isServerlessOrProdRuntime,
  isSupabaseDbConfigured,
  loadFullDatabaseFromSupabase,
} from './supabaseStore.ts';
import {
  IMG_IMLIL,
  createDefaultAdminUsers,
  createDefaultAnalytics,
  createDefaultEmailTemplates,
  createDefaultFeaturedSection,
  createDefaultHeaderNav,
  createDefaultImageOptimization,
  createDefaultRegions,
  createDefaultTravelSections,
  createDefaultWhyChooseUsItems,
  createInitialSeedData,
  type PersistentDatabase,
} from './seedData.ts';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'smartorga-store.json');
const UPLOADS_ROOT = path.resolve(process.cwd(), 'public', 'uploads');

let cachedDb: PersistentDatabase | null = null;

import {
  DEFAULT_DEPARTURE_CITIES,
  DEFAULT_REGIONS,
  extractDurationNumbersFromText,
  getOrderedDestinations,
  inferScheduleFromLegacyTrip,
} from '../src/lib/tripScheduling.ts';
import {
  createInitialDepartureCitiesSeed,
  createInitialMeetingPointsSeed,
  normalizeLibraryText,
} from '../src/lib/departureLibrary.ts';

function ensureSchemaDefaults(db: PersistentDatabase): boolean {
  let mutated = false;
  if (!Array.isArray(db.travelSections)) {
    db.travelSections = createDefaultTravelSections(db.trips || []);
    db.featuredSectionSeeded = true;
    mutated = true;
  }
  const hasFeatured = db.travelSections.some(
    (s) => s.slug === 'voyages-a-la-une' || s.id === 'sec-featured-trips',
  );
  if (!db.featuredSectionSeeded) {
    if (!hasFeatured) {
      const existingSorted = [...db.travelSections].sort((a, b) => a.sortOrder - b.sortOrder);
      existingSorted.forEach((sec, idx) => {
        sec.sortOrder = idx + 2;
      });
      const featured = createDefaultFeaturedSection(db.trips || []);
      featured.sortOrder = 1;
      db.travelSections = [featured, ...existingSorted];
    }
    db.featuredSectionSeeded = true;
    mutated = true;
  }
  for (const sec of db.travelSections) {
    if (!sec.presentation) {
      sec.presentation =
        sec.slug === 'voyages-a-la-une' || sec.id === 'sec-featured-trips'
          ? 'featured_highlight'
          : 'standard';
      mutated = true;
    }
    if (sec.backgroundColor === undefined) {
      sec.backgroundColor = sec.presentation === 'featured_highlight' ? '#FBF4E8' : '';
      mutated = true;
    }
  }
  if (!db.emailTemplates) {
    db.emailTemplates = createDefaultEmailTemplates();
    mutated = true;
  }
  if (!db.headerNav) {
    db.headerNav = createDefaultHeaderNav();
    mutated = true;
  }
  if (!db.imageOptimization) {
    db.imageOptimization = createDefaultImageOptimization();
    mutated = true;
  }
  if (!Array.isArray(db.adminUsers) || db.adminUsers.length === 0) {
    db.adminUsers = createDefaultAdminUsers(db.adminAuth?.email || db.settings?.contactEmail);
    mutated = true;
  }
  if (!db.analytics) {
    db.analytics = createDefaultAnalytics();
    mutated = true;
  }
  if (db.settings && (!Array.isArray(db.settings.departureCities) || db.settings.departureCities.length === 0)) {
    const existingTripCities = (db.trips || []).flatMap((t) => t.departureCities || []);
    db.settings.departureCities = Array.from(
      new Set([...DEFAULT_DEPARTURE_CITIES, ...existingTripCities].map((c) => c.trim()).filter(Boolean)),
    );
    mutated = true;
  }
  if (!Array.isArray(db.regions) || db.regions.length === 0) {
    db.regions = createDefaultRegions();
    mutated = true;
  } else {
    const seenKeys = new Set<string>();
    const deduped = [];
    for (let idx = 0; idx < db.regions.length; idx += 1) {
      const reg = db.regions[idx];
      const normKey = typeof reg?.key === 'string' ? reg.key.trim().toLowerCase() : '';
      if (!normKey || seenKeys.has(normKey)) {
        mutated = true;
        continue;
      }
      seenKeys.add(normKey);
      if (reg.key !== normKey || typeof reg.sortOrder !== 'number') {
        mutated = true;
      }
      deduped.push({
        ...reg,
        key: normKey,
        isVisible: reg.isVisible !== false,
        sortOrder: typeof reg.sortOrder === 'number' ? reg.sortOrder : idx + 1,
      });
    }
    if (deduped.length === 0) {
      db.regions = createDefaultRegions();
      mutated = true;
    } else if (deduped.length !== db.regions.length) {
      db.regions = deduped;
    }
  }
  if (Array.isArray(db.trips)) {
    const knownRegionKeys = new Set(db.regions.map((r) => r.key.toLowerCase()));
    db.trips.forEach((trip, index) => {
      if (!trip.regionKey || !trip.regionKey.trim()) {
        const matchedDest = (db.destinations || []).find(
          (d) => d.slug === trip.destinationSlug,
        );
        trip.regionKey = (matchedDest?.regionKey || 'atlas').trim().toLowerCase();
        mutated = true;
      } else {
        const normReg = trip.regionKey.trim().toLowerCase();
        if (trip.regionKey !== normReg) {
          trip.regionKey = normReg;
          mutated = true;
        }
      }
      if (!knownRegionKeys.has(trip.regionKey)) {
        const canonical = DEFAULT_REGIONS.find((r) => r.key === trip.regionKey);
        db.regions.push(
          canonical
            ? { ...canonical, sortOrder: db.regions.length + 1 }
            : {
                id: `reg-${trip.regionKey}`,
                key: trip.regionKey,
                nameFr: trip.regionKey,
                nameAr: trip.regionKey,
                isVisible: true,
                sortOrder: db.regions.length + 1,
              },
        );
        knownRegionKeys.add(trip.regionKey);
        mutated = true;
      }
      if (trip.imageDisplayMode === undefined) {
        trip.imageDisplayMode = 'cover';
        mutated = true;
      }
      if (trip.isAvailable === undefined) {
        trip.isAvailable = true;
        mutated = true;
      }
      if (!trip.nextDepartureDate && !trip.departureSchedule) {
        const d = new Date();
        d.setDate(d.getDate() + (index + 1) * 7);
        trip.nextDepartureDate = d.toISOString().slice(0, 10);
        mutated = true;
      }
      if (!Array.isArray(trip.destinationsList) || trip.destinationsList.length === 0) {
        const hydratedStops = getOrderedDestinations(trip, db.destinations || []);
        if (hydratedStops.length > 0) {
          trip.destinationsList = hydratedStops;
          mutated = true;
        }
      }
      if (!trip.departureSchedule) {
        trip.departureSchedule = inferScheduleFromLegacyTrip(trip);
        mutated = true;
      }
      if (trip.durationDays === undefined) {
        const parsedDur = extractDurationNumbersFromText(trip.durationFr, trip.durationAr);
        trip.durationDays = parsedDur.days;
        trip.durationNights = parsedDur.nights;
        trip.durationAutoGenerate = true;
        mutated = true;
      }
      if (trip.hasBeenPublished === undefined) {
        trip.hasBeenPublished = trip.status === 'published';
        mutated = true;
      }
    });
  }
  const nowIso = new Date().toISOString();
  if (!Array.isArray(db.departureCitiesLibrary) || db.departureCitiesLibrary.length === 0) {
    db.departureCitiesLibrary = createInitialDepartureCitiesSeed(nowIso);
    mutated = true;
  }
  // Ensure any existing settings/trip departure cities exist in the central city library
  const knownCityNorms = new Set(db.departureCitiesLibrary.map((c) => c.normalizedName));
  const legacyCities = [
    ...(db.settings?.departureCities || []),
    ...(db.trips || []).flatMap((t) => t.departureCities || []),
  ];
  for (const rawCity of legacyCities) {
    const clean = typeof rawCity === 'string' ? rawCity.trim() : '';
    const norm = normalizeLibraryText(clean);
    if (norm && !knownCityNorms.has(norm)) {
      knownCityNorms.add(norm);
      db.departureCitiesLibrary.push({
        id: `city-${crypto.randomUUID().slice(0, 8)}`,
        name: clean,
        nameAr: '',
        normalizedName: norm,
        isActive: true,
        sortOrder: db.departureCitiesLibrary.length,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      mutated = true;
    }
  }
  if (!Array.isArray(db.meetingPointsLibrary)) {
    db.meetingPointsLibrary = createInitialMeetingPointsSeed(nowIso);
    mutated = true;
  }
  if (db.homepage?.hero) {
    if (db.homepage.hero.mobileHeroImageUrl === undefined) {
      db.homepage.hero.mobileHeroImageUrl = db.homepage.hero.heroImageUrl || IMG_IMLIL;
      mutated = true;
    }
    if (db.homepage.hero.mobileHeroPreviousImageUrl === undefined) {
      db.homepage.hero.mobileHeroPreviousImageUrl = '';
      mutated = true;
    }
    if (typeof db.homepage.hero.mobileHeroPositionX !== 'number') {
      db.homepage.hero.mobileHeroPositionX = 50;
      mutated = true;
    }
    if (typeof db.homepage.hero.mobileHeroPositionY !== 'number') {
      db.homepage.hero.mobileHeroPositionY = 50;
      mutated = true;
    }
    if (typeof db.homepage.hero.mobileHeroOverlayEnabledFr !== 'boolean') {
      db.homepage.hero.mobileHeroOverlayEnabledFr = true;
      mutated = true;
    }
    if (typeof db.homepage.hero.mobileHeroOverlayOpacityFr !== 'number') {
      db.homepage.hero.mobileHeroOverlayOpacityFr = 52;
      mutated = true;
    }
    if (typeof db.homepage.hero.mobileHeroOverlayPosXFr !== 'number') {
      db.homepage.hero.mobileHeroOverlayPosXFr = 16;
      mutated = true;
    }
    if (typeof db.homepage.hero.mobileHeroOverlayPosYFr !== 'number') {
      db.homepage.hero.mobileHeroOverlayPosYFr = 38;
      mutated = true;
    }
    if (typeof db.homepage.hero.mobileHeroOverlaySizeFr !== 'number') {
      db.homepage.hero.mobileHeroOverlaySizeFr = 58;
      mutated = true;
    }
    if (db.homepage.hero.mobileHeroImageUrlAr === undefined) {
      db.homepage.hero.mobileHeroImageUrlAr = '';
      mutated = true;
    }
    if (db.homepage.hero.mobileHeroPreviousImageUrlAr === undefined) {
      db.homepage.hero.mobileHeroPreviousImageUrlAr = '';
      mutated = true;
    }
    if (typeof db.homepage.hero.mobileHeroPositionXAr !== 'number') {
      db.homepage.hero.mobileHeroPositionXAr = db.homepage.hero.mobileHeroPositionX;
      mutated = true;
    }
    if (typeof db.homepage.hero.mobileHeroPositionYAr !== 'number') {
      db.homepage.hero.mobileHeroPositionYAr = db.homepage.hero.mobileHeroPositionY;
      mutated = true;
    }
    if (typeof db.homepage.hero.mobileHeroOverlayEnabledAr !== 'boolean') {
      db.homepage.hero.mobileHeroOverlayEnabledAr = true;
      mutated = true;
    }
    if (typeof db.homepage.hero.mobileHeroOverlayOpacityAr !== 'number') {
      db.homepage.hero.mobileHeroOverlayOpacityAr = 52;
      mutated = true;
    }
    if (typeof db.homepage.hero.mobileHeroOverlayPosXAr !== 'number') {
      db.homepage.hero.mobileHeroOverlayPosXAr = 84;
      mutated = true;
    }
    if (typeof db.homepage.hero.mobileHeroOverlayPosYAr !== 'number') {
      db.homepage.hero.mobileHeroOverlayPosYAr = 38;
      mutated = true;
    }
    if (typeof db.homepage.hero.mobileHeroOverlaySizeAr !== 'number') {
      db.homepage.hero.mobileHeroOverlaySizeAr = 58;
      mutated = true;
    }
    const legacyBlurKeys = [
      'mobileHeroBlurEnabledFr',
      'mobileHeroBlurIntensityFr',
      'mobileHeroBlurPosXFr',
      'mobileHeroBlurPosYFr',
      'mobileHeroBlurSizeFr',
      'mobileHeroBlurEnabledAr',
      'mobileHeroBlurIntensityAr',
      'mobileHeroBlurPosXAr',
      'mobileHeroBlurPosYAr',
      'mobileHeroBlurSizeAr',
    ] as const;
    for (const key of legacyBlurKeys) {
      if (key in db.homepage.hero) {
        delete (db.homepage.hero as Record<string, unknown>)[key];
        mutated = true;
      }
    }
  }
  if (db.homepage?.whyChooseUs) {
    const whyItems = db.homepage.whyChooseUs.items;
    const isLegacySixSeed =
      Array.isArray(whyItems) &&
      whyItems.length === 6 &&
      whyItems[0]?.id === 'why-1' &&
      whyItems[0]?.titleFr === 'Transport Touristique Confort' &&
      whyItems[5]?.id === 'why-6';
    if (!Array.isArray(whyItems) || whyItems.length === 0 || isLegacySixSeed) {
      db.homepage.whyChooseUs.items = createDefaultWhyChooseUsItems();
      mutated = true;
    }
  }
  return mutated;
}

export function getSupabaseAdminClient(): SupabaseClient | null {
  return getSupabaseClientInternal();
}

export function getIntegrationStatus(): IntegrationStatus {
  const hasSupaDb = isSupabaseDbConfigured();
  const hasSupaClient = Boolean(
    process.env.VITE_SUPABASE_URL?.trim() && process.env.VITE_SUPABASE_ANON_KEY?.trim(),
  );
  const hasResend = Boolean(process.env.RESEND_API_KEY?.trim());
  return {
    supabaseDatabase: hasSupaDb,
    supabaseAuth: hasSupaDb && hasSupaClient,
    supabaseStorage: hasSupaDb,
    resendEmail: hasResend,
    storageMode: hasSupaDb ? 'supabase' : 'local_preview',
  };
}

export async function getDatabase(): Promise<PersistentDatabase> {
  if (isSupabaseDbConfigured()) {
    return loadFullDatabaseFromSupabase();
  }
  if (isServerlessOrProdRuntime()) {
    throw new SupabaseStoreError(
      'getDatabase',
      'Supabase server credentials (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY) are missing in production.',
      'SUPABASE_NOT_CONFIGURED',
      503,
    );
  }
  if (cachedDb) return cachedDb;
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw) as PersistentDatabase;
    const upgraded = ensureSchemaDefaults(parsed);
    cachedDb = parsed;
    if (upgraded) {
      await saveDatabase(parsed);
    }
    return cachedDb;
  } catch {
    const seed = createInitialSeedData();
    await saveDatabase(seed);
    return seed;
  }
}

export async function saveDatabase(db: PersistentDatabase): Promise<void> {
  // When Supabase is authoritative, individual entity writes go straight to PostgreSQL.
  // Never attempt local filesystem writes in Supabase or serverless production mode.
  if (isSupabaseDbConfigured() || isServerlessOrProdRuntime()) {
    return;
  }
  cachedDb = db;
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmpFile = `${DATA_FILE}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  await fs.writeFile(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  await fs.rename(tmpFile, DATA_FILE);
}

export async function appendActivityLog(
  db: PersistentDatabase,
  actorEmail: string,
  action: string,
  entityType: string,
  details: string,
  entityId?: string,
): Promise<ActivityLog> {
  const entry: ActivityLog = {
    id: crypto.randomUUID(),
    actorEmail,
    action,
    entityType,
    entityId,
    details,
    createdAt: new Date().toISOString(),
  };
  db.activityLogs.unshift(entry);
  if (db.activityLogs.length > 250) {
    db.activityLogs = db.activityLogs.slice(0, 250);
  }

  if (isSupabaseDbConfigured()) {
    try {
      await insertActivityLogToSupabase(entry);
    } catch (err) {
      console.error('[ActivityLog] Failed to persist log in Supabase:', err instanceof Error ? err.message : err);
    }
  }
  return entry;
}

const ALLOWED_FOLDERS: MediaFolder[] = [
  'trips',
  'destinations',
  'team',
  'testimonials',
  'homepage',
  'gallery',
  'branding',
];

const MIME_TO_EXT: Record<string, string> = {
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

export async function persistUploadedImage(params: {
  fileName: string;
  folder: MediaFolder;
  mimeType: string;
  base64Data: string;
  thumbBase64Data?: string;
  altFr: string;
  altAr: string;
  width: number;
  height: number;
  sha256Hash: string;
}): Promise<MediaAsset> {
  if (!ALLOWED_FOLDERS.includes(params.folder)) {
    throw new Error('Dossier média non autorisé.');
  }
  const ext = MIME_TO_EXT[params.mimeType];
  if (!ext) {
    throw new Error('Format d’image non pris en charge (WebP, AVIF, JPEG, PNG uniquement).');
  }

  const buffer = Buffer.from(params.base64Data, 'base64');
  if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
    throw new Error('La taille de l’image doit être inférieure à 5 Mo.');
  }
  const thumbBuffer = params.thumbBase64Data
    ? Buffer.from(params.thumbBase64Data, 'base64')
    : buffer;

  const safeBase = params.fileName
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 50) || 'image';
  const uniqueSuffix = crypto.randomBytes(4).toString('hex');
  const mainFileName = `${safeBase}-${uniqueSuffix}.${ext}`;
  const thumbFileName = `${safeBase}-${uniqueSuffix}-thumb.${ext}`;
  const storagePath = `${params.folder}/${mainFileName}`;
  const thumbStoragePath = `${params.folder}/${thumbFileName}`;

  const supa = getSupabaseAdminClient();
  const bucket = process.env.SUPABASE_STORAGE_BUCKET?.trim() || 'smartorga-media';

  if (supa) {
    const mainUp = await supa.storage.from(bucket).upload(storagePath, buffer, {
      contentType: params.mimeType,
      cacheControl: '31536000',
      upsert: false,
    });
    if (mainUp.error) {
      console.error('[Supabase:Storage] Upload failed:', {
        bucket,
        storagePath,
        message: mainUp.error.message,
      });
      throw new Error(
        `Échec du téléversement vers Supabase Storage (bucket « ${bucket} ») : ${mainUp.error.message}`,
      );
    }
    const thumbUp = await supa.storage.from(bucket).upload(thumbStoragePath, thumbBuffer, {
      contentType: params.mimeType,
      cacheControl: '31536000',
      upsert: false,
    });
    if (thumbUp.error) {
      console.warn('[Supabase:Storage] Thumbnail upload failed, falling back to main URL:', {
        bucket,
        thumbStoragePath,
        message: thumbUp.error.message,
      });
    }
    const { data: mainPub } = supa.storage.from(bucket).getPublicUrl(storagePath);
    const { data: thumbPub } = thumbUp.error
      ? { data: mainPub }
      : supa.storage.from(bucket).getPublicUrl(thumbStoragePath);
    return {
      id: crypto.randomUUID(),
      fileName: mainFileName,
      storagePath,
      publicUrl: mainPub.publicUrl,
      thumbnailUrl: thumbPub.publicUrl,
      folder: params.folder,
      altFr: params.altFr,
      altAr: params.altAr,
      mimeType: params.mimeType,
      sizeBytes: buffer.length,
      width: params.width,
      height: params.height,
      sha256Hash: params.sha256Hash,
      createdAt: new Date().toISOString(),
    };
  }

  if (isServerlessOrProdRuntime()) {
    throw new Error(
      'Supabase Storage n’est pas configuré en production (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY manquants).',
    );
  }

  // Confined local storage fallback inside public/uploads/<folder> (local preview dev only)
  const targetDir = path.resolve(UPLOADS_ROOT, params.folder);
  if (!targetDir.startsWith(UPLOADS_ROOT + path.sep)) {
    throw new Error('Chemin de stockage invalide.');
  }
  await fs.mkdir(targetDir, { recursive: true });

  const mainAbs = path.resolve(targetDir, mainFileName);
  const thumbAbs = path.resolve(targetDir, thumbFileName);
  if (!mainAbs.startsWith(targetDir + path.sep) || !thumbAbs.startsWith(targetDir + path.sep)) {
    throw new Error('Chemin de fichier invalide.');
  }

  await fs.writeFile(mainAbs, buffer);
  await fs.writeFile(thumbAbs, thumbBuffer);

  return {
    id: crypto.randomUUID(),
    fileName: mainFileName,
    storagePath,
    publicUrl: `/uploads/${params.folder}/${mainFileName}`,
    thumbnailUrl: `/uploads/${params.folder}/${thumbFileName}`,
    folder: params.folder,
    altFr: params.altFr,
    altAr: params.altAr,
    mimeType: params.mimeType,
    sizeBytes: buffer.length,
    width: params.width,
    height: params.height,
    sha256Hash: params.sha256Hash,
    createdAt: new Date().toISOString(),
  };
}

export async function removeStoredImageIfLocal(asset: MediaAsset): Promise<void> {
  const supa = getSupabaseAdminClient();
  const bucket = process.env.SUPABASE_STORAGE_BUCKET?.trim() || 'smartorga-media';
  if (supa && asset.publicUrl.startsWith('http')) {
    const pathsToRemove = [asset.storagePath];
    const dotIdx = asset.storagePath.lastIndexOf('.');
    if (dotIdx > 0) {
      pathsToRemove.push(
        `${asset.storagePath.slice(0, dotIdx)}-thumb${asset.storagePath.slice(dotIdx)}`,
      );
    }
    const { error } = await supa.storage.from(bucket).remove(pathsToRemove);
    if (error) {
      console.warn('[Supabase:Storage] Failed to remove old object(s):', {
        bucket,
        message: error.message,
      });
    }
    return;
  }
  if (!isServerlessOrProdRuntime() && asset.publicUrl.startsWith('/uploads/')) {
    const rel = asset.publicUrl.slice('/uploads/'.length);
    const resolved = path.resolve(UPLOADS_ROOT, rel);
    if (resolved.startsWith(UPLOADS_ROOT + path.sep)) {
      await fs.unlink(resolved).catch(() => undefined);
    }
  }
}

export function generateBookingReference(prefix: 'SO' | 'PV'): string {
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${datePart}-${randPart}`;
}
