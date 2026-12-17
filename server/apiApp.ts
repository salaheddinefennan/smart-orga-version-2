import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  claimFirstRunAdmin,
  getAuthBootstrapState,
  loginLocalAdmin,
  requireAdmin,
} from './auth.ts';
import {
  appendActivityLog,
  generateBookingReference,
  getDatabase,
  getIntegrationStatus,
  getSupabaseAdminClient,
  persistUploadedImage,
  removeStoredImageIfLocal,
  saveDatabase,
} from './dataStore.ts';
import {
  SupabaseStoreError,
  deleteBookingFromSupabase,
  deleteDepartureCityFromSupabase,
  deleteMediaAssetFromSupabase,
  deleteMeetingPointFromSupabase,
  deleteTravelSectionFromSupabase,
  deleteTripFromSupabase,
  getMissingSupabaseEnvVars,
  incrementTripViewCountInSupabase,
  insertBookingToSupabase,
  insertMediaAssetToSupabase,
  insertPrivateRequestToSupabase,
  insertTestimonialToSupabase,
  isServerlessOrProdRuntime,
  isSupabaseDbConfigured,
  loadPublicBootstrapFromSupabase,
  recordAnalyticsEventInSupabase,
  reorderTravelSectionsInSupabase,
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
  updateBookingInSupabase,
  updateMediaAssetInSupabase,
  updatePrivateRequestInSupabase,
  upsertDepartureCityToSupabase,
  upsertMeetingPointToSupabase,
  upsertTravelSectionToSupabase,
  upsertTripToSupabase,
} from './supabaseStore.ts';
import { sendBookingEmails, sendPrivateQuoteEmail } from './emailService.ts';
import {
  adminUserPayloadSchema,
  analyticsTrackSchema,
  bookingRequestSchema,
  bookingStatusUpdateSchema,
  departureCityPayloadSchema,
  emailTemplatesPayloadSchema,
  getValidInstagramUrl,
  headerNavPayloadSchema,
  imageOptimizationPayloadSchema,
  isSafeHttpOrRelativeUrl,
  meetingPointPayloadSchema,
  privateTripRequestSchema,
  regionsListPayloadSchema,
  teamListPayloadSchema,
  testimonialSubmissionSchema,
  travelSectionPayloadSchema,
  tripPayloadSchema,
} from '../src/lib/validation.ts';
import { sanitizeRichHtml } from '../src/lib/tripContent.ts';
import {
  DEFAULT_REGIONS,
  buildTripDepartureOccupancyMap,
  computeNextDepartureDate,
  getDepartureSeatStats,
  getScheduledDepartureOccurrences,
  normalizeDateToIso,
  syncTripDestinationFields,
} from '../src/lib/tripScheduling.ts';
import {
  buildMeetingPointNormalizedKey,
  computeLibraryUsageSummary,
  normalizeLibraryText,
} from '../src/lib/departureLibrary.ts';
import { syncPricingWithPackages } from '../src/lib/tripEditorChecklist.ts';
import { generateUniqueTripSlug } from '../src/lib/tripSlug.ts';
import type {
  AdminUserRecord,
  BookingRequest,
  DepartureCityRecord,
  HomepageTravelSection,
  MediaFolder,
  MeetingPointRecord,
  PrivateTripRequest,
  PublicSiteBootstrap,
  Testimonial,
  Trip,
} from '../src/types/smartorga.ts';

// Lightweight sliding-window rate limiter per IP + route bucket
const rateWindows = new Map<string, number[]>();
function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const entries = (rateWindows.get(key) || []).filter((ts) => now - ts < windowMs);
  if (entries.length >= maxRequests) {
    rateWindows.set(key, entries);
    return false;
  }
  entries.push(now);
  rateWindows.set(key, entries);
  return true;
}

function getClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.length > 0) return xff.split(',')[0].trim();
  return req.socket.remoteAddress || 'unknown';
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sendRouteError(res: Response, err: unknown, fallbackMessage: string) {
  if (err instanceof SupabaseStoreError) {
    res.status(err.statusCode).json({
      error: fallbackMessage,
      code: err.code,
    });
    return;
  }
  console.error('[API] Unhandled route error:', err instanceof Error ? err.message : err);
  res.status(500).json({ error: fallbackMessage, code: 'INTERNAL_ERROR' });
}

type AsyncHandler = (req: Request, res: Response, next: NextFunction) => Promise<void> | void;
function asyncRoute(fn: AsyncHandler) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch((err) => {
      if (res.headersSent) return next(err);
      sendRouteError(res, err, 'Une erreur serveur est survenue.');
    });
  };
}

function normalizeApiRequestUrl(rawUrl: string | undefined): string {
  if (!rawUrl) return '/api/health';
  try {
    const parsed = new URL(rawUrl, 'http://localhost');
    const routeParam = parsed.searchParams.get('__route');
    if (routeParam) {
      parsed.searchParams.delete('__route');
      const normalizedPath = routeParam.startsWith('/api')
        ? routeParam
        : `/api${routeParam.startsWith('/') ? '' : '/'}${routeParam}`;
      const remainingQuery = parsed.searchParams.toString();
      return remainingQuery ? `${normalizedPath}?${remainingQuery}` : normalizedPath;
    }
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return rawUrl;
  }
}

export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);

  // Normalize Vercel rewritten `/api?__route=/api/...` paths while preserving query strings
  app.use((req, _res, next) => {
    if (req.url && req.url.includes('__route=')) {
      req.url = normalizeApiRequestUrl(req.url);
      if (req.query && typeof req.query === 'object' && '__route' in req.query) {
        delete (req.query as Record<string, unknown>).__route;
      }
    }
    next();
  });

  // Guard JSON body parsing against Vercel's lazy req.body getter:
  // - Never access req.body or invoke express.json() on bodyless GET/HEAD/OPTIONS requests.
  // - For body-bearing methods, inspect own property descriptor first so lazy getters are
  //   evaluated inside try/catch (turning malformed JSON into 400 INVALID_JSON instead of 500).
  const jsonBodyParser = express.json({ limit: '8mb' });
  app.use((req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
      next();
      return;
    }

    const bodyDesc = Object.getOwnPropertyDescriptor(req, 'body');
    if (bodyDesc) {
      if ('value' in bodyDesc) {
        if (bodyDesc.value && typeof bodyDesc.value === 'object') {
          next();
          return;
        }
      } else if (typeof bodyDesc.get === 'function') {
        try {
          const parsedBody = req.body;
          if (parsedBody !== undefined) {
            Object.defineProperty(req, 'body', {
              value: parsedBody,
              writable: true,
              enumerable: true,
              configurable: true,
            });
            next();
            return;
          }
        } catch {
          res.status(400).json({ error: 'Corps JSON invalide.', code: 'INVALID_JSON' });
          return;
        }
      }
    }

    jsonBodyParser(req, res, next);
  });

  // Basic security headers (preserving iframe compatibility for AI Studio preview)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // =========================================================================
  // PUBLIC ROUTES (Authoritative Supabase reads + safe submission endpoints)
  // =========================================================================

  app.get(
    '/api/health',
    asyncRoute(async (_req, res) => {
      const integrations = getIntegrationStatus();
      const serverlessOrProd = isServerlessOrProdRuntime();
      const missingEnvVars = getMissingSupabaseEnvVars();
      let databaseReachable = false;
      let databaseStatus: 'connected' | 'not_configured' | 'unreachable' | 'local_preview' =
        'not_configured';
      let databaseErrorCode: string | undefined;

      if (integrations.supabaseDatabase) {
        try {
          const supa = getSupabaseAdminClient();
          if (supa) {
            const { error } = await supa.from('site_settings').select('id').limit(1);
            if (error) {
              databaseReachable = false;
              databaseStatus = 'unreachable';
              databaseErrorCode = error.code || 'QUERY_FAILED';
              console.error('[Health] Supabase connectivity check failed:', {
                code: error.code,
                message: error.message,
              });
            } else {
              databaseReachable = true;
              databaseStatus = 'connected';
            }
          } else {
            databaseStatus = 'unreachable';
            databaseErrorCode = 'SUPABASE_INVALID_CONFIG';
            console.error('[Health] Supabase client could not be initialized (check SUPABASE_URL format).');
          }
        } catch (err) {
          databaseReachable = false;
          databaseStatus = 'unreachable';
          databaseErrorCode = 'CONNECTION_FAILED';
          console.error(
            '[Health] Supabase connection exception:',
            err instanceof Error ? err.message : 'Unknown error',
          );
        }
      } else if (!serverlessOrProd) {
        databaseStatus = 'local_preview';
      } else {
        databaseStatus = 'not_configured';
        databaseErrorCode = 'SUPABASE_NOT_CONFIGURED';
        console.error('[Health] Missing Supabase server environment variables:', missingEnvVars.join(', '));
      }

      const healthy = databaseReachable || databaseStatus === 'local_preview';
      res.setHeader('Cache-Control', 'no-store');
      res.status(healthy ? 200 : 503).json({
        ok: healthy,
        api: 'operational',
        databaseReachable,
        databaseStatus,
        databaseErrorCode,
        ...(databaseStatus === 'not_configured' && missingEnvVars.length > 0
          ? { missingEnvVars }
          : {}),
        runtime: process.version,
        integrations,
      });
    }),
  );

  app.get(
    '/api/public/bootstrap',
    asyncRoute(async (_req, res) => {
      try {
        if (isSupabaseDbConfigured()) {
          const payload = await loadPublicBootstrapFromSupabase();
          res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
          res.json(payload);
          return;
        }

        const db = await getDatabase();
        const publishedTrips = db.trips
          .filter((t) => t.status === 'published')
          .sort((a, b) => a.sortOrder - b.sortOrder);
        const publishedTripIdSet = new Set(publishedTrips.map((t) => t.id));

        const activeTravelSections = (db.travelSections || [])
          .filter((sec) => sec.isActive)
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map((sec) => ({
            ...sec,
            tripIds: (sec.tripIds || []).filter((id) => publishedTripIdSet.has(id)),
          }));

        const payload: PublicSiteBootstrap = {
          settings: { ...db.settings, notificationEmail: '' },
          homepage: db.homepage,
          headerNav: db.headerNav,
          travelSections: activeTravelSections,
          categories: db.categories
            .filter((c) => c.isVisible)
            .sort((a, b) => a.sortOrder - b.sortOrder),
          regions: (db.regions || DEFAULT_REGIONS)
            .filter((r) => r.isVisible)
            .sort((a, b) => a.sortOrder - b.sortOrder),
          destinations: db.destinations
            .filter((d) => d.isPublished)
            .sort((a, b) => a.sortOrder - b.sortOrder),
          trips: publishedTrips,
          team: db.team
            .filter((m) => m.isPublished)
            .sort((a, b) => a.sortOrder - b.sortOrder),
          testimonials: db.testimonials.filter((t) => t.isApproved && t.isPublished),
          faqs: db.faqs
            .filter((f) => f.isPublished)
            .sort((a, b) => a.sortOrder - b.sortOrder),
          gallery: db.gallery
            .filter((g) => g.isPublished)
            .sort((a, b) => a.sortOrder - b.sortOrder),
          legalPages: db.legalPages,
          tripDepartureOccupancy: buildTripDepartureOccupancyMap(db.bookings || []),
          meta: {
            dataSource: 'local_preview',
            isEmptyDatabase: publishedTrips.length === 0,
          },
        };
        res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
        res.json(payload);
      } catch (err) {
        sendRouteError(res, err, 'Impossible de charger les données du site pour le moment.');
      }
    }),
  );

  // Privacy-conscious aggregated analytics beacon (stores zero PII, no cookies/IPs)
  app.options('/api/public/track', (_req, res) => {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(204).end();
  });

  app.get('/api/public/track', (_req, res) => {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ ok: true, acceptedMethods: ['POST'] });
  });

  app.post('/api/public/track', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const ip = getClientIp(req);
    if (!checkRateLimit(`track:${ip}`, 40, 60 * 1000)) {
      res.status(202).json({ ok: true, recorded: false, reason: 'rate_limited' });
      return;
    }
    const parsed = analyticsTrackSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Événement invalide.' });
      return;
    }
    try {
      if (isSupabaseDbConfigured()) {
        await recordAnalyticsEventInSupabase({
          type: parsed.data.type,
          sectionId: parsed.data.sectionId,
          query: parsed.data.query,
        });
        res.status(200).json({ ok: true, recorded: true });
        return;
      }

      const db = await getDatabase();
      const today = new Date().toISOString().slice(0, 10);
      let daily = db.analytics.dailyVisits.find((d) => d.date === today);
      if (!daily) {
        daily = { date: today, visits: 0, bookings: 0 };
        db.analytics.dailyVisits.push(daily);
        if (db.analytics.dailyVisits.length > 90) {
          db.analytics.dailyVisits = db.analytics.dailyVisits.slice(-90);
        }
      }

      if (parsed.data.type === 'visit') {
        db.analytics.totalVisits += 1;
        daily.visits += 1;
      } else if (parsed.data.type === 'section_view' && parsed.data.sectionId) {
        const sec = db.travelSections.find((s) => s.id === parsed.data.sectionId && s.isActive);
        if (sec) sec.viewCount = (sec.viewCount || 0) + 1;
      } else if (parsed.data.type === 'search' && parsed.data.query) {
        const cleanTerm = parsed.data.query
          .toLowerCase()
          .replace(/[<>"'`]/g, '')
          .trim()
          .slice(0, 60);
        if (cleanTerm.length >= 2) {
          const existing = db.analytics.searchTerms.find((t) => t.term === cleanTerm);
          if (existing) {
            existing.count += 1;
            existing.lastSearchedAt = new Date().toISOString();
          } else {
            db.analytics.searchTerms.push({
              term: cleanTerm,
              count: 1,
              lastSearchedAt: new Date().toISOString(),
            });
            if (db.analytics.searchTerms.length > 100) {
              db.analytics.searchTerms.sort((a, b) => b.count - a.count);
              db.analytics.searchTerms = db.analytics.searchTerms.slice(0, 100);
            }
          }
        }
      }

      db.analytics.updatedAt = new Date().toISOString();
      await saveDatabase(db);
      res.status(200).json({ ok: true, recorded: true });
    } catch (err) {
      // Tracking failures must never block or break the public website
      console.warn('[Track] Non-fatal analytics error:', err instanceof Error ? err.message : err);
      res.status(202).json({ ok: true, recorded: false });
    }
  });

  app.get(
    '/api/public/trips/:slug',
    asyncRoute(async (req, res) => {
      try {
        if (isSupabaseDbConfigured()) {
          const bootstrap = await loadPublicBootstrapFromSupabase();
          const trip = bootstrap.trips.find((t) => t.slug === req.params.slug);
          if (!trip) {
            res.status(404).json({ error: 'Séjour introuvable.' });
            return;
          }
          const nextCount = (trip.viewCount || 0) + 1;
          trip.viewCount = nextCount;
          await incrementTripViewCountInSupabase(trip.id, nextCount).catch(() => undefined);
          res.json({ trip });
          return;
        }

        const db = await getDatabase();
        const trip = db.trips.find((t) => t.slug === req.params.slug && t.status === 'published');
        if (!trip) {
          res.status(404).json({ error: 'Séjour introuvable.' });
          return;
        }
        trip.viewCount = (trip.viewCount || 0) + 1;
        await saveDatabase(db);
        res.json({ trip });
      } catch (err) {
        sendRouteError(res, err, 'Erreur lors du chargement du séjour.');
      }
    }),
  );

  // Public reservation inquiry submission
  app.post(
    '/api/bookings',
    asyncRoute(async (req: Request, res: Response) => {
      const ip = getClientIp(req);
      if (!checkRateLimit(`booking:${ip}`, 8, 10 * 60 * 1000)) {
        res.status(429).json({
          error: 'Trop de demandes envoyées récemment. Veuillez patienter quelques minutes.',
        });
        return;
      }

      const parsed = bookingRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Veuillez vérifier les informations saisies.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      // Silent honeypot rejection
      if (parsed.data.website_url && parsed.data.website_url.length > 0) {
        res.status(200).json({ ok: true, bookingReference: 'SO-IGNORED' });
        return;
      }

      try {
        const db = await getDatabase();
        // Duplicate submission protection via idempotency key
        if (parsed.data.idempotencyKey) {
          const existing = db.bookings.find((b) => b.idempotencyKey === parsed.data.idempotencyKey);
          if (existing) {
            res.status(200).json({
              ok: true,
              bookingReference: existing.bookingReference,
              emailStatus: existing.emailStatus,
              duplicate: true,
            });
            return;
          }
        }

        const trip = db.trips.find((t) => t.slug === parsed.data.tripSlug && t.status === 'published');
        if (!trip) {
          res.status(404).json({ error: 'Le séjour sélectionné n’est plus disponible.' });
          return;
        }

        // Per-departure capacity check (strictly counting confirmed bookings for that specific departure date)
        const requestedDepartureIso = normalizeDateToIso(parsed.data.preferredDeparture);
        if (requestedDepartureIso && trip.maxCapacity > 0) {
          const occupancyMap = buildTripDepartureOccupancyMap(db.bookings || []);
          const seatStats = getDepartureSeatStats(
            trip.maxCapacity,
            occupancyMap[trip.id],
            requestedDepartureIso,
          );
          if (seatStats.confirmedSeats + parsed.data.travelersCount > seatStats.maxCapacity) {
            const isAr = parsed.data.language === 'ar';
            res.status(409).json({
              error:
                seatStats.remainingSeats <= 0
                  ? isAr
                    ? 'عذراً، لقد اكتمل عدد المقاعد المتاحة لهذا التاريخ.'
                    : 'Désolé, ce départ est complet pour la date sélectionnée.'
                  : isAr
                    ? `عدد المقاعد المتبقية لهذا التاريخ هو ${seatStats.remainingSeats} فقط.`
                    : `Il ne reste que ${seatStats.remainingSeats} place(s) disponible(s) pour cette date de départ.`,
            });
            return;
          }
        }

        const selectedOption =
          trip.pricingOptions.find((o) => o.id === parsed.data.pricingOptionId) ||
          trip.pricingOptions.find((o) => o.isDefault) ||
          trip.pricingOptions[0];

        const now = new Date().toISOString();
        const booking: BookingRequest = {
          id: crypto.randomUUID(),
          bookingReference: generateBookingReference('SO'),
          idempotencyKey: parsed.data.idempotencyKey,
          tripId: trip.id,
          tripSlug: trip.slug,
          tripTitle: parsed.data.language === 'ar' ? trip.titleAr : trip.titleFr,
          fullName: parsed.data.fullName,
          phone: parsed.data.phone,
          email: parsed.data.email,
          preferredDeparture: parsed.data.preferredDeparture,
          departureCity: parsed.data.departureCity,
          meetingPointId: parsed.data.meetingPointId || undefined,
          meetingPointName: parsed.data.meetingPointName || undefined,
          travelersCount: parsed.data.travelersCount,
          pricingOptionLabel: selectedOption
            ? parsed.data.language === 'ar'
              ? selectedOption.labelAr
              : selectedOption.labelFr
            : 'Formule Standard',
          pricingOptionPrice: selectedOption ? selectedOption.price : trip.startingPrice,
          notes: parsed.data.notes || '',
          language: parsed.data.language,
          privacyAccepted: true,
          status: 'new',
          internalNotes: '',
          emailStatus: 'pending',
          createdAt: now,
          updatedAt: now,
        };

        // Persist booking authoritatively first so it is never lost if email fails
        if (isSupabaseDbConfigured()) {
          await insertBookingToSupabase(booking);
          await recordAnalyticsEventInSupabase({ type: 'booking' }).catch(() => undefined);
        } else {
          db.bookings.unshift(booking);
          const todayKey = new Date().toISOString().slice(0, 10);
          let dailyRow = db.analytics.dailyVisits.find((d) => d.date === todayKey);
          if (!dailyRow) {
            dailyRow = { date: todayKey, visits: 0, bookings: 0 };
            db.analytics.dailyVisits.push(dailyRow);
          }
          dailyRow.bookings += 1;
          await saveDatabase(db);
        }

        // Send agency + optional customer notification via Resend
        const emailRes = await sendBookingEmails(booking, db.settings, db.emailTemplates);
        booking.emailStatus = emailRes.status;
        booking.resendMessageId = emailRes.messageId;
        booking.emailError = emailRes.error;
        booking.updatedAt = new Date().toISOString();

        if (isSupabaseDbConfigured()) {
          await updateBookingInSupabase(booking).catch((err) => {
            console.warn('[Bookings] Failed to persist email delivery status:', err instanceof Error ? err.message : err);
          });
        } else {
          await saveDatabase(db);
        }

        res.status(201).json({
          ok: true,
          bookingReference: booking.bookingReference,
          bookingId: booking.id,
          emailStatus: booking.emailStatus,
          emailError:
            booking.emailStatus === 'failed'
              ? 'Notification e-mail en attente de renvoi.'
              : undefined,
        });
      } catch (err) {
        sendRouteError(res, err, 'Impossible d’enregistrer votre demande pour le moment.');
      }
    }),
  );

  // Public private / corporate trip quote request
  app.post(
    '/api/private-requests',
    asyncRoute(async (req: Request, res: Response) => {
      const ip = getClientIp(req);
      if (!checkRateLimit(`private:${ip}`, 6, 10 * 60 * 1000)) {
        res.status(429).json({
          error: 'Trop de demandes envoyées récemment. Veuillez patienter quelques minutes.',
        });
        return;
      }

      const parsed = privateTripRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Veuillez vérifier les informations saisies.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
        return;
      }
      if (parsed.data.website_url && parsed.data.website_url.length > 0) {
        res.status(200).json({ ok: true, requestReference: 'PV-IGNORED' });
        return;
      }

      try {
        const db = await getDatabase();
        if (parsed.data.idempotencyKey) {
          const existing = db.privateRequests.find(
            (r) => r.idempotencyKey === parsed.data.idempotencyKey,
          );
          if (existing) {
            res.status(200).json({
              ok: true,
              requestReference: existing.requestReference,
              emailStatus: existing.emailStatus,
              duplicate: true,
            });
            return;
          }
        }

        const now = new Date().toISOString();
        const request: PrivateTripRequest = {
          id: crypto.randomUUID(),
          requestReference: generateBookingReference('PV'),
          idempotencyKey: parsed.data.idempotencyKey,
          fullName: parsed.data.fullName,
          phone: parsed.data.phone,
          email: parsed.data.email,
          groupSize: parsed.data.groupSize,
          desiredDestination: parsed.data.desiredDestination,
          preferredDates: parsed.data.preferredDates,
          budget: parsed.data.budget || '',
          tripType: parsed.data.tripType,
          requirements: parsed.data.requirements || '',
          language: parsed.data.language,
          status: 'new',
          internalNotes: '',
          emailStatus: 'pending',
          createdAt: now,
          updatedAt: now,
        };

        if (isSupabaseDbConfigured()) {
          await insertPrivateRequestToSupabase(request);
        } else {
          db.privateRequests.unshift(request);
          await saveDatabase(db);
        }

        const emailRes = await sendPrivateQuoteEmail(request, db.settings, db.emailTemplates);
        request.emailStatus = emailRes.status;
        request.emailError = emailRes.error;
        request.updatedAt = new Date().toISOString();

        if (isSupabaseDbConfigured()) {
          await updatePrivateRequestInSupabase(request).catch(() => undefined);
        } else {
          await saveDatabase(db);
        }

        res.status(201).json({
          ok: true,
          requestReference: request.requestReference,
          requestId: request.id,
          emailStatus: request.emailStatus,
        });
      } catch (err) {
        sendRouteError(res, err, 'Impossible d’enregistrer votre demande de devis.');
      }
    }),
  );

  // Public customer testimonial submission (enters moderation queue as unapproved)
  app.post(
    '/api/testimonials',
    asyncRoute(async (req: Request, res: Response) => {
      const ip = getClientIp(req);
      if (!checkRateLimit(`review:${ip}`, 4, 15 * 60 * 1000)) {
        res.status(429).json({ error: 'Trop d’avis envoyés récemment.' });
        return;
      }

      const parsed = testimonialSubmissionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Veuillez remplir tous les champs requis.' });
        return;
      }
      if (parsed.data.website_url && parsed.data.website_url.length > 0) {
        res.status(200).json({ ok: true });
        return;
      }

      try {
        const review: Testimonial = {
          id: crypto.randomUUID(),
          customerName: parsed.data.customerName,
          city: parsed.data.city,
          rating: parsed.data.rating,
          reviewText: parsed.data.reviewText,
          tripReference: parsed.data.tripReference,
          tripSlug: parsed.data.tripSlug,
          reviewDate: new Date().toLocaleDateString('fr-FR', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          }),
          isVerified: false,
          isApproved: false,
          isPublished: false,
          createdAt: new Date().toISOString(),
        };

        if (isSupabaseDbConfigured()) {
          await insertTestimonialToSupabase(review);
        } else {
          const db = await getDatabase();
          db.testimonials.unshift(review);
          await saveDatabase(db);
        }
        res.status(201).json({ ok: true, id: review.id });
      } catch (err) {
        sendRouteError(res, err, 'Erreur lors de l’envoi de votre avis.');
      }
    }),
  );

  // Dynamic SEO Sitemap (available at both /sitemap.xml and /api/sitemap.xml for Vercel)
  const sitemapHandler = asyncRoute(async (req, res) => {
    const baseUrl = (
      process.env.APP_URL?.trim() || `${req.protocol}://${req.get('host')}`
    ).replace(/\/+$/, '');
    const staticPaths = [
      '/',
      '/sejours',
      '/devis-prive',
      '/a-propos',
      '/conditions-generales',
      '/confidentialite',
      '/annulation',
      '/contact',
    ];
    let tripPaths: string[] = [];
    try {
      if (isSupabaseDbConfigured()) {
        const bootstrap = await loadPublicBootstrapFromSupabase();
        tripPaths = bootstrap.trips.map((t) => `/sejours/${encodeURIComponent(t.slug)}`);
      } else {
        const db = await getDatabase();
        tripPaths = db.trips
          .filter((t) => t.status === 'published')
          .map((t) => `/sejours/${encodeURIComponent(t.slug)}`);
      }
    } catch {
      tripPaths = [];
    }

    const urls = [...staticPaths, ...tripPaths]
      .map(
        (p) =>
          `  <url><loc>${escapeXml(baseUrl + p)}</loc><changefreq>weekly</changefreq></url>`,
      )
      .join('\n');

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`,
    );
  });
  app.get('/sitemap.xml', sitemapHandler);
  app.get('/api/sitemap.xml', sitemapHandler);

  // =========================================================================
  // ADMIN AUTH ROUTES
  // =========================================================================

  app.get(
    '/api/admin/auth/status',
    asyncRoute(async (_req, res) => {
      const state = await getAuthBootstrapState();
      res.setHeader('Cache-Control', 'no-store');
      res.json({ ...state, integrations: getIntegrationStatus() });
    }),
  );

  app.get('/api/admin/auth/me', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ admin: req.adminUser });
  });

  app.post(
    '/api/admin/auth/claim',
    asyncRoute(async (req, res) => {
      const ip = getClientIp(req);
      if (!checkRateLimit(`claim:${ip}`, 5, 15 * 60 * 1000)) {
        res.status(429).json({ error: 'Trop de tentatives. Veuillez réessayer plus tard.' });
        return;
      }
      const email = typeof req.body?.email === 'string' ? req.body.email : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!email.includes('@') || password.length < 8) {
        res.status(400).json({
          error: 'E-mail valide et mot de passe d’au moins 8 caractères requis.',
        });
        return;
      }
      const result = await claimFirstRunAdmin(email, password);
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      const db = await getDatabase();
      await appendActivityLog(
        db,
        result.email,
        'ADMIN_CLAIM',
        'auth',
        'Initialisation du compte administrateur',
      );
      await saveDatabase(db);
      res.json({ token: result.token, email: result.email });
    }),
  );

  app.post(
    '/api/admin/auth/login',
    asyncRoute(async (req, res) => {
      const ip = getClientIp(req);
      if (!checkRateLimit(`login:${ip}`, 10, 15 * 60 * 1000)) {
        res.status(429).json({ error: 'Trop de tentatives de connexion. Patientez quelques minutes.' });
        return;
      }
      const email = typeof req.body?.email === 'string' ? req.body.email : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const result = await loginLocalAdmin(email, password);
      if (!result.ok) {
        res.status(401).json({ error: result.error });
        return;
      }
      res.json({ token: result.token, email: result.email });
    }),
  );

  // =========================================================================
  // PROTECTED ADMIN ROUTES (Verified server-side via requireAdmin)
  // =========================================================================

  app.use('/api/admin', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get(
    '/api/admin/overview',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const db = await getDatabase();
      res.json({
        admin: req.adminUser,
        integrations: getIntegrationStatus(),
        settings: db.settings,
        homepage: db.homepage,
        headerNav: db.headerNav,
        travelSections: [...(db.travelSections || [])].sort((a, b) => a.sortOrder - b.sortOrder),
        emailTemplates: db.emailTemplates,
        imageOptimization: db.imageOptimization,
        adminUsers: db.adminUsers,
        analytics: db.analytics,
        categories: db.categories,
        regions: [...(db.regions || DEFAULT_REGIONS)].sort((a, b) => a.sortOrder - b.sortOrder),
        destinations: db.destinations,
        trips: db.trips,
        team: db.team,
        testimonials: db.testimonials,
        faqs: db.faqs,
        gallery: db.gallery,
        media: db.media,
        legalPages: db.legalPages,
        bookings: db.bookings,
        privateRequests: db.privateRequests,
        departureCitiesLibrary: [...(db.departureCitiesLibrary || [])].sort(
          (a, b) => a.sortOrder - b.sortOrder,
        ),
        meetingPointsLibrary: db.meetingPointsLibrary || [],
        activityLogs: db.activityLogs,
      });
    }),
  );

  // --- CENTRAL DEPARTURE CITIES & MEETING POINTS LIBRARY ---
  const syncActiveCitiesToSettings = (db: Awaited<ReturnType<typeof getDatabase>>) => {
    const activeNames = [...(db.departureCitiesLibrary || [])]
      .filter((c) => c.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((c) => c.name);
    if (activeNames.length > 0) {
      db.settings.departureCities = activeNames;
    }
  };

  app.get(
    '/api/admin/departure-library',
    requireAdmin,
    asyncRoute(async (_req, res) => {
      const db = await getDatabase();
      const cities = [...(db.departureCitiesLibrary || [])].sort((a, b) => a.sortOrder - b.sortOrder);
      const meetingPoints = db.meetingPointsLibrary || [];
      const usage = computeLibraryUsageSummary(
        cities,
        meetingPoints,
        db.trips || [],
        db.bookings || [],
      );
      res.json({ cities, meetingPoints, usage });
    }),
  );

  app.post(
    '/api/admin/departure-library/cities',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const parsed = departureCityPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Données de ville invalides.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
        return;
      }
      const db = await getDatabase();
      const normalizedName = normalizeLibraryText(parsed.data.name);
      if (normalizedName.length < 2) {
        res.status(400).json({ error: 'Le nom de la ville est trop court.' });
        return;
      }
      const existing = db.departureCitiesLibrary.find((c) => c.normalizedName === normalizedName);
      if (existing) {
        if (parsed.data.upsertIfExists) {
          if (!existing.isActive) {
            existing.isActive = true;
            existing.updatedAt = new Date().toISOString();
            syncActiveCitiesToSettings(db);
            if (isSupabaseDbConfigured()) {
              await upsertDepartureCityToSupabase(existing);
              await saveSettingsToSupabase(db.settings);
            } else {
              await saveDatabase(db);
            }
          }
          res.status(200).json({ city: existing, duplicate: true });
          return;
        }
        res.status(409).json({ error: 'Cette ville de départ existe déjà dans la bibliothèque.' });
        return;
      }

      const now = new Date().toISOString();
      const city: DepartureCityRecord = {
        id: `city-${crypto.randomUUID().slice(0, 8)}`,
        name: parsed.data.name.trim(),
        nameAr: (parsed.data.nameAr || '').trim(),
        normalizedName,
        isActive: parsed.data.isActive,
        sortOrder: db.departureCitiesLibrary.length,
        createdAt: now,
        updatedAt: now,
      };
      db.departureCitiesLibrary.push(city);
      syncActiveCitiesToSettings(db);

      if (isSupabaseDbConfigured()) {
        await upsertDepartureCityToSupabase(city);
        await saveSettingsToSupabase(db.settings);
      } else {
        await saveDatabase(db);
      }

      await appendActivityLog(
        db,
        req.adminUser!.email,
        'DEPARTURE_CITY_CREATE',
        'departure_city',
        `Ajout de la ville « ${city.name} » à la bibliothèque`,
        city.id,
      );
      if (!isSupabaseDbConfigured()) await saveDatabase(db);

      res.status(201).json({ city });
    }),
  );

  app.put(
    '/api/admin/departure-library/cities/:id',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const parsed = departureCityPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Données de ville invalides.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
        return;
      }
      const db = await getDatabase();
      const city = db.departureCitiesLibrary.find((c) => c.id === req.params.id);
      if (!city) {
        res.status(404).json({ error: 'Ville de départ introuvable.' });
        return;
      }
      const normalizedName = normalizeLibraryText(parsed.data.name);
      if (normalizedName.length < 2) {
        res.status(400).json({ error: 'Le nom de la ville est trop court.' });
        return;
      }
      if (
        db.departureCitiesLibrary.some(
          (c) => c.id !== city.id && c.normalizedName === normalizedName,
        )
      ) {
        res.status(409).json({ error: 'Une autre ville porte déjà ce nom.' });
        return;
      }

      const now = new Date().toISOString();
      city.name = parsed.data.name.trim();
      city.nameAr = (parsed.data.nameAr || '').trim();
      city.normalizedName = normalizedName;
      city.isActive = parsed.data.isActive;
      city.updatedAt = now;

      const updatedMeetingPoints: MeetingPointRecord[] = [];
      for (const mp of db.meetingPointsLibrary) {
        if (mp.cityId === city.id) {
          mp.cityName = city.name;
          mp.updatedAt = now;
          updatedMeetingPoints.push(mp);
        }
      }

      syncActiveCitiesToSettings(db);
      if (isSupabaseDbConfigured()) {
        await upsertDepartureCityToSupabase(city);
        await Promise.all(updatedMeetingPoints.map((mp) => upsertMeetingPointToSupabase(mp)));
        await saveSettingsToSupabase(db.settings);
      } else {
        await saveDatabase(db);
      }

      await appendActivityLog(
        db,
        req.adminUser!.email,
        'DEPARTURE_CITY_UPDATE',
        'departure_city',
        `Mise à jour de la ville « ${city.name} » (${city.isActive ? 'Active' : 'Inactive'})`,
        city.id,
      );
      if (!isSupabaseDbConfigured()) await saveDatabase(db);

      res.json({ city });
    }),
  );

  app.delete(
    '/api/admin/departure-library/cities/:id',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const db = await getDatabase();
      const city = db.departureCitiesLibrary.find((c) => c.id === req.params.id);
      if (!city) {
        res.status(404).json({ error: 'Ville de départ introuvable.' });
        return;
      }
      const usage = computeLibraryUsageSummary(
        db.departureCitiesLibrary,
        db.meetingPointsLibrary,
        db.trips || [],
        db.bookings || [],
      );
      if (
        (usage.cityMeetingPointsCount[city.id] || 0) > 0 ||
        (usage.cityTripsCount[city.id] || 0) > 0 ||
        (usage.cityBookingsCount[city.id] || 0) > 0
      ) {
        res.status(409).json({
          error:
            'Cette ville est associée à des points de rencontre, séjours ou réservations. Désactivez-la pour préserver l’historique.',
          inUse: true,
        });
        return;
      }

      db.departureCitiesLibrary = db.departureCitiesLibrary.filter((c) => c.id !== city.id);
      syncActiveCitiesToSettings(db);
      if (isSupabaseDbConfigured()) {
        await deleteDepartureCityFromSupabase(city.id);
        await saveSettingsToSupabase(db.settings);
      } else {
        await saveDatabase(db);
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'DEPARTURE_CITY_DELETE',
        'departure_city',
        `Suppression de la ville inutilisée « ${city.name} »`,
        city.id,
      );
      if (!isSupabaseDbConfigured()) await saveDatabase(db);

      res.json({ ok: true });
    }),
  );

  app.post(
    '/api/admin/departure-library/meeting-points',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const parsed = meetingPointPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Données du point de rencontre invalides.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
        return;
      }
      const db = await getDatabase();
      const city = db.departureCitiesLibrary.find((c) => c.id === parsed.data.cityId);
      if (!city) {
        res.status(404).json({ error: 'Ville de départ associée introuvable.' });
        return;
      }
      const normalizedName = normalizeLibraryText(parsed.data.name);
      if (normalizedName.length < 2) {
        res.status(400).json({ error: 'Le nom du point de rencontre est trop court.' });
        return;
      }
      const normalizedKey = buildMeetingPointNormalizedKey(city.id, parsed.data.name);
      const existing = db.meetingPointsLibrary.find((m) => m.normalizedKey === normalizedKey);
      if (existing) {
        if (parsed.data.upsertIfExists) {
          let changed = false;
          if (!existing.isActive) {
            existing.isActive = true;
            changed = true;
          }
          if (!existing.defaultTime && parsed.data.defaultTime?.trim()) {
            existing.defaultTime = parsed.data.defaultTime.trim();
            changed = true;
          }
          if (changed) {
            existing.updatedAt = new Date().toISOString();
            if (isSupabaseDbConfigured()) {
              await upsertMeetingPointToSupabase(existing);
            } else {
              await saveDatabase(db);
            }
          }
          res.status(200).json({ meetingPoint: existing, duplicate: true });
          return;
        }
        res.status(409).json({
          error: `Ce point de rencontre existe déjà pour ${city.name}.`,
        });
        return;
      }

      const now = new Date().toISOString();
      const mp: MeetingPointRecord = {
        id: `mp-${crypto.randomUUID().slice(0, 8)}`,
        cityId: city.id,
        cityName: city.name,
        name: parsed.data.name.trim(),
        nameAr: (parsed.data.nameAr || '').trim(),
        defaultTime: (parsed.data.defaultTime || '').trim(),
        normalizedKey,
        isActive: parsed.data.isActive,
        createdAt: now,
        updatedAt: now,
      };
      db.meetingPointsLibrary.push(mp);
      if (isSupabaseDbConfigured()) {
        await upsertMeetingPointToSupabase(mp);
      } else {
        await saveDatabase(db);
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'MEETING_POINT_CREATE',
        'meeting_point',
        `Ajout du point de rencontre « ${mp.name} » (${city.name})`,
        mp.id,
      );
      if (!isSupabaseDbConfigured()) await saveDatabase(db);

      res.status(201).json({ meetingPoint: mp });
    }),
  );

  app.put(
    '/api/admin/departure-library/meeting-points/:id',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const parsed = meetingPointPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Données du point de rencontre invalides.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
        return;
      }
      const db = await getDatabase();
      const mp = db.meetingPointsLibrary.find((m) => m.id === req.params.id);
      if (!mp) {
        res.status(404).json({ error: 'Point de rencontre introuvable.' });
        return;
      }
      const city = db.departureCitiesLibrary.find((c) => c.id === parsed.data.cityId);
      if (!city) {
        res.status(404).json({ error: 'Ville de départ associée introuvable.' });
        return;
      }
      const normalizedName = normalizeLibraryText(parsed.data.name);
      if (normalizedName.length < 2) {
        res.status(400).json({ error: 'Le nom du point de rencontre est trop court.' });
        return;
      }
      const normalizedKey = buildMeetingPointNormalizedKey(city.id, parsed.data.name);
      if (
        db.meetingPointsLibrary.some(
          (m) => m.id !== mp.id && m.normalizedKey === normalizedKey,
        )
      ) {
        res.status(409).json({
          error: `Un point de rencontre identique existe déjà pour ${city.name}.`,
        });
        return;
      }

      mp.cityId = city.id;
      mp.cityName = city.name;
      mp.name = parsed.data.name.trim();
      mp.nameAr = (parsed.data.nameAr || '').trim();
      mp.defaultTime = (parsed.data.defaultTime || '').trim();
      mp.normalizedKey = normalizedKey;
      mp.isActive = parsed.data.isActive;
      mp.updatedAt = new Date().toISOString();

      if (isSupabaseDbConfigured()) {
        await upsertMeetingPointToSupabase(mp);
      } else {
        await saveDatabase(db);
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'MEETING_POINT_UPDATE',
        'meeting_point',
        `Mise à jour du point « ${mp.name} » (${city.name}, ${mp.isActive ? 'Actif' : 'Inactif'})`,
        mp.id,
      );
      if (!isSupabaseDbConfigured()) await saveDatabase(db);

      res.json({ meetingPoint: mp });
    }),
  );

  app.delete(
    '/api/admin/departure-library/meeting-points/:id',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const db = await getDatabase();
      const mp = db.meetingPointsLibrary.find((m) => m.id === req.params.id);
      if (!mp) {
        res.status(404).json({ error: 'Point de rencontre introuvable.' });
        return;
      }
      const usage = computeLibraryUsageSummary(
        db.departureCitiesLibrary,
        db.meetingPointsLibrary,
        db.trips || [],
        db.bookings || [],
      );
      if (
        (usage.meetingPointTripsCount[mp.id] || 0) > 0 ||
        (usage.meetingPointBookingsCount[mp.id] || 0) > 0
      ) {
        res.status(409).json({
          error:
            'Ce point de rencontre est associé à des séjours ou réservations existants. Désactivez-le plutôt que de le supprimer.',
          inUse: true,
        });
        return;
      }

      db.meetingPointsLibrary = db.meetingPointsLibrary.filter((m) => m.id !== mp.id);
      if (isSupabaseDbConfigured()) {
        await deleteMeetingPointFromSupabase(mp.id);
      } else {
        await saveDatabase(db);
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'MEETING_POINT_DELETE',
        'meeting_point',
        `Suppression du point inutilisé « ${mp.name} » (${mp.cityName})`,
        mp.id,
      );
      if (!isSupabaseDbConfigured()) await saveDatabase(db);

      res.json({ ok: true });
    }),
  );

  // --- TRIPS CRUD ---
  app.post(
    '/api/admin/trips',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const parsed = tripPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Données du séjour invalides.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
        return;
      }
      const db = await getDatabase();
      const generatedSlug = generateUniqueTripSlug(
        parsed.data.titleFr || parsed.data.slug || '',
        db.trips.map((t) => t.slug),
        parsed.data.destinationsList?.[0]?.nameFr ||
          parsed.data.destinationSlug ||
          parsed.data.regionKey ||
          'sejour',
      );
      const now = new Date().toISOString();
      const syncedDest =
        parsed.data.destinationsList && parsed.data.destinationsList.length > 0
          ? syncTripDestinationFields(
              parsed.data.destinationsList,
              parsed.data.destinationSlug || parsed.data.regionKey || 'maroc',
              db.destinations || [],
            )
          : null;
      const computedNextDep = parsed.data.departureSchedule
        ? computeNextDepartureDate(parsed.data.departureSchedule)
        : parsed.data.nextDepartureDate || '';
      const syncedPricing = syncPricingWithPackages(
        parsed.data.startingPrice,
        parsed.data.previousPrice,
        parsed.data.pricingOptions,
      );

      let newTrip: Trip = {
        ...parsed.data,
        ...syncedPricing,
        slug: generatedSlug,
        hasBeenPublished: parsed.data.status === 'published',
        destinationSlug: syncedDest
          ? syncedDest.destinationSlug
          : parsed.data.destinationSlug || parsed.data.regionKey || 'maroc',
        destinationsList: syncedDest ? syncedDest.destinationsList : parsed.data.destinationsList,
        locationLabelFr: syncedDest ? syncedDest.locationLabelFr : parsed.data.locationLabelFr,
        locationLabelAr: syncedDest ? syncedDest.locationLabelAr : parsed.data.locationLabelAr,
        nextDepartureDate: computedNextDep,
        fullDescriptionFr: sanitizeRichHtml(parsed.data.fullDescriptionFr || ''),
        fullDescriptionAr: sanitizeRichHtml(parsed.data.fullDescriptionAr || ''),
        programFr: parsed.data.programFr !== undefined ? sanitizeRichHtml(parsed.data.programFr) : undefined,
        programAr: parsed.data.programAr !== undefined ? sanitizeRichHtml(parsed.data.programAr) : undefined,
        id: crypto.randomUUID(),
        viewCount: 0,
        createdAt: now,
        updatedAt: now,
      };

      if (isSupabaseDbConfigured()) {
        newTrip = await upsertTripToSupabase(newTrip, db.categories, db.destinations);
      } else {
        db.trips.push(newTrip);
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'TRIP_CREATE',
        'trip',
        `Création du séjour « ${newTrip.titleFr || newTrip.slug} » (${newTrip.status})`,
        newTrip.id,
      );
      await saveDatabase(db);
      res.status(201).json({ trip: newTrip });
    }),
  );

  app.put(
    '/api/admin/trips/:id',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const parsed = tripPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Données du séjour invalides.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
        return;
      }
      const db = await getDatabase();
      const idx = db.trips.findIndex((t) => t.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Séjour introuvable.' });
        return;
      }
      const existing = db.trips[idx];
      const isSlugLocked =
        existing.status === 'published' || Boolean(existing.hasBeenPublished);
      const otherSlugs = db.trips
        .filter((t) => t.id !== existing.id)
        .map((t) => t.slug);
      const finalSlug =
        isSlugLocked && existing.slug
          ? existing.slug
          : generateUniqueTripSlug(
              parsed.data.titleFr || parsed.data.slug || existing.slug || '',
              otherSlugs,
              parsed.data.destinationsList?.[0]?.nameFr ||
                parsed.data.destinationSlug ||
                existing.destinationSlug ||
                parsed.data.regionKey ||
                'sejour',
            );

      const syncedDest =
        parsed.data.destinationsList && parsed.data.destinationsList.length > 0
          ? syncTripDestinationFields(
              parsed.data.destinationsList,
              parsed.data.destinationSlug || existing.destinationSlug || parsed.data.regionKey || 'maroc',
              db.destinations || [],
            )
          : null;
      const computedNextDep = parsed.data.departureSchedule
        ? computeNextDepartureDate(parsed.data.departureSchedule)
        : parsed.data.nextDepartureDate || '';
      const syncedPricing = syncPricingWithPackages(
        parsed.data.startingPrice,
        parsed.data.previousPrice,
        parsed.data.pricingOptions,
      );

      let updated: Trip = {
        ...existing,
        ...parsed.data,
        ...syncedPricing,
        slug: finalSlug,
        hasBeenPublished: isSlugLocked || parsed.data.status === 'published',
        destinationSlug: syncedDest
          ? syncedDest.destinationSlug
          : parsed.data.destinationSlug || existing.destinationSlug || parsed.data.regionKey || 'maroc',
        destinationsList: syncedDest ? syncedDest.destinationsList : parsed.data.destinationsList,
        locationLabelFr: syncedDest ? syncedDest.locationLabelFr : parsed.data.locationLabelFr,
        locationLabelAr: syncedDest ? syncedDest.locationLabelAr : parsed.data.locationLabelAr,
        nextDepartureDate: computedNextDep,
        fullDescriptionFr: sanitizeRichHtml(parsed.data.fullDescriptionFr || ''),
        fullDescriptionAr: sanitizeRichHtml(parsed.data.fullDescriptionAr || ''),
        programFr: parsed.data.programFr !== undefined ? sanitizeRichHtml(parsed.data.programFr) : existing.programFr,
        programAr: parsed.data.programAr !== undefined ? sanitizeRichHtml(parsed.data.programAr) : existing.programAr,
        updatedAt: new Date().toISOString(),
      };

      if (isSupabaseDbConfigured()) {
        updated = await upsertTripToSupabase(updated, db.categories, db.destinations);
      } else {
        db.trips[idx] = updated;
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'TRIP_UPDATE',
        'trip',
        `Modification du séjour « ${updated.titleFr || updated.slug} » (${updated.status})`,
        updated.id,
      );
      await saveDatabase(db);
      res.json({ trip: updated });
    }),
  );

  app.post(
    '/api/admin/trips/:id/duplicate',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const db = await getDatabase();
      const source = db.trips.find((t) => t.id === req.params.id);
      if (!source) {
        res.status(404).json({ error: 'Séjour introuvable.' });
        return;
      }

      const now = new Date().toISOString();
      const cloned = JSON.parse(JSON.stringify(source)) as Trip;
      const copyTitleFr = cloned.titleFr ? `${cloned.titleFr} (Copie)` : 'Nouveau séjour (Copie)';
      const copySlug = generateUniqueTripSlug(
        copyTitleFr,
        db.trips.map((t) => t.slug),
        `${source.slug}-copie`,
      );
      const recomputedUpcoming = cloned.departureSchedule
        ? getScheduledDepartureOccurrences(
            {
              departureSchedule: cloned.departureSchedule,
              upcomingDates: [],
              departureFrequencyFr: cloned.departureFrequencyFr,
              departureFrequencyAr: cloned.departureFrequencyAr,
              isAvailable: true,
            },
            { horizonDays: 180, maxOccurrences: 12 },
          )
        : [];

      let copy: Trip = {
        ...cloned,
        id: crypto.randomUUID(),
        slug: copySlug,
        titleFr: copyTitleFr,
        titleAr: cloned.titleAr ? `${cloned.titleAr} (نسخة)` : 'رحلة جديدة (نسخة)',
        status: 'draft',
        hasBeenPublished: false,
        isFeatured: false,
        viewCount: 0,
        nextDepartureDate: cloned.departureSchedule
          ? computeNextDepartureDate(cloned.departureSchedule)
          : '',
        upcomingDates: recomputedUpcoming,
        pricingOptions: (cloned.pricingOptions || []).map((o) => ({
          ...o,
          id: crypto.randomUUID(),
        })),
        gallery: (cloned.gallery || []).map((g) => ({
          ...g,
          id: crypto.randomUUID(),
        })),
        createdAt: now,
        updatedAt: now,
      };

      if (isSupabaseDbConfigured()) {
        copy = await upsertTripToSupabase(copy, db.categories, db.destinations);
      } else {
        db.trips.push(copy);
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'TRIP_DUPLICATE',
        'trip',
        `Duplication de « ${source.titleFr || source.slug} » vers brouillon « ${copy.slug} »`,
        copy.id,
      );
      await saveDatabase(db);
      res.status(201).json({ trip: copy });
    }),
  );

  app.delete(
    '/api/admin/trips/:id',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const db = await getDatabase();
      const target = db.trips.find((t) => t.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Séjour introuvable.' });
        return;
      }
      if (isSupabaseDbConfigured()) {
        await deleteTripFromSupabase(target.id);
      } else {
        db.trips = db.trips.filter((t) => t.id !== req.params.id);
        db.travelSections.forEach((sec) => {
          sec.tripIds = (sec.tripIds || []).filter((id) => id !== target.id);
        });
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'TRIP_DELETE',
        'trip',
        `Suppression du séjour « ${target.titleFr} »`,
        target.id,
      );
      await saveDatabase(db);
      res.json({ ok: true });
    }),
  );

  // --- DYNAMIC HOMEPAGE TRAVEL SECTIONS CRUD (Many-to-many with Trips) ---
  app.get(
    '/api/admin/travel-sections',
    requireAdmin,
    asyncRoute(async (_req, res) => {
      const db = await getDatabase();
      const sections = [...(db.travelSections || [])].sort((a, b) => a.sortOrder - b.sortOrder);
      res.json({ travelSections: sections });
    }),
  );

  app.post(
    '/api/admin/travel-sections',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const parsed = travelSectionPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Données de section invalides.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
        return;
      }
      const db = await getDatabase();
      if (db.travelSections.some((s) => s.slug === parsed.data.slug)) {
        res.status(409).json({ error: 'Une section avec ce slug existe déjà.' });
        return;
      }
      const validTripIds = new Set(db.trips.map((t) => t.id));
      const dedupedTripIds = Array.from(new Set(parsed.data.tripIds.filter((id) => validTripIds.has(id))));
      const now = new Date().toISOString();
      const nextOrder =
        parsed.data.sortOrder > 0
          ? parsed.data.sortOrder
          : db.travelSections.reduce((max, s) => Math.max(max, s.sortOrder), 0) + 1;

      let newSection: HomepageTravelSection = {
        ...parsed.data,
        id: crypto.randomUUID(),
        sortOrder: nextOrder,
        tripIds: dedupedTripIds,
        viewCount: 0,
        createdAt: now,
        updatedAt: now,
      };

      if (isSupabaseDbConfigured()) {
        newSection = await upsertTravelSectionToSupabase(newSection);
      } else {
        db.travelSections.push(newSection);
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'SECTION_CREATE',
        'travel_section',
        `Création de la section d’accueil « ${newSection.titleFr} » (${dedupedTripIds.length} séjours)`,
        newSection.id,
      );
      await saveDatabase(db);
      res.status(201).json({ section: newSection });
    }),
  );

  app.put(
    '/api/admin/travel-sections/reorder',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const orderedIds = Array.isArray(req.body?.orderedIds)
        ? (req.body.orderedIds as unknown[]).filter((v): v is string => typeof v === 'string')
        : [];
      if (orderedIds.length === 0) {
        res.status(400).json({ error: 'Ordre des sections invalide.' });
        return;
      }
      const db = await getDatabase();
      const orderMap = new Map(orderedIds.map((id, idx) => [id, idx + 1]));
      let fallbackOrder = orderedIds.length + 1;
      db.travelSections.forEach((sec) => {
        const next = orderMap.get(sec.id);
        sec.sortOrder = next !== undefined ? next : fallbackOrder++;
        sec.updatedAt = new Date().toISOString();
      });
      db.travelSections.sort((a, b) => a.sortOrder - b.sortOrder);

      if (isSupabaseDbConfigured()) {
        await reorderTravelSectionsInSupabase(db.travelSections);
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'SECTION_REORDER',
        'travel_section',
        `Réorganisation des sections d’accueil (${db.travelSections.length} sections)`,
      );
      await saveDatabase(db);
      res.json({ travelSections: db.travelSections });
    }),
  );

  app.put(
    '/api/admin/travel-sections/:id',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const parsed = travelSectionPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Données de section invalides.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
        return;
      }
      const db = await getDatabase();
      const idx = db.travelSections.findIndex((s) => s.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Section introuvable.' });
        return;
      }
      if (db.travelSections.some((s) => s.slug === parsed.data.slug && s.id !== req.params.id)) {
        res.status(409).json({ error: 'Ce slug est déjà utilisé par une autre section.' });
        return;
      }
      const validTripIds = new Set(db.trips.map((t) => t.id));
      const dedupedTripIds = Array.from(new Set(parsed.data.tripIds.filter((id) => validTripIds.has(id))));
      const existing = db.travelSections[idx];
      let updated: HomepageTravelSection = {
        ...existing,
        ...parsed.data,
        tripIds: dedupedTripIds,
        updatedAt: new Date().toISOString(),
      };
      if (isSupabaseDbConfigured()) {
        updated = await upsertTravelSectionToSupabase(updated);
      } else {
        db.travelSections[idx] = updated;
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'SECTION_UPDATE',
        'travel_section',
        `Modification de la section « ${updated.titleFr} » (${updated.isActive ? 'active' : 'masquée'}, ${dedupedTripIds.length} séjours)`,
        updated.id,
      );
      await saveDatabase(db);
      res.json({ section: updated });
    }),
  );

  app.post(
    '/api/admin/travel-sections/:id/duplicate',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const db = await getDatabase();
      const source = db.travelSections.find((s) => s.id === req.params.id);
      if (!source) {
        res.status(404).json({ error: 'Section introuvable.' });
        return;
      }
      const suffix = crypto.randomBytes(2).toString('hex');
      const now = new Date().toISOString();
      let copy: HomepageTravelSection = {
        ...source,
        id: crypto.randomUUID(),
        slug: `${source.slug}-${suffix}`,
        titleFr: `${source.titleFr} (Copie)`,
        titleAr: `${source.titleAr} (نسخة)`,
        isActive: false,
        sortOrder: db.travelSections.reduce((m, s) => Math.max(m, s.sortOrder), 0) + 1,
        tripIds: [...source.tripIds],
        viewCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      if (isSupabaseDbConfigured()) {
        copy = await upsertTravelSectionToSupabase(copy);
      } else {
        db.travelSections.push(copy);
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'SECTION_DUPLICATE',
        'travel_section',
        `Duplication de la section « ${source.titleFr} »`,
        copy.id,
      );
      await saveDatabase(db);
      res.status(201).json({ section: copy });
    }),
  );

  app.delete(
    '/api/admin/travel-sections/:id',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const db = await getDatabase();
      const target = db.travelSections.find((s) => s.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Section introuvable.' });
        return;
      }
      if (isSupabaseDbConfigured()) {
        await deleteTravelSectionFromSupabase(target.id);
      } else {
        db.travelSections = db.travelSections.filter((s) => s.id !== req.params.id);
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'SECTION_DELETE',
        'travel_section',
        `Suppression de la section « ${target.titleFr} » (les ${target.tripIds.length} séjours liés restent intacts)`,
        target.id,
      );
      await saveDatabase(db);
      res.json({ ok: true, tripsPreserved: db.trips.length });
    }),
  );

  // --- BOOKINGS & PRIVATE REQUESTS MANAGEMENT ---
  app.patch(
    '/api/admin/bookings/:id',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const parsed = bookingStatusUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Statut de réservation invalide.' });
        return;
      }
      const db = await getDatabase();
      const booking = db.bookings.find((b) => b.id === req.params.id);
      if (!booking) {
        res.status(404).json({ error: 'Demande introuvable.' });
        return;
      }
      booking.status = parsed.data.status;
      if (parsed.data.internalNotes !== undefined) {
        booking.internalNotes = parsed.data.internalNotes;
      }
      booking.updatedAt = new Date().toISOString();

      if (isSupabaseDbConfigured()) {
        await updateBookingInSupabase(booking);
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'BOOKING_STATUS',
        'booking',
        `Réservation ${booking.bookingReference} → ${booking.status}`,
        booking.id,
      );
      await saveDatabase(db);
      res.json({ booking });
    }),
  );

  app.post(
    '/api/admin/bookings/:id/retry-email',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const db = await getDatabase();
      const booking = db.bookings.find((b) => b.id === req.params.id);
      if (!booking) {
        res.status(404).json({ error: 'Demande introuvable.' });
        return;
      }
      const result = await sendBookingEmails(booking, db.settings, db.emailTemplates);
      booking.emailStatus = result.status;
      booking.resendMessageId = result.messageId;
      booking.emailError = result.error;
      booking.updatedAt = new Date().toISOString();

      if (isSupabaseDbConfigured()) {
        await updateBookingInSupabase(booking);
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'BOOKING_EMAIL_RETRY',
        'booking',
        `Renvoi notification ${booking.bookingReference} (${result.status})`,
        booking.id,
      );
      await saveDatabase(db);
      res.json({ booking, result });
    }),
  );

  app.delete(
    '/api/admin/bookings/:id',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const db = await getDatabase();
      const target = db.bookings.find((b) => b.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Demande introuvable.' });
        return;
      }
      if (isSupabaseDbConfigured()) {
        await deleteBookingFromSupabase(target.id);
      } else {
        db.bookings = db.bookings.filter((b) => b.id !== req.params.id);
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'BOOKING_DELETE',
        'booking',
        `Suppression de la demande ${target.bookingReference}`,
        target.id,
      );
      await saveDatabase(db);
      res.json({ ok: true });
    }),
  );

  app.patch(
    '/api/admin/private-requests/:id',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const parsed = bookingStatusUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Statut invalide.' });
        return;
      }
      const db = await getDatabase();
      const item = db.privateRequests.find((r) => r.id === req.params.id);
      if (!item) {
        res.status(404).json({ error: 'Demande privée introuvable.' });
        return;
      }
      item.status = parsed.data.status;
      if (parsed.data.internalNotes !== undefined) item.internalNotes = parsed.data.internalNotes;
      item.updatedAt = new Date().toISOString();

      if (isSupabaseDbConfigured()) {
        await updatePrivateRequestInSupabase(item);
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'PRIVATE_REQUEST_STATUS',
        'private_request',
        `Devis privé ${item.requestReference} → ${item.status}`,
        item.id,
      );
      await saveDatabase(db);
      res.json({ request: item });
    }),
  );

  // --- SETTINGS, HOMEPAGE, CATEGORIES, DESTINATIONS, TEAM, TESTIMONIALS, FAQ, GALLERY, LEGAL ---
  const ALLOWED_MEDIA_FOLDERS: readonly MediaFolder[] = [
    'trips',
    'destinations',
    'team',
    'testimonials',
    'homepage',
    'gallery',
    'branding',
  ];

  const hasInvalidOptionalUrl = (values: Array<unknown>): boolean =>
    values.some(
      (v) => typeof v === 'string' && v.trim().length > 0 && !isSafeHttpOrRelativeUrl(v.trim()),
    );

  app.put(
    '/api/admin/settings',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const body = req.body || {};
      if (
        hasInvalidOptionalUrl([
          body.logoUrl,
          body.instagramUrl,
          body.facebookUrl,
          body.tiktokUrl,
          body.defaultOgImage,
        ])
      ) {
        res.status(400).json({ error: 'Une ou plusieurs URLs de paramètres sont invalides.' });
        return;
      }
      const db = await getDatabase();
      const sanitizedCities: string[] = Array.isArray(body.departureCities)
        ? Array.from(
            new Set<string>(
              body.departureCities
                .map((c: unknown) => (typeof c === 'string' ? c.trim() : ''))
                .filter((c: string): c is string => Boolean(c)),
            ),
          )
        : db.settings.departureCities || [];
      db.settings = {
        ...db.settings,
        ...body,
        departureCities: sanitizedCities,
        updatedAt: new Date().toISOString(),
      };
      const existingCityNorms = new Set(db.departureCitiesLibrary.map((c) => c.normalizedName));
      const nowCityIso = new Date().toISOString();
      const newlyAddedCities: DepartureCityRecord[] = [];
      for (const rawName of sanitizedCities) {
        const norm = normalizeLibraryText(rawName);
        if (norm && !existingCityNorms.has(norm)) {
          existingCityNorms.add(norm);
          const createdCity: DepartureCityRecord = {
            id: `city-${crypto.randomUUID().slice(0, 8)}`,
            name: rawName,
            nameAr: '',
            normalizedName: norm,
            isActive: true,
            sortOrder: db.departureCitiesLibrary.length,
            createdAt: nowCityIso,
            updatedAt: nowCityIso,
          };
          db.departureCitiesLibrary.push(createdCity);
          newlyAddedCities.push(createdCity);
        }
      }

      if (isSupabaseDbConfigured()) {
        await saveSettingsToSupabase(db.settings);
        await Promise.all(newlyAddedCities.map((c) => upsertDepartureCityToSupabase(c)));
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'SETTINGS_UPDATE',
        'settings',
        'Mise à jour des paramètres globaux et SEO',
      );
      await saveDatabase(db);
      res.json({ settings: db.settings });
    }),
  );

  app.put(
    '/api/admin/homepage',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const body = req.body || {};
      const incomingHero = body.hero && typeof body.hero === 'object' ? body.hero : null;
      if (
        hasInvalidOptionalUrl([
          body.heroImageUrl,
          incomingHero?.heroImageUrl,
          incomingHero?.mobileHeroImageUrl,
          incomingHero?.mobileHeroPreviousImageUrl,
          incomingHero?.mobileHeroImageUrlAr,
          incomingHero?.mobileHeroPreviousImageUrlAr,
        ])
      ) {
        res.status(400).json({ error: 'URL de l’image principale ou mobile invalide.' });
        return;
      }
      const db = await getDatabase();
      const clampRangeVal = (val: unknown, min: number, max: number, fallback: number): number => {
        const n = Number(val);
        if (!Number.isFinite(n)) return fallback;
        return Math.max(min, Math.min(max, Math.round(n)));
      };
      const prevHero = db.homepage.hero;
      const nextHero = incomingHero ? { ...prevHero, ...incomingHero } : { ...prevHero };
      if (incomingHero && typeof incomingHero.mobileHeroImageUrl === 'string') {
        const trimmedNext = incomingHero.mobileHeroImageUrl.trim();
        const prevMobile = (prevHero.mobileHeroImageUrl || '').trim();
        if (
          trimmedNext &&
          prevMobile &&
          trimmedNext !== prevMobile &&
          !incomingHero.mobileHeroPreviousImageUrl
        ) {
          nextHero.mobileHeroPreviousImageUrl = prevMobile;
        }
        nextHero.mobileHeroImageUrl = trimmedNext;
      }
      if (incomingHero && typeof incomingHero.mobileHeroPreviousImageUrl === 'string') {
        nextHero.mobileHeroPreviousImageUrl = incomingHero.mobileHeroPreviousImageUrl.trim();
      }
      if (incomingHero && typeof incomingHero.mobileHeroImageUrlAr === 'string') {
        const trimmedNextAr = incomingHero.mobileHeroImageUrlAr.trim();
        const prevMobileAr = (prevHero.mobileHeroImageUrlAr || '').trim();
        if (
          trimmedNextAr &&
          prevMobileAr &&
          trimmedNextAr !== prevMobileAr &&
          !incomingHero.mobileHeroPreviousImageUrlAr
        ) {
          nextHero.mobileHeroPreviousImageUrlAr = prevMobileAr;
        }
        nextHero.mobileHeroImageUrlAr = trimmedNextAr;
      }
      if (incomingHero && typeof incomingHero.mobileHeroPreviousImageUrlAr === 'string') {
        nextHero.mobileHeroPreviousImageUrlAr = incomingHero.mobileHeroPreviousImageUrlAr.trim();
      }
      nextHero.mobileHeroPositionX = clampRangeVal(
        incomingHero?.mobileHeroPositionX,
        0,
        100,
        typeof prevHero.mobileHeroPositionX === 'number' ? prevHero.mobileHeroPositionX : 50,
      );
      nextHero.mobileHeroPositionY = clampRangeVal(
        incomingHero?.mobileHeroPositionY,
        0,
        100,
        typeof prevHero.mobileHeroPositionY === 'number' ? prevHero.mobileHeroPositionY : 50,
      );
      nextHero.mobileHeroPositionXAr = clampRangeVal(
        incomingHero?.mobileHeroPositionXAr,
        0,
        100,
        typeof prevHero.mobileHeroPositionXAr === 'number'
          ? prevHero.mobileHeroPositionXAr
          : nextHero.mobileHeroPositionX,
      );
      nextHero.mobileHeroPositionYAr = clampRangeVal(
        incomingHero?.mobileHeroPositionYAr,
        0,
        100,
        typeof prevHero.mobileHeroPositionYAr === 'number'
          ? prevHero.mobileHeroPositionYAr
          : nextHero.mobileHeroPositionY,
      );

      nextHero.mobileHeroOverlayEnabledFr =
        typeof incomingHero?.mobileHeroOverlayEnabledFr === 'boolean'
          ? incomingHero.mobileHeroOverlayEnabledFr
          : (prevHero.mobileHeroOverlayEnabledFr ?? true);
      nextHero.mobileHeroOverlayOpacityFr = clampRangeVal(
        incomingHero?.mobileHeroOverlayOpacityFr,
        0,
        100,
        typeof prevHero.mobileHeroOverlayOpacityFr === 'number'
          ? prevHero.mobileHeroOverlayOpacityFr
          : 52,
      );
      nextHero.mobileHeroOverlayPosXFr = clampRangeVal(
        incomingHero?.mobileHeroOverlayPosXFr,
        0,
        100,
        typeof prevHero.mobileHeroOverlayPosXFr === 'number'
          ? prevHero.mobileHeroOverlayPosXFr
          : 16,
      );
      nextHero.mobileHeroOverlayPosYFr = clampRangeVal(
        incomingHero?.mobileHeroOverlayPosYFr,
        0,
        100,
        typeof prevHero.mobileHeroOverlayPosYFr === 'number'
          ? prevHero.mobileHeroOverlayPosYFr
          : 38,
      );
      nextHero.mobileHeroOverlaySizeFr = clampRangeVal(
        incomingHero?.mobileHeroOverlaySizeFr,
        15,
        100,
        typeof prevHero.mobileHeroOverlaySizeFr === 'number'
          ? prevHero.mobileHeroOverlaySizeFr
          : 58,
      );

      nextHero.mobileHeroOverlayEnabledAr =
        typeof incomingHero?.mobileHeroOverlayEnabledAr === 'boolean'
          ? incomingHero.mobileHeroOverlayEnabledAr
          : (prevHero.mobileHeroOverlayEnabledAr ?? true);
      nextHero.mobileHeroOverlayOpacityAr = clampRangeVal(
        incomingHero?.mobileHeroOverlayOpacityAr,
        0,
        100,
        typeof prevHero.mobileHeroOverlayOpacityAr === 'number'
          ? prevHero.mobileHeroOverlayOpacityAr
          : 52,
      );
      nextHero.mobileHeroOverlayPosXAr = clampRangeVal(
        incomingHero?.mobileHeroOverlayPosXAr,
        0,
        100,
        typeof prevHero.mobileHeroOverlayPosXAr === 'number'
          ? prevHero.mobileHeroOverlayPosXAr
          : 84,
      );
      nextHero.mobileHeroOverlayPosYAr = clampRangeVal(
        incomingHero?.mobileHeroOverlayPosYAr,
        0,
        100,
        typeof prevHero.mobileHeroOverlayPosYAr === 'number'
          ? prevHero.mobileHeroOverlayPosYAr
          : 38,
      );
      nextHero.mobileHeroOverlaySizeAr = clampRangeVal(
        incomingHero?.mobileHeroOverlaySizeAr,
        15,
        100,
        typeof prevHero.mobileHeroOverlaySizeAr === 'number'
          ? prevHero.mobileHeroOverlaySizeAr
          : 58,
      );

      db.homepage = {
        ...db.homepage,
        ...body,
        hero: nextHero,
      };

      if (isSupabaseDbConfigured()) {
        await saveHomepageToSupabase(db.homepage);
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'HOMEPAGE_UPDATE',
        'homepage',
        'Mise à jour de la configuration de la page d’accueil',
      );
      await saveDatabase(db);
      res.json({ homepage: db.homepage });
    }),
  );

  app.put(
    '/api/admin/categories',
    requireAdmin,
    asyncRoute(async (req, res) => {
      if (!Array.isArray(req.body?.categories)) {
        res.status(400).json({ error: 'Liste de catégories invalide.' });
        return;
      }
      const db = await getDatabase();
      if (isSupabaseDbConfigured()) {
        db.categories = await syncCategoriesToSupabase(req.body.categories);
      } else {
        db.categories = req.body.categories;
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'CATEGORIES_UPDATE',
        'category',
        `Mise à jour des catégories (${db.categories.length})`,
      );
      await saveDatabase(db);
      res.json({ categories: db.categories });
    }),
  );

  app.put(
    '/api/admin/regions',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const parsed = regionsListPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0]?.message;
        res.status(400).json({
          error: firstIssue || 'Liste des régions invalide.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
        return;
      }
      const db = await getDatabase();
      db.regions = [...parsed.data.regions]
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((region, index) => ({
          ...region,
          sortOrder: index + 1,
        }));
      if (isSupabaseDbConfigured()) {
        await saveCmsModuleToSupabase('regions', db.regions);
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'REGIONS_UPDATE',
        'region',
        `Mise à jour des régions (${db.regions.length})`,
      );
      await saveDatabase(db);
      res.json({ regions: db.regions });
    }),
  );

  app.put(
    '/api/admin/destinations',
    requireAdmin,
    asyncRoute(async (req, res) => {
      if (!Array.isArray(req.body?.destinations)) {
        res.status(400).json({ error: 'Liste de destinations invalide.' });
        return;
      }
      const db = await getDatabase();
      if (isSupabaseDbConfigured()) {
        db.destinations = await syncDestinationsToSupabase(req.body.destinations);
      } else {
        db.destinations = req.body.destinations;
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'DESTINATIONS_UPDATE',
        'destination',
        `Mise à jour des destinations (${db.destinations.length})`,
      );
      await saveDatabase(db);
      res.json({ destinations: db.destinations });
    }),
  );

  app.put(
    '/api/admin/team',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const parsed = teamListPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0]?.message;
        res.status(400).json({
          error: firstIssue || 'Liste d’équipe invalide.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
        return;
      }
      const db = await getDatabase();
      const sorted = [...parsed.data.team]
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((member, index) => ({
          ...member,
          sortOrder: index + 1,
        }));
      if (isSupabaseDbConfigured()) {
        db.team = await syncTeamToSupabase(sorted);
      } else {
        db.team = sorted;
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'TEAM_UPDATE',
        'team',
        `Mise à jour de l’équipe (${db.team.length} membres)`,
      );
      await saveDatabase(db);
      res.json({ team: db.team });
    }),
  );

  app.put(
    '/api/admin/testimonials',
    requireAdmin,
    asyncRoute(async (req, res) => {
      if (!Array.isArray(req.body?.testimonials)) {
        res.status(400).json({ error: 'Liste d’avis invalide.' });
        return;
      }
      const db = await getDatabase();
      if (isSupabaseDbConfigured()) {
        db.testimonials = await syncTestimonialsToSupabase(req.body.testimonials);
      } else {
        db.testimonials = req.body.testimonials;
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'TESTIMONIALS_UPDATE',
        'testimonial',
        `Modération/mise à jour des avis clients (${db.testimonials.length})`,
      );
      await saveDatabase(db);
      res.json({ testimonials: db.testimonials });
    }),
  );

  app.put(
    '/api/admin/faqs',
    requireAdmin,
    asyncRoute(async (req, res) => {
      if (!Array.isArray(req.body?.faqs)) {
        res.status(400).json({ error: 'Liste FAQ invalide.' });
        return;
      }
      const db = await getDatabase();
      if (isSupabaseDbConfigured()) {
        db.faqs = await syncFaqsToSupabase(req.body.faqs);
      } else {
        db.faqs = req.body.faqs;
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'FAQ_UPDATE',
        'faq',
        `Mise à jour de la FAQ (${db.faqs.length} questions)`,
      );
      await saveDatabase(db);
      res.json({ faqs: db.faqs });
    }),
  );

  app.put(
    '/api/admin/gallery',
    requireAdmin,
    asyncRoute(async (req, res) => {
      if (!Array.isArray(req.body?.gallery)) {
        res.status(400).json({ error: 'Galerie invalide.' });
        return;
      }
      if (
        hasInvalidOptionalUrl(
          req.body.gallery.flatMap((g: { imageUrl?: unknown; thumbnailUrl?: unknown }) => [
            g?.imageUrl,
            g?.thumbnailUrl,
          ]),
        )
      ) {
        res.status(400).json({ error: 'Une ou plusieurs URLs d’images de la galerie sont invalides.' });
        return;
      }
      for (let i = 0; i < req.body.gallery.length; i += 1) {
        const g = req.body.gallery[i] as Record<string, unknown>;
        const imageUrl = typeof g?.imageUrl === 'string' ? g.imageUrl.trim() : '';
        if (!imageUrl || !isSafeHttpOrRelativeUrl(imageUrl)) {
          res.status(400).json({ error: `Image manquante ou invalide pour la publication #${i + 1}.` });
          return;
        }
        const rawIg = typeof g?.instagramLink === 'string' ? g.instagramLink.trim() : '';
        if (!rawIg || !getValidInstagramUrl(rawIg)) {
          res.status(400).json({
            error: `URL du post Instagram manquante ou invalide pour la publication #${i + 1}.`,
          });
          return;
        }
      }
      const normalizeCount = (val: unknown): number | null => {
        if (val === '' || val === null || val === undefined) return null;
        const num = typeof val === 'number' ? val : Number(val);
        if (!Number.isFinite(num) || num < 0) return null;
        return Math.floor(num);
      };
      const db = await getDatabase();
      const normalized = req.body.gallery.map((g: Record<string, unknown>, idx: number) => ({
        ...g,
        imageUrl: String(g?.imageUrl || '').trim(),
        thumbnailUrl: String(g?.thumbnailUrl || g?.imageUrl || '').trim(),
        instagramLink: getValidInstagramUrl(String(g?.instagramLink || '')) || '',
        likesCount: normalizeCount(g?.likesCount),
        commentsCount: normalizeCount(g?.commentsCount),
        sortOrder: idx + 1,
      })) as typeof db.gallery;

      if (isSupabaseDbConfigured()) {
        db.gallery = await syncGalleryToSupabase(normalized);
      } else {
        db.gallery = normalized;
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'GALLERY_UPDATE',
        'gallery',
        `Mise à jour de la galerie Instagram (${db.gallery.length} photos)`,
      );
      await saveDatabase(db);
      res.json({ gallery: db.gallery });
    }),
  );

  app.put(
    '/api/admin/legal-pages',
    requireAdmin,
    asyncRoute(async (req, res) => {
      if (!Array.isArray(req.body?.legalPages)) {
        res.status(400).json({ error: 'Pages légales invalides.' });
        return;
      }
      const db = await getDatabase();
      db.legalPages = req.body.legalPages;
      if (isSupabaseDbConfigured()) {
        await syncLegalPagesToSupabase(db.legalPages);
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'LEGAL_UPDATE',
        'legal_page',
        'Mise à jour des pages légales et institutionnelles',
      );
      await saveDatabase(db);
      res.json({ legalPages: db.legalPages });
    }),
  );

  // --- MEDIA LIBRARY (Optimized Upload, Deduplication, Rename, Alt, Safe Delete) ---
  app.post(
    '/api/admin/media',
    requireAdmin,
    asyncRoute(async (req, res) => {
      try {
        const {
          fileName,
          folder,
          mimeType,
          base64Data,
          thumbBase64Data,
          altFr,
          altAr,
          width,
          height,
          sha256Hash,
        } = req.body as {
          fileName: string;
          folder: MediaFolder;
          mimeType: string;
          base64Data: string;
          thumbBase64Data?: string;
          altFr?: string;
          altAr?: string;
          width?: number;
          height?: number;
          sha256Hash?: string;
        };

        const db = await getDatabase();
        if (sha256Hash) {
          const existing = db.media.find((m) => m.sha256Hash === sha256Hash);
          if (existing) {
            res.status(200).json({ asset: existing, deduplicated: true });
            return;
          }
        }

        const asset = await persistUploadedImage({
          fileName: fileName || 'smartorga-image.webp',
          folder: folder || 'trips',
          mimeType: mimeType || 'image/webp',
          base64Data,
          thumbBase64Data,
          altFr: altFr || '',
          altAr: altAr || '',
          width: Number(width) || 0,
          height: Number(height) || 0,
          sha256Hash: sha256Hash || crypto.randomBytes(16).toString('hex'),
        });

        if (isSupabaseDbConfigured()) {
          await insertMediaAssetToSupabase(asset);
        } else {
          db.media.unshift(asset);
        }
        await appendActivityLog(
          db,
          req.adminUser!.email,
          'MEDIA_UPLOAD',
          'media',
          `Téléversement média « ${asset.fileName} » (${asset.folder})`,
          asset.id,
        );
        await saveDatabase(db);
        res.status(201).json({ asset });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Erreur lors du téléversement de l’image.',
        });
      }
    }),
  );

  app.patch(
    '/api/admin/media/:id',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const db = await getDatabase();
      const asset = db.media.find((m) => m.id === req.params.id);
      if (!asset) {
        res.status(404).json({ error: 'Média introuvable.' });
        return;
      }
      if (typeof req.body?.fileName === 'string' && req.body.fileName.trim()) {
        asset.fileName = req.body.fileName.trim().slice(0, 120);
      }
      if (typeof req.body?.altFr === 'string') asset.altFr = req.body.altFr.slice(0, 240);
      if (typeof req.body?.altAr === 'string') asset.altAr = req.body.altAr.slice(0, 240);
      if (
        typeof req.body?.folder === 'string' &&
        ALLOWED_MEDIA_FOLDERS.includes(req.body.folder as MediaFolder)
      ) {
        asset.folder = req.body.folder as MediaFolder;
      }
      if (isSupabaseDbConfigured()) {
        await updateMediaAssetInSupabase(asset);
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'MEDIA_UPDATE',
        'media',
        `Mise à jour métadonnées média « ${asset.fileName} »`,
        asset.id,
      );
      await saveDatabase(db);
      res.json({ asset });
    }),
  );

  // --- EMAIL TEMPLATES, HEADER NAV, IMAGE OPTIMIZATION & ADMIN USERS (RBAC) ---
  app.put(
    '/api/admin/email-templates',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const parsed = emailTemplatesPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Modèles d’e-mails invalides.' });
        return;
      }
      const db = await getDatabase();
      db.emailTemplates = {
        ...parsed.data,
        updatedAt: new Date().toISOString(),
      };
      if (isSupabaseDbConfigured()) {
        await saveEmailTemplatesToSupabase(db.emailTemplates);
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'EMAIL_TEMPLATES_UPDATE',
        'email_templates',
        'Mise à jour des modèles d’e-mails FR/AR',
      );
      await saveDatabase(db);
      res.json({ emailTemplates: db.emailTemplates });
    }),
  );

  app.put(
    '/api/admin/header-nav',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const parsed = headerNavPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Configuration de navigation invalide.' });
        return;
      }
      const db = await getDatabase();
      db.headerNav = {
        ...parsed.data,
        updatedAt: new Date().toISOString(),
      };
      if (isSupabaseDbConfigured()) {
        await saveCmsModuleToSupabase('header_nav', db.headerNav);
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'HEADER_NAV_UPDATE',
        'header_nav',
        `Mise à jour de la navigation (${parsed.data.links.length} liens)`,
      );
      await saveDatabase(db);
      res.json({ headerNav: db.headerNav });
    }),
  );

  app.put(
    '/api/admin/image-optimization',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const parsed = imageOptimizationPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Paramètres d’optimisation d’image invalides.' });
        return;
      }
      const db = await getDatabase();
      db.imageOptimization = {
        ...parsed.data,
        updatedAt: new Date().toISOString(),
      };
      if (isSupabaseDbConfigured()) {
        await saveCmsModuleToSupabase('image_optimization', db.imageOptimization);
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'IMAGE_OPT_UPDATE',
        'image_optimization',
        `Paramètres d’optimisation : ${parsed.data.preferredFormat.toUpperCase()} (${Math.round(parsed.data.quality * 100)}%)`,
      );
      await saveDatabase(db);
      res.json({ imageOptimization: db.imageOptimization });
    }),
  );

  app.post(
    '/api/admin/users',
    requireAdmin,
    asyncRoute(async (req, res) => {
      if (req.adminUser!.role === 'editor') {
        res.status(403).json({ error: 'Privilèges administrateur requis pour gérer les utilisateurs.' });
        return;
      }
      const parsed = adminUserPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Informations utilisateur invalides.' });
        return;
      }
      if (parsed.data.role === 'super_admin' && req.adminUser!.role !== 'super_admin') {
        res.status(403).json({ error: 'Seul un Super Administrateur peut attribuer ce rôle.' });
        return;
      }

      if (isSupabaseDbConfigured()) {
        const supa = getSupabaseAdminClient()!;
        const normalizedEmail = parsed.data.email.toLowerCase();
        const { data: profileRow } = await supa
          .from('profiles')
          .select('id, email, full_name, created_at')
          .eq('email', normalizedEmail)
          .maybeSingle();

        if (!profileRow) {
          res.status(404).json({
            error:
              'Aucun compte Supabase Auth trouvé pour cet e-mail. Créez d’abord l’utilisateur dans Supabase Authentication > Users.',
          });
          return;
        }
        const { error: roleErr } = await supa.from('admin_roles').upsert(
          {
            user_id: profileRow.id,
            role: parsed.data.role,
            granted_by: req.adminUser!.id || null,
          },
          { onConflict: 'user_id' },
        );
        if (roleErr) {
          res.status(500).json({ error: roleErr.message });
          return;
        }
        await supa
          .from('profiles')
          .update({ full_name: parsed.data.fullName, updated_at: new Date().toISOString() })
          .eq('id', profileRow.id);

        const created: AdminUserRecord = {
          id: String(profileRow.id),
          email: normalizedEmail,
          fullName: parsed.data.fullName,
          role: parsed.data.role,
          status: 'active',
          createdAt: String(profileRow.created_at || new Date().toISOString()),
        };
        const db = await getDatabase();
        await appendActivityLog(
          db,
          req.adminUser!.email,
          'ADMIN_USER_CREATE',
          'admin_user',
          `Attribution rôle admin ${created.email} (${created.role})`,
          created.id,
        );
        res.status(201).json({ user: created });
        return;
      }

      const db = await getDatabase();
      const normalizedEmail = parsed.data.email.toLowerCase();
      if (db.adminUsers.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        res.status(409).json({ error: 'Cet e-mail existe déjà dans l’équipe d’administration.' });
        return;
      }
      const newUser: AdminUserRecord = {
        id: crypto.randomUUID(),
        email: normalizedEmail,
        fullName: parsed.data.fullName,
        role: parsed.data.role,
        status: parsed.data.status,
        createdAt: new Date().toISOString(),
      };
      db.adminUsers.push(newUser);
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'ADMIN_USER_CREATE',
        'admin_user',
        `Ajout accès admin ${newUser.email} (${newUser.role})`,
        newUser.id,
      );
      await saveDatabase(db);
      res.status(201).json({ user: newUser });
    }),
  );

  app.put(
    '/api/admin/users/:id',
    requireAdmin,
    asyncRoute(async (req, res) => {
      if (req.adminUser!.role === 'editor') {
        res.status(403).json({ error: 'Privilèges administrateur requis pour modifier les rôles.' });
        return;
      }
      const parsed = adminUserPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Informations utilisateur invalides.' });
        return;
      }
      if (parsed.data.role === 'super_admin' && req.adminUser!.role !== 'super_admin') {
        res.status(403).json({ error: 'Seul un Super Administrateur peut attribuer ce rôle.' });
        return;
      }

      if (isSupabaseDbConfigured()) {
        const supa = getSupabaseAdminClient()!;
        const { error: roleErr } = await supa
          .from('admin_roles')
          .update({ role: parsed.data.role })
          .eq('user_id', req.params.id);
        if (roleErr) {
          res.status(500).json({ error: roleErr.message });
          return;
        }
        await supa
          .from('profiles')
          .update({ full_name: parsed.data.fullName, updated_at: new Date().toISOString() })
          .eq('id', req.params.id);

        const updated: AdminUserRecord = {
          id: req.params.id,
          email: parsed.data.email.toLowerCase(),
          fullName: parsed.data.fullName,
          role: parsed.data.role,
          status: 'active',
          createdAt: new Date().toISOString(),
        };
        const db = await getDatabase();
        await appendActivityLog(
          db,
          req.adminUser!.email,
          'ADMIN_USER_UPDATE',
          'admin_user',
          `Mise à jour rôle ${updated.email} → ${updated.role}`,
          updated.id,
        );
        res.json({ user: updated });
        return;
      }

      const db = await getDatabase();
      const idx = db.adminUsers.findIndex((u) => u.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Utilisateur introuvable.' });
        return;
      }
      const updated: AdminUserRecord = {
        ...db.adminUsers[idx],
        email: parsed.data.email.toLowerCase(),
        fullName: parsed.data.fullName,
        role: parsed.data.role,
        status: parsed.data.status,
      };
      db.adminUsers[idx] = updated;
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'ADMIN_USER_UPDATE',
        'admin_user',
        `Mise à jour rôle ${updated.email} → ${updated.role} (${updated.status})`,
        updated.id,
      );
      await saveDatabase(db);
      res.json({ user: updated });
    }),
  );

  app.delete(
    '/api/admin/users/:id',
    requireAdmin,
    asyncRoute(async (req, res) => {
      if (req.adminUser!.role === 'editor') {
        res.status(403).json({ error: 'Privilèges administrateur requis.' });
        return;
      }
      const db = await getDatabase();
      const target = db.adminUsers.find((u) => u.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Utilisateur introuvable.' });
        return;
      }
      if (target.role === 'super_admin' && req.adminUser!.role !== 'super_admin') {
        res.status(403).json({ error: 'Seul un Super Administrateur peut révoquer un Super Administrateur.' });
        return;
      }
      const activeSuperAdmins = db.adminUsers.filter(
        (u) => u.role === 'super_admin' && u.status === 'active' && u.id !== target.id,
      );
      if (target.role === 'super_admin' && activeSuperAdmins.length === 0) {
        res.status(400).json({ error: 'Impossible de supprimer le dernier Super Administrateur actif.' });
        return;
      }
      if (isSupabaseDbConfigured()) {
        const supa = getSupabaseAdminClient()!;
        const { error } = await supa.from('admin_roles').delete().eq('user_id', target.id);
        if (error) {
          res.status(500).json({ error: error.message });
          return;
        }
      } else {
        db.adminUsers = db.adminUsers.filter((u) => u.id !== req.params.id);
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'ADMIN_USER_DELETE',
        'admin_user',
        `Suppression accès admin ${target.email}`,
        target.id,
      );
      await saveDatabase(db);
      res.json({ ok: true });
    }),
  );

  // Replace existing media asset file while updating references seamlessly
  app.post(
    '/api/admin/media/:id/replace',
    requireAdmin,
    asyncRoute(async (req, res) => {
      try {
        const db = await getDatabase();
        const idx = db.media.findIndex((m) => m.id === req.params.id);
        if (idx === -1) {
          res.status(404).json({ error: 'Média introuvable.' });
          return;
        }
        const oldAsset = db.media[idx];
        const { fileName, mimeType, base64Data, thumbBase64Data, width, height, sha256Hash } =
          req.body as {
            fileName?: string;
            mimeType?: string;
            base64Data: string;
            thumbBase64Data?: string;
            width?: number;
            height?: number;
            sha256Hash?: string;
          };

        const uploaded = await persistUploadedImage({
          fileName: fileName || oldAsset.fileName,
          folder: oldAsset.folder,
          mimeType: mimeType || 'image/webp',
          base64Data,
          thumbBase64Data,
          altFr: oldAsset.altFr,
          altAr: oldAsset.altAr,
          width: Number(width) || 0,
          height: Number(height) || 0,
          sha256Hash: sha256Hash || crypto.randomBytes(16).toString('hex'),
        });

        const replaced = {
          ...uploaded,
          id: oldAsset.id,
          altFr: oldAsset.altFr,
          altAr: oldAsset.altAr,
        };
        db.media[idx] = replaced;

        const oldUrl = oldAsset.publicUrl;
        const touchedTrips: Trip[] = [];
        db.trips.forEach((t) => {
          let changed = false;
          if (t.coverImageUrl === oldUrl) {
            t.coverImageUrl = replaced.publicUrl;
            changed = true;
          }
          if (t.thumbnailUrl === oldUrl) {
            t.thumbnailUrl = replaced.thumbnailUrl;
            changed = true;
          }
          t.gallery.forEach((g) => {
            if (g.url === oldUrl) {
              g.url = replaced.publicUrl;
              changed = true;
            }
          });
          t.accommodation?.photos?.forEach((g) => {
            if (g.url === oldUrl) {
              g.url = replaced.publicUrl;
              changed = true;
            }
          });
          t.transport?.photos?.forEach((g) => {
            if (g.url === oldUrl) {
              g.url = replaced.publicUrl;
              changed = true;
            }
          });
          if (changed) touchedTrips.push(t);
        });
        let galleryChanged = false;
        db.gallery.forEach((g) => {
          if (g.imageUrl === oldUrl) {
            g.imageUrl = replaced.publicUrl;
            galleryChanged = true;
          }
          if (g.thumbnailUrl === oldUrl) {
            g.thumbnailUrl = replaced.thumbnailUrl;
            galleryChanged = true;
          }
        });
        let destChanged = false;
        db.destinations.forEach((d) => {
          if (d.coverImageUrl === oldUrl) {
            d.coverImageUrl = replaced.publicUrl;
            destChanged = true;
          }
        });

        if (isSupabaseDbConfigured()) {
          await updateMediaAssetInSupabase(replaced);
          await Promise.all(
            touchedTrips.map((t) => upsertTripToSupabase(t, db.categories, db.destinations)),
          );
          if (galleryChanged) await syncGalleryToSupabase(db.gallery);
          if (destChanged) await syncDestinationsToSupabase(db.destinations);
        }

        await removeStoredImageIfLocal(oldAsset);
        await appendActivityLog(
          db,
          req.adminUser!.email,
          'MEDIA_REPLACE',
          'media',
          `Remplacement du fichier média « ${replaced.fileName} »`,
          replaced.id,
        );
        await saveDatabase(db);
        res.json({ asset: replaced });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Erreur lors du remplacement du média.',
        });
      }
    }),
  );

  app.delete(
    '/api/admin/media/:id',
    requireAdmin,
    asyncRoute(async (req, res) => {
      const db = await getDatabase();
      const asset = db.media.find((m) => m.id === req.params.id);
      if (!asset) {
        res.status(404).json({ error: 'Média introuvable.' });
        return;
      }
      const inUse =
        db.trips.some(
          (t) =>
            t.coverImageUrl === asset.publicUrl ||
            t.gallery?.some((g) => g.url === asset.publicUrl) ||
            t.accommodation?.photos?.some((g) => g.url === asset.publicUrl) ||
            t.transport?.photos?.some((g) => g.url === asset.publicUrl),
        ) || db.gallery.some((g) => g.imageUrl === asset.publicUrl);
      if (inUse && req.query.force !== 'true') {
        res.status(409).json({
          error: 'Cette image est actuellement utilisée dans un séjour ou la galerie.',
        });
        return;
      }
      await removeStoredImageIfLocal(asset);
      if (isSupabaseDbConfigured()) {
        await deleteMediaAssetFromSupabase(asset.id);
      } else {
        db.media = db.media.filter((m) => m.id !== req.params.id);
      }
      await appendActivityLog(
        db,
        req.adminUser!.email,
        'MEDIA_DELETE',
        'media',
        `Suppression du média « ${asset.fileName} »`,
        asset.id,
      );
      await saveDatabase(db);
      res.json({ ok: true });
    }),
  );

  // Explicit JSON 404 for unknown /api/* routes (never return HTML for API paths)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API introuvable.', code: 'API_NOT_FOUND' });
  });

  // Final Express error handler: always return structured JSON (never crash function on malformed body or error)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) return;
    if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Corps JSON invalide.', code: 'INVALID_JSON' });
      return;
    }
    sendRouteError(res, err, 'Une erreur serveur est survenue.');
  });

  return app;
}
