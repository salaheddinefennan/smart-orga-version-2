/**
 * Hardened, non-destructive, 100% idempotent Smart Orga content restoration CLI for Supabase.
 *
 * - NEVER executed automatically on server boot or Vercel deployment.
 * - Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your local environment (except `--emit-sql`).
 * - Compatible with all 29 tables from migrations 001–005 (zero new migrations, zero RLS edits).
 * - Pre-flight checks `smartorga-media` bucket existence, `public === true`, file size limit, and MIME type
 *   BEFORE any upload or DB write (in both normal and `--dry-run` modes).
 * - Never overwrites `site_settings` or existing production data; saves partial manifests on error.
 * - Rollback verifies SHA-256 ownership fingerprints and protects post-seed admin edits and bookings.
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
  SeedRestoreError,
  generateIdempotentRestoreSql,
  hasAnyManifestWrites,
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

async function saveManifestFile(manifest: RestoreManifest, suffix = ''): Promise<string> {
  const dataDir = path.resolve(process.cwd(), '.data');
  await fs.mkdir(dataDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const manifestFile = path.join(dataDir, `seed-manifest-${stamp}${suffix}.json`);
  await fs.writeFile(manifestFile, JSON.stringify(manifest, null, 2), 'utf8');
  return path.relative(process.cwd(), manifestFile);
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const skipStorage = process.argv.includes('--skip-storage');
  const emitSqlPath = getArgValue('--emit-sql');
  const storageBaseUrl = getArgValue('--storage-base-url');
  const rollbackPath = getArgValue('--rollback');

  if (process.argv.includes('--overwrite-settings')) {
    console.error(
      '[seed-supabase] Refused: --overwrite-settings has been disabled to prevent irreversible production settings overwrites.',
    );
    process.exit(1);
  }

  // Mode 1: Emit a ready-to-run idempotent SQL file (no Supabase credentials required)
  if (emitSqlPath) {
    const sql = generateIdempotentRestoreSql({
      storagePublicBaseUrl: storageBaseUrl,
      rootDir: process.cwd(),
    });
    const absOut = path.resolve(process.cwd(), emitSqlPath);
    await fs.mkdir(path.dirname(absOut), { recursive: true });
    await fs.writeFile(absOut, sql, 'utf8');
    console.log(
      `[seed-supabase] Wrote idempotent SQL restoration script to ${emitSqlPath} (${sql.length} bytes).`,
    );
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

  // Mode 2: Ownership-verified rollback from a previous run manifest
  if (rollbackPath) {
    const raw = await fs.readFile(path.resolve(process.cwd(), rollbackPath), 'utf8');
    const manifest = JSON.parse(raw) as RestoreManifest;
    console.log(`[seed-supabase] Running ownership-verified rollback for manifest created at ${manifest.createdAt}...`);
    const report = await rollbackSeedFromManifest(client, manifest);
    console.log('[seed-supabase] Rollback report:', JSON.stringify(report, null, 2));
    if (report.storageErrors.length > 0) {
      console.error('[seed-supabase] Rollback finished with Storage errors:', report.storageErrors);
      process.exit(1);
    }
    return;
  }

  // Mode 3: Strictly non-destructive idempotent restore (or --dry-run simulation)
  console.log(
    `[seed-supabase] Starting ${dryRun ? 'DRY-RUN ' : ''}hardened non-destructive restoration (migrations 001–005)...`,
  );

  try {
    const summary = await restoreSeedToSupabase({
      client,
      rootDir: process.cwd(),
      dryRun,
      skipStorage,
    });

    if (!dryRun) {
      const relPath = await saveManifestFile(summary.manifest);
      console.log(`[seed-supabase] Saved rollback manifest: ${relPath}`);
    }

    if (summary.warnings.length > 0) {
      for (const w of summary.warnings) {
        console.warn(`[seed-supabase] Warning: ${w}`);
      }
    }

    console.log(
      '[seed-supabase] Summary:',
      JSON.stringify(
        {
          dryRun: summary.dryRun,
          storageMode: summary.storageMode,
          bucket: summary.bucket,
          bucketPreflight: summary.bucketPreflight,
          uploadedImages: summary.uploadedImages,
          existingImages: summary.existingImages,
          insertedCounts: summary.insertedCounts,
          skippedCounts: summary.skippedCounts,
        },
        null,
        2,
      ),
    );
  } catch (err) {
    if (err instanceof SeedRestoreError) {
      if (!dryRun && hasAnyManifestWrites(err.manifest)) {
        const relPath = await saveManifestFile(err.manifest, '-partial');
        console.error(`[seed-supabase] Saved PARTIAL rollback manifest after failure: ${relPath}`);
      }
      console.error('[seed-supabase] Restoration aborted:', err.message);
      process.exit(1);
    }
    throw err;
  }
}

main().catch((err) => {
  console.error('[seed-supabase] Fatal error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
