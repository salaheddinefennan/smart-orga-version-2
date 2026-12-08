-- Smart Orga — Additive Migration 002: Dynamic Homepage Travel Sections & Full Admin CMS
-- Safe, idempotent, non-destructive migration (preserves all existing production tables and data).

-- 1. Additive Trip columns for poster/photo fit, availability & nearest departure sorting
ALTER TABLE public.trips
  ADD COLUMN IF NOT EXISTS image_display_mode TEXT NOT NULL DEFAULT 'cover'
    CHECK (image_display_mode IN ('cover', 'contain')),
  ADD COLUMN IF NOT EXISTS next_departure_date DATE,
  ADD COLUMN IF NOT EXISTS is_available BOOLEAN NOT NULL DEFAULT TRUE;

-- 2. Dynamic Homepage Travel Sections (unlimited admin-created sections)
CREATE TABLE IF NOT EXISTS public.homepage_travel_sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  title_fr TEXT NOT NULL,
  title_ar TEXT NOT NULL,
  subtitle_fr TEXT NOT NULL DEFAULT '',
  subtitle_ar TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  sort_mode TEXT NOT NULL DEFAULT 'manual'
    CHECK (sort_mode IN ('manual', 'newest', 'nearest_departure', 'popular', 'price_asc', 'price_desc')),
  max_visible INT NOT NULL DEFAULT 8 CHECK (max_visible BETWEEN 1 AND 24),
  show_view_all BOOLEAN NOT NULL DEFAULT TRUE,
  view_all_label_fr TEXT NOT NULL DEFAULT 'Voir tous les voyages',
  view_all_label_ar TEXT NOT NULL DEFAULT 'عرض جميع الرحلات',
  view_all_href TEXT NOT NULL DEFAULT '/sejours',
  scroll_direction TEXT NOT NULL DEFAULT 'ltr' CHECK (scroll_direction IN ('ltr', 'rtl')),
  autoplay_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  autoplay_speed INT NOT NULL DEFAULT 4200 CHECK (autoplay_speed BETWEEN 1500 AND 15000),
  card_image_fit TEXT NOT NULL DEFAULT 'auto' CHECK (card_image_fit IN ('auto', 'cover', 'contain')),
  view_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Many-to-many join table between Homepage Sections and Trips
-- Guarantees:
--  * One trip can belong to multiple sections without duplicating trip records
--  * Deleting a section cascades ONLY join rows and NEVER deletes trips
--  * Manual per-section trip ordering is preserved via sort_order
CREATE TABLE IF NOT EXISTS public.homepage_travel_section_trips (
  section_id UUID NOT NULL REFERENCES public.homepage_travel_sections(id) ON DELETE CASCADE,
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (section_id, trip_id)
);

CREATE INDEX IF NOT EXISTS idx_homepage_travel_sections_active_order
  ON public.homepage_travel_sections(is_active, sort_order);

CREATE INDEX IF NOT EXISTS idx_homepage_travel_section_trips_order
  ON public.homepage_travel_section_trips(section_id, sort_order);

-- 4. Editable Bilingual Email Templates (FR & AR)
CREATE TABLE IF NOT EXISTS public.email_templates (
  key TEXT PRIMARY KEY,
  subject_fr TEXT NOT NULL,
  subject_ar TEXT NOT NULL,
  body_fr TEXT NOT NULL,
  body_ar TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Header & Navigation + Image Optimization Settings (stored as singletons)
CREATE TABLE IF NOT EXISTS public.site_cms_modules (
  module_key TEXT PRIMARY KEY,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Privacy-conscious aggregated site analytics (no PII, no cookies/IPs stored)
CREATE TABLE IF NOT EXISTS public.site_analytics_daily (
  metric_date DATE PRIMARY KEY DEFAULT CURRENT_DATE,
  page_visits INT NOT NULL DEFAULT 0,
  trip_views INT NOT NULL DEFAULT 0,
  section_views INT NOT NULL DEFAULT 0,
  booking_submissions INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.popular_search_terms (
  term TEXT PRIMARY KEY,
  search_count INT NOT NULL DEFAULT 1,
  last_searched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- ROW LEVEL SECURITY (RLS) — Additive & Safe
-- =============================================================================
ALTER TABLE public.homepage_travel_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.homepage_travel_section_trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_cms_modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_analytics_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.popular_search_terms ENABLE ROW LEVEL SECURITY;

-- Public read policies (only active sections & public navigation config)
DROP POLICY IF EXISTS "Public read active travel sections" ON public.homepage_travel_sections;
CREATE POLICY "Public read active travel sections"
  ON public.homepage_travel_sections FOR SELECT
  USING (is_active = TRUE OR public.is_admin());

DROP POLICY IF EXISTS "Public read travel section trips" ON public.homepage_travel_section_trips;
CREATE POLICY "Public read travel section trips"
  ON public.homepage_travel_section_trips FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "Public read header nav module" ON public.site_cms_modules;
CREATE POLICY "Public read header nav module"
  ON public.site_cms_modules FOR SELECT
  USING (module_key = 'header_nav' OR public.is_admin());

-- Admin-only full management policies
DROP POLICY IF EXISTS "Admin manage travel sections" ON public.homepage_travel_sections;
CREATE POLICY "Admin manage travel sections"
  ON public.homepage_travel_sections FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin manage travel section trips" ON public.homepage_travel_section_trips;
CREATE POLICY "Admin manage travel section trips"
  ON public.homepage_travel_section_trips FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin manage email templates" ON public.email_templates;
CREATE POLICY "Admin manage email templates"
  ON public.email_templates FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin manage cms modules" ON public.site_cms_modules;
CREATE POLICY "Admin manage cms modules"
  ON public.site_cms_modules FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin read analytics daily" ON public.site_analytics_daily;
CREATE POLICY "Admin read analytics daily"
  ON public.site_analytics_daily FOR SELECT
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admin read search terms" ON public.popular_search_terms;
CREATE POLICY "Admin read search terms"
  ON public.popular_search_terms FOR SELECT
  USING (public.is_admin());
