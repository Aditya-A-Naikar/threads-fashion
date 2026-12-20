import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SEED_AESTHETICS, SEED_COLLECTIONS, SEED_OUTFITS, SEED_SETTINGS } from './seedData.mjs';

export function createDatabase(dbPath) {
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  // Safely migrate legacy offscript.sqlite -> threads.sqlite if upgrading existing installation
  const legacyDbPath = path.join(dir, 'offscript.sqlite');
  if (path.basename(dbPath) === 'threads.sqlite' && !fs.existsSync(dbPath) && fs.existsSync(legacyDbPath)) {
    try {
      const legacy = new DatabaseSync(legacyDbPath);
      legacy.exec('PRAGMA wal_checkpoint(TRUNCATE);');
      legacy.close();
    } catch {
      // Proceed with direct file copy if checkpoint cannot run
    }
    fs.copyFileSync(legacyDbPath, dbPath);
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      display_name TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'reader' CHECK (role IN ('reader', 'admin')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS aesthetics (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      cover_image TEXT NOT NULL DEFAULT '',
      tags_json TEXT NOT NULL DEFAULT '[]',
      display_order INTEGER NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS outfits (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      cover_image TEXT NOT NULL DEFAULT '',
      aesthetic_id TEXT REFERENCES aesthetics(id) ON DELETE SET NULL,
      clothing_style TEXT NOT NULL DEFAULT '',
      silhouette TEXT NOT NULL DEFAULT '',
      colour_palette_json TEXT NOT NULL DEFAULT '[]',
      season TEXT NOT NULL DEFAULT 'All-Season' CHECK (season IN ('Spring', 'Summer', 'Autumn', 'Winter', 'All-Season')),
      occasion TEXT NOT NULL DEFAULT 'Everyday',
      gender_presentation TEXT NOT NULL DEFAULT 'Unisex' CHECK (gender_presentation IN ('Feminine', 'Masculine', 'Unisex')),
      tags_json TEXT NOT NULL DEFAULT '[]',
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 0,
      published_at TEXT,
      save_count INTEGER NOT NULL DEFAULT 0,
      seo_title TEXT NOT NULL DEFAULT '',
      seo_description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS outfit_media (
      id TEXT PRIMARY KEY,
      outfit_id TEXT NOT NULL REFERENCES outfits(id) ON DELETE CASCADE,
      image_url TEXT NOT NULL,
      alt_text TEXT NOT NULL DEFAULT '',
      display_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS outfit_items (
      id TEXT PRIMARY KEY,
      outfit_id TEXT NOT NULL REFERENCES outfits(id) ON DELETE CASCADE,
      item_category TEXT NOT NULL CHECK (item_category IN ('Top', 'Bottom', 'Outerwear', 'Footwear', 'Accessories', 'Bags', 'Jewellery', 'Eyewear', 'Headwear')),
      item_name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL DEFAULT '',
      external_url TEXT NOT NULL DEFAULT '',
      display_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS collections (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      cover_image TEXT NOT NULL DEFAULT '',
      chapter_number INTEGER NOT NULL DEFAULT 0,
      season TEXT NOT NULL DEFAULT '',
      colour_palette_json TEXT NOT NULL DEFAULT '[]',
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 0,
      display_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS collection_outfits (
      id TEXT PRIMARY KEY,
      collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
      outfit_id TEXT NOT NULL REFERENCES outfits(id) ON DELETE CASCADE,
      display_order INTEGER NOT NULL DEFAULT 0,
      UNIQUE (collection_id, outfit_id)
    );

    CREATE TABLE IF NOT EXISTS saved_outfits (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      outfit_id TEXT NOT NULL REFERENCES outfits(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (user_id, outfit_id)
    );

    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'unsubscribed')),
      consent_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'read', 'replied', 'archived')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS site_settings (
      id TEXT PRIMARY KEY,
      setting_key TEXT NOT NULL UNIQUE,
      setting_value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS content_events (
      id TEXT PRIMARY KEY,
      outfit_id TEXT REFERENCES outfits(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL CHECK (event_type IN ('outfit_view', 'pinterest_share', 'external_link_click', 'save_action')),
      anonymous_session_id TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS media_assets (
      id TEXT PRIMARY KEY,
      bucket_name TEXT NOT NULL,
      storage_path TEXT NOT NULL UNIQUE,
      public_url TEXT NOT NULL,
      alt_text TEXT NOT NULL DEFAULT '',
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      associated_entity_type TEXT NOT NULL DEFAULT 'general',
      associated_entity_id TEXT,
      is_public INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_outfits_pub ON outfits (is_published, published_at DESC);
    CREATE INDEX IF NOT EXISTS idx_outfits_aes ON outfits (aesthetic_id);
    CREATE INDEX IF NOT EXISTS idx_content_events_type ON content_events (outfit_id, event_type, created_at DESC);
  `);

  ensureAdditiveColumns(db);
  db.exec('CREATE INDEX IF NOT EXISTS idx_outfits_silhouette ON outfits (silhouette);');
  syncSeedsAndUpgrade(db);
  return db;
}

function ensureAdditiveColumns(db) {
  const outfitCols = db.prepare('PRAGMA table_info(outfits)').all().map((c) => c.name);
  if (!outfitCols.includes('silhouette')) {
    db.exec("ALTER TABLE outfits ADD COLUMN silhouette TEXT NOT NULL DEFAULT '';");
  }

  const colCols = db.prepare('PRAGMA table_info(collections)').all().map((c) => c.name);
  if (!colCols.includes('chapter_number')) {
    db.exec('ALTER TABLE collections ADD COLUMN chapter_number INTEGER NOT NULL DEFAULT 0;');
  }
  if (!colCols.includes('colour_palette_json')) {
    db.exec("ALTER TABLE collections ADD COLUMN colour_palette_json TEXT NOT NULL DEFAULT '[]';");
  }
}

function syncSeedsAndUpgrade(db) {
  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO site_settings (id, setting_key, setting_value) VALUES (?, ?, ?)'
  );
  for (const [key, val] of Object.entries(SEED_SETTINGS)) {
    insertSetting.run(crypto.randomUUID(), key, JSON.stringify(val));
  }

  // Migrate legacy OFFSCRIPT / THREADS / THREADZZZ branding values cleanly without overwriting social URLs or custom copy
  db.prepare(
    "UPDATE site_settings SET setting_value = ?, updated_at = datetime('now') WHERE setting_key IN ('brand_name', 'logo_text') AND setting_value IN (?, ?, ?)"
  ).run(JSON.stringify(SEED_SETTINGS.brand_name), JSON.stringify('OFFSCRIPT'), JSON.stringify('THREADZZZ'), JSON.stringify('THREADS'));

  db.prepare(
    "UPDATE site_settings SET setting_value = ?, updated_at = datetime('now') WHERE setting_key = 'about_intro' AND (setting_value LIKE '%OFFSCRIPT%' OR setting_value LIKE '%THREADZZZ%' OR setting_value LIKE '%THREADS %')"
  ).run(JSON.stringify(SEED_SETTINGS.about_intro));

  db.prepare(
    "UPDATE site_settings SET setting_value = ?, updated_at = datetime('now') WHERE setting_key = 'hero_metadata' AND setting_value LIKE '%ISSUE 04%'"
  ).run(JSON.stringify(SEED_SETTINGS.hero_metadata));

  db.prepare(
    "UPDATE site_settings SET setting_value = ?, updated_at = datetime('now') WHERE setting_key = 'featured_collection_slug' AND setting_value = ?"
  ).run(JSON.stringify(SEED_SETTINGS.featured_collection_slug), JSON.stringify('the-everyday-rotation'));

  // Upsert aesthetics
  const insAes = db.prepare(`
    INSERT OR IGNORE INTO aesthetics (id, name, slug, description, cover_image, tags_json, display_order, is_published)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const a of SEED_AESTHETICS) {
    insAes.run(
      a.id,
      a.name,
      a.slug,
      a.description,
      a.cover_image,
      JSON.stringify(a.tags),
      a.display_order,
      a.is_published ? 1 : 0
    );
  }

  // Reconcile outfits safely (never duplicates existing IDs)
  const existingOutfitIds = new Set(db.prepare('SELECT id FROM outfits').all().map((r) => r.id));
  const insOutfit = db.prepare(`
    INSERT OR IGNORE INTO outfits (
      id, title, slug, description, cover_image, aesthetic_id, clothing_style, silhouette,
      colour_palette_json, season, occasion, gender_presentation, tags_json,
      is_featured, is_published, published_at, save_count, seo_title, seo_description
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const updSeedOutfit = db.prepare(`
    UPDATE outfits
    SET silhouette = CASE WHEN silhouette = '' THEN ? ELSE silhouette END,
        seo_title = replace(replace(replace(seo_title, 'OFFSCRIPT', 'THREADZZ'), 'THREADZZZ', 'THREADZZ'), '| THREADS', '| THREADZZ'),
        seo_description = replace(replace(seo_description, 'OFFSCRIPT', 'THREADZZ'), 'THREADZZZ', 'THREADZZ')
    WHERE id = ?
  `);
  const insMedia = db.prepare(`
    INSERT INTO outfit_media (id, outfit_id, image_url, alt_text, display_order)
    VALUES (?, ?, ?, ?, ?)
  `);
  const insItem = db.prepare(`
    INSERT INTO outfit_items (id, outfit_id, item_category, item_name, description, image_url, external_url, display_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const o of SEED_OUTFITS) {
    if (existingOutfitIds.has(o.id)) {
      updSeedOutfit.run(o.silhouette || '', o.id);
      continue;
    }

    insOutfit.run(
      o.id,
      o.title,
      o.slug,
      o.description,
      o.cover_image,
      o.aesthetic_id,
      o.clothing_style,
      o.silhouette || '',
      JSON.stringify(o.colour_palette),
      o.season,
      o.occasion,
      o.gender_presentation,
      JSON.stringify(o.tags),
      o.is_featured ? 1 : 0,
      o.is_published ? 1 : 0,
      o.published_at,
      o.save_count,
      o.seo_title,
      o.seo_description
    );
    for (const m of o.media) {
      insMedia.run(crypto.randomUUID(), o.id, m.image_url, m.alt_text, m.display_order);
    }
    for (const it of o.items) {
      insItem.run(
        crypto.randomUUID(),
        o.id,
        it.item_category,
        it.item_name,
        it.description,
        it.image_url,
        it.external_url,
        it.display_order
      );
    }
  }

  // Upsert collections and fix legacy collection assignments once
  const existingColIds = new Set(db.prepare('SELECT id FROM collections').all().map((r) => r.id));
  const cityNightsMisplaced = db
    .prepare(
      "SELECT COUNT(*) AS count FROM collection_outfits WHERE collection_id = '33333333-3333-4333-8333-333333330003' AND outfit_id IN ('22222222-2222-4222-8222-222222220005', '22222222-2222-4222-8222-222222220006')"
    )
    .get().count;

  const insCol = db.prepare(`
    INSERT OR IGNORE INTO collections (
      id, title, slug, description, cover_image, chapter_number, season, colour_palette_json, is_featured, is_published, display_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const updExistingCol = db.prepare(`
    UPDATE collections
    SET chapter_number = CASE WHEN chapter_number = 0 THEN ? ELSE chapter_number END,
        colour_palette_json = CASE WHEN colour_palette_json = '[]' THEN ? ELSE colour_palette_json END,
        display_order = ?,
        is_featured = ?
    WHERE id = ?
  `);
  const insLink = db.prepare(`
    INSERT OR IGNORE INTO collection_outfits (id, collection_id, outfit_id, display_order)
    VALUES (?, ?, ?, ?)
  `);

  for (const c of SEED_COLLECTIONS) {
    if (existingColIds.has(c.id)) {
      updExistingCol.run(
        c.chapter_number,
        JSON.stringify(c.colour_palette || []),
        c.display_order,
        c.is_featured ? 1 : 0,
        c.id
      );
      if (cityNightsMisplaced > 0) {
        db.prepare(
          "UPDATE collections SET title = ?, slug = ?, description = ?, cover_image = ?, chapter_number = ?, season = ?, colour_palette_json = ?, updated_at = datetime('now') WHERE id = ?"
        ).run(c.title, c.slug, c.description, c.cover_image, c.chapter_number, c.season, JSON.stringify(c.colour_palette || []), c.id);
        db.prepare('DELETE FROM collection_outfits WHERE collection_id = ?').run(c.id);
        c.outfit_ids.forEach((outfitId, idx) => {
          insLink.run(crypto.randomUUID(), c.id, outfitId, idx + 1);
        });
      } else {
        const currentCount = db
          .prepare('SELECT COUNT(*) AS count FROM collection_outfits WHERE collection_id = ?')
          .get(c.id).count;
        if (currentCount < c.outfit_ids.length && currentCount === 0) {
          c.outfit_ids.forEach((outfitId, idx) => {
            insLink.run(crypto.randomUUID(), c.id, outfitId, idx + 1);
          });
        }
      }
      continue;
    }

    insCol.run(
      c.id,
      c.title,
      c.slug,
      c.description,
      c.cover_image,
      c.chapter_number,
      c.season,
      JSON.stringify(c.colour_palette || []),
      c.is_featured ? 1 : 0,
      c.is_published ? 1 : 0,
      c.display_order
    );
    c.outfit_ids.forEach((outfitId, idx) => {
      insLink.run(crypto.randomUUID(), c.id, outfitId, idx + 1);
    });
  }
}
