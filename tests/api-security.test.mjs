import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createThreadsServer } from '../server/index.mjs';
import { hashPassword } from '../server/auth.mjs';

function startTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'threads-test-'));
  const dbPath = path.join(tmpDir, 'test.sqlite');
  const uploadsDir = path.join(tmpDir, 'uploads');
  const { server, db } = createThreadsServer({
    dbPath,
    uploadsDir,
    sessionSecret: crypto.randomBytes(32).toString('hex'),
  });

  // Seed one test admin user strictly inside isolated test DB
  const adminId = crypto.randomUUID();
  const adminEmail = 'test-admin@threads.local';
  const adminPass = 'EditorialTestPass!2026';
  db.prepare('INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)').run(
    adminId,
    adminEmail,
    hashPassword(adminPass)
  );
  db.prepare("INSERT INTO profiles (id, display_name, role) VALUES (?, 'Test Editor', 'admin')").run(adminId);

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        adminEmail,
        adminPass,
        cleanup: () => {
          server.close();
          fs.rmSync(tmpDir, { recursive: true, force: true });
        },
      });
    });
  });
}

test('Public visibility, RLS-parity, and privilege escalation prevention', async () => {
  const ctx = await startTestServer();
  try {
    // 1. Public outfits list never returns draft outfits AND all seed images resolve on disk
    const listRes = await fetch(`${ctx.baseUrl}/api/outfits?limit=48`);
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    assert.ok(listData.total >= 50);
    assert.ok(Array.isArray(listData.facets.silhouettes) && listData.facets.silhouettes.includes('Longline Overcoat'));
    assert.equal(
      listData.outfits.some((o) => o.is_published === false),
      false,
      'Draft outfits must not appear in public listing'
    );
    const listPage2 = await (await fetch(`${ctx.baseUrl}/api/outfits?limit=48&page=2`)).json();
    const allPublicOutfits = [...listData.outfits, ...listPage2.outfits];
    assert.equal(
      allPublicOutfits.some((o) => o.is_published === false),
      false,
      'Draft outfits must not appear on any page of public listing'
    );
    for (const o of allPublicOutfits) {
      const diskPath = path.join(process.cwd(), 'public', o.cover_image.replace(/^\//, ''));
      assert.equal(fs.existsSync(diskPath), true, `Missing outfit image: ${o.cover_image}`);
    }

    // Verify silhouette query filtering works
    const silRes = await fetch(`${ctx.baseUrl}/api/outfits?silhouette=${encodeURIComponent('Longline Overcoat')}`);
    assert.equal(silRes.status, 200);
    const silData = await silRes.json();
    assert.ok(silData.outfits.length >= 4);
    assert.equal(silData.outfits.every((o) => o.silhouette === 'Longline Overcoat'), true);

    // 2. Direct slug lookup for unpublished draft returns 404
    const draftRes = await fetch(`${ctx.baseUrl}/api/outfits/wool-overcoat-heather-track-fleece-draft`);
    assert.equal(draftRes.status, 404);

    // 3. Unauthenticated admin requests return 401
    for (const protectedPath of [
      '/api/admin/overview',
      '/api/admin/outfits',
      '/api/admin/newsletter',
      '/api/admin/messages',
    ]) {
      const res = await fetch(`${ctx.baseUrl}${protectedPath}`);
      assert.equal(res.status, 401, `${protectedPath} must reject anonymous access`);
    }

    // 4. Reader registration ignores client role escalation and receives 403 on admin routes
    const regRes = await fetch(`${ctx.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'reader@example.com',
        password: 'ReaderPassword123',
        display_name: 'Reader',
        role: 'admin',
      }),
    });
    assert.equal(regRes.status, 201);
    const regData = await regRes.json();
    assert.equal(regData.user.role, 'reader');
    const readerCookie = regRes.headers.get('set-cookie')?.split(';')[0];
    assert.ok(readerCookie);

    const escalatedRes = await fetch(`${ctx.baseUrl}/api/admin/overview`, {
      headers: { Cookie: readerCookie },
    });
    assert.equal(escalatedRes.status, 403);
  } finally {
    ctx.cleanup();
  }
});

test('Newsletter, Contact, Events, and Admin CRUD + Image Upload Validation', async () => {
  const ctx = await startTestServer();
  try {
    // Newsletter validation & duplicate handling
    const badConsent = await fetch(`${ctx.baseUrl}/api/newsletter`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'fan@example.com', consent: false }),
    });
    assert.equal(badConsent.status, 400);

    const sub1 = await fetch(`${ctx.baseUrl}/api/newsletter`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'Fan@Example.com', consent: true }),
    });
    assert.equal(sub1.status, 201);
    assert.equal((await sub1.json()).status, 'subscribed');

    const subDup = await fetch(`${ctx.baseUrl}/api/newsletter`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'fan@example.com', consent: true }),
    });
    assert.equal(subDup.status, 200);
    assert.equal((await subDup.json()).status, 'already_subscribed');

    // Contact submission
    const contactRes = await fetch(`${ctx.baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Maya',
        email: 'maya@example.com',
        subject: 'Editorial pitch',
        message: 'Sharing an autumn knitwear lookbook idea.',
      }),
    });
    assert.equal(contactRes.status, 201);

    // Admin login
    const loginRes = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: ctx.adminEmail, password: ctx.adminPass }),
    });
    assert.equal(loginRes.status, 200);
    const adminCookie = loginRes.headers.get('set-cookie')?.split(';')[0];
    assert.ok(adminCookie);

    // Admin can view subscribers & messages
    const msgsRes = await fetch(`${ctx.baseUrl}/api/admin/messages`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(msgsRes.status, 200);
    const msgsData = await msgsRes.json();
    assert.equal(msgsData.messages.length, 1);
    assert.equal(msgsData.messages[0].email, 'maya@example.com');

    // Admin rejects spoofed image upload bytes
    const badUpload = await fetch(`${ctx.baseUrl}/api/admin/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        bucket: 'outfit-covers',
        mime_type: 'image/png',
        data_base64: Buffer.from('NOT_A_REAL_PNG_FILE_CONTENT').toString('base64'),
      }),
    });
    assert.equal(badUpload.status, 400);

    // Admin accepts genuine minimal PNG header & uploads cleanly
    const pngHeader = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    ]);
    const goodUpload = await fetch(`${ctx.baseUrl}/api/admin/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        bucket: 'outfit-covers',
        mime_type: 'image/png',
        alt_text: 'Test PNG cover',
        data_base64: pngHeader.toString('base64'),
      }),
    });
    assert.equal(goodUpload.status, 201);
    const uploadedAsset = (await goodUpload.json()).asset;
    assert.ok(uploadedAsset.public_url.startsWith('/uploads/outfit-covers/'));

    // Admin CRUD: create -> publish -> verify public -> delete
    const createRes = await fetch(`${ctx.baseUrl}/api/admin/outfits`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        title: 'Structured Blazer & Wide Track Pant',
        slug: 'structured-blazer-wide-track-pant',
        description: 'Editorial test fit.',
        cover_image: uploadedAsset.public_url,
        season: 'Autumn',
        gender_presentation: 'Unisex',
        is_published: true,
        items: [
          {
            item_category: 'Outerwear',
            item_name: 'Double-breasted charcoal blazer',
            description: 'Relaxed shoulder.',
            external_url: 'https://example.org/reference',
          },
        ],
      }),
    });
    assert.equal(createRes.status, 201);
    const createdOutfit = (await createRes.json()).outfit;

    const publicCheck = await fetch(`${ctx.baseUrl}/api/outfits/structured-blazer-wide-track-pant`);
    assert.equal(publicCheck.status, 200);

    const delRes = await fetch(`${ctx.baseUrl}/api/admin/outfits/${createdOutfit.id}`, {
      method: 'DELETE',
      headers: { Cookie: adminCookie },
    });
    assert.equal(delRes.status, 200);

    const afterDelCheck = await fetch(`${ctx.baseUrl}/api/outfits/structured-blazer-wide-track-pant`);
    assert.equal(afterDelCheck.status, 404);

    // Verify all 12 aesthetics, 11 collections, curation rules, and settings resolve cleanly
    const aesRes = await fetch(`${ctx.baseUrl}/api/aesthetics`);
    assert.equal(aesRes.status, 200);
    const aesData = await aesRes.json();
    assert.equal(aesData.aesthetics.length, 12);
    for (const a of aesData.aesthetics) {
      const diskPath = path.join(process.cwd(), 'public', a.cover_image.replace(/^\//, ''));
      assert.equal(fs.existsSync(diskPath), true, `Missing aesthetic cover: ${a.cover_image}`);
    }

    const colRes = await fetch(`${ctx.baseUrl}/api/collections`);
    assert.equal(colRes.status, 200);
    const colData = await colRes.json();
    assert.equal(colData.collections.length, 11);
    const bySlug = Object.fromEntries(colData.collections.map((c) => [c.slug, c]));

    // Verify all 11 collections exist and resolve covers + cohesive outfit counts
    for (const c of colData.collections) {
      const diskPath = path.join(process.cwd(), 'public', c.cover_image.replace(/^\//, ''));
      assert.equal(fs.existsSync(diskPath), true, `Missing collection cover: ${c.cover_image}`);
      assert.ok(c.chapter_number >= 1, `Collection ${c.slug} missing chapter_number`);
      assert.ok(c.outfit_count >= 6, `Collection ${c.slug} has only ${c.outfit_count} outfits`);
    }

    assert.ok(bySlug['city-nights'].outfit_count >= 8, 'City Nights requires >= 8 outfits');
    const citySlugs = new Set(bySlug['city-nights'].outfits.map((o) => o.slug));
    assert.equal(citySlugs.has('ivory-tie-knit-charcoal-pleated-mini'), false, 'Daytime cardigan must not be in City Nights');
    assert.equal(citySlugs.has('oatmeal-cashmere-wide-slate-suiting'), false, 'Daytime beige cashmere knit must not be in City Nights');

    assert.ok(bySlug['back-to-campus-fits'].outfit_count >= 8, 'Back-to-Campus Fits requires >= 8 outfits');
    const campusSlugs = new Set(bySlug['back-to-campus-fits'].outfits.map((o) => o.slug));
    assert.equal(campusSlugs.has('ivory-tie-knit-charcoal-pleated-mini'), true, 'Daytime cardigan reassigned to Back-to-Campus');
    assert.equal(campusSlugs.has('oatmeal-cashmere-wide-slate-suiting'), true, 'Daytime beige cashmere reassigned to Back-to-Campus');
    assert.equal(campusSlugs.has('striped-poplin-ecru-morning-uniform'), false, 'Flat-lay must not pad Back-to-Campus count');

    assert.ok(bySlug['the-outerwear-edit'].outfit_count >= 12, 'The Outerwear Edit requires >= 12 outfits');

    const settingsRes = await fetch(`${ctx.baseUrl}/api/settings`);
    assert.equal(settingsRes.status, 200);
    const settingsData = await settingsRes.json();
    assert.equal(settingsData.settings.brand_name, 'THREADZZ');
    assert.equal(settingsData.settings.pinterest_url, '');

    // Record Pinterest share & save events and verify studio overview telemetry
    const firstOutfit = (await (await fetch(`${ctx.baseUrl}/api/outfits?limit=1`)).json()).outfits[0];
    const evt1 = await fetch(`${ctx.baseUrl}/api/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ outfit_id: firstOutfit.id, event_type: 'pinterest_share' }),
    });
    assert.equal(evt1.status, 201);

    const evt2 = await fetch(`${ctx.baseUrl}/api/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ outfit_id: firstOutfit.id, event_type: 'save_action' }),
    });
    assert.equal(evt2.status, 201);

    const overviewRes = await fetch(`${ctx.baseUrl}/api/admin/overview`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(overviewRes.status, 200);
    const overviewData = await overviewRes.json();
    assert.equal(overviewData.metrics.published_outfits, 53);
    assert.equal(overviewData.metrics.published_collections, 11);
    assert.equal(overviewData.metrics.draft_outfits, 1);
    assert.equal(overviewData.metrics.pinterest_shares, 1);
    assert.equal(overviewData.metrics.save_events, 1);

    // Admin updates site settings (e.g. Pinterest URL) & then logs out
    const updateSettingsRes = await fetch(`${ctx.baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ settings: { pinterest_url: 'https://www.pinterest.com/example/' } }),
    });
    assert.equal(updateSettingsRes.status, 200);
    assert.equal((await updateSettingsRes.json()).settings.pinterest_url, 'https://www.pinterest.com/example/');

    const logoutRes = await fetch(`${ctx.baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: adminCookie },
    });
    assert.equal(logoutRes.status, 200);
    assert.ok(logoutRes.headers.get('set-cookie')?.includes('Max-Age=0'));

    // Regression checks: malformed URL encoding, non-object JSON body, malformed settings URL/email
    const badUriRes = await fetch(`${ctx.baseUrl}/api/outfits/%E0%A4%A`);
    assert.equal(badUriRes.status, 400);

    const badJsonShape = await fetch(`${ctx.baseUrl}/api/newsletter`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(['not', 'an', 'object']),
    });
    assert.equal(badJsonShape.status, 400);

    const badSocialUrl = await fetch(`${ctx.baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ settings: { pinterest_url: 'javascript:alert(1)' } }),
    });
    assert.equal(badSocialUrl.status, 400);

    const badEmptyProtocol = await fetch(`${ctx.baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ settings: { pinterest_url: 'https://' } }),
    });
    assert.equal(badEmptyProtocol.status, 400);

    const badContactEmail = await fetch(`${ctx.baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ settings: { contact_email: 'not-an-email' } }),
    });
    assert.equal(badContactEmail.status, 400);

    const badJsCover = await fetch(`${ctx.baseUrl}/api/admin/outfits`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ title: 'Unsafe Cover', slug: 'unsafe-cover', cover_image: 'javascript:alert(1)' }),
    });
    assert.equal(badJsCover.status, 400);

    const badProtoRelCover = await fetch(`${ctx.baseUrl}/api/admin/collections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ title: 'Unsafe Col', slug: 'unsafe-col', cover_image: '//evil.example/x.jpg' }),
    });
    assert.equal(badProtoRelCover.status, 400);

    const badNonStringSetting = await fetch(`${ctx.baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ settings: { brand_name: 12345 } }),
    });
    assert.equal(badNonStringSetting.status, 400);

    // Preserve requested ordering for ?ids= lookup
    const orderedIds = [
      '22222222-2222-4222-8222-222222220003',
      '22222222-2222-4222-8222-222222220001',
      '22222222-2222-4222-8222-222222220002',
    ];
    const idsRes = await fetch(`${ctx.baseUrl}/api/outfits?ids=${orderedIds.join(',')}`);
    assert.equal(idsRes.status, 200);
    const idsData = await idsRes.json();
    assert.deepEqual(idsData.outfits.map((o) => o.id), orderedIds);

    // Massive payload returns clean HTTP 413 instead of TCP socket reset
    const massiveRes = await fetch(`${ctx.baseUrl}/api/newsletter`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: `{"email":"${'a'.repeat(16 * 1024 * 1024)}"}`,
    });
    assert.equal(massiveRes.status, 413);

    // Private routes send Cache-Control: no-store
    const authMeRes = await fetch(`${ctx.baseUrl}/api/auth/me`, { headers: { Cookie: adminCookie } });
    assert.equal(authMeRes.status, 200);
    assert.equal(authMeRes.headers.get('cache-control'), 'no-store');

    const adminOverviewRes = await fetch(`${ctx.baseUrl}/api/admin/overview`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(adminOverviewRes.status, 200);
    assert.equal(adminOverviewRes.headers.get('cache-control'), 'no-store');

    // CSRF Origin checks reject cross-origin and null-origin mutating requests
    const csrfSettings = await fetch(`${ctx.baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
        Origin: 'https://evil.example',
      },
      body: JSON.stringify({ settings: { tagline: 'hijacked' } }),
    });
    assert.equal(csrfSettings.status, 403);

    const csrfNullOrigin = await fetch(`${ctx.baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: adminCookie, Origin: 'null' },
    });
    assert.equal(csrfNullOrigin.status, 403);

    const sameOriginSettings = await fetch(`${ctx.baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
        Origin: ctx.baseUrl,
      },
      body: JSON.stringify({ settings: { tagline: 'Your style. Your rules. No repeats.' } }),
    });
    assert.equal(sameOriginSettings.status, 200);

    // Save-count dedupe: repeated same-session save_action within 60s only increments once
    const secondOutfit = (await (await fetch(`${ctx.baseUrl}/api/outfits?limit=2`)).json()).outfits[1];
    const baselineSaves = secondOutfit.save_count;
    await fetch(`${ctx.baseUrl}/api/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        outfit_id: secondOutfit.id,
        event_type: 'save_action',
        anonymous_session_id: 'dedupe-sess-1',
      }),
    });
    await fetch(`${ctx.baseUrl}/api/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        outfit_id: secondOutfit.id,
        event_type: 'save_action',
        anonymous_session_id: 'dedupe-sess-1',
      }),
    });
    const afterDupSaves = (await (await fetch(`${ctx.baseUrl}/api/outfits/${secondOutfit.slug}`)).json())
      .outfit.save_count;
    assert.equal(afterDupSaves, baselineSaves + 1, 'Duplicate save_action within 60s must not inflate save_count');

    // Also blocks rapid IP inflation when session ID is rotated/omitted
    await fetch(`${ctx.baseUrl}/api/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        outfit_id: secondOutfit.id,
        event_type: 'save_action',
        anonymous_session_id: 'dedupe-sess-rotated',
      }),
    });
    const afterRotatedSaves = (await (await fetch(`${ctx.baseUrl}/api/outfits/${secondOutfit.slug}`)).json())
      .outfit.save_count;
    assert.equal(
      afterRotatedSaves,
      baselineSaves + 1,
      'Rapid rotated-session save_action from same IP within 60s must not inflate save_count'
    );
  } finally {
    ctx.cleanup();
  }
});

test('Additive database upgrade preserves custom social settings and moves daytime City Nights items', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'threads-upgrade-'));
  const legacyPath = path.join(tmpDir, 'offscript.sqlite');
  const newPath = path.join(tmpDir, 'threads.sqlite');
  try {
    // Build minimal phase-1 sqlite state before launching createThreadsServer on threads.sqlite
    const oldDb = new DatabaseSync(legacyPath);
    oldDb.exec(`
      CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
      CREATE TABLE profiles (id TEXT PRIMARY KEY, display_name TEXT NOT NULL DEFAULT '', role TEXT NOT NULL DEFAULT 'reader', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
      CREATE TABLE aesthetics (id TEXT PRIMARY KEY, name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, description TEXT NOT NULL DEFAULT '', cover_image TEXT NOT NULL DEFAULT '', tags_json TEXT NOT NULL DEFAULT '[]', display_order INTEGER NOT NULL DEFAULT 0, is_published INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
      CREATE TABLE outfits (id TEXT PRIMARY KEY, title TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, description TEXT NOT NULL DEFAULT '', cover_image TEXT NOT NULL DEFAULT '', aesthetic_id TEXT, clothing_style TEXT NOT NULL DEFAULT '', colour_palette_json TEXT NOT NULL DEFAULT '[]', season TEXT NOT NULL DEFAULT 'All-Season', occasion TEXT NOT NULL DEFAULT 'Everyday', gender_presentation TEXT NOT NULL DEFAULT 'Unisex', tags_json TEXT NOT NULL DEFAULT '[]', is_featured INTEGER NOT NULL DEFAULT 0, is_published INTEGER NOT NULL DEFAULT 0, published_at TEXT, save_count INTEGER NOT NULL DEFAULT 0, seo_title TEXT NOT NULL DEFAULT '', seo_description TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
      CREATE TABLE collections (id TEXT PRIMARY KEY, title TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, description TEXT NOT NULL DEFAULT '', cover_image TEXT NOT NULL DEFAULT '', season TEXT NOT NULL DEFAULT '', is_featured INTEGER NOT NULL DEFAULT 0, is_published INTEGER NOT NULL DEFAULT 0, display_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
      CREATE TABLE collection_outfits (id TEXT PRIMARY KEY, collection_id TEXT NOT NULL, outfit_id TEXT NOT NULL, display_order INTEGER NOT NULL DEFAULT 0, UNIQUE (collection_id, outfit_id));
      CREATE TABLE site_settings (id TEXT PRIMARY KEY, setting_key TEXT NOT NULL UNIQUE, setting_value TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT (datetime('now')));
    `);
    oldDb.prepare("INSERT INTO site_settings (id, setting_key, setting_value) VALUES ('s1', 'brand_name', '\"OFFSCRIPT\"')").run();
    oldDb.prepare("INSERT INTO site_settings (id, setting_key, setting_value) VALUES ('s2', 'pinterest_url', '\"https://pinterest.com/customthreads\"')").run();
    oldDb.prepare("INSERT INTO outfits (id, title, slug, is_published) VALUES ('22222222-2222-4222-8222-222222220005', 'Ivory', 'ivory-tie-knit-charcoal-pleated-mini', 1)").run();
    oldDb.prepare("INSERT INTO collections (id, title, slug, is_published, display_order) VALUES ('33333333-3333-4333-8333-333333330003', 'City Nights', 'city-nights', 1, 3)").run();
    oldDb.prepare("INSERT INTO collection_outfits (id, collection_id, outfit_id, display_order) VALUES ('l1', '33333333-3333-4333-8333-333333330003', '22222222-2222-4222-8222-222222220005', 1)").run();
    oldDb.close();

    const { server } = createThreadsServer({
      dbPath: newPath,
      uploadsDir: path.join(tmpDir, 'uploads'),
      sessionSecret: crypto.randomBytes(32).toString('hex'),
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    try {
      const settings = (await (await fetch(`${baseUrl}/api/settings`)).json()).settings;
      assert.equal(settings.brand_name, 'THREADZZ');
      assert.equal(settings.pinterest_url, 'https://pinterest.com/customthreads');

      const city = (await (await fetch(`${baseUrl}/api/collections/city-nights`)).json()).collection;
      assert.ok(city.outfit_count >= 8);
      assert.equal(city.outfits.some((o) => o.slug === 'ivory-tie-knit-charcoal-pleated-mini'), false);

      const cols = (await (await fetch(`${baseUrl}/api/collections`)).json()).collections;
      assert.equal(cols.length, 11);
    } finally {
      server.close();
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
