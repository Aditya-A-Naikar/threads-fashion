-- =============================================================================
-- THREADZZ — Review-Ready Hardening Migration:
--   1. Least-privilege table grants + default privileges (revoke excess
--      TRUNCATE/TRIGGER/REFERENCES and unused direct write grants from
--      anon/authenticated; preserve RLS policies and SECURITY DEFINER RPCs)
--   2. Atomic, race-safe 60-second save_action deduplication in
--      public.record_content_event (prevents TOCTOU double-counting and
--      duplicate content_events row bloat on the 500 MB Free-tier DB)
--
-- DO NOT auto-apply without operator review. Safe, additive, non-destructive.
-- Does not drop tables, delete data, or alter service_role/postgres grants.
-- Note: Rotating anonymous_session_id or flooding newsletter/contact RPCs
--       still requires edge/IP rate limiting (Cloudflare or Edge Function).
--       public.is_admin() intentionally stays SECURITY DEFINER & executable
--       because RLS policies execute as the querying role and it returns only
--       a boolean for the caller's own auth.uid().
-- =============================================================================

-- 1. Revoke excess non-RLS/DDL-adjacent privileges on existing public tables
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;

-- 2. Revoke direct writes from anon (all public writes go via SECURITY DEFINER RPCs)
revoke insert, update, delete on all tables in schema public from anon;

-- 3. Defense-in-depth: revoke SELECT from anon on private tables (RLS already denies)
revoke select on table
  public.profiles,
  public.saved_outfits,
  public.newsletter_subscribers,
  public.contact_messages,
  public.content_events
from anon;

-- 4. Revoke unused direct INSERT on RPC-only tables from authenticated users
revoke insert on table
  public.newsletter_subscribers,
  public.contact_messages,
  public.content_events
from authenticated;

-- 5. Prevent future public tables from inheriting excess privileges automatically
alter default privileges in schema public
  revoke truncate, references, trigger on tables from anon, authenticated;
alter default privileges in schema public
  revoke insert, update, delete on tables from anon;

-- 6. Replace record_content_event with transaction-scoped advisory lock,
--    60s deduplication for save_action (no duplicate row insert / no double increment),
--    and empty-session guard (no public save_count increment without session id).
create or replace function public.record_content_event(
  p_outfit_id uuid,
  p_event_type text,
  p_anonymous_session_id text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_session_id text := left(btrim(coalesce(p_anonymous_session_id, '')), 128);
  v_recent_dup boolean := false;
begin
  if p_event_type is null or p_event_type not in ('outfit_view', 'pinterest_share', 'external_link_click', 'save_action') then
    raise exception 'Unsupported event type';
  end if;

  if p_outfit_id is null or not exists (
    select 1 from public.outfits
    where id = p_outfit_id and is_published = true
  ) then
    raise exception 'Outfit not found or unpublished';
  end if;

  if p_event_type = 'save_action' then
    if v_session_id <> '' then
      -- Serialize concurrent save_action calls for the same (outfit, session) to prevent TOCTOU races
      perform pg_advisory_xact_lock(hashtextextended(p_outfit_id::text || ':' || v_session_id, 0));

      select exists (
        select 1 from public.content_events
        where outfit_id = p_outfit_id
          and event_type = 'save_action'
          and anonymous_session_id = v_session_id
          and created_at >= now() - interval '60 seconds'
      ) into v_recent_dup;

      if v_recent_dup then
        return jsonb_build_object('recorded', false, 'deduplicated', true);
      end if;
    else
      -- Still log the anonymous event? Cap missing-session save_count inflation strictly:
      -- return without incrementing save_count and prevent anonymous row-bloat floods.
      return jsonb_build_object('recorded', false, 'reason', 'missing_session_id');
    end if;
  end if;

  insert into public.content_events (outfit_id, event_type, anonymous_session_id)
  values (p_outfit_id, p_event_type, v_session_id);

  if p_event_type = 'save_action' then
    update public.outfits
    set save_count = save_count + 1
    where id = p_outfit_id;
  end if;

  return jsonb_build_object('recorded', true);
end;
$$;

-- 7. Ensure public RPC execution grants remain intact (revoke from PUBLIC, grant explicitly)
revoke execute on function public.subscribe_newsletter(text, boolean) from public;
revoke execute on function public.submit_contact_message(text, text, text, text) from public;
revoke execute on function public.record_content_event(uuid, text, text) from public;

grant execute on function public.subscribe_newsletter(text, boolean) to anon, authenticated;
grant execute on function public.submit_contact_message(text, text, text, text) to anon, authenticated;
grant execute on function public.record_content_event(uuid, text, text) to anon, authenticated;
