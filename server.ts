import 'dotenv/config';
import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  claimFirstRunAdmin,
  getAuthBootstrapState,
  loginLocalAdmin,
  requireAdmin,
} from './server/auth.ts';
import {
  appendActivityLog,
  generateBookingReference,
  getDatabase,
  getIntegrationStatus,
  getSupabaseAdminClient,
  persistUploadedImage,
  removeStoredImageIfLocal,
  saveDatabase,
} from './server/dataStore.ts';
import { sendBookingEmails, sendPrivateQuoteEmail } from './server/emailService.ts';
import {
  bookingRequestSchema,
  bookingStatusUpdateSchema,
  isSafeHttpOrRelativeUrl,
  privateTripRequestSchema,
  testimonialSubmissionSchema,
  tripPayloadSchema,
} from './src/lib/validation.ts';
import type {
  BookingRequest,
  MediaFolder,
  PrivateTripRequest,
  PublicSiteBootstrap,
  Testimonial,
  Trip,
} from './src/types/smartorga.ts';

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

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

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '8mb' }));

  // Basic security headers (preserving iframe compatibility for AI Studio preview)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // =========================================================================
  // PUBLIC ROUTES (Cached public content + safe submission endpoints)
  // =========================================================================

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, integrations: getIntegrationStatus() });
  });

  app.get('/api/public/bootstrap', async (_req, res) => {
    try {
      const db = await getDatabase();
      const payload: PublicSiteBootstrap = {
        settings: db.settings,
        homepage: db.homepage,
        categories: db.categories
          .filter((c) => c.isVisible)
          .sort((a, b) => a.sortOrder - b.sortOrder),
        destinations: db.destinations
          .filter((d) => d.isPublished)
          .sort((a, b) => a.sortOrder - b.sortOrder),
        trips: db.trips
          .filter((t) => t.status === 'published')
          .sort((a, b) => a.sortOrder - b.sortOrder),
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
      };
      res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Impossible de charger les données du site.' });
    }
  });

  app.get('/api/public/trips/:slug', async (req, res) => {
    try {
      const db = await getDatabase();
      const trip = db.trips.find((t) => t.slug === req.params.slug && t.status === 'published');
      if (!trip) {
        res.status(404).json({ error: 'Séjour introuvable.' });
        return;
      }
      trip.viewCount = (trip.viewCount || 0) + 1;
      await saveDatabase(db);
      res.json({ trip });
    } catch {
      res.status(500).json({ error: 'Erreur lors du chargement du séjour.' });
    }
  });

  // Public reservation inquiry submission
  app.post('/api/bookings', async (req: Request, res: Response) => {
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

      // Save first so booking is preserved even if email fails
      db.bookings.unshift(booking);
      await saveDatabase(db);

      // Mirror to Supabase PostgreSQL if configured
      const supa = getSupabaseAdminClient();
      if (supa) {
        await supa
          .from('booking_requests')
          .insert({
            booking_reference: booking.bookingReference,
            idempotency_key: booking.idempotencyKey || null,
            trip_slug: booking.tripSlug,
            trip_title: booking.tripTitle,
            full_name: booking.fullName,
            phone: booking.phone,
            email: booking.email,
            preferred_departure: booking.preferredDeparture,
            departure_city: booking.departureCity,
            travelers_count: booking.travelersCount,
            pricing_option_label: booking.pricingOptionLabel,
            pricing_option_price: booking.pricingOptionPrice,
            notes: booking.notes,
            language: booking.language,
            privacy_accepted: true,
            status: 'new',
            email_status: 'pending',
          })
          .then(() => undefined, () => undefined);
      }

      // Send agency + optional customer notification via Resend
      const emailRes = await sendBookingEmails(booking, db.settings);
      booking.emailStatus = emailRes.status;
      booking.resendMessageId = emailRes.messageId;
      booking.emailError = emailRes.error;
      booking.updatedAt = new Date().toISOString();
      await saveDatabase(db);

      res.status(201).json({
        ok: true,
        bookingReference: booking.bookingReference,
        emailStatus: booking.emailStatus,
        emailError: booking.emailStatus === 'failed' ? 'Notification e-mail en attente de renvoi.' : undefined,
      });
    } catch {
      res.status(500).json({ error: 'Impossible d’enregistrer votre demande pour le moment.' });
    }
  });

  // Public private / corporate trip quote request
  app.post('/api/private-requests', async (req: Request, res: Response) => {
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

      db.privateRequests.unshift(request);
      await saveDatabase(db);

      const supa = getSupabaseAdminClient();
      if (supa) {
        await supa
          .from('private_trip_requests')
          .insert({
            request_reference: request.requestReference,
            idempotency_key: request.idempotencyKey || null,
            full_name: request.fullName,
            phone: request.phone,
            email: request.email,
            group_size: request.groupSize,
            desired_destination: request.desiredDestination,
            preferred_dates: request.preferredDates,
            budget: request.budget,
            trip_type: request.tripType,
            requirements: request.requirements,
            language: request.language,
            status: 'new',
          })
          .then(() => undefined, () => undefined);
      }

      const emailRes = await sendPrivateQuoteEmail(request, db.settings);
      request.emailStatus = emailRes.status;
      request.emailError = emailRes.error;
      request.updatedAt = new Date().toISOString();
      await saveDatabase(db);

      res.status(201).json({
        ok: true,
        requestReference: request.requestReference,
        emailStatus: request.emailStatus,
      });
    } catch {
      res.status(500).json({ error: 'Impossible d’enregistrer votre demande de devis.' });
    }
  });

  // Public customer testimonial submission (enters moderation queue as unapproved)
  app.post('/api/testimonials', async (req: Request, res: Response) => {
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
      const db = await getDatabase();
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
      db.testimonials.unshift(review);
      await saveDatabase(db);
      res.status(201).json({ ok: true, id: review.id });
    } catch {
      res.status(500).json({ error: 'Erreur lors de l’envoi de votre avis.' });
    }
  });

  // Dynamic SEO Sitemap
  app.get('/sitemap.xml', async (req, res) => {
    const db = await getDatabase();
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
    const tripPaths = db.trips
      .filter((t) => t.status === 'published')
      .map((t) => `/sejours/${encodeURIComponent(t.slug)}`);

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

  // =========================================================================
  // ADMIN AUTH ROUTES
  // =========================================================================

  app.get('/api/admin/auth/status', async (_req, res) => {
    const state = await getAuthBootstrapState();
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ...state, integrations: getIntegrationStatus() });
  });

  app.post('/api/admin/auth/claim', async (req, res) => {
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
  });

  app.post('/api/admin/auth/login', async (req, res) => {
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
  });

  // =========================================================================
  // PROTECTED ADMIN ROUTES (Verified server-side via requireAdmin)
  // =========================================================================

  app.use('/api/admin', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
    const db = await getDatabase();
    res.json({
      admin: _req.adminUser,
      integrations: getIntegrationStatus(),
      settings: db.settings,
      homepage: db.homepage,
      categories: db.categories,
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
      activityLogs: db.activityLogs,
    });
  });

  // --- TRIPS CRUD ---
  app.post('/api/admin/trips', requireAdmin, async (req, res) => {
    const parsed = tripPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Données du séjour invalides.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }
    const db = await getDatabase();
    if (db.trips.some((t) => t.slug === parsed.data.slug)) {
      res.status(409).json({ error: 'Un séjour avec ce slug URL existe déjà.' });
      return;
    }
    const now = new Date().toISOString();
    const newTrip: Trip = {
      ...parsed.data,
      id: crypto.randomUUID(),
      viewCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    db.trips.push(newTrip);
    await appendActivityLog(
      db,
      req.adminUser!.email,
      'TRIP_CREATE',
      'trip',
      `Création du séjour « ${newTrip.titleFr} »`,
      newTrip.id,
    );
    await saveDatabase(db);
    res.status(201).json({ trip: newTrip });
  });

  app.put('/api/admin/trips/:id', requireAdmin, async (req, res) => {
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
    if (db.trips.some((t) => t.slug === parsed.data.slug && t.id !== req.params.id)) {
      res.status(409).json({ error: 'Ce slug est déjà utilisé par un autre séjour.' });
      return;
    }
    const existing = db.trips[idx];
    const updated: Trip = {
      ...existing,
      ...parsed.data,
      updatedAt: new Date().toISOString(),
    };
    db.trips[idx] = updated;
    await appendActivityLog(
      db,
      req.adminUser!.email,
      'TRIP_UPDATE',
      'trip',
      `Modification du séjour « ${updated.titleFr} » (${updated.status})`,
      updated.id,
    );
    await saveDatabase(db);
    res.json({ trip: updated });
  });

  app.post('/api/admin/trips/:id/duplicate', requireAdmin, async (req, res) => {
    const db = await getDatabase();
    const source = db.trips.find((t) => t.id === req.params.id);
    if (!source) {
      res.status(404).json({ error: 'Séjour introuvable.' });
      return;
    }
    const suffix = crypto.randomBytes(2).toString('hex');
    const now = new Date().toISOString();
    const copy: Trip = {
      ...JSON.parse(JSON.stringify(source)),
      id: crypto.randomUUID(),
      slug: `${source.slug}-${suffix}`,
      titleFr: `${source.titleFr} (Copie)`,
      titleAr: `${source.titleAr} (نسخة)`,
      status: 'draft',
      viewCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    db.trips.push(copy);
    await appendActivityLog(
      db,
      req.adminUser!.email,
      'TRIP_DUPLICATE',
      'trip',
      `Duplication de « ${source.titleFr} »`,
      copy.id,
    );
    await saveDatabase(db);
    res.status(201).json({ trip: copy });
  });

  app.delete('/api/admin/trips/:id', requireAdmin, async (req, res) => {
    const db = await getDatabase();
    const target = db.trips.find((t) => t.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Séjour introuvable.' });
      return;
    }
    db.trips = db.trips.filter((t) => t.id !== req.params.id);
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
  });

  // --- BOOKINGS & PRIVATE REQUESTS MANAGEMENT ---
  app.patch('/api/admin/bookings/:id', requireAdmin, async (req, res) => {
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
  });

  app.post('/api/admin/bookings/:id/retry-email', requireAdmin, async (req, res) => {
    const db = await getDatabase();
    const booking = db.bookings.find((b) => b.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Demande introuvable.' });
      return;
    }
    const result = await sendBookingEmails(booking, db.settings);
    booking.emailStatus = result.status;
    booking.resendMessageId = result.messageId;
    booking.emailError = result.error;
    booking.updatedAt = new Date().toISOString();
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
  });

  app.patch('/api/admin/private-requests/:id', requireAdmin, async (req, res) => {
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
  });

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
    values.some((v) => typeof v === 'string' && v.trim().length > 0 && !isSafeHttpOrRelativeUrl(v.trim()));

  app.put('/api/admin/settings', requireAdmin, async (req, res) => {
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
    db.settings = {
      ...db.settings,
      ...body,
      updatedAt: new Date().toISOString(),
    };
    await appendActivityLog(
      db,
      req.adminUser!.email,
      'SETTINGS_UPDATE',
      'settings',
      'Mise à jour des paramètres globaux et SEO',
    );
    await saveDatabase(db);
    res.json({ settings: db.settings });
  });

  app.put('/api/admin/homepage', requireAdmin, async (req, res) => {
    const body = req.body || {};
    if (hasInvalidOptionalUrl([body.heroImageUrl])) {
      res.status(400).json({ error: 'URL de l’image principale invalide.' });
      return;
    }
    const db = await getDatabase();
    db.homepage = {
      ...db.homepage,
      ...body,
    };
    await appendActivityLog(
      db,
      req.adminUser!.email,
      'HOMEPAGE_UPDATE',
      'homepage',
      'Mise à jour de la configuration de la page d’accueil',
    );
    await saveDatabase(db);
    res.json({ homepage: db.homepage });
  });

  app.put('/api/admin/categories', requireAdmin, async (req, res) => {
    if (!Array.isArray(req.body?.categories)) {
      res.status(400).json({ error: 'Liste de catégories invalide.' });
      return;
    }
    const db = await getDatabase();
    db.categories = req.body.categories;
    await appendActivityLog(
      db,
      req.adminUser!.email,
      'CATEGORIES_UPDATE',
      'category',
      `Mise à jour des catégories (${db.categories.length})`,
    );
    await saveDatabase(db);
    res.json({ categories: db.categories });
  });

  app.put('/api/admin/destinations', requireAdmin, async (req, res) => {
    if (!Array.isArray(req.body?.destinations)) {
      res.status(400).json({ error: 'Liste de destinations invalide.' });
      return;
    }
    const db = await getDatabase();
    db.destinations = req.body.destinations;
    await appendActivityLog(
      db,
      req.adminUser!.email,
      'DESTINATIONS_UPDATE',
      'destination',
      `Mise à jour des destinations (${db.destinations.length})`,
    );
    await saveDatabase(db);
    res.json({ destinations: db.destinations });
  });

  app.put('/api/admin/team', requireAdmin, async (req, res) => {
    if (!Array.isArray(req.body?.team)) {
      res.status(400).json({ error: 'Liste d’équipe invalide.' });
      return;
    }
    if (hasInvalidOptionalUrl(req.body.team.map((m: { photoUrl?: unknown }) => m?.photoUrl))) {
      res.status(400).json({ error: 'URL de photo d’équipe invalide.' });
      return;
    }
    const db = await getDatabase();
    db.team = req.body.team;
    await appendActivityLog(
      db,
      req.adminUser!.email,
      'TEAM_UPDATE',
      'team',
      `Mise à jour de l’équipe (${db.team.length} membres)`,
    );
    await saveDatabase(db);
    res.json({ team: db.team });
  });

  app.put('/api/admin/testimonials', requireAdmin, async (req, res) => {
    if (!Array.isArray(req.body?.testimonials)) {
      res.status(400).json({ error: 'Liste d’avis invalide.' });
      return;
    }
    const db = await getDatabase();
    db.testimonials = req.body.testimonials;
    await appendActivityLog(
      db,
      req.adminUser!.email,
      'TESTIMONIALS_UPDATE',
      'testimonial',
      `Modération/mise à jour des avis clients (${db.testimonials.length})`,
    );
    await saveDatabase(db);
    res.json({ testimonials: db.testimonials });
  });

  app.put('/api/admin/faqs', requireAdmin, async (req, res) => {
    if (!Array.isArray(req.body?.faqs)) {
      res.status(400).json({ error: 'Liste FAQ invalide.' });
      return;
    }
    const db = await getDatabase();
    db.faqs = req.body.faqs;
    await appendActivityLog(
      db,
      req.adminUser!.email,
      'FAQ_UPDATE',
      'faq',
      `Mise à jour de la FAQ (${db.faqs.length} questions)`,
    );
    await saveDatabase(db);
    res.json({ faqs: db.faqs });
  });

  app.put('/api/admin/gallery', requireAdmin, async (req, res) => {
    if (!Array.isArray(req.body?.gallery)) {
      res.status(400).json({ error: 'Galerie invalide.' });
      return;
    }
    if (
      hasInvalidOptionalUrl(
        req.body.gallery.flatMap((g: { imageUrl?: unknown; thumbnailUrl?: unknown; linkUrl?: unknown }) => [
          g?.imageUrl,
          g?.thumbnailUrl,
          g?.linkUrl,
        ]),
      )
    ) {
      res.status(400).json({ error: 'Une ou plusieurs URLs de la galerie sont invalides.' });
      return;
    }
    const db = await getDatabase();
    db.gallery = req.body.gallery;
    await appendActivityLog(
      db,
      req.adminUser!.email,
      'GALLERY_UPDATE',
      'gallery',
      `Mise à jour de la galerie Instagram (${db.gallery.length} photos)`,
    );
    await saveDatabase(db);
    res.json({ gallery: db.gallery });
  });

  app.put('/api/admin/legal-pages', requireAdmin, async (req, res) => {
    if (!Array.isArray(req.body?.legalPages)) {
      res.status(400).json({ error: 'Pages légales invalides.' });
      return;
    }
    const db = await getDatabase();
    db.legalPages = req.body.legalPages;
    await appendActivityLog(
      db,
      req.adminUser!.email,
      'LEGAL_UPDATE',
      'legal_page',
      'Mise à jour des pages légales et institutionnelles',
    );
    await saveDatabase(db);
    res.json({ legalPages: db.legalPages });
  });

  // --- MEDIA LIBRARY (Optimized Upload, Deduplication, Rename, Alt, Safe Delete) ---
  app.post('/api/admin/media', requireAdmin, async (req, res) => {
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
      // Deduplicate identical uploads by SHA-256 hash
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

      db.media.unshift(asset);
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
  });

  app.patch('/api/admin/media/:id', requireAdmin, async (req, res) => {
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
  });

  app.delete('/api/admin/media/:id', requireAdmin, async (req, res) => {
    const db = await getDatabase();
    const asset = db.media.find((m) => m.id === req.params.id);
    if (!asset) {
      res.status(404).json({ error: 'Média introuvable.' });
      return;
    }
    // Check if image is referenced in trips or gallery before deleting
    const inUse =
      db.trips.some((t) => t.coverImageUrl === asset.publicUrl) ||
      db.gallery.some((g) => g.imageUrl === asset.publicUrl);
    if (inUse && req.query.force !== 'true') {
      res.status(409).json({
        error: 'Cette image est actuellement utilisée dans un séjour ou la galerie.',
      });
      return;
    }
    await removeStoredImageIfLocal(asset);
    db.media = db.media.filter((m) => m.id !== req.params.id);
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
  });

  // =========================================================================
  // STATIC UPLOADS + VITE DEV MIDDLEWARE / PRODUCTION DIST
  // =========================================================================
  app.use('/uploads', express.static(path.resolve(process.cwd(), 'public', 'uploads'), { maxAge: '30d' }));

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { maxAge: '1d' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart Orga platform running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
