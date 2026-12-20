-- =============================================================================
-- OFFSCRIPT — Secure Public RPC Functions (Rate-checked / Validated Mutations)
-- =============================================================================

-- Subscribe to newsletter without exposing subscriber list or allowing duplicate errors
create or replace function public.subscribe_newsletter(p_email text, p_consent boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_existing_status text;
begin
  if not coalesce(p_consent, false) then
    raise exception 'Editorial consent is required to subscribe.';
  end if;

  if v_email !~* '^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$' or char_length(v_email) > 254 then
    raise exception 'Please enter a valid email address.';
  end if;

  select status into v_existing_status
  from public.newsletter_subscribers
  where email = v_email;

  if found then
    if v_existing_status = 'unsubscribed' then
      update public.newsletter_subscribers
      set status = 'active', consent_at = now()
      where email = v_email;
      return jsonb_build_object('status', 'resubscribed');
    end if;
    return jsonb_build_object('status', 'already_subscribed');
  end if;

  insert into public.newsletter_subscribers (email, status, consent_at)
  values (v_email, 'active', now());

  return jsonb_build_object('status', 'subscribed');
end;
$$;

-- Submit contact message securely without granting public SELECT on contact_messages
create or replace function public.submit_contact_message(
  p_name text,
  p_email text,
  p_subject text,
  p_message text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := trim(coalesce(p_name, ''));
  v_email text := lower(trim(coalesce(p_email, '')));
  v_subject text := trim(coalesce(p_subject, ''));
  v_message text := trim(coalesce(p_message, ''));
begin
  if char_length(v_name) < 1 or char_length(v_name) > 120 then
    raise exception 'Name must be between 1 and 120 characters.';
  end if;
  if v_email !~* '^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$' or char_length(v_email) > 254 then
    raise exception 'Please enter a valid email address.';
  end if;
  if char_length(v_subject) < 2 or char_length(v_subject) > 160 then
    raise exception 'Subject must be between 2 and 160 characters.';
  end if;
  if char_length(v_message) < 5 or char_length(v_message) > 4000 then
    raise exception 'Message must be between 5 and 4000 characters.';
  end if;

  insert into public.contact_messages (name, email, subject, message, status)
  values (v_name, v_email, v_subject, v_message, 'new');

  return jsonb_build_object('ok', true);
end;
$$;

-- Record analytics event on a published outfit (never exposes event rows publicly)
create or replace function public.record_content_event(
  p_outfit_id uuid,
  p_event_type text,
  p_anonymous_session_id text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_event_type not in ('outfit_view', 'pinterest_share', 'external_link_click', 'save_action') then
    raise exception 'Unsupported event type';
  end if;

  if not exists (
    select 1 from public.outfits
    where id = p_outfit_id and is_published = true
  ) then
    raise exception 'Outfit not found or unpublished';
  end if;

  insert into public.content_events (outfit_id, event_type, anonymous_session_id)
  values (p_outfit_id, p_event_type, left(coalesce(p_anonymous_session_id, ''), 128));

  if p_event_type = 'save_action' then
    update public.outfits
    set save_count = save_count + 1
    where id = p_outfit_id;
  end if;

  return jsonb_build_object('recorded', true);
end;
$$;

grant execute on function public.subscribe_newsletter(text, boolean) to anon, authenticated;
grant execute on function public.submit_contact_message(text, text, text, text) to anon, authenticated;
grant execute on function public.record_content_event(uuid, text, text) to anon, authenticated;
