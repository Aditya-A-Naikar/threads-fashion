-- =============================================================================
-- OFFSCRIPT — Initial PostgreSQL Schema (Supabase)
-- =============================================================================

create extension if not exists "pgcrypto";

-- Shared updated_at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. profiles (Admin & optional user roles; never publicly self-escalatable)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  role text not null default 'reader' check (role in ('reader', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Helper function used across RLS policies
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

-- Automatically create a reader profile when an auth user is created.
-- Admin role must NEVER be assigned by client metadata; promote via Supabase SQL/Dashboard or server-side script.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)),
    'reader'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Prevent non-admin users from altering their own role column even if granted UPDATE
create or replace function public.guard_profile_role_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role then
    -- Allow direct postgres/service_role operations (auth.uid() is null in SQL editor/service role)
    if auth.uid() is not null and not public.is_admin() then
      raise exception 'Permission denied: cannot modify profile role';
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_guard_profile_role
  before update on public.profiles
  for each row execute function public.guard_profile_role_change();

-- -----------------------------------------------------------------------------
-- 2. aesthetics
-- -----------------------------------------------------------------------------
create table if not exists public.aesthetics (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text not null default '',
  cover_image text not null default '',
  tags text[] not null default '{}',
  display_order integer not null default 0,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_aesthetics_published_order
  on public.aesthetics (is_published, display_order);

create trigger trg_aesthetics_updated_at
  before update on public.aesthetics
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. outfits
-- -----------------------------------------------------------------------------
create table if not exists public.outfits (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 2 and 140),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text not null default '',
  cover_image text not null default '',
  aesthetic_id uuid references public.aesthetics(id) on delete set null,
  clothing_style text not null default '',
  colour_palette text[] not null default '{}',
  season text not null default 'All-Season' check (season in ('Spring', 'Summer', 'Autumn', 'Winter', 'All-Season')),
  occasion text not null default 'Everyday',
  gender_presentation text not null default 'Unisex' check (gender_presentation in ('Feminine', 'Masculine', 'Unisex')),
  tags text[] not null default '{}',
  is_featured boolean not null default false,
  is_published boolean not null default false,
  published_at timestamptz,
  save_count integer not null default 0 check (save_count >= 0),
  seo_title text not null default '',
  seo_description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_outfits_published_at on public.outfits (is_published, published_at desc);
create index if not exists idx_outfits_aesthetic on public.outfits (aesthetic_id) where is_published = true;
create index if not exists idx_outfits_featured on public.outfits (is_featured) where is_published = true;
create index if not exists idx_outfits_season on public.outfits (season);
create index if not exists idx_outfits_occasion on public.outfits (occasion);
create index if not exists idx_outfits_gender on public.outfits (gender_presentation);
create index if not exists idx_outfits_tags on public.outfits using gin (tags);
create index if not exists idx_outfits_colours on public.outfits using gin (colour_palette);

create trigger trg_outfits_updated_at
  before update on public.outfits
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. outfit_media
-- -----------------------------------------------------------------------------
create table if not exists public.outfit_media (
  id uuid primary key default gen_random_uuid(),
  outfit_id uuid not null references public.outfits(id) on delete cascade,
  image_url text not null check (char_length(trim(image_url)) > 0),
  alt_text text not null default '',
  display_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_outfit_media_outfit on public.outfit_media (outfit_id, display_order);

-- -----------------------------------------------------------------------------
-- 5. outfit_items (Styling breakdown without fake ecommerce prices/stock)
-- -----------------------------------------------------------------------------
create table if not exists public.outfit_items (
  id uuid primary key default gen_random_uuid(),
  outfit_id uuid not null references public.outfits(id) on delete cascade,
  item_category text not null check (
    item_category in ('Top', 'Bottom', 'Outerwear', 'Footwear', 'Accessories', 'Bags', 'Jewellery', 'Eyewear', 'Headwear')
  ),
  item_name text not null check (char_length(trim(item_name)) between 1 and 120),
  description text not null default '',
  image_url text not null default '',
  external_url text not null default '' check (external_url = '' or external_url ~* '^https?://'),
  display_order integer not null default 0
);

create index if not exists idx_outfit_items_outfit on public.outfit_items (outfit_id, display_order);

-- -----------------------------------------------------------------------------
-- 6. collections
-- -----------------------------------------------------------------------------
create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text not null default '',
  cover_image text not null default '',
  season text not null default '',
  is_featured boolean not null default false,
  is_published boolean not null default false,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_collections_published_order
  on public.collections (is_published, display_order);

create trigger trg_collections_updated_at
  before update on public.collections
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 7. collection_outfits
-- -----------------------------------------------------------------------------
create table if not exists public.collection_outfits (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.collections(id) on delete cascade,
  outfit_id uuid not null references public.outfits(id) on delete cascade,
  display_order integer not null default 0,
  unique (collection_id, outfit_id)
);

create index if not exists idx_collection_outfits_collection
  on public.collection_outfits (collection_id, display_order);

-- -----------------------------------------------------------------------------
-- 8. saved_outfits (Authenticated account sync; anonymous visitors use localStorage)
-- -----------------------------------------------------------------------------
create table if not exists public.saved_outfits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  outfit_id uuid not null references public.outfits(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, outfit_id)
);

create index if not exists idx_saved_outfits_user on public.saved_outfits (user_id, created_at desc);

-- -----------------------------------------------------------------------------
-- 9. newsletter_subscribers
-- -----------------------------------------------------------------------------
create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email ~* '^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$'),
  status text not null default 'active' check (status in ('active', 'unsubscribed')),
  consent_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 10. contact_messages
-- -----------------------------------------------------------------------------
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 120),
  email text not null check (email ~* '^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$'),
  subject text not null check (char_length(trim(subject)) between 2 and 160),
  message text not null check (char_length(trim(message)) between 5 and 4000),
  status text not null default 'new' check (status in ('new', 'read', 'replied', 'archived')),
  created_at timestamptz not null default now()
);

create index if not exists idx_contact_messages_created on public.contact_messages (created_at desc);

-- -----------------------------------------------------------------------------
-- 11. site_settings
-- -----------------------------------------------------------------------------
create table if not exists public.site_settings (
  id uuid primary key default gen_random_uuid(),
  setting_key text not null unique,
  setting_value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create trigger trg_site_settings_updated_at
  before update on public.site_settings
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 12. content_events
-- -----------------------------------------------------------------------------
create table if not exists public.content_events (
  id uuid primary key default gen_random_uuid(),
  outfit_id uuid references public.outfits(id) on delete cascade,
  event_type text not null check (event_type in ('outfit_view', 'pinterest_share', 'external_link_click', 'save_action')),
  anonymous_session_id text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_content_events_outfit_type
  on public.content_events (outfit_id, event_type, created_at desc);

-- -----------------------------------------------------------------------------
-- 13. media_assets (Studio Media Library metadata backed by Storage)
-- -----------------------------------------------------------------------------
create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  bucket_name text not null check (bucket_name in ('outfit-covers', 'outfit-gallery', 'aesthetic-covers', 'collection-covers', 'supporting-media')),
  storage_path text not null unique,
  public_url text not null,
  alt_text text not null default '',
  mime_type text not null,
  file_size integer not null check (file_size > 0 and file_size <= 10485760),
  associated_entity_type text not null default 'general',
  associated_entity_id uuid,
  is_public boolean not null default true,
  created_at timestamptz not null default now()
);
