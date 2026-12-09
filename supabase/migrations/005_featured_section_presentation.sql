-- Smart Orga — Additive Migration 005: Featured Section Presentation & Configurable Warm Background
-- Safe, idempotent migration extending public.homepage_travel_sections without duplicating tables or rows.

ALTER TABLE public.homepage_travel_sections
  ADD COLUMN IF NOT EXISTS presentation TEXT NOT NULL DEFAULT 'standard'
    CHECK (presentation IN ('standard', 'featured_highlight')),
  ADD COLUMN IF NOT EXISTS background_color TEXT NOT NULL DEFAULT '';
