-- Smart Orga — Additive Migration 003: Flexible Trip Program, Dynamic Accommodation & Transport
-- Safe, idempotent, non-destructive migration (preserves all existing production tables and data).

ALTER TABLE public.trips
  ADD COLUMN IF NOT EXISTS program_fr TEXT,
  ADD COLUMN IF NOT EXISTS program_ar TEXT,
  ADD COLUMN IF NOT EXISTS accommodation_details JSONB,
  ADD COLUMN IF NOT EXISTS transport_details JSONB,
  ADD COLUMN IF NOT EXISTS use_default_cancellation_policy BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE public.trip_pricing_options
  ADD COLUMN IF NOT EXISTS benefits_fr JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS benefits_ar JSONB NOT NULL DEFAULT '[]'::jsonb;
