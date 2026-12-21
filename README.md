# THREADZZ — Gen Z Fashion Editorial & Outfit Discovery Platform

THREADZZ is an independent digital Gen Z fashion publication, outfit archive, and Pinterest-oriented discovery platform.

## Architecture Overview

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query.
- **Database & Auth (Production):** Supabase PostgreSQL (`supabase/migrations/`), Row Level Security (RLS), Supabase Auth, Supabase Storage buckets, and Deno Edge Functions (`supabase/functions/`).
- **Local Parity Backend (Immediate Full-Stack Mode):** When `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are not set in `.env`, the frontend talks to `server/index.mjs`, a Node.js + SQLite (`node:sqlite`, `./data/threads.sqlite`) backend enforcing equivalent role checks, HTTP-only signed session cookies, rate limiting, and image file-signature upload validation.

## Quick Start (Local Parity Mode)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Bootstrap your first administrator account (never hardcoded; supply your chosen email and password):
   ```bash
   npm run bootstrap-admin -- --email you@example.com --password "YourStrongPassword123!"
   ```
3. Start both the local API server (`:8787`) and Vite web server (`:5173`):
   ```bash
   npm run dev
   ```
4. Sign in at `http://localhost:5173/studio/login` to manage outfits, aesthetics, all eleven editorial collections (including chapter ordering and palettes), media library assets, inbox messages, and your Pinterest profile URL.

## Production Supabase Setup

1. Create a new Supabase project and copy `.env.example` to `.env`:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_SITE_URL` (your production origin for canonical URLs & Pinterest pins)
2. Apply the SQL migrations in order via the Supabase SQL Editor or Supabase CLI:
   - `supabase/migrations/202612160001_initial_schema.sql`
   - `supabase/migrations/202612160002_rls_and_storage.sql`
   - `supabase/migrations/202612160003_rpc_functions.sql`
   - `supabase/migrations/202612160004_threads_collections_expansion.sql`
   - `supabase/migrations/202612200001_security_and_fk_indexes.sql`
   - `supabase/migrations/202612200002_threadzz_rebrand.sql`
   - `supabase/migrations/202612210001_grant_hardening_and_event_dedupe.sql` *(review-ready least-privilege grant hardening + 60s `save_action` dedupe)*
3. Load initial editorial seed entries:
   - `supabase/seed.sql`
4. Create your first administrator safely:
   - Create a user in **Supabase Dashboard → Authentication → Users**.
   - Run the following SQL in the **Supabase SQL Editor** (replacing with your user's email):
     ```sql
     update public.profiles
     set role = 'admin', display_name = 'Editorial Director'
     where id = (select id from auth.users where email = 'you@example.com');
     ```
5. Optionally deploy the Edge Functions in `supabase/functions/` (`newsletter-subscribe`, `contact-submit`, `track-event`).
6. Open `/studio/settings` after logging in to configure your real Pinterest profile URL, Instagram URL, brand identity, and hero copy.

## Operations & Security Runbook

See [`docs/OPERATIONS.md`](./docs/OPERATIONS.md) for the complete architecture data-flow diagram, Row Level Security matrix, Auth URL configuration, incident triage, credential rotation, and rollback procedures.

## Verification Commands

- Type check: `npm run typecheck`
- Lint: `npm run lint`
- API & unit tests: `npm test`
- Production build: `npm run build`
- Verify generated SEO artifacts: `npm run verify:seo`
- Regenerate `sitemap.xml` & `robots.txt`: `npm run generate:seo`
- CI quality gates: `.github/workflows/ci.yml`
