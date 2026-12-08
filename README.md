# Smart Orga — Bilingual Travel Platform & Administrative Dashboard

Complete production-ready web platform and administrative CMS for **Smart Orga** (`smartorga.ma`), a Moroccan travel agency specializing in organized group trips, private circuits, and custom travel experiences.

## Architecture Overview

- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS v4 + React Router + Lucide Icons
- **Bilingual & RTL**: Full French (`fr`, LTR default) and Arabic (`ar`, genuine RTL layout & Cairo typography)
- **Backend API**: Express (`server.ts`) with Zod validation, sliding-window rate limiting, honeypot spam defense, and duplicate-submission protection (`idempotencyKey`)
- **Database, Auth & Storage**: Supabase PostgreSQL + Supabase Auth + Supabase Storage + Row Level Security (RLS) (`supabase/migrations/001_initial_schema.sql`)
- **Transactional Emails**: Resend (`server/emailService.ts`) with bilingual FR/AR HTML templates and retryable delivery status tracking
- **PWA**: `vite-plugin-pwa` with Web App Manifest, 192/512/maskable/Apple icons, safe Workbox caching (excluding `/api/*` and `/admin`), offline fallback (`/offline.html`), and in-app install prompt
- **SEO**: Dynamic `<title>`, `<meta description>`, OpenGraph, canonical URLs, JSON-LD (`TravelAgency` + `TouristTrip` + `BreadcrumbList`), `robots.txt`, and dynamic `/sitemap.xml`

---

## Quick Start (Local Development)

```bash
npm install
cp .env.example .env
npm run dev
```

The application starts on `http://localhost:3000`.

---

## Environment Variables

Configure all private secrets in `.env` (local) or Vercel Project Settings -> Environment Variables (never commit `.env`):

| Variable | Scope | Purpose |
|---|---|---|
| `APP_URL` | Server | Public domain (e.g., `https://www.smartorga.ma`) used in email links & sitemap |
| `VITE_SUPABASE_URL` | Client | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Client | Supabase public anon key (safe with RLS) |
| `SUPABASE_URL` | Server | Supabase project URL for privileged server operations |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | Supabase service role key (never expose to browser) |
| `SUPABASE_STORAGE_BUCKET` | Server | Storage bucket name (default: `smartorga-media`) |
| `RESEND_API_KEY` | Server only | Resend API key for transactional booking notifications |
| `RESEND_FROM_EMAIL` | Server | Verified sender address (e.g., `Smart Orga <reservations@smartorga.ma>`) |
| `AGENCY_NOTIFICATION_EMAIL` | Server | Fallback agency recipient email |
| `ADMIN_PASSCODE` | Server only | Optional preview fallback passcode when Supabase Auth is not yet configured |

---

## Supabase Setup & Migrations

1. Create a new project on [Supabase](https://supabase.com).
2. Open the **SQL Editor** and execute `supabase/migrations/001_initial_schema.sql` (idempotent; will not drop existing tables).
3. Create a public Storage bucket named `smartorga-media` with policies restricting uploads/deletes to authenticated admins (`public.is_admin()`).
4. Create your first admin account in **Supabase Authentication > Users**, then grant admin access in SQL:
   ```sql
   INSERT INTO public.admin_roles (user_id, role)
   VALUES ('YOUR-USER-UUID-HERE', 'super_admin');
   ```
5. Add `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY` to your environment variables.

> **Preview Mode Note**: When Supabase environment variables are not configured yet, the platform runs a local server-side store so every public and `/admin` workflow can be tested immediately. Visit `/admin` to complete the one-time administrator setup, and inspect the integration status panel in the dashboard to confirm when Supabase and Resend credentials are connected.

---

## Resend Email Setup

1. Create an account on [Resend](https://resend.com) and verify your domain (`smartorga.ma`).
2. Generate an API key and set `RESEND_API_KEY` and `RESEND_FROM_EMAIL`.
3. Configure the agency recipient email and optional customer confirmation toggle directly inside `/admin` > **Paramètres**.
4. If an email ever fails after a booking is stored, the booking is safely preserved in the database and can be retried from `/admin` > **Réservations**.

---

## GitHub & Vercel Deployment

1. Push the repository to GitHub (`.gitignore` excludes `.env`, `.data/`, and `dist/`).
2. Import the repository in [Vercel](https://vercel.com).
3. Add all environment variables from `.env.example` in Vercel Project Settings.
4. Build command: `npm run build` | Output directory: `dist`.
5. Configure your custom domain `www.smartorga.ma` and set `APP_URL=https://www.smartorga.ma`.
