import {
  getSupabaseClient,
  isSupabaseConfigured,
  supabaseAnonKey,
  supabaseUrl,
} from '@/lib/supabase';
import { getAnonymousSessionId } from '@/utils/session';
import type {
  Aesthetic,
  AuthUser,
  Collection,
  Outfit,
  OutfitQueryParams,
  OutfitsResponse,
  SiteSettings,
} from '@/types';

function sanitizePostgrestSearch(input: string): string {
  // Strip PostgREST reserved filter syntax characters so search terms cannot break or alter or() clauses
  return input
    .replace(/[,()*%\\"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
}

function pgArrayContains(value: string): string {
  const escaped = value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  return `cs.{"${escaped}"}`;
}

function pgInList(values: string[]): string {
  const quoted = values.map((v) => `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`);
  return `in.(${quoted.join(',')})`;
}

function parseContentRangeTotal(header: string | null): number {
  if (!header) return 0;
  const match = header.match(/\/(\d+)$/);
  return match ? Number(match[1]) : 0;
}

function postgrestHeaders(extra?: Record<string, string>): HeadersInit {
  return {
    apikey: supabaseAnonKey,
    Authorization: `Bearer ${supabaseAnonKey}`,
    Accept: 'application/json',
    ...(extra || {}),
  };
}

async function postgrestGet<T>(
  table: string,
  params: Record<string, string | number | undefined>,
  options?: { exactCount?: boolean }
): Promise<{ data: T; total: number; status: number; code?: string }> {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') sp.set(k, String(v));
  }
  const extra: Record<string, string> = {};
  if (options?.exactCount) extra.Prefer = 'count=exact';
  const res = await fetch(`${supabaseUrl}/rest/v1/${table}?${sp.toString()}`, {
    method: 'GET',
    headers: postgrestHeaders(extra),
  });
  const total = parseContentRangeTotal(res.headers.get('content-range'));
  if (res.status === 416) {
    const errBody = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
    return { data: [] as unknown as T, total, status: 416, code: errBody.code || 'PGRST103' };
  }
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
    throw new Error(errBody.message || errBody.error || `Request failed (${res.status})`);
  }
  const data = (await res.json()) as T;
  return { data, total, status: res.status };
}

async function postgrestRpc<T>(fnName: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${supabaseUrl}/rest/v1/rpc/${fnName}`, {
    method: 'POST',
    headers: postgrestHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
  });
  const text = await res.text();
  const parsed = text ? (JSON.parse(text) as unknown) : undefined;
  if (!res.ok) {
    const errObj = (parsed || {}) as { message?: string; error?: string };
    throw new Error(errObj.message || errObj.error || `Request failed (${res.status})`);
  }
  return parsed as T;
}

export async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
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
// AUTHENTICATION (lazily loads @supabase/supabase-js)
// -----------------------------------------------------------------------------
export async function getCurrentUser(): Promise<AuthUser | null> {
  if (isSupabaseConfigured) {
    const supabase = await getSupabaseClient();
    if (!supabase) return null;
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
  if (isSupabaseConfigured) {
    const supabase = await getSupabaseClient();
    if (!supabase) throw new Error('Supabase client unavailable');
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
  if (isSupabaseConfigured) {
    const supabase = await getSupabaseClient();
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(error.message);
    return;
  }
  await fetchJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
}

export async function requestPasswordReset(email: string): Promise<void> {
  if (isSupabaseConfigured) {
    const supabase = await getSupabaseClient();
    if (!supabase) throw new Error('Supabase client unavailable');
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/studio/login`,
    });
    if (error) throw new Error(error.message);
    return;
  }
  throw new Error('Password resets require Supabase Auth or running `npm run bootstrap-admin` in CLI.');
}

// -----------------------------------------------------------------------------
// PUBLIC STOREFRONT READS (lightweight native PostgREST fetch)
// -----------------------------------------------------------------------------
export async function fetchSiteSettings(): Promise<SiteSettings> {
  if (isSupabaseConfigured) {
    const { data } = await postgrestGet<Array<{ setting_key: string; setting_value: unknown }>>(
      'site_settings',
      { select: 'setting_key,setting_value' }
    );
    const merged: Record<string, string> = {};
    for (const row of data || []) {
      merged[row.setting_key] =
        typeof row.setting_value === 'string' ? row.setting_value : String(row.setting_value ?? '');
    }
    return merged as SiteSettings;
  }
  const res = await fetchJson<{ settings: SiteSettings }>('/api/settings');
  return res.settings;
}

export async function fetchPublishedAesthetics(): Promise<Aesthetic[]> {
  if (isSupabaseConfigured) {
    const { data } = await postgrestGet<
      Array<Aesthetic & { outfits?: Array<{ id: string; is_published: boolean }> }>
    >('aesthetics', {
      select: '*,outfits(id,is_published)',
      is_published: 'eq.true',
      order: 'display_order.asc',
    });
    return (data || []).map((row) => ({
      ...row,
      outfit_count: Array.isArray(row.outfits)
        ? row.outfits.filter((o) => o.is_published).length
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
  if (isSupabaseConfigured) {
    const { data: aesRows } = await postgrestGet<Aesthetic[]>('aesthetics', {
      select: '*',
      slug: `eq.${slug}`,
      is_published: 'eq.true',
      limit: 1,
    });
    const aes = aesRows[0];
    if (!aes) throw new Error('Aesthetic not found');

    const [{ data: outfits }, { data: related }] = await Promise.all([
      postgrestGet<Outfit[]>('outfits', {
        select: '*,aesthetic:aesthetics(id,name,slug)',
        aesthetic_id: `eq.${aes.id}`,
        is_published: 'eq.true',
        order: 'published_at.desc',
      }),
      postgrestGet<Aesthetic[]>('aesthetics', {
        select: '*',
        is_published: 'eq.true',
        id: `neq.${aes.id}`,
        order: 'display_order.asc',
        limit: 4,
      }),
    ]);

    return {
      aesthetic: { ...aes, outfit_count: outfits?.length || 0 },
      outfits: outfits || [],
      related_aesthetics: (related || []).map((r) => ({ ...r, outfit_count: 0 })),
    };
  }
  return fetchJson(`/api/aesthetics/${encodeURIComponent(slug)}`);
}

type RawCollectionRow = Collection & {
  collection_outfits?: Array<{ display_order: number; outfit: Outfit | null }>;
};

export async function fetchPublishedCollections(featuredOnly = false): Promise<Collection[]> {
  if (isSupabaseConfigured) {
    const params: Record<string, string | number | undefined> = {
      select: '*,collection_outfits(display_order,outfit:outfits(*,aesthetic:aesthetics(id,name,slug)))',
      is_published: 'eq.true',
      order: 'display_order.asc',
    };
    if (featuredOnly) params.is_featured = 'eq.true';
    const { data } = await postgrestGet<RawCollectionRow[]>('collections', params);
    return (data || []).map((c) => {
      const outfits = (c.collection_outfits || [])
        .sort((a, b) => a.display_order - b.display_order)
        .map((link) => link.outfit)
        .filter((o): o is Outfit => Boolean(o && o.is_published));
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
  if (isSupabaseConfigured) {
    const { data: rows } = await postgrestGet<RawCollectionRow[]>('collections', {
      select: '*,collection_outfits(display_order,outfit:outfits(*,aesthetic:aesthetics(id,name,slug)))',
      slug: `eq.${slug}`,
      is_published: 'eq.true',
      limit: 1,
    });
    const data = rows[0];
    if (!data) throw new Error('Collection not found');
    const outfits = (data.collection_outfits || [])
      .sort((a, b) => a.display_order - b.display_order)
      .map((link) => link.outfit)
      .filter((o): o is Outfit => Boolean(o && o.is_published));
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
  if (isSupabaseConfigured) {
    const [{ data: pubAll }, { data: pubAesthetics }] = await Promise.all([
      postgrestGet<
        Array<{
          id: string;
          aesthetic_id: string | null;
          clothing_style: string;
          silhouette: string;
          colour_palette: string[] | null;
          season: string;
          occasion: string;
          gender_presentation: string;
        }>
      >('outfits', {
        select: 'id,aesthetic_id,clothing_style,silhouette,colour_palette,season,occasion,gender_presentation',
        is_published: 'eq.true',
      }),
      postgrestGet<Array<{ id: string; name: string; slug: string }>>('aesthetics', {
        select: 'id,name,slug',
        is_published: 'eq.true',
        order: 'display_order.asc',
      }),
    ]);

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

    const query: Record<string, string | number | undefined> = {
      select: '*,aesthetic:aesthetics(id,name,slug)',
      is_published: 'eq.true',
    };

    if (params.aesthetic) {
      const aes = (pubAesthetics || []).find((a) => a.slug === params.aesthetic);
      if (aes) query.aesthetic_id = `eq.${aes.id}`;
      else return { outfits: [], total: 0, page: 1, totalPages: 1, facets };
    }
    if (params.season) query.season = `eq.${params.season}`;
    if (params.occasion) query.occasion = `eq.${params.occasion}`;
    if (params.gender) query.gender_presentation = `eq.${params.gender}`;
    if (params.style) query.clothing_style = `eq.${params.style}`;
    if (params.silhouette) query.silhouette = `eq.${params.silhouette}`;
    if (params.collection) {
      const { data: colRows } = await postgrestGet<
        Array<{ id: string; collection_outfits?: Array<{ outfit_id: string }> }>
      >('collections', {
        select: 'id,collection_outfits(outfit_id)',
        slug: `eq.${params.collection}`,
        is_published: 'eq.true',
        limit: 1,
      });
      const colOutfitIds = (colRows[0]?.collection_outfits || []).map((x) => x.outfit_id);
      if (!colOutfitIds.length) return { outfits: [], total: 0, page: 1, totalPages: 1, facets };
      query.id = pgInList(colOutfitIds);
    }
    if (params.colour) query.colour_palette = pgArrayContains(params.colour);
    if (params.tag) query.tags = pgArrayContains(params.tag);
    if (params.q) {
      const cleanedQ = sanitizePostgrestSearch(params.q);
      if (cleanedQ) {
        query.or = `(title.ilike.*${cleanedQ}*,description.ilike.*${cleanedQ}*)`;
      }
    }

    if (params.sort === 'most_saved') {
      query.order = 'save_count.desc,published_at.desc';
    } else if (params.sort === 'featured') {
      query.order = 'is_featured.desc,published_at.desc';
    } else {
      query.order = 'published_at.desc';
    }

    const requestedPage = Math.max(1, Math.floor(Number(params.page) || 1));
    const limit = Math.min(48, Math.max(1, Math.floor(Number(params.limit) || 12)));
    const offset = (requestedPage - 1) * limit;

    const firstRes = await postgrestGet<Outfit[]>(
      'outfits',
      { ...query, offset, limit },
      { exactCount: true }
    );
    const total = firstRes.total;
    const totalPages = Math.max(1, Math.ceil(total / limit));

    if (
      (firstRes.status === 416 || firstRes.data.length === 0) &&
      total > 0 &&
      requestedPage > totalPages
    ) {
      const retryRes = await postgrestGet<Outfit[]>(
        'outfits',
        { ...query, offset: (totalPages - 1) * limit, limit },
        { exactCount: true }
      );
      return {
        outfits: retryRes.data || [],
        total,
        page: totalPages,
        totalPages,
        facets,
      };
    }

    return {
      outfits: firstRes.data || [],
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
  if (isSupabaseConfigured) {
    const { data } = await postgrestGet<Outfit[]>('outfits', {
      select: '*,aesthetic:aesthetics(id,name,slug)',
      id: pgInList(ids),
      is_published: 'eq.true',
    });
    return data || [];
  }
  const res = await fetchJson<{ outfits: Outfit[] }>(`/api/outfits?ids=${encodeURIComponent(ids.join(','))}`);
  return res.outfits;
}

type RawOutfitDetailRow = Outfit & {
  collection_outfits?: Array<{ collection: Collection | null }>;
};

export async function fetchOutfitBySlug(slug: string): Promise<{ outfit: Outfit; related: Outfit[] }> {
  if (isSupabaseConfigured) {
    const { data: rows } = await postgrestGet<RawOutfitDetailRow[]>('outfits', {
      select:
        '*,aesthetic:aesthetics(id,name,slug),media:outfit_media(*),items:outfit_items(*),collection_outfits(collection:collections(id,title,slug,season,is_published))',
      slug: `eq.${slug}`,
      is_published: 'eq.true',
      limit: 1,
    });
    const outfit = rows[0];
    if (!outfit) throw new Error('Outfit not found');

    let related: Outfit[] = [];
    if (outfit.aesthetic_id) {
      const { data: relData } = await postgrestGet<Outfit[]>('outfits', {
        select: '*,aesthetic:aesthetics(id,name,slug)',
        is_published: 'eq.true',
        id: `neq.${outfit.id}`,
        aesthetic_id: `eq.${outfit.aesthetic_id}`,
        limit: 4,
      });
      related = relData || [];
    } else if (outfit.season) {
      const { data: relData } = await postgrestGet<Outfit[]>('outfits', {
        select: '*,aesthetic:aesthetics(id,name,slug)',
        is_published: 'eq.true',
        id: `neq.${outfit.id}`,
        season: `eq.${outfit.season}`,
        limit: 4,
      });
      related = relData || [];
    }

    return {
      outfit: {
        ...outfit,
        media: (outfit.media || []).sort((a, b) => a.display_order - b.display_order),
        items: (outfit.items || []).sort((a, b) => a.display_order - b.display_order),
        collections: (outfit.collection_outfits || [])
          .map((c) => c.collection)
          .filter((c): c is Collection => Boolean(c && c.is_published)),
      } as Outfit,
      related,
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
  if (isSupabaseConfigured) {
    return postgrestRpc<{ status: 'subscribed' | 'already_subscribed' | 'resubscribed' }>(
      'subscribe_newsletter',
      {
        p_email: payload.email,
        p_consent: payload.consent,
      }
    );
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
  if (isSupabaseConfigured) {
    return postgrestRpc<{ ok: boolean }>('submit_contact_message', {
      p_name: payload.name,
      p_email: payload.email,
      p_subject: payload.subject,
      p_message: payload.message,
    });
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
  if (isSupabaseConfigured) {
    try {
      await postgrestRpc('record_content_event', {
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
  if (isSupabaseConfigured) {
    const supabase = await getSupabaseClient();
    if (!supabase) return [];
    const { data, error } = await supabase.from('saved_outfits').select('outfit_id');
    if (error) throw new Error(error.message);
    return (data || []).map((r) => r.outfit_id);
  }
  const res = await fetchJson<{ outfits: Outfit[] }>('/api/saved');
  return res.outfits.map((o) => o.id);
}

export async function addUserSavedOutfit(outfitId: string, userId: string): Promise<void> {
  if (isSupabaseConfigured) {
    const supabase = await getSupabaseClient();
    if (!supabase) return;
    const { error } = await supabase.from('saved_outfits').upsert({ user_id: userId, outfit_id: outfitId });
    if (error) throw new Error(error.message);
    return;
  }
  await fetchJson('/api/saved', { method: 'POST', body: JSON.stringify({ outfit_id: outfitId }) });
}

export async function removeUserSavedOutfit(outfitId: string, userId: string): Promise<void> {
  if (isSupabaseConfigured) {
    const supabase = await getSupabaseClient();
    if (!supabase) return;
    const { error } = await supabase.from('saved_outfits').delete().eq('user_id', userId).eq('outfit_id', outfitId);
    if (error) throw new Error(error.message);
    return;
  }
  await fetchJson(`/api/saved/${encodeURIComponent(outfitId)}`, { method: 'DELETE' });
}
