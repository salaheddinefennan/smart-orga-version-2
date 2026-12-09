-- Smart Orga — Additive Migration 004: Central Departure Cities & Meeting Points Library
-- Safe, idempotent, non-destructive migration (preserves all existing production tables and data).

CREATE TABLE IF NOT EXISTS public.departure_cities (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_ar TEXT DEFAULT '',
  normalized_name TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.departure_meeting_points (
  id TEXT PRIMARY KEY,
  city_id TEXT NOT NULL REFERENCES public.departure_cities(id) ON DELETE RESTRICT,
  city_name TEXT NOT NULL,
  name TEXT NOT NULL,
  name_ar TEXT DEFAULT '',
  default_time TEXT DEFAULT '',
  normalized_key TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_departure_cities_active_order
  ON public.departure_cities(is_active, sort_order);

CREATE INDEX IF NOT EXISTS idx_departure_meeting_points_city_active
  ON public.departure_meeting_points(city_id, is_active);

ALTER TABLE public.trips
  ADD COLUMN IF NOT EXISTS meeting_point_assignments JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.booking_requests
  ADD COLUMN IF NOT EXISTS meeting_point_id TEXT,
  ADD COLUMN IF NOT EXISTS meeting_point_name TEXT;

-- Row Level Security (RLS) matching Smart Orga production policies
ALTER TABLE public.departure_cities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departure_meeting_points ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read active departure cities" ON public.departure_cities;
CREATE POLICY "Public read active departure cities"
  ON public.departure_cities FOR SELECT
  USING (is_active = TRUE OR public.is_admin());

DROP POLICY IF EXISTS "Admin manage departure cities" ON public.departure_cities;
CREATE POLICY "Admin manage departure cities"
  ON public.departure_cities FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Public read active departure meeting points" ON public.departure_meeting_points;
CREATE POLICY "Public read active departure meeting points"
  ON public.departure_meeting_points FOR SELECT
  USING (is_active = TRUE OR public.is_admin());

DROP POLICY IF EXISTS "Admin manage departure meeting points" ON public.departure_meeting_points;
CREATE POLICY "Admin manage departure meeting points"
  ON public.departure_meeting_points FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
