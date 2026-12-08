-- ============================================================================
-- SMART ORGA — Production PostgreSQL Schema & Row Level Security (Supabase)
-- Migration: 001_initial_schema.sql
-- Safe, non-destructive idempotent creation (CREATE TABLE IF NOT EXISTS)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. PROFILES & ADMIN ROLES (RBAC)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.admin_roles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('super_admin', 'admin', 'editor')),
  granted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Security definer helper to prevent recursive RLS lookups
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_roles
    WHERE user_id = auth.uid()
      AND role IN ('super_admin', 'admin', 'editor')
  );
$$;

-- ----------------------------------------------------------------------------
-- 2. SITE SETTINGS & HOMEPAGE SECTIONS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.site_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  company_name TEXT NOT NULL DEFAULT 'Smart Orga',
  logo_url TEXT,
  favicon_url TEXT,
  default_language TEXT NOT NULL DEFAULT 'fr' CHECK (default_language IN ('fr', 'ar')),
  currency TEXT NOT NULL DEFAULT 'MAD',
  primary_whatsapp TEXT NOT NULL DEFAULT '+212663400968',
  secondary_whatsapp TEXT DEFAULT '+212690060366',
  default_whatsapp_message_fr TEXT NOT NULL DEFAULT 'Bonjour Smart Orga, je souhaite avoir plus d''informations sur vos séjours.',
  default_whatsapp_message_ar TEXT NOT NULL DEFAULT 'السلام عليكم سمارت أورغا، أرغب في معرفة المزيد من المعلومات حول رحلاتكم.',
  contact_email TEXT NOT NULL DEFAULT 'contact@smartorga.ma',
  notification_email TEXT NOT NULL DEFAULT 'contact@smartorga.ma',
  send_customer_confirmation BOOLEAN NOT NULL DEFAULT TRUE,
  instagram_url TEXT DEFAULT 'https://www.instagram.com/smart_orga/',
  facebook_url TEXT DEFAULT '',
  tiktok_url TEXT DEFAULT '',
  address_fr TEXT DEFAULT 'Casablanca & Rabat, Maroc',
  address_ar TEXT DEFAULT 'الدار البيضاء والرباط، المغرب',
  top_bar_departure_fr TEXT NOT NULL DEFAULT 'Départs Garantis de Casablanca & Rabat',
  top_bar_departure_ar TEXT NOT NULL DEFAULT 'انطلاقات مضمونة من الدار البيضاء والرباط',
  top_bar_destinations_fr TEXT NOT NULL DEFAULT 'Maroc : Désert, Plages, Montagnes & Cités Impériales',
  top_bar_destinations_ar TEXT NOT NULL DEFAULT 'المغرب: الصحراء، الشواطئ، الجبال والمدن العتيقة',
  seo_title_fr TEXT NOT NULL DEFAULT 'Smart Orga — Voyages Organisés au Maroc & Séjours Sur-Mesure',
  seo_title_ar TEXT NOT NULL DEFAULT 'سمارت أورغا — رحلات منظمة في المغرب وأسفار حسب الطلب',
  seo_description_fr TEXT NOT NULL DEFAULT 'Découvrez des voyages organisés en groupe à travers le Maroc au départ de Casablanca et Rabat.',
  seo_description_ar TEXT NOT NULL DEFAULT 'اكتشفوا رحلات جماعية منظمة عبر المغرب انطلاقا من الدار البيضاء والرباط.',
  seo_og_image TEXT,
  footer_description_fr TEXT,
  footer_description_ar TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.homepage_sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_key TEXT NOT NULL UNIQUE,
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  content_fr JSONB NOT NULL DEFAULT '{}'::jsonb,
  content_ar JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 3. CATEGORIES & DESTINATIONS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.trip_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name_fr TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'compass',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.destinations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  region_key TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  description_fr TEXT,
  description_ar TEXT,
  cover_image_url TEXT,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 4. TRIPS & NORMALIZED RELATIONS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.trips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  category_id UUID REFERENCES public.trip_categories(id) ON DELETE SET NULL,
  destination_id UUID REFERENCES public.destinations(id) ON DELETE SET NULL,
  region_key TEXT NOT NULL DEFAULT 'atlas',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_popular BOOLEAN NOT NULL DEFAULT FALSE,
  title_fr TEXT NOT NULL,
  title_ar TEXT NOT NULL,
  location_label_fr TEXT NOT NULL,
  location_label_ar TEXT NOT NULL,
  short_description_fr TEXT NOT NULL,
  short_description_ar TEXT NOT NULL,
  full_description_fr TEXT NOT NULL,
  full_description_ar TEXT NOT NULL,
  duration_fr TEXT NOT NULL,
  duration_ar TEXT NOT NULL,
  departure_frequency_fr TEXT NOT NULL,
  departure_frequency_ar TEXT NOT NULL,
  departure_cities JSONB NOT NULL DEFAULT '["Casablanca","Rabat"]'::jsonb,
  meeting_points_fr TEXT,
  meeting_points_ar TEXT,
  group_size_label_fr TEXT NOT NULL DEFAULT '1 à 45 personnes',
  group_size_label_ar TEXT NOT NULL DEFAULT 'من 1 إلى 45 شخصاً',
  max_capacity INTEGER NOT NULL DEFAULT 45 CHECK (max_capacity > 0),
  starting_price INTEGER NOT NULL CHECK (starting_price >= 0),
  previous_price INTEGER CHECK (previous_price IS NULL OR previous_price >= 0),
  currency TEXT NOT NULL DEFAULT 'MAD',
  highlights_fr JSONB NOT NULL DEFAULT '[]'::jsonb,
  highlights_ar JSONB NOT NULL DEFAULT '[]'::jsonb,
  accommodation_fr TEXT,
  accommodation_ar TEXT,
  transport_fr TEXT,
  transport_ar TEXT,
  cancellation_policy_fr TEXT,
  cancellation_policy_ar TEXT,
  important_info_fr TEXT,
  important_info_ar TEXT,
  special_offer_fr TEXT,
  special_offer_ar TEXT,
  cover_image_url TEXT NOT NULL,
  thumbnail_url TEXT,
  whatsapp_number_slot TEXT NOT NULL DEFAULT 'primary' CHECK (whatsapp_number_slot IN ('primary', 'secondary')),
  seo_title_fr TEXT,
  seo_title_ar TEXT,
  seo_description_fr TEXT,
  seo_description_ar TEXT,
  view_count INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trips_status_sort ON public.trips(status, sort_order);
CREATE INDEX IF NOT EXISTS idx_trips_slug ON public.trips(slug);
CREATE INDEX IF NOT EXISTS idx_trips_region ON public.trips(region_key);
CREATE INDEX IF NOT EXISTS idx_trips_category ON public.trips(category_id);

CREATE TABLE IF NOT EXISTS public.trip_pricing_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  label_fr TEXT NOT NULL,
  label_ar TEXT NOT NULL,
  description_fr TEXT,
  description_ar TEXT,
  price INTEGER NOT NULL CHECK (price >= 0),
  previous_price INTEGER,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.trip_itinerary_days (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  day_number INTEGER NOT NULL CHECK (day_number > 0),
  title_fr TEXT NOT NULL,
  title_ar TEXT NOT NULL,
  description_fr TEXT NOT NULL,
  description_ar TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.trip_inclusions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  text_fr TEXT NOT NULL,
  text_ar TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.trip_exclusions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  text_fr TEXT NOT NULL,
  text_ar TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.trip_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  thumbnail_url TEXT,
  alt_fr TEXT,
  alt_ar TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);

-- ----------------------------------------------------------------------------
-- 5. BOOKING & PRIVATE TRIP REQUESTS (Private — Admin Only Read)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.booking_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_reference TEXT NOT NULL UNIQUE,
  idempotency_key TEXT UNIQUE,
  trip_id UUID REFERENCES public.trips(id) ON DELETE SET NULL,
  trip_slug TEXT NOT NULL,
  trip_title TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  preferred_departure TEXT NOT NULL,
  departure_city TEXT NOT NULL,
  travelers_count INTEGER NOT NULL CHECK (travelers_count BETWEEN 1 AND 100),
  pricing_option_label TEXT,
  pricing_option_price INTEGER,
  notes TEXT,
  language TEXT NOT NULL DEFAULT 'fr' CHECK (language IN ('fr', 'ar')),
  privacy_accepted BOOLEAN NOT NULL DEFAULT TRUE CHECK (privacy_accepted = TRUE),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'pending_confirmation', 'confirmed', 'cancelled', 'completed')),
  internal_notes TEXT DEFAULT '',
  email_status TEXT NOT NULL DEFAULT 'pending' CHECK (email_status IN ('pending', 'sent', 'failed', 'not_configured')),
  email_error TEXT,
  resend_message_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bookings_status_created ON public.booking_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_trip_id ON public.booking_requests(trip_id);

CREATE TABLE IF NOT EXISTS public.private_trip_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_reference TEXT NOT NULL UNIQUE,
  idempotency_key TEXT UNIQUE,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  group_size INTEGER NOT NULL CHECK (group_size BETWEEN 1 AND 500),
  desired_destination TEXT NOT NULL,
  preferred_dates TEXT NOT NULL,
  budget TEXT,
  trip_type TEXT NOT NULL,
  requirements TEXT,
  language TEXT NOT NULL DEFAULT 'fr' CHECK (language IN ('fr', 'ar')),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'pending_confirmation', 'confirmed', 'cancelled', 'completed')),
  internal_notes TEXT DEFAULT '',
  email_status TEXT NOT NULL DEFAULT 'pending' CHECK (email_status IN ('pending', 'sent', 'failed', 'not_configured')),
  email_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 6. TEAM, TESTIMONIALS, FAQ, GALLERY, MEDIA LIBRARY, LEGAL PAGES, AUDIT LOGS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.team_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  role_fr TEXT NOT NULL,
  role_ar TEXT NOT NULL,
  bio_fr TEXT NOT NULL,
  bio_ar TEXT NOT NULL,
  photo_url TEXT,
  instagram_url TEXT,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.testimonials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_name TEXT NOT NULL,
  city TEXT,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review_text TEXT NOT NULL,
  trip_slug TEXT,
  trip_reference TEXT NOT NULL,
  review_date TEXT NOT NULL,
  avatar_url TEXT,
  is_verified BOOLEAN NOT NULL DEFAULT TRUE,
  is_approved BOOLEAN NOT NULL DEFAULT FALSE,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.faq_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_fr TEXT NOT NULL,
  question_ar TEXT NOT NULL,
  answer_fr TEXT NOT NULL,
  answer_ar TEXT NOT NULL,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.gallery_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  image_url TEXT NOT NULL,
  thumbnail_url TEXT,
  caption_fr TEXT,
  caption_ar TEXT,
  instagram_link TEXT,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.media_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  file_name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  public_url TEXT NOT NULL,
  thumbnail_url TEXT,
  folder TEXT NOT NULL DEFAULT 'trips' CHECK (folder IN ('trips', 'destinations', 'team', 'testimonials', 'homepage', 'gallery', 'branding')),
  alt_fr TEXT DEFAULT '',
  alt_ar TEXT DEFAULT '',
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  width INTEGER,
  height INTEGER,
  sha256_hash TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.legal_pages (
  slug TEXT PRIMARY KEY,
  title_fr TEXT NOT NULL,
  title_ar TEXT NOT NULL,
  content_fr TEXT NOT NULL,
  content_ar TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_email TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON public.activity_logs(created_at DESC);

-- ----------------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.homepage_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.destinations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_pricing_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_itinerary_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_inclusions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_exclusions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.private_trip_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.testimonials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faq_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gallery_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- Public read access ONLY for published/visible public content
CREATE POLICY "Public read site_settings" ON public.site_settings FOR SELECT USING (TRUE);
CREATE POLICY "Public read visible homepage_sections" ON public.homepage_sections FOR SELECT USING (is_visible = TRUE OR public.is_admin());
CREATE POLICY "Public read visible categories" ON public.trip_categories FOR SELECT USING (is_visible = TRUE OR public.is_admin());
CREATE POLICY "Public read published destinations" ON public.destinations FOR SELECT USING (is_published = TRUE OR public.is_admin());
CREATE POLICY "Public read published trips" ON public.trips FOR SELECT USING (status = 'published' OR public.is_admin());
CREATE POLICY "Public read published trip pricing" ON public.trip_pricing_options FOR SELECT USING (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_id AND (t.status = 'published' OR public.is_admin())));
CREATE POLICY "Public read published trip itinerary" ON public.trip_itinerary_days FOR SELECT USING (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_id AND (t.status = 'published' OR public.is_admin())));
CREATE POLICY "Public read published trip inclusions" ON public.trip_inclusions FOR SELECT USING (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_id AND (t.status = 'published' OR public.is_admin())));
CREATE POLICY "Public read published trip exclusions" ON public.trip_exclusions FOR SELECT USING (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_id AND (t.status = 'published' OR public.is_admin())));
CREATE POLICY "Public read published trip images" ON public.trip_images FOR SELECT USING (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_id AND (t.status = 'published' OR public.is_admin())));
CREATE POLICY "Public read published team" ON public.team_members FOR SELECT USING (is_published = TRUE OR public.is_admin());
CREATE POLICY "Public read approved testimonials" ON public.testimonials FOR SELECT USING ((is_approved = TRUE AND is_published = TRUE) OR public.is_admin());
CREATE POLICY "Public read published faq" ON public.faq_items FOR SELECT USING (is_published = TRUE OR public.is_admin());
CREATE POLICY "Public read published gallery" ON public.gallery_items FOR SELECT USING (is_published = TRUE OR public.is_admin());
CREATE POLICY "Public read legal_pages" ON public.legal_pages FOR SELECT USING (TRUE);

-- Public INSERT only for unauthenticated booking/quote/review submissions (no SELECT!)
CREATE POLICY "Public create booking request" ON public.booking_requests FOR INSERT WITH CHECK (privacy_accepted = TRUE);
CREATE POLICY "Public create private quote" ON public.private_trip_requests FOR INSERT WITH CHECK (TRUE);
CREATE POLICY "Public submit unapproved testimonial" ON public.testimonials FOR INSERT WITH CHECK (is_approved = FALSE AND is_published = FALSE);

-- Admin-only full access for private records and CMS mutations
CREATE POLICY "Admin manage site_settings" ON public.site_settings FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin manage homepage_sections" ON public.homepage_sections FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin manage categories" ON public.trip_categories FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin manage destinations" ON public.destinations FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin manage trips" ON public.trips FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin manage pricing" ON public.trip_pricing_options FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin manage itinerary" ON public.trip_itinerary_days FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin manage inclusions" ON public.trip_inclusions FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin manage exclusions" ON public.trip_exclusions FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin manage trip_images" ON public.trip_images FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin read/manage bookings" ON public.booking_requests FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin read/manage private quotes" ON public.private_trip_requests FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin manage team" ON public.team_members FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin manage testimonials" ON public.testimonials FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin manage faq" ON public.faq_items FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin manage gallery" ON public.gallery_items FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin manage media" ON public.media_assets FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin manage legal_pages" ON public.legal_pages FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin read/insert activity_logs" ON public.activity_logs FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Users view own profile" ON public.profiles FOR SELECT USING (auth.uid() = id OR public.is_admin());
CREATE POLICY "Admin view roles" ON public.admin_roles FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
