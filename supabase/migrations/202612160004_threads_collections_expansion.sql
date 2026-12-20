-- =============================================================================
-- THREADS — Additive Schema Expansion for Collections & Silhouettes
-- Safe to run on existing databases: preserves users, settings, and media.
-- =============================================================================

alter table public.collections
  add column if not exists chapter_number integer not null default 0,
  add column if not exists colour_palette text[] not null default '{}';

alter table public.outfits
  add column if not exists silhouette text not null default '';

create index if not exists idx_outfits_silhouette
  on public.outfits (silhouette) where is_published = true;

-- Upgrade default brand strings from OFFSCRIPT to THREADS without overwriting custom URLs
update public.site_settings
set setting_value = '"THREADS"'::jsonb, updated_at = now()
where setting_key in ('brand_name', 'logo_text')
  and setting_value::text ilike '%OFFSCRIPT%';

update public.site_settings
set setting_value = to_jsonb(replace(setting_value #>> '{}', 'OFFSCRIPT', 'THREADS')),
    updated_at = now()
where setting_value::text ilike '%OFFSCRIPT%';

-- Ensure featured homepage collection points to the expanded Outerwear Edit by default if still set to the old default
update public.site_settings
set setting_value = '"the-outerwear-edit"'::jsonb, updated_at = now()
where setting_key = 'featured_collection_slug'
  and setting_value = '"the-everyday-rotation"'::jsonb;
