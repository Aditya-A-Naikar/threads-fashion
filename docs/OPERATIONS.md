# THREADZZ — Operations, Security & Incident Runbook

Live URL: `https://threads.aditya-naikar5002.workers.dev`  
Repository: `https://github.com/Aditya-A-Naikar/threads-fashion` (`main` auto-deploys via Cloudflare Workers Builds)  
Supabase Project: `threads-prod` (ref `marmrfjvqsuomdvkbhfw`, region `ap-south-1`, Free tier)

> Never commit `.env` files, service-role keys, database passwords, or Cloudflare tokens to this repository.

## 1. Architecture & Data-Flow Map

```mermaid
flowchart LR
  Visitor["Browser (Public / Admin)"]
  CF["Cloudflare Worker (Static SPA + _headers)"]
  SBAuth["Supabase Auth"]
  SBDB["Supabase PostgreSQL + RLS"]
  SBStore["Supabase Storage (5 Public Buckets)"]
  LocalAPI["Local Parity API (server/index.mjs + SQLite)"]

  Visitor -->|"HTTPS"| CF
  CF -->|"React SPA bundle (dist/)"| Visitor
  Visitor -->|"VITE_SUPABASE_URL + ANON_KEY (prod)"| SBDB
  Visitor -->|"Email/Password sign-in"| SBAuth
  Visitor -->|"Admin image upload / Public read"| SBStore
  Visitor -.->|"Dev fallback when Supabase env unset"| LocalAPI
```

- **Production path:** Vite builds `dist/` using `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_SITE_URL` from Cloudflare Workers Build Variables. No Node server or service-role key runs in the browser.
- **Public write path:** Newsletter (`subscribe_newsletter`), contact messages (`submit_contact_message`), and engagement events (`record_content_event`) execute via `SECURITY DEFINER` PostgreSQL RPCs — anonymous callers never hold direct `INSERT`/`SELECT` access on private tables.
- **Optional Edge Functions:** `supabase/functions/{newsletter-subscribe,contact-submit,track-event}/index.ts` exist for edge-mediated deployments and enforce `ALLOWED_ORIGIN` CORS, a 16 KB body cap, and sanitized `500` responses.
- **Local parity mode:** When `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are omitted locally, `src/services/api.ts` falls back to `server/index.mjs` backed by `node:sqlite` (`./data/threads.sqlite`), enforcing matching auth, `Origin` CSRF checks, `Cache-Control: no-store`, rate limiting, and image signature checks.

## 2. Row Level Security & Privilege Matrix

Source of truth: [`202612160002_rls_and_storage.sql`](../supabase/migrations/202612160002_rls_and_storage.sql) plus review-ready hardening migration [`202612210001_grant_hardening_and_event_dedupe.sql`](../supabase/migrations/202612210001_grant_hardening_and_event_dedupe.sql).

| TABLE | ANON | READER | ADMIN | SERVICE ROLE | INTENDED ACCESS |
| --- | --- | --- | --- | --- | --- |
| `profiles` | None (RLS) | SELECT own, UPDATE own `display_name` (role immutable via trigger) | Full | Full | Own profile only; role promotion only via DB/service role |
| `aesthetics` | SELECT published | SELECT published | Full | Full | Public directory; admin-managed |
| `outfits` | SELECT published | SELECT published | Full | Full | Public archive; drafts admin-only |
| `outfit_media` | SELECT for published outfits | SELECT for published outfits | Full | Full | Inherits parent outfit visibility |
| `outfit_items` | SELECT for published outfits | SELECT for published outfits | Full | Full | Inherits parent outfit visibility |
| `collections` | SELECT published | SELECT published | Full | Full | Public chapters; drafts admin-only |
| `collection_outfits` | SELECT where both published | SELECT where both published | Full | Full | Public join only when both entities published |
| `saved_outfits` | None (RLS) | SELECT/INSERT(published)/DELETE own | SELECT/INSERT(published)/DELETE own | Full | Authenticated personal saved list |
| `newsletter_subscribers` | RPC `subscribe_newsletter` only | RPC only | SELECT/UPDATE/DELETE | Full | Write-only for public; PII admin-only |
| `contact_messages` | RPC `submit_contact_message` only | RPC only | SELECT/UPDATE/DELETE | Full | Write-only for public; inbox admin-only |
| `site_settings` | SELECT allowlisted keys | SELECT allowlisted keys | Full | Full | Storefront branding & social settings |
| `content_events` | RPC `record_content_event` only | RPC only | SELECT/DELETE | Full | Telemetry write-only for public; admin read |
| `media_assets` | SELECT `is_public = true` | SELECT `is_public = true` | Full | Full | Uploaded media metadata |

> **Table-level grant & advisor note:** Live `information_schema.role_table_grants` showed default PostgreSQL `TRUNCATE`, `TRIGGER`, and `REFERENCES` grants on `anon` and `authenticated`. Apply `202612210001_grant_hardening_and_event_dedupe.sql` in the Supabase SQL Editor after review to enforce strict least privilege, `ALTER DEFAULT PRIVILEGES`, race-safe `pg_advisory_xact_lock`, and 60-second `save_action` deduplication/bloat protection (verified in PGlite real PostgreSQL WASM). Supabase Security Advisor lints `0028`/`0029` flag `public.is_admin()` and the 3 public RPCs because they are `SECURITY DEFINER`: `is_admin()` intentionally stays callable by `anon`/`authenticated` because RLS policies execute as the querying role and it returns only a boolean for the caller's own `auth.uid()`. Sequential session-ID rotation still requires edge/IP rate limiting (Cloudflare Rate Limiting or Edge Function).

## 3. First Admin Bootstrap & Safe Verification Plan (Production)

1. Open **Supabase Dashboard → Authentication → Users → Add user**.
2. Create your admin account with a strong unique password and confirm email.
3. Open **Supabase Dashboard → SQL Editor** and run (replacing the email):
   ```sql
   update public.profiles
   set role = 'admin', display_name = 'Editorial Director'
   where id = (select id from auth.users where email = 'you@example.com');
   ```
4. Open **Supabase Dashboard → Authentication → URL Configuration**:
   - **Site URL:** `https://threads.aditya-naikar5002.workers.dev`
   - **Redirect URLs:** `https://threads.aditya-naikar5002.workers.dev/**`
5. Sign in at `https://threads.aditya-naikar5002.workers.dev/studio/login`.

### Safe First-Admin Verification Checklist (no real data deleted)
- [ ] **Session persistence:** Refresh `/studio` and confirm you stay signed in (`persistSession: true`, `autoRefreshToken: true`).
- [ ] **Role enforcement (optional reader check):** Confirm a non-admin account sees `"This account does not hold administrator privileges."` and is redirected back to `/studio/login` when visiting `/studio`.
- [ ] **Draft isolation:** Create a draft outfit (`slug: admin-smoke-test-draft`, `is_published: false`). Confirm `/outfit/admin-smoke-test-draft` returns 404/not-found in an incognito window.
- [ ] **Storage upload & delete:** Upload a small PNG in `/studio/media`, verify it renders publicly, then delete the test image and confirm it disappears from Storage and `media_assets`.
- [ ] **Draft cleanup:** Delete `admin-smoke-test-draft` from `/studio/outfits`.
- [ ] **Password reset redirect:** Trigger Reset Password on `/studio/login` and verify the email link resolves to `https://threads.aditya-naikar5002.workers.dev/studio/login`.
- [ ] **Sign out & expiry:** Click **Sign Out**, then press browser Back / navigate to `/studio` and confirm redirect to `/studio/login`.
- [ ] **Test-subscriber cleanup:** Delete `deploy-verify-check@example.invalid` (`id: 96c51ddb-ad06-4f83-a6ee-20031aaab6ac`) from **Table Editor → `newsletter_subscribers`**.
- [ ] **Public links:** Configure your real `pinterest_url` (and optional `instagram_url`) in `/studio/settings`.

## 4. Incident Triage & Monitoring

- **Site blank / HTML returned for API calls:** Verify Cloudflare Workers Build Variables contain `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_SITE_URL`, then trigger a rebuild.
- **Database connectivity or RLS failures:** Check **Supabase Dashboard → Logs** (API Gateway, Postgres, Auth) and verify project is not paused (Free tier pauses after 7 days of inactivity).
- **Cloudflare edge logs:** Inspect **Cloudflare Dashboard → Workers & Pages → threads → Observability / Logs**.
- **Verify SEO & headers after any deploy:**
  - `curl -I https://threads.aditya-naikar5002.workers.dev` (check `Strict-Transport-Security`, `Content-Security-Policy`, `X-Frame-Options: DENY`).
  - `curl -s https://threads.aditya-naikar5002.workers.dev/robots.txt` (verify `Disallow: /studio` and `Sitemap:` matches production origin).

## 5. Rollback & Recovery Procedures

### Frontend rollback (Cloudflare Worker)
1. **Fastest:** Cloudflare Dashboard → Workers & Pages → `threads` → **Deployments** → roll back to the previous healthy version.
2. **Git rollback:** `git revert <bad-commit> && git push origin main` (never force-push `main`).

### Image optimization rollback (WebP siblings)
- All 53 original `.jpg` files under `public/images/` are preserved untouched for Pinterest rich-pin compatibility and instant rollback.
- Sibling `.webp` assets (`q=82`, exact same dimensions, `73.0%` smaller: `22.13 MB → 5.98 MB`) are served via `<picture>` inside `src/components/ui/EditorialImage.tsx`, with automatic fallback to `.jpg` if a `.webp` sibling fails to load.
- To roll back WebP delivery: revert `src/components/ui/EditorialImage.tsx` and delete `public/images/**/*.webp`.

### Database migration safety
- All migrations in `supabase/migrations/` are additive. Never rewrite historical migrations already applied in production.
- Before applying a new migration to `threads-prod`, export a manual backup or verify schema state via `supabase db dump` / Dashboard backups (note: Free tier does not include automated Point-in-Time Recovery).
- If an RPC update misbehaves, reapply the previous function definition in a new forward migration file rather than dropping tables.

### Credential rotation
- **Supabase `anon` key compromised / rotated:** Update `VITE_SUPABASE_ANON_KEY` in Cloudflare Workers Build Variables and local `.env`, then redeploy (Vite inlines `VITE_*` at build time).
- **Supabase `service_role` key compromised:** Immediately rotate in **Supabase Dashboard → Project Settings → API**, update any deployed Edge Function secrets, and inspect Supabase Auth/API logs for unauthorized writes.
- **Local SQLite session secret:** Delete `./data/.session-secret` to invalidate all active local parity sessions (production uses Supabase Auth JWTs).
