/**
 * Safe, non-destructive, 100% idempotent Smart Orga content restoration CLI for Supabase.
 *
 * - NEVER executed automatically on server boot or Vercel deployment.
 * - Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your local environment (except `--emit-sql`).
 * - Compatible with all 29 tables from migrations 001–005 (zero new migrations, zero RLS edits).
 * - Never deletes existing production data; safe to re-run without creating duplicates.
 *
 * Usage:
 *   npx tsx scripts/seed-supabase.ts --dry-run
 *   npx tsx scripts/seed-supabase.ts
 *   npx tsx scripts/seed-supabase.ts --skip-storage
 *   npx tsx scripts/seed-supabase.ts --emit-sql supabase/restore-initial-content.sql
 *   npx tsx scripts/seed-supabase.ts --rollback .data/seed-manifest-<timestamp>.json
 */
import 'dotenv/config';
import fs from 'fs/promises';
import path from 'path';
import {
  generateIdempotentRestoreSql,
  restoreSeedToSupabase,
  rollbackSeedFromManifest,
  type RestoreManifest,
} from '../server/seedRestore.ts';
import { getSupabaseAdminClient, isSupabaseDbConfigured } from '../server/supabaseStore.ts';

function getArgValue(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx === -1) return undefined;
  return process.argv[idx + 1];
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const skipStorage = process.argv.includes('--skip-storage');
  const overwriteSettings = process.argv.includes('--overwrite-settings');
  const emitSqlPath = getArgValue('--emit-sql');
  const storageBaseUrl = getArgValue('--storage-base-url');
  const rollbackPath = getArgValue('--rollback');

  // Mode 1: Emit a ready-to-run idempotent SQL file (no Supabase credentials required)
  if (emitSqlPath) {
    const sql = generateIdempotentRestoreSql({ storagePublicBaseUrl: storageBaseUrl });
    const absOut = path.resolve(process.cwd(), emitSqlPath);
    await fs.mkdir(path.dirname(absOut), { recursive: true });
    await fs.writeFile(absOut, sql, 'utf8');
    console.log(`[seed-supabase] Wrote idempotent SQL restoration script to ${emitSqlPath} (${sql.length} bytes).`);
    return;
  }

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

  // Mode 2: Targeted rollback from a previous run manifest
  if (rollbackPath) {
    const raw = await fs.readFile(path.resolve(process.cwd(), rollbackPath), 'utf8');
    const manifest = JSON.parse(raw) as RestoreManifest;
    console.log(`[seed-supabase] Rolling back records created at ${manifest.createdAt}...`);
    await rollbackSeedFromManifest(client, manifest);
    console.log('[seed-supabase] Rollback completed cleanly (only records listed in manifest were removed).');
    return;
  }

  // Mode 3: Non-destructive idempotent restore (or --dry-run simulation)
  console.log(
    `[seed-supabase] Starting ${dryRun ? 'DRY-RUN ' : ''}non-destructive idempotent restoration (migrations 001–005)...`,
  );

  const summary = await restoreSeedToSupabase({
    client,
    rootDir: process.cwd(),
    dryRun,
    skipStorage,
    overwriteSettings,
  });

  if (!dryRun) {
    const dataDir = path.resolve(process.cwd(), '.data');
    await fs.mkdir(dataDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const manifestFile = path.join(dataDir, `seed-manifest-${stamp}.json`);
    await fs.writeFile(manifestFile, JSON.stringify(summary.manifest, null, 2), 'utf8');
    console.log(`[seed-supabase] Saved rollback manifest: ${path.relative(process.cwd(), manifestFile)}`);
  }

  if (summary.warnings.length > 0) {
    for (const w of summary.warnings) {
      console.warn(`[seed-supabase] Warning: ${w}`);
    }
  }

  console.log('[seed-supabase] Summary:', JSON.stringify({
    dryRun: summary.dryRun,
    storageMode: summary.storageMode,
    bucket: summary.bucket,
    uploadedImages: summary.uploadedImages,
    existingImages: summary.existingImages,
    insertedCounts: summary.insertedCounts,
    skippedCounts: summary.skippedCounts,
  }, null, 2));
}

main().catch((err) => {
  console.error('[seed-supabase] Fatal error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
