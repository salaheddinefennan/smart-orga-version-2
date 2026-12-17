/**
 * Automated verification suite for Smart Orga V2 Serverless API, Supabase schema compatibility,
 * error handling, admin RBAC enforcement, and client bundle secret isolation.
 *
 * Runs directly under pure Node.js ESM (`node --test tests/api.test.mjs`) against the actual
 * bundled Vercel Serverless Function artifact (`api/index.js`) with zero extra test dependencies.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const API_BUNDLE_PATH = path.join(ROOT_DIR, 'api', 'index.js');

async function startHttpServer(handler) {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

async function importFreshApiApp() {
  const mod = await import(`${API_BUNDLE_PATH}?cachebust=${Date.now()}-${Math.random()}`);
  assert.equal(typeof mod.default, 'function', 'api/index.js default export must be an Express app');
  return mod.default;
}

describe('1. Vercel Serverless Bundle & Static Architecture Checks', () => {
  it('api/index.js exists, is pure ESM with zero relative imports and zero app.listen()', () => {
    assert.equal(fs.existsSync(API_BUNDLE_PATH), true, 'api/index.js must be built via npm run build:api');
    const src = fs.readFileSync(API_BUNDLE_PATH, 'utf8');
    const imports = [...src.matchAll(/^import\s+.*$/gm)].map((m) => m[0]);
    for (const imp of imports) {
      assert.equal(
        /\.\.?\//.test(imp),
        false,
        `Bundled api/index.js must not contain relative imports (found: ${imp})`,
      );
    }
    assert.equal(src.includes('.listen('), false, 'Serverless api/index.js must never call app.listen()');
    assert.equal(
      src.includes('dotenv/config'),
      false,
      'Serverless api/index.js must not import CJS dotenv/config at top level',
    );
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    assert.equal(pkg.engines?.node, '22.x', 'package.json must pin engines.node to 22.x matching esbuild target');
  });

  it('vercel.json routes /api/* to /api serverless function and prevents index.html interception', () => {
    const config = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'vercel.json'), 'utf8'));
    assert.ok(Array.isArray(config.rewrites), 'vercel.json must define rewrites');
    const apiRewrite = config.rewrites.find((r) => r.source === '/api/(.*)');
    assert.ok(apiRewrite, 'vercel.json must rewrite /api/(.*)');
    assert.match(apiRewrite.destination, /^\/api(\?|$)/);
    const spaFallback = config.rewrites.find((r) => r.destination === '/index.html');
    assert.ok(spaFallback, 'vercel.json must define SPA fallback');
    assert.notEqual(spaFallback.source, '/(.*)', 'SPA fallback must exclude /api paths');
    assert.ok(spaFallback.source.includes('?!api'), 'SPA fallback must exclude /api via negative lookahead');
  });

  it('No service-role secret or server data layer is exposed in frontend dist/ bundles', () => {
    const distAssetsDir = path.join(ROOT_DIR, 'dist', 'assets');
    assert.equal(fs.existsSync(distAssetsDir), true, 'dist/assets must exist after npm run build');
    const jsFiles = fs.readdirSync(distAssetsDir).filter((f) => f.endsWith('.js'));
    assert.ok(jsFiles.length > 0, 'Expected at least one built frontend JS chunk');
    for (const file of jsFiles) {
      const content = fs.readFileSync(path.join(distAssetsDir, file), 'utf8');
      assert.equal(
        content.includes('SUPABASE_SERVICE_ROLE_KEY'),
        false,
        `Frontend bundle ${file} must not reference SUPABASE_SERVICE_ROLE_KEY`,
      );
      assert.equal(
        content.includes('loadPublicBootstrapFromSupabase'),
        false,
        `Frontend bundle ${file} must not include server-side supabaseStore code`,
      );
    }
  });
});

describe('2. Supabase Schema Compatibility (Migrations 001–005)', () => {
  it('Every table and column queried by server/*.ts exists in migrations 001–005', () => {
    const migDir = path.join(ROOT_DIR, 'supabase', 'migrations');
    const migFiles = fs.readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort();
    const schema = new Map();

    for (const file of migFiles) {
      const sql = fs.readFileSync(path.join(migDir, file), 'utf8');
      for (const m of sql.matchAll(/CREATE TABLE IF NOT EXISTS public\.([a-z0-9_]+)\s*\(([\s\S]*?)\);/gi)) {
        const tbl = m[1];
        if (!schema.has(tbl)) schema.set(tbl, new Set());
        for (const line of m[2].split('\n')) {
          const t = line.trim();
          if (!t || t.startsWith('--') || /^(PRIMARY|UNIQUE|CHECK|CONSTRAINT|FOREIGN)\b/i.test(t)) continue;
          const col = t.match(/^([a-z0-9_]+)\s+/i);
          if (col) schema.get(tbl).add(col[1]);
        }
      }
      for (const m of sql.matchAll(/ALTER TABLE public\.([a-z0-9_]+)([\s\S]*?);/gi)) {
        const tbl = m[1];
        if (!schema.has(tbl)) schema.set(tbl, new Set());
        for (const c of m[2].matchAll(/ADD COLUMN IF NOT EXISTS\s+([a-z0-9_]+)/gi)) {
          schema.get(tbl).add(c[1]);
        }
      }
    }

    assert.equal(schema.size, 29, 'Migrations 001–005 must define exactly 29 public tables');

    for (const relPath of ['server/supabaseStore.ts', 'server/auth.ts', 'server/apiApp.ts']) {
      const src = fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
      const fromMatches = [...src.matchAll(/\.from\(\s*['"]([a-z0-9_]+)['"]\s*\)/g)];
      for (let i = 0; i < fromMatches.length; i += 1) {
        const m = fromMatches[i];
        const start = m.index ?? 0;
        const prefix = src.slice(Math.max(0, start - 12), start);
        if (prefix.includes('storage')) continue;
        const nextStart = i + 1 < fromMatches.length ? (fromMatches[i + 1].index ?? src.length) : src.length;
        const chain = src.slice(start + m[0].length, Math.min(nextStart, start + 1500));
        const tbl = m[1];
        const cols = schema.get(tbl);
        assert.ok(cols, `${relPath} references unknown table "${tbl}"`);
        for (const s of chain.matchAll(/\.select\(\s*['"]([^'"]+)['"]\s*\)/g)) {
          if (s[1].trim() === '*') continue;
          for (const col of s[1].split(',').map((x) => x.trim()).filter(Boolean)) {
            assert.ok(cols.has(col), `${relPath} selects missing column "${tbl}.${col}"`);
          }
        }
        for (const q of chain.matchAll(/\.(?:eq|neq|in|order)\(\s*['"]([a-z0-9_]+)['"]/g)) {
          assert.ok(cols.has(q[1]), `${relPath} filters/orders on missing column "${tbl}.${q[1]}"`);
        }
        for (const oc of chain.matchAll(/onConflict:\s*['"]([a-z0-9_, ]+)['"]/g)) {
          for (const col of oc[1].split(',').map((x) => x.trim()).filter(Boolean)) {
            assert.ok(cols.has(col), `${relPath} uses onConflict on missing column "${tbl}.${col}"`);
          }
        }
      }
    }
  });
});

describe('3. Production API Endpoints (Simulated Supabase PostgREST + Auth)', () => {
  let mockSupabase;
  let apiServer;
  let savedEnv;

  before(async () => {
    savedEnv = { ...process.env };
    mockSupabase = await startHttpServer((req, res) => {
      const url = new URL(req.url || '/', 'http://127.0.0.1');

      // Mock Supabase Auth getUser endpoint for admin authorization tests
      if (url.pathname.startsWith('/auth/v1/user')) {
        const auth = req.headers.authorization || '';
        if (auth === 'Bearer valid-non-admin-jwt') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ id: '00000000-0000-4000-8000-000000000099', email: 'visitor@example.com' }));
          return;
        }
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ message: 'Invalid JWT' }));
        return;
      }

      // Mock empty PostgREST tables (matching freshly migrated Supabase DB)
      res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Range': '*/0' });
      res.end('[]');
    });

    process.env.VERCEL = '1';
    process.env.NODE_ENV = 'production';
    process.env.SUPABASE_URL = mockSupabase.baseUrl;
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key-not-real';

    const app = await importFreshApiApp();
    apiServer = await startHttpServer((req, res) => app(req, res));
  });

  after(async () => {
    if (apiServer) await apiServer.close();
    if (mockSupabase) await mockSupabase.close();
    process.env = savedEnv;
  });

  it('GET /api/health returns HTTP 200 and valid operational JSON when Supabase is reachable', async () => {
    const resp = await fetch(`${apiServer.baseUrl}/api?__route=/api/health`);
    assert.equal(resp.status, 200);
    assert.match(resp.headers.get('content-type') || '', /application\/json/);
    const json = await resp.json();
    assert.equal(json.ok, true);
    assert.equal(json.api, 'operational');
    assert.equal(json.databaseReachable, true);
    assert.equal(json.databaseStatus, 'connected');
  });

  it('GET /api/public/bootstrap returns HTTP 200 and matches PublicSiteBootstrap contract', async () => {
    const resp = await fetch(`${apiServer.baseUrl}/api?__route=/api/public/bootstrap`);
    assert.equal(resp.status, 200);
    assert.match(resp.headers.get('content-type') || '', /application\/json/);
    const json = await resp.json();

    assert.equal(json.meta?.dataSource, 'supabase');
    assert.equal(json.meta?.isEmptyDatabase, true);
    assert.equal(typeof json.settings?.companyName, 'string');
    assert.equal(json.settings?.notificationEmail, '', 'Internal notificationEmail must be scrubbed');
    assert.ok(Array.isArray(json.homepage?.sectionOrder) && json.homepage.sectionOrder.length > 0);
    assert.ok(Array.isArray(json.headerNav?.links));
    assert.ok(Array.isArray(json.trips));
    assert.ok(Array.isArray(json.travelSections));
    assert.ok(Array.isArray(json.categories));
    assert.ok(Array.isArray(json.destinations));
    assert.ok(Array.isArray(json.team));
    assert.ok(Array.isArray(json.testimonials));
    assert.ok(Array.isArray(json.faqs));
    assert.ok(Array.isArray(json.gallery));
    assert.ok(Array.isArray(json.legalPages));
    assert.equal('bookings' in json, false, 'Public bootstrap must never expose bookings PII');
    assert.equal('privateRequests' in json, false, 'Public bootstrap must never expose privateRequests PII');
    assert.equal('adminUsers' in json, false, 'Public bootstrap must never expose adminUsers');
  });

  it('POST /api/public/track accepts valid POST payload and returns HTTP 200 JSON', async () => {
    const resp = await fetch(`${apiServer.baseUrl}/api?__route=/api/public/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'visit' }),
    });
    assert.equal(resp.status, 200);
    assert.match(resp.headers.get('content-type') || '', /application\/json/);
    const json = await resp.json();
    assert.equal(json.ok, true);
    assert.equal(json.recorded, true);
  });

  it('Invalid requests return meaningful 4xx JSON responses rather than 500 errors', async () => {
    // 1. Invalid tracking event payload -> 400
    const badTrack = await fetch(`${apiServer.baseUrl}/api?__route=/api/public/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'invalid_event_type' }),
    });
    assert.equal(badTrack.status, 400);
    assert.match(badTrack.headers.get('content-type') || '', /application\/json/);

    // 2. Malformed JSON syntax -> 400 (must not crash function)
    const malformed = await fetch(`${apiServer.baseUrl}/api?__route=/api/public/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });
    assert.equal(malformed.status, 400);
    assert.match(malformed.headers.get('content-type') || '', /application\/json/);
    const malformedJson = await malformed.json();
    assert.equal(malformedJson.code, 'INVALID_JSON');

    // 3. Unknown API endpoint -> 404 JSON (never HTML)
    const unknown = await fetch(`${apiServer.baseUrl}/api?__route=/api/does-not-exist`);
    assert.equal(unknown.status, 404);
    assert.match(unknown.headers.get('content-type') || '', /application\/json/);
  });

  it('Admin endpoints reject unauthenticated (401) and non-admin authenticated (403) requests', async () => {
    // Unauthenticated -> 401
    const noAuth = await fetch(`${apiServer.baseUrl}/api?__route=/api/admin/overview`);
    assert.equal(noAuth.status, 401);
    assert.match(noAuth.headers.get('content-type') || '', /application\/json/);

    // Invalid JWT -> 401
    const badJwt = await fetch(`${apiServer.baseUrl}/api?__route=/api/admin/auth/me`, {
      headers: { Authorization: 'Bearer forged-token' },
    });
    assert.equal(badJwt.status, 401);

    // Valid Supabase JWT but no admin_roles entry -> 403
    const nonAdmin = await fetch(`${apiServer.baseUrl}/api?__route=/api/admin/auth/me`, {
      headers: { Authorization: 'Bearer valid-non-admin-jwt' },
    });
    assert.equal(nonAdmin.status, 403);
    assert.match(nonAdmin.headers.get('content-type') || '', /application\/json/);
  });
});

describe('4. Production Error Handling: Missing Env Vars & Supabase Connection Failures', () => {
  let savedEnv;

  before(() => {
    savedEnv = { ...process.env };
  });

  after(() => {
    process.env = savedEnv;
  });

  it('Missing Supabase environment variables produce clear 503 diagnostic JSON without leaking secrets', async () => {
    process.env.VERCEL = '1';
    process.env.NODE_ENV = 'production';
    delete process.env.SUPABASE_URL;
    delete process.env.VITE_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    const app = await importFreshApiApp();
    const srv = await startHttpServer((req, res) => app(req, res));
    try {
      const health = await fetch(`${srv.baseUrl}/api?__route=/api/health`);
      assert.equal(health.status, 503);
      const hj = await health.json();
      assert.equal(hj.api, 'operational');
      assert.equal(hj.ok, false);
      assert.equal(hj.databaseReachable, false);
      assert.equal(hj.databaseStatus, 'not_configured');
      assert.equal(hj.databaseErrorCode, 'SUPABASE_NOT_CONFIGURED');
      assert.deepEqual(hj.missingEnvVars, ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']);

      const boot = await fetch(`${srv.baseUrl}/api?__route=/api/public/bootstrap`);
      assert.equal(boot.status, 503);
      const bj = await boot.json();
      assert.equal(bj.code, 'SUPABASE_NOT_CONFIGURED');
    } finally {
      await srv.close();
    }
  });

  it('Supabase connection failures are handled safely with controlled 503 JSON (never unhandled 500 crash)', async () => {
    const failingSupabase = await startHttpServer((_req, res) => {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: 'Upstream database temporarily unavailable' }));
    });
    process.env.VERCEL = '1';
    process.env.NODE_ENV = 'production';
    process.env.SUPABASE_URL = failingSupabase.baseUrl;
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key-not-real';

    const app = await importFreshApiApp();
    const srv = await startHttpServer((req, res) => app(req, res));
    try {
      const health = await fetch(`${srv.baseUrl}/api?__route=/api/health`);
      assert.equal(health.status, 503);
      const hj = await health.json();
      assert.equal(hj.api, 'operational');
      assert.equal(hj.databaseReachable, false);
      assert.equal(hj.databaseStatus, 'unreachable');

      const boot = await fetch(`${srv.baseUrl}/api?__route=/api/public/bootstrap`);
      assert.equal(boot.status, 503);
      const bj = await boot.json();
      assert.equal(bj.code, 'SUPABASE_QUERY_ERROR');
    } finally {
      await srv.close();
      await failingSupabase.close();
    }
  });
});

describe('5. Vercel Lazy req.body Getter & Populated Supabase Bootstrap Resilience', () => {
  let mockSupabase;
  let savedEnv;

  before(async () => {
    savedEnv = { ...process.env };
    const tripId = '11111111-1111-4111-8111-111111111111';
    const catId = '22222222-2222-4222-8222-222222222222';
    const destId = '33333333-3333-4333-8333-333333333333';
    const secId = '44444444-4444-4444-8444-444444444444';

    mockSupabase = await startHttpServer((req, res) => {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      const table = url.pathname.replace(/^\/rest\/v1\//, '');
      const accept = req.headers.accept || '';
      const isSingle = accept.includes('application/vnd.pgrst.object+json');

      const rowsByTable = {
        site_settings: [
          {
            id: 1,
            company_name: 'Smart Orga',
            logo_url: null,
            favicon_url: null,
            default_language: 'fr',
            currency: 'MAD',
            primary_whatsapp: '+212663400968',
            secondary_whatsapp: null,
            contact_email: 'contact@smartorga.ma',
            notification_email: 'secret-internal@smartorga.ma',
            send_customer_confirmation: true,
            updated_at: '2026-01-01T00:00:00.000Z',
          },
        ],
        site_cms_modules: [
          // Simulate an empty/partial homepage_config row to prove default merge safety
          { module_key: 'homepage_config', payload: {} },
        ],
        trip_categories: [
          { id: catId, slug: 'week-end', name_fr: 'Week-end', name_ar: 'عطلة', icon: null, sort_order: 1, is_visible: true },
        ],
        destinations: [
          { id: destId, slug: 'merzouga', region_key: 'desert', name_fr: 'Merzouga', name_ar: 'مرزوكة', description_fr: null, description_ar: null, cover_image_url: null, is_published: true, sort_order: 1 },
        ],
        trips: [
          {
            id: tripId,
            slug: 'desert-merzouga-3j',
            category_id: catId,
            destination_id: destId,
            region_key: 'desert',
            status: 'published',
            is_featured: true,
            is_popular: true,
            is_available: true,
            next_departure_date: null,
            title_fr: 'Désert de Merzouga',
            title_ar: 'صحراء مرزوكة',
            starting_price: 1290,
            previous_price: '1490',
            currency: 'MAD',
            highlights_fr: null,
            highlights_ar: null,
            departure_cities: null,
            cover_image_url: null,
            thumbnail_url: null,
            sort_order: 1,
          },
        ],
        trip_pricing_options: [
          { id: '55555555-5555-4555-8555-555555555555', trip_id: tripId, label_fr: 'Standard', label_ar: 'عادي', price: 1290, previous_price: null, is_default: true, benefits_fr: null, benefits_ar: null, sort_order: 1 },
        ],
        trip_itinerary_days: [
          { id: '66666666-6666-4666-8666-666666666666', trip_id: tripId, day_number: 1, title_fr: 'Jour 1', title_ar: 'اليوم 1', description_fr: null, description_ar: null },
        ],
        trip_inclusions: [],
        trip_exclusions: [],
        trip_images: [],
        homepage_travel_sections: [
          { id: secId, slug: 'voyages-a-la-une', title_fr: 'À la une', title_ar: 'مميز', is_active: true, sort_order: 1 },
        ],
        homepage_travel_section_trips: [
          { section_id: secId, trip_id: tripId, sort_order: 1 },
        ],
        team_members: [],
        testimonials: [],
        faq_items: [],
        gallery_items: [],
        legal_pages: [],
        booking_requests: [],
      };

      const rows = rowsByTable[table] ?? [];
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(isSingle ? (rows[0] ?? null) : rows));
    });

    process.env.VERCEL = '1';
    process.env.NODE_ENV = 'production';
    process.env.SUPABASE_URL = mockSupabase.baseUrl;
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key-not-real';
  });

  after(async () => {
    if (mockSupabase) await mockSupabase.close();
    process.env = savedEnv;
  });

  it('Handles Vercel lazy req.body getters safely on GET, valid POST, and throwing invalid-JSON POST', async () => {
    const app = await importFreshApiApp();
    let getBodyGetterCalls = 0;

    const srv = await startHttpServer((req, res) => {
      if (req.method === 'GET') {
        Object.defineProperty(req, 'body', {
          configurable: true,
          get() {
            getBodyGetterCalls += 1;
            throw new Error('req.body getter must never be triggered on GET');
          },
        });
      } else if (req.headers['x-sim-body'] === 'valid') {
        Object.defineProperty(req, 'body', {
          configurable: true,
          get() {
            return { type: 'visit' };
          },
        });
      } else if (req.headers['x-sim-body'] === 'throws') {
        Object.defineProperty(req, 'body', {
          configurable: true,
          get() {
            throw new SyntaxError('Invalid JSON');
          },
        });
      }
      app(req, res);
    });

    try {
      const health = await fetch(`${srv.baseUrl}/api?__route=/api/health`);
      assert.equal(health.status, 200);
      assert.equal(getBodyGetterCalls, 0, 'GET /api/health must never invoke Vercel lazy req.body getter');

      const validPost = await fetch(`${srv.baseUrl}/api?__route=/api/public/track`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-sim-body': 'valid' },
      });
      assert.equal(validPost.status, 200);
      const validJson = await validPost.json();
      assert.equal(validJson.ok, true);
      assert.equal(validJson.recorded, true);

      const badPost = await fetch(`${srv.baseUrl}/api?__route=/api/public/track`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-sim-body': 'throws' },
      });
      assert.equal(badPost.status, 400);
      const badJson = await badPost.json();
      assert.equal(badJson.code, 'INVALID_JSON');
    } finally {
      await srv.close();
    }
  });

  it('Populated Supabase rows with null nullable fields and partial CMS JSONB map cleanly to PublicSiteBootstrap', async () => {
    const app = await importFreshApiApp();
    const srv = await startHttpServer((req, res) => app(req, res));
    try {
      const resp = await fetch(`${srv.baseUrl}/api?__route=/api/public/bootstrap`);
      assert.equal(resp.status, 200);
      const json = await resp.json();
      assert.equal(json.meta?.isEmptyDatabase, false);
      assert.equal(json.settings?.notificationEmail, '', 'Must strip internal notificationEmail');
      assert.ok(Array.isArray(json.homepage?.sectionOrder) && json.homepage.sectionOrder.length > 0);
      assert.ok(json.homepage?.hero, 'Partial homepage_config {} must fall back to complete defaults');
      assert.equal(json.trips.length, 1);
      assert.equal(json.trips[0].slug, 'desert-merzouga-3j');
      assert.equal(json.trips[0].previousPrice, 1490);
      assert.deepEqual(json.trips[0].highlightsFr, []);
      assert.equal(json.travelSections.length, 1);
      assert.deepEqual(json.travelSections[0].tripIds, ['11111111-1111-4111-8111-111111111111']);
    } finally {
      await srv.close();
    }
  });
});

describe('6. Hardened Idempotent Restoration, Failure Recovery, Rollback Protection & SQL Generator', () => {
  const savedEnv = { ...process.env };

  async function createMockSupabase(options = {}) {
    const tables = new Map();
    const storageObjects = new Map();
    const state = {
      bucketConfig:
        options.bucketConfig !== undefined
          ? options.bucketConfig
          : {
              id: 'smartorga-media',
              name: 'smartorga-media',
              public: true,
              file_size_limit: 5 * 1024 * 1024,
              allowed_mime_types: ['image/jpeg', 'image/png', 'image/webp'],
            },
      deleteCount: 0,
      mutatingCalls: [],
      uploadAttempts: 0,
      failUploadAtAttempt: options.failUploadAtAttempt || null,
      failDbTablePost: options.failDbTablePost || null,
      failStorageRemove: Boolean(options.failStorageRemove),
    };

    const uniqueColsByTable = {
      site_settings: ['id'],
      trip_categories: ['id', 'slug'],
      destinations: ['id', 'slug'],
      departure_cities: ['id', 'normalized_name'],
      departure_meeting_points: ['id', 'normalized_key'],
      trips: ['id', 'slug'],
      homepage_travel_sections: ['id', 'slug'],
      homepage_sections: ['id', 'section_key'],
      legal_pages: ['slug'],
      email_templates: ['key'],
      site_cms_modules: ['module_key'],
    };

    const server = await startHttpServer(async (req, res) => {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      const chunks = [];
      for await (const ch of req) chunks.push(ch);
      const rawBody = Buffer.concat(chunks);

      const isStorageList = url.pathname.startsWith('/storage/v1/object/list/');
      if (req.method !== 'GET' && !isStorageList) {
        state.mutatingCalls.push(`${req.method} ${url.pathname}`);
      }
      if (req.method === 'DELETE') {
        state.deleteCount += 1;
      }

      // 1. Storage bucket metadata: GET /storage/v1/bucket/<bucket>
      if (url.pathname.startsWith('/storage/v1/bucket/')) {
        const reqBucket = decodeURIComponent(url.pathname.slice('/storage/v1/bucket/'.length));
        if (!state.bucketConfig || state.bucketConfig.name !== reqBucket) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' }));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(state.bucketConfig));
        return;
      }

      // 2. Storage list (read-only): POST /storage/v1/object/list/<bucket>
      if (isStorageList && req.method === 'POST') {
        const bucketName = url.pathname.slice('/storage/v1/object/list/'.length);
        const body = rawBody.length > 0 ? JSON.parse(rawBody.toString('utf8')) : {};
        const prefix = String(body.prefix || '').replace(/^\/+|\/+$/g, '');
        const results = [];
        for (const key of storageObjects.keys()) {
          if (!key.startsWith(`${bucketName}/`)) continue;
          const rel = key.slice(bucketName.length + 1);
          if (!prefix) {
            results.push({ name: rel });
          } else if (rel.startsWith(`${prefix}/`)) {
            results.push({ name: rel.slice(prefix.length + 1) });
          }
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(results));
        return;
      }

      // 3. Storage upload / remove: /storage/v1/object/<bucket>[/<path>]
      if (url.pathname.startsWith('/storage/v1/object/')) {
        const key = url.pathname.slice('/storage/v1/object/'.length);
        if (req.method === 'POST') {
          state.uploadAttempts += 1;
          if (state.failUploadAtAttempt && state.uploadAttempts === state.failUploadAtAttempt) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ statusCode: '500', error: 'Internal', message: 'Simulated storage outage' }));
            return;
          }
          if (storageObjects.has(key)) {
            res.writeHead(409, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ statusCode: '409', error: 'Duplicate', message: 'The resource already exists' }));
            return;
          }
          storageObjects.set(key, rawBody.length);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ Key: key }));
          return;
        }
        if (req.method === 'DELETE') {
          if (state.failStorageRemove) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ statusCode: '500', error: 'Internal', message: 'Simulated storage delete error' }));
            return;
          }
          const bucketName = key.replace(/\/+$/, '');
          const body = rawBody.length > 0 ? JSON.parse(rawBody.toString('utf8')) : {};
          const prefixes = Array.isArray(body.prefixes) ? body.prefixes : [];
          const removed = [];
          for (const p of prefixes) {
            const fullKey = `${bucketName}/${p}`;
            if (storageObjects.delete(fullKey)) {
              removed.push({ name: p });
            }
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(removed));
          return;
        }
      }

      // 4. PostgREST REST API: /rest/v1/<table>
      if (url.pathname.startsWith('/rest/v1/')) {
        const table = url.pathname.slice('/rest/v1/'.length);
        const rows = tables.get(table) || [];

        const matchesFilters = (row) => {
          for (const [k, v] of url.searchParams.entries()) {
            if (k === 'select' || k === 'order' || k === 'limit' || k === 'on_conflict') continue;
            if (v.startsWith('eq.')) {
              const expected = v.slice(3);
              if (String(row[k]) !== expected) return false;
            } else if (v.startsWith('in.(') && v.endsWith(')')) {
              const allowed = new Set(v.slice(4, -1).split(',').map((s) => s.replace(/^"|"$/g, '')));
              if (!allowed.has(String(row[k]))) return false;
            }
          }
          return true;
        };

        if (req.method === 'GET') {
          const accept = req.headers.accept || '';
          const isSingle = accept.includes('application/vnd.pgrst.object+json');
          const filtered = rows.filter(matchesFilters);
          if (isSingle && filtered.length === 0) {
            res.writeHead(406, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ code: 'PGRST116', message: 'The result contains 0 rows' }));
            return;
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(isSingle ? filtered[0] : filtered));
          return;
        }

        if (req.method === 'POST') {
          if (state.failDbTablePost && state.failDbTablePost === table) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ code: 'XX000', message: `Simulated DB write failure on ${table}` }));
            return;
          }
          const payload = JSON.parse(rawBody.toString('utf8'));
          const incoming = Array.isArray(payload) ? payload : [payload];
          const conflictCols = (url.searchParams.get('on_conflict') || 'id')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          const prefer = String(req.headers.prefer || '');
          const ignoreDupes = prefer.includes('ignore-duplicates');
          const allUniqueCols = uniqueColsByTable[table] || [];

          for (const row of incoming) {
            const conflictIdx = rows.findIndex((existing) =>
              conflictCols.every((c) => existing[c] !== undefined && String(existing[c]) === String(row[c])),
            );
            if (conflictIdx >= 0) {
              if (!ignoreDupes) rows[conflictIdx] = { ...rows[conflictIdx], ...row };
              continue;
            }
            // Enforce secondary unique constraints (e.g. PK id when onConflict is slug)
            for (const uCol of allUniqueCols) {
              if (conflictCols.includes(uCol)) continue;
              if (row[uCol] !== undefined && rows.some((existing) => String(existing[uCol]) === String(row[uCol]))) {
                res.writeHead(409, { 'Content-Type': 'application/json' });
                res.end(
                  JSON.stringify({
                    code: '23505',
                    message: `duplicate key value violates unique constraint "${table}_${uCol}_key"`,
                  }),
                );
                return;
              }
            }
            rows.push(row);
          }
          tables.set(table, rows);
          res.writeHead(201, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(incoming));
          return;
        }

        if (req.method === 'DELETE') {
          const toDelete = rows.filter(matchesFilters);
          const kept = rows.filter((r) => !matchesFilters(r));

          // Enforce ON DELETE RESTRICT for departure_cities -> departure_meeting_points
          if (table === 'departure_cities') {
            const delIds = new Set(toDelete.map((r) => String(r.id)));
            const mps = tables.get('departure_meeting_points') || [];
            if (mps.some((m) => delIds.has(String(m.city_id)))) {
              res.writeHead(409, { 'Content-Type': 'application/json' });
              res.end(
                JSON.stringify({
                  code: '23503',
                  message: 'update or delete on table "departure_cities" violates foreign key constraint',
                }),
              );
              return;
            }
          }

          tables.set(table, kept);

          // Simulate PostgreSQL ON DELETE CASCADE / ON DELETE SET NULL
          if (table === 'trips' && toDelete.length > 0) {
            const delIds = new Set(toDelete.map((r) => String(r.id)));
            for (const childTbl of [
              'trip_pricing_options',
              'trip_itinerary_days',
              'trip_inclusions',
              'trip_exclusions',
              'trip_images',
              'homepage_travel_section_trips',
            ]) {
              tables.set(childTbl, (tables.get(childTbl) || []).filter((r) => !delIds.has(String(r.trip_id))));
            }
            tables.set(
              'booking_requests',
              (tables.get('booking_requests') || []).map((b) =>
                delIds.has(String(b.trip_id)) ? { ...b, trip_id: null } : b,
              ),
            );
          }
          if (table === 'homepage_travel_sections' && toDelete.length > 0) {
            const delIds = new Set(toDelete.map((r) => String(r.id)));
            tables.set(
              'homepage_travel_section_trips',
              (tables.get('homepage_travel_section_trips') || []).filter((r) => !delIds.has(String(r.section_id))),
            );
          }

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(toDelete));
          return;
        }
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('[]');
    });

    const { createClient } = await import('@supabase/supabase-js');
    const client = createClient(server.baseUrl, 'test-service-role-key-not-real', {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    return { server, client, tables, storageObjects, state };
  }

  after(() => {
    process.env = savedEnv;
  });

  it('6.1 Empty DB + 2 successive runs + /api/public/bootstrap verification (17 links, 17 media_assets, 0 DELETEs)', async () => {
    const mock = await createMockSupabase();
    try {
      const { restoreSeedToSupabase } = await import(path.join(ROOT_DIR, 'server', 'seedRestore.ts'));

      // Run #1 on empty DB
      const run1 = await restoreSeedToSupabase({ client: mock.client, rootDir: ROOT_DIR, bucket: 'smartorga-media' });
      assert.equal(mock.state.deleteCount, 0, 'Restore must NEVER issue DELETE requests');
      assert.equal(run1.bucketPreflight.isPublic, true);
      assert.equal(run1.storageMode, 'uploaded');
      assert.equal(run1.uploadedImages, 17);
      assert.equal(run1.existingImages, 0);
      assert.equal(run1.manifest.version, 2);
      assert.equal(run1.manifest.status, 'completed');
      assert.equal(run1.insertedCounts.trips, 6);
      assert.equal(run1.insertedCounts.trip_categories, 6);
      assert.equal(run1.insertedCounts.destinations, 6);
      assert.equal(run1.insertedCounts.homepage_travel_sections, 4);
      // 6th trip slug fixed -> all 17 links across the 4 travel sections are restored
      assert.equal(run1.insertedCounts.homepage_travel_section_trips, 17);
      assert.equal(run1.insertedCounts.team_members, 5);
      assert.equal(run1.insertedCounts.testimonials, 4);
      assert.equal(run1.insertedCounts.faq_items, 5);
      assert.equal(run1.insertedCounts.gallery_items, 6);
      assert.equal(run1.insertedCounts.legal_pages, 5);
      assert.equal(run1.insertedCounts.departure_cities, 8);
      assert.equal(run1.insertedCounts.departure_meeting_points, 6);
      assert.equal(run1.insertedCounts.homepage_sections, 10);
      assert.equal(run1.insertedCounts.site_cms_modules, 8);
      assert.equal(run1.insertedCounts.media_assets, 17);

      const countsAfterRun1 = Object.fromEntries([...mock.tables.entries()].map(([k, v]) => [k, v.length]));

      // Run #2 strict idempotency check
      const run2 = await restoreSeedToSupabase({ client: mock.client, rootDir: ROOT_DIR, bucket: 'smartorga-media' });
      assert.equal(mock.state.deleteCount, 0);
      assert.equal(run2.uploadedImages, 0);
      assert.equal(run2.existingImages, 17);
      assert.deepEqual(run2.insertedCounts, {}, 'Second run must insert 0 duplicate rows');
      const countsAfterRun2 = Object.fromEntries([...mock.tables.entries()].map(([k, v]) => [k, v.length]));
      assert.deepEqual(countsAfterRun2, countsAfterRun1);

      // End-to-end check via bundled api/index.js
      process.env.VERCEL = '1';
      process.env.NODE_ENV = 'production';
      process.env.SUPABASE_URL = mock.server.baseUrl;
      process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key-not-real';

      const app = await importFreshApiApp();
      const apiSrv = await startHttpServer((req, res) => app(req, res));
      try {
        const resp = await fetch(`${apiSrv.baseUrl}/api?__route=/api/public/bootstrap`);
        assert.equal(resp.status, 200);
        const boot = await resp.json();
        assert.equal(boot.meta?.isEmptyDatabase, false);
        assert.equal(boot.trips.length, 6);
        assert.equal(boot.categories.length, 6);
        assert.equal(boot.destinations.length, 6);
        assert.equal(boot.travelSections.length, 4);
        assert.equal(boot.team.length, 5);
        assert.equal(boot.testimonials.length, 4);
        assert.equal(boot.faqs.length, 5);
        assert.equal(boot.gallery.length, 6);
        assert.equal(boot.legalPages.length, 5);
        assert.equal(boot.homepage.whyChooseUs.items.length, 4);
        assert.equal(boot.homepage.pillars.items.length, 4);
        // Verify 6th trip is now included in Voyages à la une
        const featuredSec = boot.travelSections.find((s) => s.slug === 'voyages-a-la-une');
        assert.equal(featuredSec.tripIds.length, 5);
        assert.ok(boot.trips[0].coverImageUrl.includes('/storage/v1/object/public/smartorga-media/trips/'));
        assert.ok(Array.isArray(boot.trips[0].destinationsList) && boot.trips[0].destinationsList.length > 0);
        assert.ok(boot.trips[0].departureSchedule?.mode);
      } finally {
        await apiSrv.close();
      }
    } finally {
      await mock.server.close();
    }
  });

  it('6.2 Pre-existing DB with different UUIDs, custom site_settings, and renamed slug: zero overwrites and safe UUID remapping', async () => {
    const mock = await createMockSupabase();
    try {
      const { restoreSeedToSupabase } = await import(path.join(ROOT_DIR, 'server', 'seedRestore.ts'));
      const { ensureUuid } = await import(path.join(ROOT_DIR, 'server', 'supabaseStore.ts'));

      const customSettings = { id: 1, company_name: 'Smart Orga Production Custom', primary_whatsapp: '+212600000000' };
      const customCityId = 'city-custom-casa-999';
      const customCatId = '11111111-1111-4111-8111-111111111111';
      const customMerzougaTripId = '22222222-2222-4222-8222-222222222222';
      // Pre-existing row with colliding deterministic ID whose slug was renamed by admin
      const renamedDestId = ensureUuid('dest-1', 'destination');

      mock.tables.set('site_settings', [customSettings]);
      mock.tables.set('departure_cities', [
        { id: customCityId, name: 'Casablanca', name_ar: 'الدار البيضاء', normalized_name: 'casablanca', is_active: true, sort_order: 0 },
      ]);
      mock.tables.set('trip_categories', [
        { id: customCatId, slug: 'desert-aventure', name_fr: 'Désert Custom', name_ar: 'صحراء', icon: 'sun', sort_order: 1, is_visible: true },
      ]);
      mock.tables.set('destinations', [
        { id: renamedDestId, slug: 'ouzoud-custom-renamed-slug', region_key: 'atlas', name_fr: 'Ouzoud Custom', name_ar: 'أوزود', is_published: true, sort_order: 1 },
      ]);
      mock.tables.set('trips', [
        { id: customMerzougaTripId, slug: 'voyage-merzouga-desert-aventure', title_fr: 'Merzouga Admin Custom', starting_price: 1990, status: 'published' },
      ]);

      const summary = await restoreSeedToSupabase({ client: mock.client, rootDir: ROOT_DIR, bucket: 'smartorga-media' });
      assert.equal(mock.state.deleteCount, 0);

      // Existing custom site_settings MUST NOT be overwritten
      assert.equal(mock.tables.get('site_settings')[0].company_name, 'Smart Orga Production Custom');
      assert.equal(mock.tables.get('site_settings')[0].primary_whatsapp, '+212600000000');
      assert.equal(summary.skippedCounts.site_settings, 1);

      // Existing trip MUST NOT be overwritten and only 5 missing trips inserted
      assert.equal(summary.insertedCounts.trips, 5);
      assert.equal(summary.skippedCounts.trips, 1);
      const merzougaRow = mock.tables.get('trips').find((t) => t.slug === 'voyage-merzouga-desert-aventure');
      assert.equal(merzougaRow.id, customMerzougaTripId);
      assert.equal(merzougaRow.title_fr, 'Merzouga Admin Custom');

      // Renamed destination did NOT cause 23505 PK conflict
      assert.equal(summary.skippedCounts.destinations, 1);
      assert.equal(summary.insertedCounts.destinations, 5);

      // Casablanca meeting points remapped to customCityId with recomputed normalized_key
      const casaMps = mock.tables.get('departure_meeting_points').filter((m) => m.city_id === customCityId);
      assert.equal(casaMps.length, 3);
      assert.ok(casaMps.every((m) => m.normalized_key.startsWith(`${customCityId}::`)));

      // Travel sections linked to the pre-existing customMerzougaTripId (not orphaned deterministic UUID)
      const sectionLinks = mock.tables.get('homepage_travel_section_trips');
      assert.ok(sectionLinks.some((l) => l.trip_id === customMerzougaTripId));

      // Newly inserted desert trips linked to pre-existing customCatId
      const dakhlaTrip = mock.tables.get('trips').find((t) => t.slug === 'dakhla-la-dune-blanche');
      assert.equal(dakhlaTrip.category_id, customCatId);
    } finally {
      await mock.server.close();
    }
  });

  it('6.3 Dry-run executes zero mutating HTTP calls, validates bucket preflight, and reports accurate media_assets (17) & existingImages counts', async () => {
    const mock = await createMockSupabase();
    try {
      const { restoreSeedToSupabase } = await import(path.join(ROOT_DIR, 'server', 'seedRestore.ts'));

      // Pre-populate 2 existing files in Storage
      mock.storageObjects.set('smartorga-media/trips/trip_merzouga_sahara_1796692160073.jpg', 100);
      mock.storageObjects.set('smartorga-media/team/salaheddine-fennan.jpg', 100);

      const dry = await restoreSeedToSupabase({
        client: mock.client,
        rootDir: ROOT_DIR,
        bucket: 'smartorga-media',
        dryRun: true,
      });

      assert.equal(dry.dryRun, true);
      assert.equal(mock.state.mutatingCalls.length, 0, `Dry-run must make 0 mutating calls, saw: ${mock.state.mutatingCalls.join(', ')}`);
      assert.equal(mock.tables.size, 0, 'Dry-run must leave DB completely untouched');
      assert.equal(dry.bucketPreflight.checked, true);
      assert.equal(dry.bucketPreflight.isPublic, true);
      assert.equal(dry.existingImages, 2);
      assert.equal(dry.uploadedImages, 15);
      assert.equal(dry.insertedCounts.media_assets, 17, 'Dry-run media_assets count must match real 17 editorial assets');
      assert.equal(dry.insertedCounts.trips, 6);
    } finally {
      await mock.server.close();
    }
  });

  it('6.4 Missing bucket, private bucket, and undersized bucket all abort cleanly BEFORE any upload or DB write', async () => {
    const { restoreSeedToSupabase, SeedRestoreError } = await import(path.join(ROOT_DIR, 'server', 'seedRestore.ts'));

    // Case A: Missing bucket
    const missingMock = await createMockSupabase({ bucketConfig: null });
    try {
      await assert.rejects(
        () => restoreSeedToSupabase({ client: missingMock.client, rootDir: ROOT_DIR, bucket: 'smartorga-media' }),
        (err) => err instanceof SeedRestoreError && err.step === 'storage.preflight' && /absent|introuvable/i.test(err.message),
      );
      assert.equal(missingMock.state.mutatingCalls.length, 0);
      assert.equal(missingMock.tables.size, 0);
    } finally {
      await missingMock.server.close();
    }

    // Case B: Private bucket (public: false) — also checked in dry-run!
    const privateMock = await createMockSupabase({
      bucketConfig: { id: 'smartorga-media', name: 'smartorga-media', public: false, file_size_limit: 5 * 1024 * 1024 },
    });
    try {
      await assert.rejects(
        () => restoreSeedToSupabase({ client: privateMock.client, rootDir: ROOT_DIR, bucket: 'smartorga-media', dryRun: true }),
        (err) => err instanceof SeedRestoreError && err.step === 'storage.preflight' && /privé/i.test(err.message),
      );
      await assert.rejects(
        () => restoreSeedToSupabase({ client: privateMock.client, rootDir: ROOT_DIR, bucket: 'smartorga-media' }),
        (err) => err instanceof SeedRestoreError && err.step === 'storage.preflight' && /privé/i.test(err.message),
      );
      assert.equal(privateMock.state.mutatingCalls.length, 0);
      assert.equal(privateMock.tables.size, 0);
      assert.equal(privateMock.storageObjects.size, 0);
    } finally {
      await privateMock.server.close();
    }

    // Case C: Undersized bucket (file_size_limit < 1.2 MB)
    const smallMock = await createMockSupabase({
      bucketConfig: { id: 'smartorga-media', name: 'smartorga-media', public: true, file_size_limit: 500_000 },
    });
    try {
      await assert.rejects(
        () => restoreSeedToSupabase({ client: smallMock.client, rootDir: ROOT_DIR, bucket: 'smartorga-media' }),
        (err) => err instanceof SeedRestoreError && err.step === 'storage.preflight' && /limite de taille/i.test(err.message),
      );
      assert.equal(smallMock.state.mutatingCalls.length, 0);
      assert.equal(smallMock.tables.size, 0);
    } finally {
      await smallMock.server.close();
    }
  });

  it('6.5 Partial Storage upload failure preserves partial manifest before any DB writes and recovers idempotently', async () => {
    const mock = await createMockSupabase({ failUploadAtAttempt: 5 });
    try {
      const { restoreSeedToSupabase, SeedRestoreError, hasAnyManifestWrites } = await import(
        path.join(ROOT_DIR, 'server', 'seedRestore.ts')
      );

      let caught;
      try {
        await restoreSeedToSupabase({ client: mock.client, rootDir: ROOT_DIR, bucket: 'smartorga-media' });
      } catch (err) {
        caught = err;
      }

      assert.ok(caught instanceof SeedRestoreError);
      assert.equal(caught.manifest.status, 'partial_failed');
      assert.equal(hasAnyManifestWrites(caught.manifest), true);
      assert.equal(caught.manifest.uploadedStoragePaths.length, 4, 'Manifest must record the 4 files uploaded before failure');
      assert.equal(mock.tables.size, 0, 'No DB rows may be written when Storage fails');

      // Recover and re-run: first 4 images are skipped (409), remaining 13 uploaded, full DB restored
      mock.state.failUploadAtAttempt = null;
      const recovered = await restoreSeedToSupabase({ client: mock.client, rootDir: ROOT_DIR, bucket: 'smartorga-media' });
      assert.equal(recovered.existingImages, 4);
      assert.equal(recovered.uploadedImages, 13);
      assert.equal(recovered.insertedCounts.trips, 6);
    } finally {
      await mock.server.close();
    }
  });

  it('6.6 Partial DB failure preserves partial manifest of all prior writes and completes cleanly on retry', async () => {
    const mock = await createMockSupabase({ failDbTablePost: 'team_members' });
    try {
      const { restoreSeedToSupabase, SeedRestoreError, hasAnyManifestWrites } = await import(
        path.join(ROOT_DIR, 'server', 'seedRestore.ts')
      );

      let caught;
      try {
        await restoreSeedToSupabase({ client: mock.client, rootDir: ROOT_DIR, bucket: 'smartorga-media' });
      } catch (err) {
        caught = err;
      }

      assert.ok(caught instanceof SeedRestoreError);
      assert.equal(caught.manifest.status, 'partial_failed');
      assert.ok(caught.step.startsWith('team_members'));
      assert.equal(hasAnyManifestWrites(caught.manifest), true);
      assert.equal(caught.manifest.uploadedStoragePaths.length, 17);
      assert.equal(caught.manifest.inserted.tripIds.length, 6);
      assert.equal(caught.manifest.inserted.teamIds.length, 0);

      // Retry after DB recovers: only remaining tables are inserted, zero duplicates
      mock.state.failDbTablePost = null;
      const retry = await restoreSeedToSupabase({ client: mock.client, rootDir: ROOT_DIR, bucket: 'smartorga-media' });
      assert.equal(retry.uploadedImages, 0);
      assert.equal(retry.existingImages, 17);
      assert.equal(retry.insertedCounts.trips, undefined);
      assert.equal(retry.insertedCounts.team_members, 5);
      assert.equal(retry.insertedCounts.site_cms_modules, 8);
    } finally {
      await mock.server.close();
    }
  });

  it('6.7 Rollback protects customer bookings, admin edits, post-seed children/references, unverified manifests, and reports Storage errors', async () => {
    const mock = await createMockSupabase();
    try {
      const { restoreSeedToSupabase, rollbackSeedFromManifest } = await import(
        path.join(ROOT_DIR, 'server', 'seedRestore.ts')
      );

      const seeded = await restoreSeedToSupabase({ client: mock.client, rootDir: ROOT_DIR, bucket: 'smartorga-media' });
      const manifest = seeded.manifest;

      // Reject v1/unverified manifest without fingerprints
      await assert.rejects(
        () => rollbackSeedFromManifest(mock.client, { ...manifest, version: 1, fingerprints: undefined }),
        /ownership cannot be verified/i,
      );

      // Simulate post-seed production activity:
      const trips = mock.tables.get('trips');
      const bookedTrip = trips[0]; // Referenced by a real customer booking
      const editedTrip = trips[1]; // Modified by admin
      const childAddedTrip = trips[2]; // Admin added a new pricing option to this trip

      // 1) Customer booking referencing bookedTrip + a seeded meeting point
      const seededMp = mock.tables.get('departure_meeting_points')[0];
      mock.tables.set('booking_requests', [
        {
          id: '99999999-9999-4999-8999-999999999999',
          booking_reference: 'SO-2026-0001',
          trip_id: bookedTrip.id,
          meeting_point_id: seededMp.id,
          full_name: 'Client Production',
        },
      ]);

      // 2) Admin modifies site_settings, editedTrip, and homepage_config CMS module
      mock.tables.get('site_settings')[0].company_name = 'Smart Orga Edited By Admin';
      editedTrip.starting_price = 2500;
      const hpMod = mock.tables.get('site_cms_modules').find((m) => m.module_key === 'homepage_config');
      hpMod.payload = { ...hpMod.payload, customAdminBanner: true };

      // 3) Admin adds a new pricing option to childAddedTrip
      mock.tables.get('trip_pricing_options').push({
        id: '88888888-8888-4888-8888-888888888888',
        trip_id: childAddedTrip.id,
        label_fr: 'Formule VIP Admin',
        price: 3900,
      });

      // 4) Admin adds a new meeting point to seeded Rabat city
      mock.tables.get('departure_meeting_points').push({
        id: 'mp-admin-rabat-agdal',
        city_id: 'city-rabat',
        city_name: 'Rabat',
        name: 'Gare Rabat Agdal',
        normalized_key: 'city-rabat::gare rabat agdal',
        is_active: true,
      });

      // 5) Admin creates a brand-new trip referencing a seeded category & destination
      const seededCat = mock.tables.get('trip_categories')[0];
      const seededDest = mock.tables.get('destinations')[0];
      mock.tables.get('trips').push({
        id: '77777777-7777-4777-8777-777777777777',
        slug: 'admin-new-trip-essaouira',
        category_id: seededCat.id,
        destination_id: seededDest.id,
        title_fr: 'Essaouira Admin',
        status: 'published',
      });

      // Run rollback
      const report = await rollbackSeedFromManifest(mock.client, manifest);

      // Customer booking MUST stay intact with valid trip_id (NEVER null!)
      const bookingAfter = mock.tables.get('booking_requests')[0];
      assert.equal(bookingAfter.trip_id, bookedTrip.id, 'Customer booking trip_id must NEVER be detached');

      // Protected trips MUST still exist (bookedTrip, editedTrip, childAddedTrip, plus admin's new trip = 4)
      const remainingTripIds = new Set(mock.tables.get('trips').map((t) => t.id));
      assert.ok(remainingTripIds.has(bookedTrip.id), 'Booked trip must be protected');
      assert.ok(remainingTripIds.has(editedTrip.id), 'Admin-edited trip must be protected');
      assert.ok(remainingTripIds.has(childAddedTrip.id), 'Trip with post-seed child record must be protected');
      assert.ok(remainingTripIds.has('77777777-7777-4777-8777-777777777777'), 'Admin-created trip must never be deleted');
      assert.equal(report.deletedCounts.trips, 3, 'Only the 3 untouched, unbooked seeded trips should be deleted');

      // Protected site_settings, homepage_config, trip_extensions (remaining trips exist), Rabat city, booked meeting point, category, destination
      assert.equal(mock.tables.get('site_settings').length, 1, 'Admin-modified site_settings must be protected');
      assert.ok(
        mock.tables.get('site_cms_modules').some((m) => m.module_key === 'homepage_config'),
        'Admin-modified homepage_config must be protected',
      );
      assert.ok(
        mock.tables.get('site_cms_modules').some((m) => m.module_key === 'trip_extensions'),
        'trip_extensions must be protected while trips remain',
      );
      assert.ok(
        mock.tables.get('departure_cities').some((c) => c.id === 'city-rabat'),
        'City referenced by post-seed admin meeting point must be protected',
      );
      assert.ok(
        mock.tables.get('departure_meeting_points').some((m) => m.id === seededMp.id),
        'Meeting point referenced by booking must be protected',
      );
      assert.ok(
        mock.tables.get('trip_categories').some((c) => c.id === seededCat.id),
        'Category referenced by remaining trip must be protected',
      );
      assert.ok(
        mock.tables.get('destinations').some((d) => d.id === seededDest.id),
        'Destination referenced by remaining trip must be protected',
      );

      // Storage files referenced by remaining rows must be protected; unreferenced ones removed
      assert.ok(report.protectedStoragePaths.length > 0, 'Storage images referenced by protected records must be kept');
      assert.ok(report.removedStoragePaths.length > 0, 'Unreferenced Storage images should be cleaned up');
      assert.equal(report.storageErrors.length, 0);

      // Verify Storage removal error is surfaced (never swallowed silently)
      const errMock = await createMockSupabase({ failStorageRemove: true });
      try {
        const seeded2 = await restoreSeedToSupabase({ client: errMock.client, rootDir: ROOT_DIR, bucket: 'smartorga-media' });
        const errReport = await rollbackSeedFromManifest(errMock.client, seeded2.manifest);
        assert.equal(errReport.storageErrors.length, 1, 'Storage remove errors must be explicitly reported');
      } finally {
        await errMock.server.close();
      }
    } finally {
      await mock.server.close();
    }
  });

  it('6.8 generateIdempotentRestoreSql is transactional, includes all 17 media_assets, and guards pre-existing parent UUIDs safely', async () => {
    const { generateIdempotentRestoreSql } = await import(path.join(ROOT_DIR, 'server', 'seedRestore.ts'));
    const sql = generateIdempotentRestoreSql({
      storagePublicBaseUrl: 'https://demo.supabase.co/storage/v1/object/public/smartorga-media',
      rootDir: ROOT_DIR,
    });

    assert.ok(sql.includes('BEGIN;'));
    assert.ok(sql.includes('COMMIT;'));

    const executableSql = sql
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');

    assert.equal(/\b(DELETE\s+FROM|DROP\s+TABLE|TRUNCATE\s+|ALTER\s+TABLE|UPDATE\s+public\.)\b/i.test(executableSql), false);

    const inserts = executableSql.match(/^INSERT INTO public\./gm) || [];
    const onConflicts = executableSql.match(/ON CONFLICT \([^)]+\) DO NOTHING;/g) || [];
    assert.ok(inserts.length >= 150, `Expected >=150 idempotent inserts, got ${inserts.length}`);
    assert.equal(onConflicts.length, inserts.length, 'Every INSERT must end with ON CONFLICT (...) DO NOTHING');

    // All 17 editorial media_assets must be generated with Storage URLs & real SHA-256 hashes
    const mediaInserts = executableSql.match(/^INSERT INTO public\.media_assets /gm) || [];
    assert.equal(mediaInserts.length, 17, 'SQL generator must emit all 17 editorial media_assets rows');
    assert.ok(executableSql.includes('https://demo.supabase.co/storage/v1/object/public/smartorga-media/team/salaheddine-fennan.jpg'));

    // Pre-existing DB safety checks:
    // 1) Double-key WHERE NOT EXISTS guards on parent tables
    assert.ok(executableSql.includes('WHERE NOT EXISTS (SELECT 1 FROM public.trips WHERE id ='));
    assert.ok(executableSql.includes('WHERE NOT EXISTS (SELECT 1 FROM public.trip_categories WHERE id ='));
    // 2) Dynamic FK resolution for trips & meeting points & travel section links
    assert.ok(executableSql.includes('(SELECT id FROM public.trip_categories WHERE slug ='));
    assert.ok(executableSql.includes('FROM public.departure_cities c WHERE c.normalized_name ='));
    assert.ok(executableSql.includes('FROM public.homepage_travel_sections s JOIN public.trips t ON t.slug ='));
    // 3) Child tables guarded by seed trip UUID (no FK 23503 if trip slug already exists with a different UUID)
    assert.ok(executableSql.includes('FROM public.trips t WHERE t.id ='));
    // 4) 6th trip slug fixed in homepage_travel_section_trips (17 section-trip links)
    const sectionTripLinks = executableSql.match(/^INSERT INTO public\.homepage_travel_section_trips /gm) || [];
    assert.equal(sectionTripLinks.length, 17, 'Expected 17 section-trip links including 6th trip');
  });
});

