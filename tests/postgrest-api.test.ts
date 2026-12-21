import { afterEach, describe, expect, it, vi } from 'vitest';

const MOCK_URL = 'https://example-ref.supabase.co';
const MOCK_ANON = 'anon-test-key';

async function loadApiWithSupabase() {
  vi.resetModules();
  vi.stubEnv('VITE_SUPABASE_URL', MOCK_URL);
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', MOCK_ANON);
  const api = await import('../src/services/api');
  return api;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('lightweight PostgREST public API layer', () => {
  it('sends apikey + Bearer auth headers for site_settings without cookies', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify([{ setting_key: 'brand_name', setting_value: 'THREADZZ' }]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const api = await loadApiWithSupabase();
    const settings = await api.fetchSiteSettings();

    expect(settings.brand_name).toBe('THREADZZ');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${MOCK_URL}/rest/v1/site_settings?select=setting_key%2Csetting_value`);
    const headers = init.headers as Record<string, string>;
    expect(headers.apikey).toBe(MOCK_ANON);
    expect(headers.Authorization).toBe(`Bearer ${MOCK_ANON}`);
    expect(init.credentials).toBeUndefined();
  });

  it('escapes array filters, sanitizes search, parses Content-Range, and clamps 416 pages', async () => {
    const calls: string[] = [];
    const fetchMock = vi.fn().mockImplementation((rawUrl: string) => {
      calls.push(rawUrl);
      const u = new URL(rawUrl);
      if (u.pathname.endsWith('/aesthetics')) {
        return Promise.resolve(
          new Response(JSON.stringify([{ id: 'aes-1', name: 'Streetwear', slug: 'streetwear' }]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        );
      }
      if (u.searchParams.get('select') === 'id,aesthetic_id,clothing_style,silhouette,colour_palette,season,occasion,gender_presentation') {
        return Promise.resolve(
          new Response(
            JSON.stringify([
              {
                id: 'o-1',
                aesthetic_id: 'aes-1',
                clothing_style: 'Outerwear',
                silhouette: 'Oversized',
                colour_palette: ['Black'],
                season: 'Winter',
                occasion: 'City',
                gender_presentation: 'Unisex',
              },
            ]),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );
      }
      // First outfits query returns 416 with total = 1
      if (u.searchParams.get('offset') === '24') {
        return Promise.resolve(
          new Response(JSON.stringify({ code: 'PGRST103', message: 'Requested range not satisfiable' }), {
            status: 416,
            headers: { 'Content-Type': 'application/json', 'Content-Range': '*/1' },
          })
        );
      }
      // Clamped retry returns page 1
      return Promise.resolve(
        new Response(JSON.stringify([{ id: 'o-1', title: 'Coat Study', is_published: true }]), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'Content-Range': '0-0/1' },
        })
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const api = await loadApiWithSupabase();
    const res = await api.fetchPublishedOutfits({
      aesthetic: 'streetwear',
      colour: 'Black',
      tag: 'winter',
      q: 'coat,(*)%\\"test',
      sort: 'most_saved',
      page: 3,
      limit: 12,
    });

    expect(res.total).toBe(1);
    expect(res.page).toBe(1);
    expect(res.totalPages).toBe(1);
    expect(res.outfits).toHaveLength(1);

    const pagedQuery = new URL(calls.find((c) => c.includes('offset=24')) || '');
    expect(pagedQuery.searchParams.get('aesthetic_id')).toBe('eq.aes-1');
    expect(pagedQuery.searchParams.get('colour_palette')).toBe('cs.{"Black"}');
    expect(pagedQuery.searchParams.get('tags')).toBe('cs.{"winter"}');
    expect(pagedQuery.searchParams.get('or')).toBe('(title.ilike.*coat test*,description.ilike.*coat test*)');
    expect(pagedQuery.searchParams.get('order')).toBe('save_count.desc,published_at.desc');
  });

  it('invokes public RPC endpoints and tolerates 204 No Content for telemetry', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: 'subscribed' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);

    const api = await loadApiWithSupabase();
    const sub = await api.subscribeNewsletter({ email: 'reader@example.com', consent: true });
    expect(sub.status).toBe('subscribed');
    expect(fetchMock.mock.calls[0][0]).toBe(`${MOCK_URL}/rest/v1/rpc/subscribe_newsletter`);
    expect(JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body))).toEqual({
      p_email: 'reader@example.com',
      p_consent: true,
    });

    await expect(api.recordContentEvent('outfit-123', 'outfit_view')).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[1][0]).toBe(`${MOCK_URL}/rest/v1/rpc/record_content_event`);
  });
});
