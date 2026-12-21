import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { getAnonymousSessionId } from '@/utils/session';
import { isSafeImageUrl, safeExternalUrl } from '@/utils/pinterest';

function sanitizePostgrestSearch(input: string): string {
  // Strip PostgREST reserved filter syntax characters so search terms cannot break or alter .or() clauses
  return input
    .replace(/[,()*%\\"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
import type {
  Aesthetic,
  AuthUser,
  Collection,
  ContactMessage,
  MediaAsset,
  NewsletterSubscriber,
  Outfit,
  OutfitQueryParams,
  OutfitsResponse,
  SiteSettings,
  StudioOverviewMetrics,
} from '@/types';

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
    ...init,
  });
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('text/html')) {
    throw new Error(
      'Backend API returned HTML instead of JSON. Confirm VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY build variables are configured.'
    );
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const backendMode = isSupabaseConfigured ? 'supabase' : 'local-sqlite';

// -----------------------------------------------------------------------------
// AUTHENTICATION
// -----------------------------------------------------------------------------
export async function getCurrentUser(): Promise<AuthUser | null> {
  if (isSupabaseConfigured && supabase) {
    const { data, error: userErr } = await supabase.auth.getUser();
    if (userErr || !data.user) return null;
    const { data: profile, error: profErr } = await supabase
      .from('profiles')
      .select('display_name, role')
      .eq('id', data.user.id)
      .maybeSingle();
    if (profErr) throw new Error(profErr.message);
    return {
      id: data.user.id,
      email: data.user.email || '',
      display_name: profile?.display_name || data.user.email?.split('@')[0] || 'User',
      role: profile?.role === 'admin' ? 'admin' : 'reader',
    };
  }
  const res = await fetchJson<{ user: AuthUser | null }>('/api/auth/me');
  return res.user;
}

export async function signInWithEmail(email: string, password: string): Promise<AuthUser> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
    if (!data.user) throw new Error('Authentication failed');
    const user = await getCurrentUser();
    if (!user) throw new Error('Unable to load user profile');
    return user;
  }
  const res = await fetchJson<{ user: AuthUser }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  return res.user;
}

export async function signOut(): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(error.message);
    return;
  }
  await fetchJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
}

export async function requestPasswordReset(email: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/studio/login`,
    });
    if (error) throw new Error(error.message);
    return;
  }
  throw new Error('Password resets require Supabase Auth or running `npm run bootstrap-admin` in CLI.');
}

// -----------------------------------------------------------------------------
// PUBLIC STOREFRONT READS
// -----------------------------------------------------------------------------
export async function fetchSiteSettings(): Promise<SiteSettings> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.from('site_settings').select('setting_key, setting_value');
    if (error) throw new Error(error.message);
    const merged: Record<string, string> = {};
    for (const row of data || []) {
      merged[row.setting_key] = typeof row.setting_value === 'string' ? row.setting_value : String(row.setting_value ?? '');
    }
    return merged as SiteSettings;
  }
  const res = await fetchJson<{ settings: SiteSettings }>('/api/settings');
  return res.settings;
}

export async function fetchPublishedAesthetics(): Promise<Aesthetic[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('aesthetics')
      .select('*, outfits(id, is_published)')
      .eq('is_published', true)
      .order('display_order', { ascending: true });
    if (error) throw new Error(error.message);
    return (data || []).map((row) => ({
      ...row,
      outfit_count: Array.isArray(row.outfits)
        ? row.outfits.filter((o: { is_published: boolean }) => o.is_published).length
        : 0,
    }));
  }
  const res = await fetchJson<{ aesthetics: Aesthetic[] }>('/api/aesthetics');
  return res.aesthetics;
}

export async function fetchAestheticBySlug(slug: string): Promise<{
  aesthetic: Aesthetic;
  outfits: Outfit[];
  related_aesthetics: Aesthetic[];
}> {
  if (isSupabaseConfigured && supabase) {
    const { data: aes, error } = await supabase
      .from('aesthetics')
      .select('*')
      .eq('slug', slug)
      .eq('is_published', true)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!aes) throw new Error('Aesthetic not found');

    const { data: outfits, error: outfitsErr } = await supabase
      .from('outfits')
      .select('*, aesthetic:aesthetics(id, name, slug)')
      .eq('aesthetic_id', aes.id)
      .eq('is_published', true)
      .order('published_at', { ascending: false });
    if (outfitsErr) throw new Error(outfitsErr.message);

    const { data: related, error: relatedErr } = await supabase
      .from('aesthetics')
      .select('*')
      .eq('is_published', true)
      .neq('id', aes.id)
      .order('display_order', { ascending: true })
      .limit(4);
    if (relatedErr) throw new Error(relatedErr.message);

    return {
      aesthetic: { ...aes, outfit_count: outfits?.length || 0 },
      outfits: (outfits || []) as Outfit[],
      related_aesthetics: (related || []).map((r) => ({ ...r, outfit_count: 0 })),
    };
  }
  return fetchJson(`/api/aesthetics/${encodeURIComponent(slug)}`);
}

export async function fetchPublishedCollections(featuredOnly = false): Promise<Collection[]> {
  if (isSupabaseConfigured && supabase) {
    let query = supabase
      .from('collections')
      .select('*, collection_outfits(display_order, outfit:outfits(*, aesthetic:aesthetics(id, name, slug)))')
      .eq('is_published', true)
      .order('display_order', { ascending: true });
    if (featuredOnly) query = query.eq('is_featured', true);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data || []).map((c) => {
      const outfits = (c.collection_outfits || [])
        .sort((a: { display_order: number }, b: { display_order: number }) => a.display_order - b.display_order)
        .map((link: { outfit: Outfit }) => link.outfit)
        .filter((o: Outfit | null) => o && o.is_published);
      return {
        ...c,
        chapter_number: c.chapter_number || c.display_order || 1,
        colour_palette: c.colour_palette || [],
        outfits,
        outfit_count: outfits.length,
      };
    });
  }
  const suffix = featuredOnly ? '?featured=true' : '';
  const res = await fetchJson<{ collections: Collection[] }>(`/api/collections${suffix}`);
  return res.collections;
}

export async function fetchCollectionBySlug(slug: string): Promise<Collection> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('collections')
      .select('*, collection_outfits(display_order, outfit:outfits(*, aesthetic:aesthetics(id, name, slug)))')
      .eq('slug', slug)
      .eq('is_published', true)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error('Collection not found');
    const outfits = (data.collection_outfits || [])
      .sort((a: { display_order: number }, b: { display_order: number }) => a.display_order - b.display_order)
      .map((link: { outfit: Outfit }) => link.outfit)
      .filter((o: Outfit | null) => o && o.is_published);
    return {
      ...data,
      chapter_number: data.chapter_number || data.display_order || 1,
      colour_palette: data.colour_palette || [],
      outfits,
      outfit_count: outfits.length,
    };
  }
  const res = await fetchJson<{ collection: Collection }>(`/api/collections/${encodeURIComponent(slug)}`);
  return res.collection;
}

export async function fetchPublishedOutfits(params: OutfitQueryParams = {}): Promise<OutfitsResponse> {
  if (isSupabaseConfigured && supabase) {
    const { data: pubAll, error: pubAllErr } = await supabase
      .from('outfits')
      .select('id, aesthetic_id, clothing_style, silhouette, colour_palette, season, occasion, gender_presentation')
      .eq('is_published', true);
    if (pubAllErr) throw new Error(pubAllErr.message);
    const { data: pubAesthetics, error: pubAesErr } = await supabase
      .from('aesthetics')
      .select('id, name, slug')
      .eq('is_published', true)
      .order('display_order', { ascending: true });
    if (pubAesErr) throw new Error(pubAesErr.message);

    const usedAesIds = new Set((pubAll || []).map((r) => r.aesthetic_id).filter(Boolean));
    const facets = {
      aesthetics: (pubAesthetics || []).filter((a) => usedAesIds.has(a.id)),
      styles: Array.from(new Set((pubAll || []).map((r) => r.clothing_style).filter(Boolean))).sort(),
      silhouettes: Array.from(new Set((pubAll || []).map((r) => r.silhouette).filter(Boolean))).sort(),
      colours: Array.from(new Set((pubAll || []).flatMap((r) => r.colour_palette || []))).sort(),
      seasons: Array.from(new Set((pubAll || []).map((r) => r.season).filter(Boolean))),
      occasions: Array.from(new Set((pubAll || []).map((r) => r.occasion).filter(Boolean))).sort(),
      genders: Array.from(new Set((pubAll || []).map((r) => r.gender_presentation).filter(Boolean))),
    };

    let query = supabase
      .from('outfits')
      .select('*, aesthetic:aesthetics(id, name, slug)', { count: 'exact' })
      .eq('is_published', true);

    if (params.aesthetic) {
      const aes = (pubAesthetics || []).find((a) => a.slug === params.aesthetic);
      if (aes) query = query.eq('aesthetic_id', aes.id);
      else return { outfits: [], total: 0, page: 1, totalPages: 1, facets };
    }
    if (params.season) query = query.eq('season', params.season);
    if (params.occasion) query = query.eq('occasion', params.occasion);
    if (params.gender) query = query.eq('gender_presentation', params.gender);
    if (params.style) query = query.eq('clothing_style', params.style);
    if (params.silhouette) query = query.eq('silhouette', params.silhouette);
    if (params.collection) {
      const { data: col, error: colErr } = await supabase
        .from('collections')
        .select('id, collection_outfits(outfit_id)')
        .eq('slug', params.collection)
        .eq('is_published', true)
        .maybeSingle();
      if (colErr) throw new Error(colErr.message);
      const colOutfitIds = (col?.collection_outfits || []).map((x: { outfit_id: string }) => x.outfit_id);
      if (!colOutfitIds.length) return { outfits: [], total: 0, page: 1, totalPages: 1, facets };
      query = query.in('id', colOutfitIds);
    }
    if (params.colour) query = query.contains('colour_palette', [params.colour]);
    if (params.tag) query = query.contains('tags', [params.tag]);
    if (params.q) {
      const cleanedQ = sanitizePostgrestSearch(params.q);
      if (cleanedQ) {
        query = query.or(`title.ilike.%${cleanedQ}%,description.ilike.%${cleanedQ}%`);
      }
    }

    if (params.sort === 'most_saved') {
      query = query.order('save_count', { ascending: false }).order('published_at', { ascending: false });
    } else if (params.sort === 'featured') {
      query = query.order('is_featured', { ascending: false }).order('published_at', { ascending: false });
    } else {
      query = query.order('published_at', { ascending: false });
    }

    const requestedPage = Math.max(1, Math.floor(Number(params.page) || 1));
    const limit = Math.min(48, Math.max(1, Math.floor(Number(params.limit) || 12)));
    const from = (requestedPage - 1) * limit;
    const to = from + limit - 1;
    const { data, count, error } = await query.range(from, to);
    if (error) {
      // PostgREST returns PGRST103 (416) when page offset exceeds total rows — clamp to last page for parity with SQLite API
      if (error.code === 'PGRST103') {
        const totalOut = count || 0;
        const clampedPage = Math.max(1, Math.ceil(totalOut / limit));
        if (totalOut > 0 && requestedPage > clampedPage) {
          const retryFrom = (clampedPage - 1) * limit;
          const retryTo = retryFrom + limit - 1;
          const { data: retryData, error: retryErr } = await query.range(retryFrom, retryTo);
          if (retryErr) throw new Error(retryErr.message);
          return {
            outfits: (retryData || []) as Outfit[],
            total: totalOut,
            page: clampedPage,
            totalPages: clampedPage,
            facets,
          };
        }
        return {
          outfits: [],
          total: totalOut,
          page: clampedPage,
          totalPages: clampedPage,
          facets,
        };
      }
      throw new Error(error.message);
    }

    const total = count || 0;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    return {
      outfits: (data || []) as Outfit[],
      total,
      page: Math.min(requestedPage, totalPages),
      totalPages,
      facets,
    };
  }

  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '') sp.set(k, String(v));
  });
  return fetchJson<OutfitsResponse>(`/api/outfits?${sp.toString()}`);
}

export async function fetchOutfitsByIds(ids: string[]): Promise<Outfit[]> {
  if (ids.length === 0) return [];
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('outfits')
      .select('*, aesthetic:aesthetics(id, name, slug)')
      .in('id', ids)
      .eq('is_published', true);
    if (error) throw new Error(error.message);
    return (data || []) as Outfit[];
  }
  const res = await fetchJson<{ outfits: Outfit[] }>(`/api/outfits?ids=${encodeURIComponent(ids.join(','))}`);
  return res.outfits;
}

export async function fetchOutfitBySlug(slug: string): Promise<{ outfit: Outfit; related: Outfit[] }> {
  if (isSupabaseConfigured && supabase) {
    const { data: outfit, error } = await supabase
      .from('outfits')
      .select(
        '*, aesthetic:aesthetics(id, name, slug), media:outfit_media(*), items:outfit_items(*), collection_outfits(collection:collections(id, title, slug, season, is_published))'
      )
      .eq('slug', slug)
      .eq('is_published', true)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!outfit) throw new Error('Outfit not found');

    let related: unknown[] = [];
    if (outfit.aesthetic_id) {
      const { data: relData, error: relErr } = await supabase
        .from('outfits')
        .select('*, aesthetic:aesthetics(id, name, slug)')
        .eq('is_published', true)
        .neq('id', outfit.id)
        .eq('aesthetic_id', outfit.aesthetic_id)
        .limit(4);
      if (relErr) throw new Error(relErr.message);
      related = relData || [];
    } else if (outfit.season) {
      const { data: relData, error: relErr } = await supabase
        .from('outfits')
        .select('*, aesthetic:aesthetics(id, name, slug)')
        .eq('is_published', true)
        .neq('id', outfit.id)
        .eq('season', outfit.season)
        .limit(4);
      if (relErr) throw new Error(relErr.message);
      related = relData || [];
    }

    return {
      outfit: {
        ...outfit,
        media: (outfit.media || []).sort((a: { display_order: number }, b: { display_order: number }) => a.display_order - b.display_order),
        items: (outfit.items || []).sort((a: { display_order: number }, b: { display_order: number }) => a.display_order - b.display_order),
        collections: (outfit.collection_outfits || [])
          .map((c: { collection: Collection }) => c.collection)
          .filter((c: Collection | null) => c && c.is_published),
      } as Outfit,
      related: (related || []) as Outfit[],
    };
  }
  return fetchJson(`/api/outfits/${encodeURIComponent(slug)}`);
}

// -----------------------------------------------------------------------------
// PUBLIC MUTATIONS (Newsletter, Contact, Events, Account Saved Sync)
// -----------------------------------------------------------------------------
export async function subscribeNewsletter(payload: {
  email: string;
  consent: boolean;
  website?: string;
}): Promise<{ status: 'subscribed' | 'already_subscribed' | 'resubscribed' }> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('subscribe_newsletter', {
      p_email: payload.email,
      p_consent: payload.consent,
    });
    if (error) throw new Error(error.message);
    return data as { status: 'subscribed' | 'already_subscribed' | 'resubscribed' };
  }
  return fetchJson('/api/newsletter', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function submitContactMessage(payload: {
  name: string;
  email: string;
  subject: string;
  message: string;
  website?: string;
}): Promise<{ ok: boolean }> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('submit_contact_message', {
      p_name: payload.name,
      p_email: payload.email,
      p_subject: payload.subject,
      p_message: payload.message,
    });
    if (error) throw new Error(error.message);
    return data as { ok: boolean };
  }
  return fetchJson('/api/contact', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function recordContentEvent(
  outfitId: string,
  eventType: 'outfit_view' | 'pinterest_share' | 'external_link_click' | 'save_action'
): Promise<void> {
  const sessionId = getAnonymousSessionId();
  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.rpc('record_content_event', {
        p_outfit_id: outfitId,
        p_event_type: eventType,
        p_anonymous_session_id: sessionId,
      });
    } catch {
      // Telemetry failure must never interrupt reading or saving flows
    }
    return;
  }
  await fetch('/api/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      outfit_id: outfitId,
      event_type: eventType,
      anonymous_session_id: sessionId,
    }),
  }).catch(() => undefined);
}

export async function fetchUserSavedIds(): Promise<string[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.from('saved_outfits').select('outfit_id');
    if (error) throw new Error(error.message);
    return (data || []).map((r) => r.outfit_id);
  }
  const res = await fetchJson<{ outfits: Outfit[] }>('/api/saved');
  return res.outfits.map((o) => o.id);
}

export async function addUserSavedOutfit(outfitId: string, userId: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('saved_outfits').upsert({ user_id: userId, outfit_id: outfitId });
    if (error) throw new Error(error.message);
    return;
  }
  await fetchJson('/api/saved', { method: 'POST', body: JSON.stringify({ outfit_id: outfitId }) });
}

export async function removeUserSavedOutfit(outfitId: string, userId: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('saved_outfits').delete().eq('user_id', userId).eq('outfit_id', outfitId);
    if (error) throw new Error(error.message);
    return;
  }
  await fetchJson(`/api/saved/${encodeURIComponent(outfitId)}`, { method: 'DELETE' });
}

// -----------------------------------------------------------------------------
// STUDIO ADMIN ENDPOINTS
// -----------------------------------------------------------------------------
export async function fetchStudioOverview(): Promise<{
  metrics: StudioOverviewMetrics;
  recent_outfits: Pick<Outfit, 'id' | 'title' | 'slug' | 'is_published' | 'updated_at' | 'published_at' | 'cover_image'>[];
}> {
  if (isSupabaseConfigured && supabase) {
    const results = await Promise.all([
      supabase.from('outfits').select('*', { count: 'exact', head: true }).eq('is_published', true),
      supabase.from('outfits').select('*', { count: 'exact', head: true }).eq('is_published', false),
      supabase.from('collections').select('*', { count: 'exact', head: true }).eq('is_published', true),
      supabase.from('aesthetics').select('*', { count: 'exact', head: true }).eq('is_published', true),
      supabase.from('newsletter_subscribers').select('*', { count: 'exact', head: true }).eq('status', 'active'),
      supabase.from('contact_messages').select('*', { count: 'exact', head: true }).eq('status', 'new'),
      supabase.from('content_events').select('*', { count: 'exact', head: true }).eq('event_type', 'save_action'),
      supabase.from('content_events').select('*', { count: 'exact', head: true }).eq('event_type', 'pinterest_share'),
      supabase.from('content_events').select('*', { count: 'exact', head: true }).eq('event_type', 'external_link_click'),
      supabase.from('content_events').select('*', { count: 'exact', head: true }).eq('event_type', 'outfit_view'),
      supabase
        .from('outfits')
        .select('id, title, slug, is_published, updated_at, published_at, cover_image')
        .order('updated_at', { ascending: false })
        .limit(6),
    ]);
    const firstErr = results.find((r) => r.error)?.error;
    if (firstErr) throw new Error(firstErr.message);

    const [
      { count: pubOutfits },
      { count: draftOutfits },
      { count: pubCols },
      { count: pubAes },
      { count: subs },
      { count: msgs },
      { count: saves },
      { count: shares },
      { count: clicks },
      { count: views },
      { data: recent },
    ] = results;

    return {
      metrics: {
        published_outfits: pubOutfits || 0,
        draft_outfits: draftOutfits || 0,
        published_collections: pubCols || 0,
        published_aesthetics: pubAes || 0,
        newsletter_subscribers: subs || 0,
        unread_messages: msgs || 0,
        save_events: saves || 0,
        pinterest_shares: shares || 0,
        external_clicks: clicks || 0,
        outfit_views: views || 0,
      },
      recent_outfits: (recent || []) as Outfit[],
    };
  }
  return fetchJson('/api/admin/overview');
}

export async function fetchAdminOutfits(): Promise<Outfit[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('outfits')
      .select('*, aesthetic:aesthetics(id, name, slug), media:outfit_media(*), items:outfit_items(*), collection_outfits(collection_id)')
      .order('updated_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data || []).map((o) => ({
      ...o,
      collection_ids: (o.collection_outfits || []).map((c: { collection_id: string }) => c.collection_id),
    })) as Outfit[];
  }
  const res = await fetchJson<{ outfits: Outfit[] }>('/api/admin/outfits');
  return res.outfits;
}

export async function saveAdminOutfit(
  payload: Partial<Outfit> & { title: string; slug: string },
  existingId?: string
): Promise<Outfit> {
  // Validate BEFORE issuing any database writes or child-table deletions
  if (!payload.title.trim() || payload.title.trim().length < 2 || payload.title.trim().length > 140) {
    throw new Error('Title must be between 2 and 140 characters.');
  }
  if (!isSafeImageUrl(payload.cover_image)) {
    throw new Error('Cover image must be a relative / path or valid https:// URL.');
  }
  if (Array.isArray(payload.media)) {
    for (const m of payload.media) {
      if (!String(m.image_url || '').trim()) {
        throw new Error('Every gallery image must include a valid image URL.');
      }
      if (!isSafeImageUrl(m.image_url)) {
        throw new Error('Every gallery image must be a relative / path or valid https:// URL.');
      }
    }
  }
  if (Array.isArray(payload.items)) {
    for (const it of payload.items) {
      if (!String(it.item_name || '').trim()) {
        throw new Error('Every styling breakdown piece must have an item name.');
      }
      if (it.item_name.trim().length > 120) {
        throw new Error('Styling piece names must be 120 characters or fewer.');
      }
      if (!isSafeImageUrl(it.image_url)) {
        throw new Error('Styling piece image URL must be a relative / path or valid https:// URL.');
      }
      if (it.external_url?.trim() && !safeExternalUrl(it.external_url)) {
        throw new Error(`Invalid external URL for "${it.item_name}": must begin with https:// or http://.`);
      }
    }
  }

  if (isSupabaseConfigured && supabase) {
    const record = {
      title: payload.title,
      slug: payload.slug,
      description: payload.description || '',
      cover_image: payload.cover_image || '',
      aesthetic_id: payload.aesthetic_id || null,
      clothing_style: payload.clothing_style || '',
      silhouette: payload.silhouette || '',
      colour_palette: payload.colour_palette || [],
      season: payload.season || 'All-Season',
      occasion: payload.occasion || 'Everyday',
      gender_presentation: payload.gender_presentation || 'Unisex',
      tags: payload.tags || [],
      is_featured: Boolean(payload.is_featured),
      is_published: Boolean(payload.is_published),
      published_at: payload.is_published ? payload.published_at || new Date().toISOString() : null,
      seo_title: payload.seo_title || '',
      seo_description: payload.seo_description || '',
    };

    let outfitId = existingId;
    if (existingId) {
      const { error } = await supabase.from('outfits').update(record).eq('id', existingId);
      if (error) throw new Error(error.message);
    } else {
      const { data, error } = await supabase.from('outfits').insert(record).select('id').single();
      if (error) throw new Error(error.message);
      outfitId = data.id;
    }

    if (outfitId) {
      if (Array.isArray(payload.media)) {
        const { error: delMediaErr } = await supabase.from('outfit_media').delete().eq('outfit_id', outfitId);
        if (delMediaErr) throw new Error(delMediaErr.message);
        if (payload.media.length) {
          const { error: insMediaErr } = await supabase.from('outfit_media').insert(
            payload.media.map((m, idx) => ({
              outfit_id: outfitId,
              image_url: m.image_url.trim(),
              alt_text: (m.alt_text || '').trim(),
              display_order: idx + 1,
            }))
          );
          if (insMediaErr) throw new Error(insMediaErr.message);
        }
      }

      if (Array.isArray(payload.items)) {
        const { error: delItemsErr } = await supabase.from('outfit_items').delete().eq('outfit_id', outfitId);
        if (delItemsErr) throw new Error(delItemsErr.message);
        if (payload.items.length) {
          const { error: insItemsErr } = await supabase.from('outfit_items').insert(
            payload.items.map((it, idx) => ({
              outfit_id: outfitId,
              item_category: it.item_category,
              item_name: it.item_name.trim(),
              description: (it.description || '').trim(),
              image_url: (it.image_url || '').trim(),
              external_url: (it.external_url || '').trim(),
              display_order: idx + 1,
            }))
          );
          if (insItemsErr) throw new Error(insItemsErr.message);
        }
      }

      if (Array.isArray(payload.collection_ids)) {
        // Diff links so custom display_order inside unchanged collections is preserved
        const { data: existingLinks, error: linksReadErr } = await supabase
          .from('collection_outfits')
          .select('collection_id')
          .eq('outfit_id', outfitId);
        if (linksReadErr) throw new Error(linksReadErr.message);

        const existingSet = new Set((existingLinks || []).map((l) => l.collection_id));
        const desiredSet = new Set(payload.collection_ids.filter(Boolean));
        const toRemove = [...existingSet].filter((cid) => !desiredSet.has(cid));
        const toAdd = [...desiredSet].filter((cid) => !existingSet.has(cid));

        if (toRemove.length > 0) {
          const { error: delColErr } = await supabase
            .from('collection_outfits')
            .delete()
            .eq('outfit_id', outfitId)
            .in('collection_id', toRemove);
          if (delColErr) throw new Error(delColErr.message);
        }
        if (toAdd.length > 0) {
          const { data: tailRows, error: tailErr } = await supabase
            .from('collection_outfits')
            .select('collection_id, display_order')
            .in('collection_id', toAdd);
          if (tailErr) throw new Error(tailErr.message);
          const maxOrderByCol = new Map<string, number>();
          for (const row of tailRows || []) {
            const cur = maxOrderByCol.get(row.collection_id) ?? 0;
            if ((row.display_order ?? 0) > cur) maxOrderByCol.set(row.collection_id, row.display_order);
          }
          const { error: insColErr } = await supabase.from('collection_outfits').insert(
            toAdd.map((cid) => ({
              collection_id: cid,
              outfit_id: outfitId,
              display_order: (maxOrderByCol.get(cid) ?? 0) + 1,
            }))
          );
          if (insColErr) throw new Error(insColErr.message);
        }
      }
    }

    const all = await fetchAdminOutfits();
    const saved = all.find((o) => o.id === outfitId);
    if (!saved) throw new Error('Outfit saved but could not be reloaded');
    return saved;
  }

  if (existingId) {
    const res = await fetchJson<{ outfit: Outfit }>(`/api/admin/outfits/${encodeURIComponent(existingId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res.outfit;
  }
  const res = await fetchJson<{ outfit: Outfit }>('/api/admin/outfits', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.outfit;
}

export async function deleteAdminOutfit(id: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('outfits').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return;
  }
  await fetchJson(`/api/admin/outfits/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function patchAdminOutfitFlags(
  outfit: Outfit,
  patch: Partial<Pick<Outfit, 'is_featured' | 'is_published'>>
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const updateData: Record<string, unknown> = { ...patch };
    if (patch.is_published === true && !outfit.published_at) {
      updateData.published_at = new Date().toISOString();
    }
    const { error } = await supabase.from('outfits').update(updateData).eq('id', outfit.id);
    if (error) throw new Error(error.message);
    return;
  }
  await fetchJson(`/api/admin/outfits/${encodeURIComponent(outfit.id)}`, {
    method: 'PUT',
    body: JSON.stringify({ ...outfit, ...patch }),
  });
}

export async function patchAdminAestheticFlags(
  aesthetic: Aesthetic,
  patch: Partial<Pick<Aesthetic, 'is_published' | 'display_order'>>
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('aesthetics').update(patch).eq('id', aesthetic.id);
    if (error) throw new Error(error.message);
    return;
  }
  await fetchJson(`/api/admin/aesthetics/${encodeURIComponent(aesthetic.id)}`, {
    method: 'PUT',
    body: JSON.stringify({ ...aesthetic, ...patch }),
  });
}

export async function patchAdminCollectionFlags(
  collection: Collection,
  patch: Partial<Pick<Collection, 'is_featured' | 'is_published'>>
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('collections').update(patch).eq('id', collection.id);
    if (error) throw new Error(error.message);
    return;
  }
  await fetchJson(`/api/admin/collections/${encodeURIComponent(collection.id)}`, {
    method: 'PUT',
    body: JSON.stringify({ ...collection, ...patch }),
  });
}

export async function fetchAdminAesthetics(): Promise<Aesthetic[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('aesthetics')
      .select('*, outfits(id)')
      .order('display_order', { ascending: true });
    if (error) throw new Error(error.message);
    return (data || []).map((r) => ({ ...r, outfit_count: Array.isArray(r.outfits) ? r.outfits.length : 0 }));
  }
  const res = await fetchJson<{ aesthetics: Aesthetic[] }>('/api/admin/aesthetics');
  return res.aesthetics;
}

export async function saveAdminAesthetic(
  payload: Partial<Aesthetic> & { name: string; slug: string },
  existingId?: string
): Promise<Aesthetic> {
  if (!isSafeImageUrl(payload.cover_image)) {
    throw new Error('Cover image must be a relative / path or valid https:// URL.');
  }
  if (isSupabaseConfigured && supabase) {
    const row = {
      name: payload.name,
      slug: payload.slug,
      description: payload.description || '',
      cover_image: payload.cover_image || '',
      tags: payload.tags || [],
      display_order: payload.display_order ?? 0,
      is_published: Boolean(payload.is_published),
    };
    if (existingId) {
      const { data, error } = await supabase.from('aesthetics').update(row).eq('id', existingId).select('*').single();
      if (error) throw new Error(error.message);
      return { ...data, outfit_count: 0 };
    }
    const { data, error } = await supabase.from('aesthetics').insert(row).select('*').single();
    if (error) throw new Error(error.message);
    return { ...data, outfit_count: 0 };
  }
  if (existingId) {
    const res = await fetchJson<{ aesthetic: Aesthetic }>(`/api/admin/aesthetics/${encodeURIComponent(existingId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res.aesthetic;
  }
  const res = await fetchJson<{ aesthetic: Aesthetic }>('/api/admin/aesthetics', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.aesthetic;
}

export async function deleteAdminAesthetic(id: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('aesthetics').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return;
  }
  await fetchJson(`/api/admin/aesthetics/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function fetchAdminCollections(): Promise<Collection[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('collections')
      .select('*, collection_outfits(display_order, outfit:outfits(*))')
      .order('display_order', { ascending: true });
    if (error) throw new Error(error.message);
    return (data || []).map((c) => {
      const outfits = (c.collection_outfits || [])
        .sort((a: { display_order: number }, b: { display_order: number }) => a.display_order - b.display_order)
        .map((l: { outfit: Outfit }) => l.outfit)
        .filter(Boolean);
      return {
        ...c,
        chapter_number: c.chapter_number || c.display_order || 1,
        colour_palette: c.colour_palette || [],
        outfits,
        outfit_count: outfits.length,
      };
    });
  }
  const res = await fetchJson<{ collections: Collection[] }>('/api/admin/collections');
  return res.collections;
}

export async function saveAdminCollection(
  payload: Partial<Collection> & { title: string; slug: string; outfit_ids?: string[] },
  existingId?: string
): Promise<Collection> {
  if (!isSafeImageUrl(payload.cover_image)) {
    throw new Error('Cover image must be a relative / path or valid https:// URL.');
  }
  if (isSupabaseConfigured && supabase) {
    const row = {
      title: payload.title,
      slug: payload.slug,
      description: payload.description || '',
      cover_image: payload.cover_image || '',
      chapter_number: payload.chapter_number ?? 1,
      season: payload.season || '',
      colour_palette: payload.colour_palette || [],
      is_featured: Boolean(payload.is_featured),
      is_published: Boolean(payload.is_published),
      display_order: payload.display_order ?? 0,
    };
    let colId = existingId;
    if (existingId) {
      const { error } = await supabase.from('collections').update(row).eq('id', existingId);
      if (error) throw new Error(error.message);
    } else {
      const { data, error } = await supabase.from('collections').insert(row).select('id').single();
      if (error) throw new Error(error.message);
      colId = data.id;
    }
    if (colId && Array.isArray(payload.outfit_ids)) {
      const uniqueOutfitIds = Array.from(new Set(payload.outfit_ids.filter(Boolean)));
      // Upsert desired memberships first so a partial failure never wipes existing collection links
      if (uniqueOutfitIds.length > 0) {
        const { error: upsertLinkErr } = await supabase.from('collection_outfits').upsert(
          uniqueOutfitIds.map((oid, idx) => ({
            collection_id: colId,
            outfit_id: oid,
            display_order: idx + 1,
          })),
          { onConflict: 'collection_id,outfit_id' }
        );
        if (upsertLinkErr) throw new Error(upsertLinkErr.message);
      }
      const { data: existingColLinks, error: readColLinksErr } = await supabase
        .from('collection_outfits')
        .select('outfit_id')
        .eq('collection_id', colId);
      if (readColLinksErr) throw new Error(readColLinksErr.message);
      const desiredSet = new Set(uniqueOutfitIds);
      const staleIds = (existingColLinks || [])
        .map((r) => r.outfit_id as string)
        .filter((oid) => !desiredSet.has(oid));
      if (staleIds.length > 0) {
        const { error: delLinkErr } = await supabase
          .from('collection_outfits')
          .delete()
          .eq('collection_id', colId)
          .in('outfit_id', staleIds);
        if (delLinkErr) throw new Error(delLinkErr.message);
      }
    }
    const all = await fetchAdminCollections();
    const saved = all.find((c) => c.id === colId);
    if (!saved) throw new Error('Collection saved but not found');
    return saved;
  }

  if (existingId) {
    const res = await fetchJson<{ collection: Collection }>(`/api/admin/collections/${encodeURIComponent(existingId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res.collection;
  }
  const res = await fetchJson<{ collection: Collection }>('/api/admin/collections', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.collection;
}

export async function deleteAdminCollection(id: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('collections').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return;
  }
  await fetchJson(`/api/admin/collections/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function saveAdminSettings(settings: Partial<SiteSettings>): Promise<SiteSettings> {
  for (const key of ['pinterest_url', 'instagram_url'] as const) {
    const val = settings[key];
    if (val !== undefined && typeof val !== 'string') {
      throw new Error(`${key} must be a string URL or blank.`);
    }
    if (val && val.trim() && !safeExternalUrl(val)) {
      throw new Error(`${key} must be a valid https:// or http:// URL or blank.`);
    }
  }
  for (const key of ['hero_image', 'about_image'] as const) {
    const val = settings[key];
    if (val && typeof val === 'string' && !isSafeImageUrl(val)) {
      throw new Error(`${key} must be a relative / path or valid https:// URL.`);
    }
  }
  if (isSupabaseConfigured && supabase) {
    const entries = Object.entries(settings).map(([setting_key, setting_value]) => ({
      setting_key,
      setting_value: setting_value ?? '',
    }));
    const { error } = await supabase.from('site_settings').upsert(entries, { onConflict: 'setting_key' });
    if (error) throw new Error(error.message);
    return fetchSiteSettings();
  }
  const res = await fetchJson<{ settings: SiteSettings }>('/api/admin/settings', {
    method: 'PUT',
    body: JSON.stringify({ settings }),
  });
  return res.settings;
}

export async function fetchAdminMedia(): Promise<MediaAsset[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.from('media_assets').select('*').order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data || []) as MediaAsset[];
  }
  const res = await fetchJson<{ media: MediaAsset[] }>('/api/admin/media');
  return res.media;
}

export async function uploadAdminImage(params: {
  file: File;
  bucket: MediaAsset['bucket_name'];
  alt_text?: string;
  associated_entity_type?: string;
  associated_entity_id?: string | null;
}): Promise<MediaAsset> {
  const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
  if (!allowedTypes.has(params.file.type)) {
    throw new Error('Only JPEG, PNG, and WebP images are supported.');
  }
  if (params.file.size > 10 * 1024 * 1024) {
    throw new Error('Maximum image upload size is 10 MB.');
  }

  if (isSupabaseConfigured && supabase) {
    const ext = MIME_TO_EXT[params.file.type];
    if (!ext) throw new Error('Only JPEG, PNG, and WebP images are supported.');
    const filePath = `${crypto.randomUUID()}.${ext}`;
    const { error: uploadErr } = await supabase.storage.from(params.bucket).upload(filePath, params.file, {
      contentType: params.file.type,
      upsert: false,
    });
    if (uploadErr) throw new Error(uploadErr.message);

    const { data: urlData } = supabase.storage.from(params.bucket).getPublicUrl(filePath);
    const { data: asset, error: metaErr } = await supabase
      .from('media_assets')
      .insert({
        bucket_name: params.bucket,
        storage_path: `${params.bucket}/${filePath}`,
        public_url: urlData.publicUrl,
        alt_text: params.alt_text || '',
        mime_type: params.file.type,
        file_size: params.file.size,
        associated_entity_type: params.associated_entity_type || 'general',
        associated_entity_id: params.associated_entity_id || null,
        is_public: true,
      })
      .select('*')
      .single();
    if (metaErr) {
      await supabase.storage.from(params.bucket).remove([filePath]);
      throw new Error(metaErr.message);
    }
    return asset as MediaAsset;
  }

  const dataBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(params.file);
  });

  const res = await fetchJson<{ asset: MediaAsset }>('/api/admin/upload', {
    method: 'POST',
    body: JSON.stringify({
      bucket: params.bucket,
      mime_type: params.file.type,
      alt_text: params.alt_text || '',
      associated_entity_type: params.associated_entity_type || 'general',
      associated_entity_id: params.associated_entity_id || null,
      data_base64: dataBase64,
    }),
  });
  return res.asset;
}

export async function updateAdminMediaAlt(id: string, altText: string): Promise<MediaAsset> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('media_assets')
      .update({ alt_text: altText })
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as MediaAsset;
  }
  const res = await fetchJson<{ asset: MediaAsset }>(`/api/admin/media/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify({ alt_text: altText }),
  });
  return res.asset;
}

export async function deleteAdminMedia(asset: MediaAsset): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const prefix = `${asset.bucket_name}/`;
    const objectKey = asset.storage_path.startsWith(prefix)
      ? asset.storage_path.slice(prefix.length)
      : asset.storage_path;
    const { error: storageErr } = await supabase.storage.from(asset.bucket_name).remove([objectKey]);
    if (storageErr) throw new Error(storageErr.message);
    const { error } = await supabase.from('media_assets').delete().eq('id', asset.id);
    if (error) throw new Error(error.message);
    return;
  }
  await fetchJson(`/api/admin/media/${encodeURIComponent(asset.id)}`, { method: 'DELETE' });
}

export async function fetchAdminSubscribers(): Promise<NewsletterSubscriber[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('newsletter_subscribers')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data || []) as NewsletterSubscriber[];
  }
  const res = await fetchJson<{ subscribers: NewsletterSubscriber[] }>('/api/admin/newsletter');
  return res.subscribers;
}

export async function updateAdminSubscriberStatus(id: string, status: 'active' | 'unsubscribed'): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('newsletter_subscribers').update({ status }).eq('id', id);
    if (error) throw new Error(error.message);
    return;
  }
  await fetchJson(`/api/admin/newsletter/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify({ status }),
  });
}

export async function deleteAdminSubscriber(id: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('newsletter_subscribers').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return;
  }
  await fetchJson(`/api/admin/newsletter/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function fetchAdminMessages(): Promise<ContactMessage[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('contact_messages')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data || []) as ContactMessage[];
  }
  const res = await fetchJson<{ messages: ContactMessage[] }>('/api/admin/messages');
  return res.messages;
}

export async function updateAdminMessageStatus(
  id: string,
  status: ContactMessage['status']
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('contact_messages').update({ status }).eq('id', id);
    if (error) throw new Error(error.message);
    return;
  }
  await fetchJson(`/api/admin/messages/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify({ status }),
  });
}

export async function deleteAdminMessage(id: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('contact_messages').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return;
  }
  await fetchJson(`/api/admin/messages/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
