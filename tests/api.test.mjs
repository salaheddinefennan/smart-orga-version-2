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

describe('6. Idempotent Non-Destructive Content Restoration & SQL Generator', () => {
  let mockSupabase;
  let savedEnv;
  const tables = new Map();
  const storageObjects = new Map();
  let deleteCount = 0;

  before(async () => {
    savedEnv = { ...process.env };
    mockSupabase = await startHttpServer(async (req, res) => {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      const chunks = [];
      for await (const ch of req) chunks.push(ch);
      const rawBody = Buffer.concat(chunks);

      if (req.method === 'DELETE') {
        deleteCount += 1;
      }

      // Mock Supabase Storage upload endpoint: POST /storage/v1/object/<bucket>/<path>
      if (url.pathname.startsWith('/storage/v1/object/')) {
        const key = url.pathname.slice('/storage/v1/object/'.length);
        if (req.method === 'POST') {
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
      }

      // Mock PostgREST REST API: /rest/v1/<table>
      if (url.pathname.startsWith('/rest/v1/')) {
        const table = url.pathname.slice('/rest/v1/'.length);
        const rows = tables.get(table) || [];

        if (req.method === 'GET') {
          const accept = req.headers.accept || '';
          const isSingle = accept.includes('application/vnd.pgrst.object+json');
          let filtered = [...rows];
          for (const [k, v] of url.searchParams.entries()) {
            if (k === 'select' || k === 'order' || k === 'limit') continue;
            if (v.startsWith('eq.')) {
              const expected = v.slice(3);
              filtered = filtered.filter((r) => String(r[k]) === expected);
            } else if (v.startsWith('in.(') && v.endsWith(')')) {
              const allowed = new Set(v.slice(4, -1).split(',').map((s) => s.replace(/^"|"$/g, '')));
              filtered = filtered.filter((r) => allowed.has(String(r[k])));
            }
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(isSingle ? (filtered[0] ?? null) : filtered));
          return;
        }

        if (req.method === 'POST') {
          const payload = JSON.parse(rawBody.toString('utf8'));
          const incoming = Array.isArray(payload) ? payload : [payload];
          const conflictCols = (url.searchParams.get('on_conflict') || 'id')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          const prefer = String(req.headers.prefer || '');
          const ignoreDupes = prefer.includes('ignore-duplicates');

          for (const row of incoming) {
            const existingIdx = rows.findIndex((existing) =>
              conflictCols.every((c) => existing[c] !== undefined && String(existing[c]) === String(row[c])),
            );
            if (existingIdx >= 0) {
              if (!ignoreDupes) rows[existingIdx] = { ...rows[existingIdx], ...row };
            } else {
              rows.push(row);
            }
          }
          tables.set(table, rows);
          res.writeHead(201, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(incoming));
          return;
        }
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('[]');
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

  it('Restores all local content + 17 images cleanly and is 100% idempotent with zero DELETEs on 2nd run', async () => {
    const { createClient } = await import('@supabase/supabase-js');
    const { restoreSeedToSupabase } = await import(path.join(ROOT_DIR, 'server', 'seedRestore.ts'));
    const client = createClient(mockSupabase.baseUrl, 'test-service-role-key-not-real', {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Run #1: populates empty Supabase + uploads 17 images
    const run1 = await restoreSeedToSupabase({ client, rootDir: ROOT_DIR, bucket: 'smartorga-media' });
    assert.equal(deleteCount, 0, 'Restoration must NEVER issue DELETE requests');
    assert.equal(run1.storageMode, 'uploaded');
    assert.equal(run1.uploadedImages, 17);
    assert.equal(run1.existingImages, 0);
    assert.equal(run1.insertedCounts.trips, 6);
    assert.equal(run1.insertedCounts.trip_categories, 6);
    assert.equal(run1.insertedCounts.destinations, 6);
    assert.equal(run1.insertedCounts.homepage_travel_sections, 4);
    assert.equal(run1.insertedCounts.homepage_travel_section_trips, 14);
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

    const snapshotCounts = Object.fromEntries(
      [...tables.entries()].map(([k, v]) => [k, v.length]),
    );

    // Run #2: strict idempotency check (0 inserts, 0 deletes, 17 existing images skipped)
    const run2 = await restoreSeedToSupabase({ client, rootDir: ROOT_DIR, bucket: 'smartorga-media' });
    assert.equal(deleteCount, 0, 'Second restoration run must NEVER issue DELETE requests');
    assert.equal(run2.uploadedImages, 0);
    assert.equal(run2.existingImages, 17);
    assert.deepEqual(run2.insertedCounts, {}, 'Second run must insert zero duplicate rows');

    const snapshotCountsAfterRun2 = Object.fromEntries(
      [...tables.entries()].map(([k, v]) => [k, v.length]),
    );
    assert.deepEqual(snapshotCountsAfterRun2, snapshotCounts, 'Row counts must stay identical after 2nd run');

    // End-to-end check: bundled api/index.js serves the restored content via /api/public/bootstrap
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
      assert.ok(
        boot.trips[0].coverImageUrl.includes('/storage/v1/object/public/smartorga-media/trips/'),
        'Restored trip image URLs must point to Supabase Storage public URLs',
      );
      assert.ok(
        Array.isArray(boot.trips[0].destinationsList) && boot.trips[0].destinationsList.length > 0,
        'Enriched destinationsList must be restored via trip_extensions',
      );
      assert.ok(
        boot.trips[0].departureSchedule?.mode,
        'Enriched departureSchedule must be restored via trip_extensions',
      );
    } finally {
      await apiSrv.close();
    }
  });

  it('generateIdempotentRestoreSql produces safe, transactional ON CONFLICT DO NOTHING SQL with zero destructive statements', async () => {
    const { generateIdempotentRestoreSql } = await import(path.join(ROOT_DIR, 'server', 'seedRestore.ts'));
    const sql = generateIdempotentRestoreSql();
    assert.ok(sql.includes('BEGIN;'));
    assert.ok(sql.includes('COMMIT;'));
    const executableSql = sql
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');
    assert.equal(/\b(DELETE\s+FROM|DROP\s+TABLE|TRUNCATE\s+|ALTER\s+TABLE)\b/i.test(executableSql), false);
    const inserts = executableSql.match(/^INSERT INTO public\./gm) || [];
    const onConflicts = executableSql.match(/ON CONFLICT \([^)]+\) DO NOTHING;/g) || [];
    assert.ok(inserts.length >= 140, `Expected >=140 idempotent inserts, got ${inserts.length}`);
    assert.equal(onConflicts.length, inserts.length, 'Every INSERT must end with ON CONFLICT (...) DO NOTHING');
  });
});
