-- =============================================================================
-- OFFSCRIPT — Row Level Security Policies & Storage Configuration
-- =============================================================================

-- Enable RLS on every table
alter table public.profiles enable row level security;
alter table public.aesthetics enable row level security;
alter table public.outfits enable row level security;
alter table public.outfit_media enable row level security;
alter table public.outfit_items enable row level security;
alter table public.collections enable row level security;
alter table public.collection_outfits enable row level security;
alter table public.saved_outfits enable row level security;
alter table public.newsletter_subscribers enable row level security;
alter table public.contact_messages enable row level security;
alter table public.site_settings enable row level security;
alter table public.content_events enable row level security;
alter table public.media_assets enable row level security;

-- -----------------------------------------------------------------------------
-- 1. profiles
-- -----------------------------------------------------------------------------
create policy "Users can view own profile or admins view all"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin());

create policy "Users can update own display name without escalating role"
  on public.profiles for update
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and role = (select p.role from public.profiles p where p.id = auth.uid())
  );

create policy "Admins can manage profiles"
  on public.profiles for all
  using (public.is_admin())
  with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- 2. aesthetics
-- -----------------------------------------------------------------------------
create policy "Public can read published aesthetics"
  on public.aesthetics for select
  using (is_published = true or public.is_admin());

create policy "Admins can insert aesthetics"
  on public.aesthetics for insert
  with check (public.is_admin());

create policy "Admins can update aesthetics"
  on public.aesthetics for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "Admins can delete aesthetics"
  on public.aesthetics for delete
  using (public.is_admin());

-- -----------------------------------------------------------------------------
-- 3. outfits
-- -----------------------------------------------------------------------------
create policy "Public can read published outfits"
  on public.outfits for select
  using (is_published = true or public.is_admin());

create policy "Admins can insert outfits"
  on public.outfits for insert
  with check (public.is_admin());

create policy "Admins can update outfits"
  on public.outfits for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "Admins can delete outfits"
  on public.outfits for delete
  using (public.is_admin());

-- -----------------------------------------------------------------------------
-- 4. outfit_media
-- -----------------------------------------------------------------------------
create policy "Public can read media of published outfits"
  on public.outfit_media for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.outfits o
      where o.id = outfit_media.outfit_id and o.is_published = true
    )
  );

create policy "Admins can insert outfit media"
  on public.outfit_media for insert
  with check (public.is_admin());

create policy "Admins can update outfit media"
  on public.outfit_media for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "Admins can delete outfit media"
  on public.outfit_media for delete
  using (public.is_admin());

-- -----------------------------------------------------------------------------
-- 5. outfit_items
-- -----------------------------------------------------------------------------
create policy "Public can read items of published outfits"
  on public.outfit_items for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.outfits o
      where o.id = outfit_items.outfit_id and o.is_published = true
    )
  );

create policy "Admins can insert outfit items"
  on public.outfit_items for insert
  with check (public.is_admin());

create policy "Admins can update outfit items"
  on public.outfit_items for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "Admins can delete outfit items"
  on public.outfit_items for delete
  using (public.is_admin());

-- -----------------------------------------------------------------------------
-- 6. collections
-- -----------------------------------------------------------------------------
create policy "Public can read published collections"
  on public.collections for select
  using (is_published = true or public.is_admin());

create policy "Admins can insert collections"
  on public.collections for insert
  with check (public.is_admin());

create policy "Admins can update collections"
  on public.collections for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "Admins can delete collections"
  on public.collections for delete
  using (public.is_admin());

-- -----------------------------------------------------------------------------
-- 7. collection_outfits
-- -----------------------------------------------------------------------------
create policy "Public can read collection links for published collections and outfits"
  on public.collection_outfits for select
  using (
    public.is_admin()
    or (
      exists (
        select 1 from public.collections c
        where c.id = collection_outfits.collection_id and c.is_published = true
      )
      and exists (
        select 1 from public.outfits o
        where o.id = collection_outfits.outfit_id and o.is_published = true
      )
    )
  );

create policy "Admins can insert collection outfits"
  on public.collection_outfits for insert
  with check (public.is_admin());

create policy "Admins can update collection outfits"
  on public.collection_outfits for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "Admins can delete collection outfits"
  on public.collection_outfits for delete
  using (public.is_admin());

-- -----------------------------------------------------------------------------
-- 8. saved_outfits (Authenticated account favourites only)
-- -----------------------------------------------------------------------------
create policy "Users can read own saved outfits"
  on public.saved_outfits for select
  using (auth.uid() = user_id);

create policy "Users can save published outfits to own account"
  on public.saved_outfits for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.outfits o
      where o.id = saved_outfits.outfit_id and o.is_published = true
    )
  );

create policy "Users can remove own saved outfits"
  on public.saved_outfits for delete
  using (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 9. newsletter_subscribers (NO public select/insert; use validated RPC or Edge Fn)
-- -----------------------------------------------------------------------------
create policy "Only admins can read newsletter subscribers"
  on public.newsletter_subscribers for select
  using (public.is_admin());

create policy "Only admins can update newsletter subscribers"
  on public.newsletter_subscribers for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "Only admins can delete newsletter subscribers"
  on public.newsletter_subscribers for delete
  using (public.is_admin());

-- -----------------------------------------------------------------------------
-- 10. contact_messages (NO public select; inserts go through Edge Fn / RPC)
-- -----------------------------------------------------------------------------
create policy "Only admins can read contact messages"
  on public.contact_messages for select
  using (public.is_admin());

create policy "Only admins can update contact messages"
  on public.contact_messages for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "Only admins can delete contact messages"
  on public.contact_messages for delete
  using (public.is_admin());

-- -----------------------------------------------------------------------------
-- 11. site_settings (Public can read non-sensitive storefront keys)
-- -----------------------------------------------------------------------------
create policy "Public can read public site settings"
  on public.site_settings for select
  using (
    public.is_admin()
    or setting_key in (
      'brand_name',
      'logo_text',
      'tagline',
      'website_description',
      'pinterest_url',
      'instagram_url',
      'contact_email',
      'hero_heading',
      'hero_description',
      'hero_image',
      'hero_metadata',
      'featured_collection_slug',
      'about_heading',
      'about_intro',
      'about_story',
      'about_image',
      'footer_description',
      'newsletter_heading',
      'newsletter_description'
    )
  );

create policy "Admins can manage site settings"
  on public.site_settings for all
  using (public.is_admin())
  with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- 12. content_events (NO public select; inserts go through validated RPC)
-- -----------------------------------------------------------------------------
create policy "Only admins can read content events"
  on public.content_events for select
  using (public.is_admin());

create policy "Only admins can delete content events"
  on public.content_events for delete
  using (public.is_admin());

-- -----------------------------------------------------------------------------
-- 13. media_assets
-- -----------------------------------------------------------------------------
create policy "Public can read public media assets"
  on public.media_assets for select
  using (is_public = true or public.is_admin());

create policy "Admins can manage media assets"
  on public.media_assets for all
  using (public.is_admin())
  with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- Storage Buckets & Policies
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('outfit-covers', 'outfit-covers', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('outfit-gallery', 'outfit-gallery', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('aesthetic-covers', 'aesthetic-covers', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('collection-covers', 'collection-covers', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('supporting-media', 'supporting-media', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Public read access for editorial media buckets"
  on storage.objects for select
  using (bucket_id in ('outfit-covers', 'outfit-gallery', 'aesthetic-covers', 'collection-covers', 'supporting-media'));

create policy "Admins can upload editorial media"
  on storage.objects for insert
  with check (
    public.is_admin()
    and bucket_id in ('outfit-covers', 'outfit-gallery', 'aesthetic-covers', 'collection-covers', 'supporting-media')
  );

create policy "Admins can update editorial media"
  on storage.objects for update
  using (
    public.is_admin()
    and bucket_id in ('outfit-covers', 'outfit-gallery', 'aesthetic-covers', 'collection-covers', 'supporting-media')
  );

create policy "Admins can delete editorial media"
  on storage.objects for delete
  using (
    public.is_admin()
    and bucket_id in ('outfit-covers', 'outfit-gallery', 'aesthetic-covers', 'collection-covers', 'supporting-media')
  );
