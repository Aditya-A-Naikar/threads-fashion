-- Additive brand correction: update default user-facing brand strings from THREADS to THREADZZ
-- Preserves all custom social URLs, unrelated settings, schema identifiers, and historical records.

update public.site_settings
set setting_value = to_jsonb('THREADZZ'::text),
    updated_at = now()
where setting_key in ('brand_name', 'logo_text')
  and setting_value #>> '{}' = 'THREADS';

update public.site_settings
set setting_value = to_jsonb(replace(setting_value #>> '{}', 'THREADS', 'THREADZZ')),
    updated_at = now()
where setting_key = 'about_intro'
  and setting_value #>> '{}' like '%THREADS%';

update public.outfits
set seo_title = replace(seo_title, '| THREADS', '| THREADZZ'),
    updated_at = now()
where seo_title like '%| THREADS';
