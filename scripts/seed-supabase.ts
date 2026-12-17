/**
 * Controlled, opt-in one-time Supabase seeding script for Smart Orga V2.
 *
 * IMPORTANT:
 * - NEVER executed automatically on server boot or Vercel deployment.
 * - Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your local environment.
 * - Compatible with the 29 existing tables created by migrations 001-005.
 * - Refuses to overwrite non-empty production data unless `--force` is explicitly passed.
 *
 * Usage:
 *   npx tsx scripts/seed-supabase.ts
 *   npx tsx scripts/seed-supabase.ts --force
 */
import 'dotenv/config';
import { createInitialSeedData } from '../server/seedData.ts';
import {
  ensureUuid,
  getSupabaseAdminClient,
  isSupabaseDbConfigured,
  saveCmsModuleToSupabase,
  saveEmailTemplatesToSupabase,
  saveHomepageToSupabase,
  saveSettingsToSupabase,
  syncCategoriesToSupabase,
  syncDestinationsToSupabase,
  syncFaqsToSupabase,
  syncGalleryToSupabase,
  syncLegalPagesToSupabase,
  syncTeamToSupabase,
  syncTestimonialsToSupabase,
  upsertDepartureCityToSupabase,
  upsertMeetingPointToSupabase,
  upsertTravelSectionToSupabase,
  upsertTripToSupabase,
} from '../server/supabaseStore.ts';

async function main() {
  const force = process.argv.includes('--force');

  if (!isSupabaseDbConfigured()) {
    console.error(
      '[seed-supabase] Missing SUPABASE_URL (or VITE_SUPABASE_URL) and/or SUPABASE_SERVICE_ROLE_KEY.',
    );
    process.exit(1);
  }

  const client = getSupabaseAdminClient();
  if (!client) {
    console.error('[seed-supabase] Unable to initialize Supabase admin client.');
    process.exit(1);
  }

  // Safety check: refuse to overwrite an already-populated database unless --force is given
  const [{ count: tripsCount, error: tripsErr }, { count: settingsCount, error: settingsErr }] =
    await Promise.all([
      client.from('trips').select('id', { count: 'exact', head: true }),
      client.from('site_settings').select('id', { count: 'exact', head: true }),
    ]);

  if (tripsErr || settingsErr) {
    console.error('[seed-supabase] Database check failed:', tripsErr?.message || settingsErr?.message);
    process.exit(1);
  }

  if (!force && ((tripsCount ?? 0) > 0 || (settingsCount ?? 0) > 0)) {
    console.error(
      `[seed-supabase] Aborting: database already contains data (trips=${tripsCount ?? 0}, site_settings=${settingsCount ?? 0}). Pass --force to overwrite.`,
    );
    process.exit(1);
  }

  console.log('[seed-supabase] Seeding initial Smart Orga catalog into Supabase (migrations 001-005 schema)...');
  const seed = createInitialSeedData();

  await saveSettingsToSupabase(seed.settings);
  await saveHomepageToSupabase(seed.homepage);
  await saveCmsModuleToSupabase('header_nav', seed.headerNav);
  await saveCmsModuleToSupabase('image_optimization', seed.imageOptimization);
  await saveCmsModuleToSupabase('regions', seed.regions);
  await saveEmailTemplatesToSupabase(seed.emailTemplates);

  const categories = await syncCategoriesToSupabase(seed.categories);
  const destinations = await syncDestinationsToSupabase(seed.destinations);
  await syncTeamToSupabase(seed.team);
  await syncTestimonialsToSupabase(seed.testimonials);
  await syncFaqsToSupabase(seed.faqs);
  await syncGalleryToSupabase(seed.gallery);
  await syncLegalPagesToSupabase(seed.legalPages);

  for (const city of seed.departureCitiesLibrary) {
    await upsertDepartureCityToSupabase(city);
  }
  for (const mp of seed.meetingPointsLibrary) {
    await upsertMeetingPointToSupabase(mp);
  }

  const tripIdRemap = new Map<string, string>();
  for (const trip of seed.trips) {
    const newUuid = ensureUuid(trip.id, 'trip');
    tripIdRemap.set(trip.id, newUuid);
    await upsertTripToSupabase(
      { ...trip, id: newUuid },
      categories,
      destinations,
    );
  }

  for (const section of seed.travelSections) {
    const remappedTripIds = section.tripIds
      .map((id) => tripIdRemap.get(id) || ensureUuid(id, 'trip'))
      .filter(Boolean);
    await upsertTravelSectionToSupabase({
      ...section,
      id: ensureUuid(section.id, 'travel-section'),
      tripIds: remappedTripIds,
    });
  }

  console.log(
    `[seed-supabase] Done! Seeded ${seed.trips.length} trips, ${seed.travelSections.length} travel sections, ${seed.team.length} team members, ${seed.testimonials.length} testimonials, ${seed.faqs.length} FAQs, ${seed.gallery.length} gallery items, and ${seed.legalPages.length} legal pages.`,
  );
}

main().catch((err) => {
  console.error('[seed-supabase] Fatal error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
