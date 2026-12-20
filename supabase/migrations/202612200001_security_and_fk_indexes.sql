-- Revoke direct REST/RPC execution from internal trigger functions
revoke execute on function public.guard_profile_role_change() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Cover foreign keys used in cascading deletes and reverse lookups
create index if not exists idx_collection_outfits_outfit_id
  on public.collection_outfits (outfit_id);

create index if not exists idx_saved_outfits_outfit_id
  on public.saved_outfits (outfit_id);
