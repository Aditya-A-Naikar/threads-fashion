import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { createDatabase } from './db.mjs';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  getAuthenticatedUser,
  hashPassword,
  resolveSessionSecret,
  signSessionToken,
  verifyPassword,
} from './auth.mjs';

const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ALLOWED_BUCKETS = new Set([
  'outfit-covers',
  'outfit-gallery',
  'aesthetic-covers',
  'collection-covers',
  'supporting-media',
]);
const ALLOWED_SEASONS = new Set(['Spring', 'Summer', 'Autumn', 'Winter', 'All-Season']);
const ALLOWED_GENDERS = new Set(['Feminine', 'Masculine', 'Unisex']);
const ALLOWED_ITEM_CATEGORIES = new Set([
  'Top',
  'Bottom',
  'Outerwear',
  'Footwear',
  'Accessories',
  'Bags',
  'Jewellery',
  'Eyewear',
  'Headwear',
]);
const ALLOWED_EVENT_TYPES = new Set([
  'outfit_view',
  'pinterest_share',
  'external_link_click',
  'save_action',
]);
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

function parseJsonSafe(str, fallback = []) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function isValidImageMagic(buf, mimeType) {
  if (!buf || buf.length < 12) return false;
  if (mimeType === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mimeType === 'image/webp') {
    return buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  return false;
}

function extensionForMime(mimeType) {
  if (mimeType === 'image/jpeg') return 'jpg';
  if (mimeType === 'image/png') return 'png';
  if (mimeType === 'image/webp') return 'webp';
  return null;
}

function isValidHttpUrl(raw) {
  if (typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isSafeImageUrl(raw) {
  if (raw === undefined || raw === null) return true;
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  return isValidHttpUrl(trimmed);
}

function safeDecodeSegment(raw) {
  try {
    return decodeURIComponent(raw);
  } catch {
    const err = new Error('Malformed URL encoding');
    err.status = 400;
    throw err;
  }
}

export function createThreadsServer(options = {}) {
  const dbPath = options.dbPath || process.env.THREADS_DB_PATH || process.env.OFFSCRIPT_DB_PATH || './data/threads.sqlite';
  const uploadsDir = path.resolve(options.uploadsDir || process.env.THREADS_UPLOADS_DIR || process.env.OFFSCRIPT_UPLOADS_DIR || './uploads');
  const sessionSecret = options.sessionSecret || resolveSessionSecret(path.dirname(dbPath));
  const db = createDatabase(dbPath);

  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  // Sliding-window in-memory rate limiter for public write endpoints & login (bounded memory)
  const rateBuckets = new Map();
  function checkRateLimit(key, limit, windowMs) {
    const now = Date.now();
    if (rateBuckets.size > 5000) {
      for (const [k, entry] of rateBuckets.entries()) {
        const fresh = entry.ts.filter((ts) => now - ts < entry.windowMs);
        if (fresh.length === 0) rateBuckets.delete(k);
        else rateBuckets.set(key === k ? key : k, { ts: fresh, windowMs: entry.windowMs });
      }
    }
    const existing = rateBuckets.get(key);
    const list = (existing ? existing.ts : []).filter((ts) => now - ts < windowMs);
    if (list.length >= limit) {
      rateBuckets.set(key, { ts: list, windowMs });
      return false;
    }
    list.push(now);
    rateBuckets.set(key, { ts: list, windowMs });
    return true;
  }

  function sendJson(res, status, data, headers = {}) {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      ...headers,
    });
    res.end(JSON.stringify(data));
  }

  async function readJsonBody(req, maxBytes = 15 * 1024 * 1024) {
    return new Promise((resolve, reject) => {
      let size = 0;
      let tooLarge = false;
      const chunks = [];
      req.on('data', (chunk) => {
        if (tooLarge) return;
        size += chunk.length;
        if (size > maxBytes) {
          tooLarge = true;
          chunks.length = 0;
          reject(Object.assign(new Error('Request payload too large'), { status: 413 }));
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        if (tooLarge) return;
        if (chunks.length === 0) return resolve({});
        try {
          const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return reject(Object.assign(new Error('JSON body must be an object'), { status: 400 }));
          }
          resolve(parsed);
        } catch {
          reject(Object.assign(new Error('Invalid JSON payload'), { status: 400 }));
        }
      });
      req.on('error', (err) => {
        if (!tooLarge) reject(err);
      });
    });
  }

  function formatAesthetic(row, includeCounts = true) {
    let outfitCount = 0;
    if (includeCounts) {
      const cnt = db
        .prepare('SELECT COUNT(*) AS count FROM outfits WHERE aesthetic_id = ? AND is_published = 1')
        .get(row.id);
      outfitCount = cnt?.count ?? 0;
    }
    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      description: row.description,
      cover_image: row.cover_image,
      tags: parseJsonSafe(row.tags_json, []),
      display_order: row.display_order,
      is_published: Boolean(row.is_published),
      outfit_count: outfitCount,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  function formatOutfit(row, includeRelations = false) {
    const aesthetic = row.aesthetic_id
      ? db
          .prepare('SELECT id, name, slug, is_published FROM aesthetics WHERE id = ?')
          .get(row.aesthetic_id)
      : null;

    const base = {
      id: row.id,
      title: row.title,
      slug: row.slug,
      description: row.description,
      cover_image: row.cover_image,
      aesthetic_id: row.aesthetic_id,
      aesthetic: aesthetic
        ? { id: aesthetic.id, name: aesthetic.name, slug: aesthetic.slug, is_published: Boolean(aesthetic.is_published) }
        : null,
      clothing_style: row.clothing_style,
      silhouette: row.silhouette || '',
      colour_palette: parseJsonSafe(row.colour_palette_json, []),
      season: row.season,
      occasion: row.occasion,
      gender_presentation: row.gender_presentation,
      tags: parseJsonSafe(row.tags_json, []),
      is_featured: Boolean(row.is_featured),
      is_published: Boolean(row.is_published),
      published_at: row.published_at,
      save_count: row.save_count,
      seo_title: row.seo_title,
      seo_description: row.seo_description,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };

    if (includeRelations) {
      base.media = db
        .prepare('SELECT id, outfit_id, image_url, alt_text, display_order, created_at FROM outfit_media WHERE outfit_id = ? ORDER BY display_order ASC')
        .all(row.id);
      base.items = db
        .prepare('SELECT id, outfit_id, item_category, item_name, description, image_url, external_url, display_order FROM outfit_items WHERE outfit_id = ? ORDER BY display_order ASC')
        .all(row.id);
      base.collections = db
        .prepare(
          `SELECT c.id, c.title, c.slug, c.season
           FROM collections c
           JOIN collection_outfits co ON co.collection_id = c.id
           WHERE co.outfit_id = ? AND c.is_published = 1
           ORDER BY c.display_order ASC`
        )
        .all(row.id);
      base.collection_ids = db
        .prepare('SELECT collection_id FROM collection_outfits WHERE outfit_id = ? ORDER BY display_order ASC')
        .all(row.id)
        .map((c) => c.collection_id);
    }

    return base;
  }

  function formatCollection(row, onlyPublishedOutfits = true) {
    const outfitRows = db
      .prepare(
        `SELECT o.*
         FROM outfits o
         JOIN collection_outfits co ON co.outfit_id = o.id
         WHERE co.collection_id = ? ${onlyPublishedOutfits ? 'AND o.is_published = 1' : ''}
         ORDER BY co.display_order ASC`
      )
      .all(row.id);

    return {
      id: row.id,
      title: row.title,
      slug: row.slug,
      description: row.description,
      cover_image: row.cover_image,
      chapter_number: Number(row.chapter_number || row.display_order || 1),
      season: row.season,
      colour_palette: parseJsonSafe(row.colour_palette_json, []),
      is_featured: Boolean(row.is_featured),
      is_published: Boolean(row.is_published),
      display_order: row.display_order,
      outfit_count: outfitRows.length,
      outfits: outfitRows.map((o) => formatOutfit(o, false)),
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  function getSettingsObject() {
    const rows = db.prepare('SELECT setting_key, setting_value FROM site_settings').all();
    const out = {};
    for (const r of rows) {
      out[r.setting_key] = parseJsonSafe(r.setting_value, r.setting_value);
    }
    return out;
  }

  function requireAuth(req, res) {
    const user = getAuthenticatedUser(req, db, sessionSecret);
    if (!user) {
      sendJson(res, 401, { error: 'Authentication required' });
      return null;
    }
    return user;
  }

  function requireAdmin(req, res) {
    const user = requireAuth(req, res);
    if (!user) return null;
    if (user.role !== 'admin') {
      sendJson(res, 403, { error: 'Administrator privileges required' });
      return null;
    }
    return user;
  }

  function serveUploadedFile(res, pathname) {
    const rel = pathname.replace(/^\/uploads\//, '');
    const segments = rel.split('/').filter(Boolean);
    if (segments.length !== 2 || !ALLOWED_BUCKETS.has(segments[0])) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const safeFile = path.basename(segments[1]);
    const fullPath = path.resolve(uploadsDir, segments[0], safeFile);
    if (!fullPath.startsWith(`${uploadsDir}${path.sep}`) || !fs.existsSync(fullPath)) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(safeFile).toLowerCase();
    const contentType =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=31536000, immutable',
    });
    fs.createReadStream(fullPath).pipe(res);
  }

  const server = http.createServer(async (req, res) => {
    const host = req.headers.host || 'localhost';
    let url;
    try {
      url = new URL(req.url || '/', `http://${host}`);
    } catch {
      return sendJson(res, 400, { error: 'Invalid request URL' });
    }
    const pathname = url.pathname;
    const method = req.method || 'GET';
    const clientIp = req.socket.remoteAddress || 'unknown';

    if (method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (pathname.startsWith('/uploads/') && method === 'GET') {
      serveUploadedFile(res, pathname);
      return;
    }

    try {
      const isPrivatePath =
        pathname.startsWith('/api/auth/') ||
        pathname.startsWith('/api/admin/') ||
        pathname === '/api/saved' ||
        pathname.startsWith('/api/saved/');

      if (isPrivatePath) {
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Pragma', 'no-cache');
      }

      const isMutating =
        method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';
      if (isPrivatePath && isMutating && req.headers.origin) {
        let originHost = '';
        try {
          originHost = new URL(req.headers.origin).host.toLowerCase();
        } catch {
          return sendJson(res, 403, { error: 'Invalid Origin header' });
        }
        const reqHost = String(req.headers.host || '').toLowerCase();
        const isProd = process.env.NODE_ENV === 'production';
        const allowedDevOrigins = new Set(['localhost:5173', '127.0.0.1:5173']);
        if (originHost !== reqHost && (isProd || !allowedDevOrigins.has(originHost))) {
          return sendJson(res, 403, { error: 'Cross-origin request rejected' });
        }
      }

      // Health check
      if (pathname === '/api/health' && method === 'GET') {
        return sendJson(res, 200, { ok: true, mode: 'local-sqlite' });
      }

      // -----------------------------------------------------------------------
      // AUTHENTICATION ENDPOINTS
      // -----------------------------------------------------------------------
      if (pathname === '/api/auth/me' && method === 'GET') {
        const user = getAuthenticatedUser(req, db, sessionSecret);
        return sendJson(res, 200, { user });
      }

      if (pathname === '/api/auth/login' && method === 'POST') {
        if (!checkRateLimit(`login:${clientIp}`, 15, 60_000)) {
          return sendJson(res, 429, { error: 'Too many sign-in attempts. Please wait a minute.' });
        }
        const body = await readJsonBody(req);
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        if (!EMAIL_RE.test(email) || !password) {
          return sendJson(res, 400, { error: 'Valid email and password are required.' });
        }
        const row = db
          .prepare(
            `SELECT u.id, u.email, u.password_hash, p.display_name, p.role
             FROM users u
             JOIN profiles p ON p.id = u.id
             WHERE u.email = ?`
          )
          .get(email);
        if (!row || !verifyPassword(password, row.password_hash)) {
          return sendJson(res, 401, { error: 'Invalid email or password.' });
        }
        const token = signSessionToken(row.id, sessionSecret);
        return sendJson(
          res,
          200,
          {
            user: {
              id: row.id,
              email: row.email,
              display_name: row.display_name,
              role: row.role,
            },
          },
          { 'Set-Cookie': buildSessionCookie(token, process.env.NODE_ENV === 'production') }
        );
      }

      if (pathname === '/api/auth/logout' && method === 'POST') {
        return sendJson(
          res,
          200,
          { ok: true },
          { 'Set-Cookie': buildClearSessionCookie(process.env.NODE_ENV === 'production') }
        );
      }

      // Optional reader registration (NEVER grants admin role)
      if (pathname === '/api/auth/register' && method === 'POST') {
        if (!checkRateLimit(`register:${clientIp}`, 10, 60_000)) {
          return sendJson(res, 429, { error: 'Too many registration attempts. Please wait a minute.' });
        }
        const body = await readJsonBody(req);
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        const displayName = String(body.display_name || '').trim() || email.split('@')[0];

        if (!EMAIL_RE.test(email) || password.length < 8) {
          return sendJson(res, 400, { error: 'Valid email and password (min 8 chars) required.' });
        }
        const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
        if (existing) {
          return sendJson(res, 409, { error: 'An account with this email already exists.' });
        }
        const userId = crypto.randomUUID();
        db.prepare('INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)').run(
          userId,
          email,
          hashPassword(password)
        );
        // Always force 'reader' role regardless of any client input
        db.prepare('INSERT INTO profiles (id, display_name, role) VALUES (?, ?, ?)').run(
          userId,
          displayName.slice(0, 80),
          'reader'
        );
        const token = signSessionToken(userId, sessionSecret);
        return sendJson(
          res,
          201,
          { user: { id: userId, email, display_name: displayName, role: 'reader' } },
          { 'Set-Cookie': buildSessionCookie(token, process.env.NODE_ENV === 'production') }
        );
      }

      // -----------------------------------------------------------------------
      // PUBLIC READ ENDPOINTS (Strictly filtered to published records)
      // -----------------------------------------------------------------------
      if (pathname === '/api/settings' && method === 'GET') {
        return sendJson(res, 200, { settings: getSettingsObject() });
      }

      if (pathname === '/api/aesthetics' && method === 'GET') {
        const rows = db
          .prepare('SELECT * FROM aesthetics WHERE is_published = 1 ORDER BY display_order ASC, name ASC')
          .all();
        return sendJson(res, 200, { aesthetics: rows.map((r) => formatAesthetic(r, true)) });
      }

      if (pathname.startsWith('/api/aesthetics/') && method === 'GET') {
        const slug = safeDecodeSegment(pathname.slice('/api/aesthetics/'.length));
        const row = db
          .prepare('SELECT * FROM aesthetics WHERE slug = ? AND is_published = 1')
          .get(slug);
        if (!row) return sendJson(res, 404, { error: 'Aesthetic not found' });

        const outfitRows = db
          .prepare('SELECT * FROM outfits WHERE aesthetic_id = ? AND is_published = 1 ORDER BY published_at DESC')
          .all(row.id);

        const relatedAesthetics = db
          .prepare('SELECT * FROM aesthetics WHERE is_published = 1 AND id != ? ORDER BY display_order ASC LIMIT 4')
          .all(row.id);

        return sendJson(res, 200, {
          aesthetic: formatAesthetic(row, true),
          outfits: outfitRows.map((o) => formatOutfit(o, false)),
          related_aesthetics: relatedAesthetics.map((a) => formatAesthetic(a, true)),
        });
      }

      if (pathname === '/api/collections' && method === 'GET') {
        const featuredOnly = url.searchParams.get('featured') === 'true';
        const rows = db
          .prepare(
            `SELECT * FROM collections
             WHERE is_published = 1 ${featuredOnly ? 'AND is_featured = 1' : ''}
             ORDER BY display_order ASC, created_at DESC`
          )
          .all();
        return sendJson(res, 200, { collections: rows.map((r) => formatCollection(r, true)) });
      }

      if (pathname.startsWith('/api/collections/') && method === 'GET') {
        const slug = safeDecodeSegment(pathname.slice('/api/collections/'.length));
        const row = db
          .prepare('SELECT * FROM collections WHERE slug = ? AND is_published = 1')
          .get(slug);
        if (!row) return sendJson(res, 404, { error: 'Collection not found' });
        return sendJson(res, 200, { collection: formatCollection(row, true) });
      }

      if (pathname === '/api/outfits' && method === 'GET') {
        const q = (url.searchParams.get('q') || '').trim().toLowerCase();
        const aestheticSlug = (url.searchParams.get('aesthetic') || '').trim();
        const colour = (url.searchParams.get('colour') || '').trim().toLowerCase();
        const season = (url.searchParams.get('season') || '').trim();
        const occasion = (url.searchParams.get('occasion') || '').trim();
        const gender = (url.searchParams.get('gender') || '').trim();
        const style = (url.searchParams.get('style') || '').trim();
        const silhouette = (url.searchParams.get('silhouette') || '').trim();
        const collectionSlug = (url.searchParams.get('collection') || '').trim();
        const tag = (url.searchParams.get('tag') || '').trim().toLowerCase();
        const sort = url.searchParams.get('sort') || 'newest';
        const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
        const pageSize = Math.min(48, Math.max(1, parseInt(url.searchParams.get('limit') || '12', 10) || 12));

        // Optional lookup of batch IDs for Saved page
        const idsParam = url.searchParams.get('ids');
        if (idsParam) {
          const ids = idsParam.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 50);
          if (ids.length === 0) return sendJson(res, 200, { outfits: [], total: 0, page: 1, totalPages: 1, facets: {} });
          const placeholders = ids.map(() => '?').join(',');
          const rows = db
            .prepare(`SELECT * FROM outfits WHERE is_published = 1 AND id IN (${placeholders})`)
            .all(...ids);
          const byId = new Map(rows.map((r) => [r.id, r]));
          const ordered = ids.map((id) => byId.get(id)).filter(Boolean);
          return sendJson(res, 200, {
            outfits: ordered.map((r) => formatOutfit(r, false)),
            total: ordered.length,
            page: 1,
            totalPages: 1,
            facets: {},
          });
        }

        // Compute dynamic filter facets exclusively from published content
        const allPub = db.prepare('SELECT * FROM outfits WHERE is_published = 1').all();
        const facets = computeFacets(db, allPub);

        const where = ['o.is_published = 1'];
        const params = [];

        if (aestheticSlug) {
          where.push('a.slug = ?');
          params.push(aestheticSlug);
        }
        if (season) {
          where.push('o.season = ?');
          params.push(season);
        }
        if (occasion) {
          where.push('o.occasion = ?');
          params.push(occasion);
        }
        if (gender) {
          where.push('o.gender_presentation = ?');
          params.push(gender);
        }
        if (style) {
          where.push('o.clothing_style = ?');
          params.push(style);
        }
        if (silhouette) {
          where.push('o.silhouette = ?');
          params.push(silhouette);
        }
        if (collectionSlug) {
          where.push(
            `EXISTS (
              SELECT 1 FROM collection_outfits co
              JOIN collections c ON c.id = co.collection_id
              WHERE co.outfit_id = o.id AND c.slug = ? AND c.is_published = 1
            )`
          );
          params.push(collectionSlug);
        }

        let orderBy = 'o.published_at DESC, o.created_at DESC';
        if (sort === 'most_saved' || sort === 'popular') {
          orderBy = 'o.save_count DESC, o.published_at DESC';
        } else if (sort === 'featured') {
          orderBy = 'o.is_featured DESC, o.published_at DESC';
        }

        const candidateRows = db
          .prepare(
            `SELECT o.* FROM outfits o
             LEFT JOIN aesthetics a ON a.id = o.aesthetic_id
             WHERE ${where.join(' AND ')}
             ORDER BY ${orderBy}`
          )
          .all(...params);

        // Filter JSON array & multi-field text search cleanly
        const filtered = candidateRows.filter((row) => {
          const tags = parseJsonSafe(row.tags_json, []).map((t) => String(t).toLowerCase());
          const colours = parseJsonSafe(row.colour_palette_json, []).map((c) => String(c).toLowerCase());
          if (colour && !colours.includes(colour)) return false;
          if (tag && !tags.includes(tag)) return false;
          if (q) {
            const aesName = row.aesthetic_id
              ? (db.prepare('SELECT name FROM aesthetics WHERE id = ?').get(row.aesthetic_id)?.name || '').toLowerCase()
              : '';
            const haystack = `${row.title} ${row.description} ${row.clothing_style} ${row.silhouette || ''} ${row.occasion} ${aesName} ${tags.join(' ')} ${colours.join(' ')}`.toLowerCase();
            if (!haystack.includes(q)) return false;
          }
          return true;
        });

        const total = filtered.length;
        const totalPages = Math.max(1, Math.ceil(total / pageSize));
        const safePage = Math.min(page, totalPages);
        const sliced = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

        return sendJson(res, 200, {
          outfits: sliced.map((r) => formatOutfit(r, false)),
          total,
          page: safePage,
          totalPages,
          facets,
        });
      }

      if (pathname.startsWith('/api/outfits/') && method === 'GET') {
        const slug = safeDecodeSegment(pathname.slice('/api/outfits/'.length));
        const row = db
          .prepare('SELECT * FROM outfits WHERE slug = ? AND is_published = 1')
          .get(slug);
        if (!row) return sendJson(res, 404, { error: 'Outfit not found' });

        const formatted = formatOutfit(row, true);
        const myTags = new Set(formatted.tags);
        const candidates = db
          .prepare('SELECT * FROM outfits WHERE is_published = 1 AND id != ? ORDER BY published_at DESC')
          .all(row.id);

        const scored = candidates
          .map((cand) => {
            const cTags = parseJsonSafe(cand.tags_json, []);
            let score = cand.aesthetic_id === row.aesthetic_id ? 3 : 0;
            for (const t of cTags) if (myTags.has(t)) score += 1;
            if (cand.season === row.season) score += 0.5;
            return { cand, score };
          })
          .filter((x) => x.score > 0)
          .sort((a, b) => b.score - a.score)
          .slice(0, 4)
          .map((x) => formatOutfit(x.cand, false));

        return sendJson(res, 200, { outfit: formatted, related: scored });
      }

      // -----------------------------------------------------------------------
      // AUTHENTICATED USER SAVED OUTFITS SYNC
      // -----------------------------------------------------------------------
      if (pathname === '/api/saved' && method === 'GET') {
        const user = requireAuth(req, res);
        if (!user) return;
        const rows = db
          .prepare(
            `SELECT o.* FROM outfits o
             JOIN saved_outfits s ON s.outfit_id = o.id
             WHERE s.user_id = ? AND o.is_published = 1
             ORDER BY s.created_at DESC`
          )
          .all(user.id);
        return sendJson(res, 200, { outfits: rows.map((r) => formatOutfit(r, false)) });
      }

      if (pathname === '/api/saved' && method === 'POST') {
        const user = requireAuth(req, res);
        if (!user) return;
        const body = await readJsonBody(req);
        const outfitId = String(body.outfit_id || '').trim();
        const outfit = db.prepare('SELECT id FROM outfits WHERE id = ? AND is_published = 1').get(outfitId);
        if (!outfit) return sendJson(res, 404, { error: 'Outfit not found' });
        db.prepare('INSERT OR IGNORE INTO saved_outfits (id, user_id, outfit_id) VALUES (?, ?, ?)').run(
          crypto.randomUUID(),
          user.id,
          outfitId
        );
        return sendJson(res, 201, { saved: true });
      }

      if (pathname.startsWith('/api/saved/') && method === 'DELETE') {
        const user = requireAuth(req, res);
        if (!user) return;
        const outfitId = decodeURIComponent(pathname.slice('/api/saved/'.length));
        db.prepare('DELETE FROM saved_outfits WHERE user_id = ? AND outfit_id = ?').run(user.id, outfitId);
        return sendJson(res, 200, { removed: true });
      }

      // -----------------------------------------------------------------------
      // PUBLIC SUBMISSION ENDPOINTS (Newsletter, Contact, Analytics Events)
      // -----------------------------------------------------------------------
      if (pathname === '/api/newsletter' && method === 'POST') {
        if (!checkRateLimit(`newsletter:${clientIp}`, 10, 60_000)) {
          return sendJson(res, 429, { error: 'Too many requests. Please wait before trying again.' });
        }
        const body = await readJsonBody(req);
        if (body.website) return sendJson(res, 200, { status: 'subscribed' }); // Honeypot

        const email = String(body.email || '').trim().toLowerCase();
        const consent = Boolean(body.consent);
        if (!consent) {
          return sendJson(res, 400, { error: 'Please confirm editorial subscription consent.' });
        }
        if (!EMAIL_RE.test(email) || email.length > 254) {
          return sendJson(res, 400, { error: 'Please enter a valid email address.' });
        }

        const existing = db.prepare('SELECT id, status FROM newsletter_subscribers WHERE email = ?').get(email);
        if (existing) {
          if (existing.status === 'unsubscribed') {
            db.prepare('UPDATE newsletter_subscribers SET status = ?, consent_at = datetime(\'now\') WHERE id = ?').run(
              'active',
              existing.id
            );
            return sendJson(res, 200, { status: 'resubscribed' });
          }
          return sendJson(res, 200, { status: 'already_subscribed' });
        }

        db.prepare('INSERT INTO newsletter_subscribers (id, email, status) VALUES (?, ?, ?)').run(
          crypto.randomUUID(),
          email,
          'active'
        );
        return sendJson(res, 201, { status: 'subscribed' });
      }

      if (pathname === '/api/contact' && method === 'POST') {
        if (!checkRateLimit(`contact:${clientIp}`, 6, 60_000)) {
          return sendJson(res, 429, { error: 'Too many messages sent. Please wait a moment.' });
        }
        const body = await readJsonBody(req);
        if (body.website) return sendJson(res, 200, { ok: true }); // Honeypot

        const name = String(body.name || '').trim();
        const email = String(body.email || '').trim().toLowerCase();
        const subject = String(body.subject || '').trim();
        const message = String(body.message || '').trim();

        if (name.length < 1 || name.length > 120) {
          return sendJson(res, 400, { error: 'Name must be between 1 and 120 characters.' });
        }
        if (!EMAIL_RE.test(email) || email.length > 254) {
          return sendJson(res, 400, { error: 'Please enter a valid email address.' });
        }
        if (subject.length < 2 || subject.length > 160) {
          return sendJson(res, 400, { error: 'Subject must be between 2 and 160 characters.' });
        }
        if (message.length < 5 || message.length > 4000) {
          return sendJson(res, 400, { error: 'Message must be between 5 and 4000 characters.' });
        }

        db.prepare('INSERT INTO contact_messages (id, name, email, subject, message, status) VALUES (?, ?, ?, ?, ?, ?)').run(
          crypto.randomUUID(),
          name,
          email,
          subject,
          message,
          'new'
        );
        return sendJson(res, 201, { ok: true });
      }

      if (pathname === '/api/events' && method === 'POST') {
        if (!checkRateLimit(`events:${clientIp}`, 120, 60_000)) {
          return sendJson(res, 429, { error: 'Rate limit exceeded' });
        }
        const body = await readJsonBody(req);
        const outfitId = String(body.outfit_id || '').trim();
        const eventType = String(body.event_type || '').trim();
        const sessionId = String(body.anonymous_session_id || '').slice(0, 128);

        if (!outfitId || !ALLOWED_EVENT_TYPES.has(eventType)) {
          return sendJson(res, 400, { error: 'Invalid event parameters' });
        }
        const outfit = db.prepare('SELECT id FROM outfits WHERE id = ? AND is_published = 1').get(outfitId);
        if (!outfit) {
          return sendJson(res, 404, { error: 'Published outfit not found' });
        }
        const recentSaveDup =
          eventType === 'save_action' && sessionId
            ? db
                .prepare(
                  `SELECT 1 FROM content_events
                   WHERE outfit_id = ?
                     AND event_type = 'save_action'
                     AND anonymous_session_id = ?
                     AND created_at >= datetime('now', '-60 seconds')
                   LIMIT 1`
                )
                .get(outfitId, sessionId)
            : null;

        db.prepare(
          'INSERT INTO content_events (id, outfit_id, event_type, anonymous_session_id) VALUES (?, ?, ?, ?)'
        ).run(crypto.randomUUID(), outfitId, eventType, sessionId);

        if (eventType === 'save_action') {
          const allowIncrement =
            !recentSaveDup && checkRateLimit(`save-inc:${clientIp}:${outfitId}`, 1, 60_000);
          if (allowIncrement) {
            db.prepare('UPDATE outfits SET save_count = save_count + 1 WHERE id = ?').run(outfitId);
          }
        }
        return sendJson(res, 201, { recorded: true });
      }

      // -----------------------------------------------------------------------
      // PROTECTED ADMIN STUDIO ENDPOINTS (/api/admin/*)
      // -----------------------------------------------------------------------
      if (pathname.startsWith('/api/admin/')) {
        const admin = requireAdmin(req, res);
        if (!admin) return;

        // Overview Analytics
        if (pathname === '/api/admin/overview' && method === 'GET') {
          const pubOutfits = db.prepare('SELECT COUNT(*) AS count FROM outfits WHERE is_published = 1').get().count;
          const draftOutfits = db.prepare('SELECT COUNT(*) AS count FROM outfits WHERE is_published = 0').get().count;
          const pubCollections = db.prepare('SELECT COUNT(*) AS count FROM collections WHERE is_published = 1').get().count;
          const pubAesthetics = db.prepare('SELECT COUNT(*) AS count FROM aesthetics WHERE is_published = 1').get().count;
          const subscribers = db.prepare("SELECT COUNT(*) AS count FROM newsletter_subscribers WHERE status = 'active'").get().count;
          const unreadMessages = db.prepare("SELECT COUNT(*) AS count FROM contact_messages WHERE status = 'new'").get().count;
          const saveEvents = db.prepare("SELECT COUNT(*) AS count FROM content_events WHERE event_type = 'save_action'").get().count;
          const pinterestShares = db.prepare("SELECT COUNT(*) AS count FROM content_events WHERE event_type = 'pinterest_share'").get().count;
          const externalClicks = db.prepare("SELECT COUNT(*) AS count FROM content_events WHERE event_type = 'external_link_click'").get().count;
          const outfitViews = db.prepare("SELECT COUNT(*) AS count FROM content_events WHERE event_type = 'outfit_view'").get().count;

          const recentOutfits = db
            .prepare('SELECT id, title, slug, is_published, updated_at, published_at, cover_image FROM outfits ORDER BY updated_at DESC LIMIT 6')
            .all()
            .map((r) => ({ ...r, is_published: Boolean(r.is_published) }));

          return sendJson(res, 200, {
            metrics: {
              published_outfits: pubOutfits,
              draft_outfits: draftOutfits,
              published_collections: pubCollections,
              published_aesthetics: pubAesthetics,
              newsletter_subscribers: subscribers,
              unread_messages: unreadMessages,
              save_events: saveEvents,
              pinterest_shares: pinterestShares,
              external_clicks: externalClicks,
              outfit_views: outfitViews,
            },
            recent_outfits: recentOutfits,
          });
        }

        // Admin Outfits List & Detail (includes drafts)
        if (pathname === '/api/admin/outfits' && method === 'GET') {
          const rows = db.prepare('SELECT * FROM outfits ORDER BY updated_at DESC').all();
          return sendJson(res, 200, { outfits: rows.map((r) => formatOutfit(r, true)) });
        }

        if (pathname === '/api/admin/outfits' && method === 'POST') {
          const body = await readJsonBody(req);
          const validated = validateOutfitPayload(body);
          if (validated.error) return sendJson(res, 400, { error: validated.error });

          const dup = db.prepare('SELECT id FROM outfits WHERE slug = ?').get(validated.data.slug);
          if (dup) return sendJson(res, 409, { error: 'An outfit with this URL slug already exists.' });

          const id = crypto.randomUUID();
          const now = new Date().toISOString();
          const pubAt = validated.data.is_published ? validated.data.published_at || now : null;

          db.prepare(
            `INSERT INTO outfits (
              id, title, slug, description, cover_image, aesthetic_id, clothing_style, silhouette,
              colour_palette_json, season, occasion, gender_presentation, tags_json,
              is_featured, is_published, published_at, seo_title, seo_description, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            id,
            validated.data.title,
            validated.data.slug,
            validated.data.description,
            validated.data.cover_image,
            validated.data.aesthetic_id || null,
            validated.data.clothing_style,
            validated.data.silhouette,
            JSON.stringify(validated.data.colour_palette),
            validated.data.season,
            validated.data.occasion,
            validated.data.gender_presentation,
            JSON.stringify(validated.data.tags),
            validated.data.is_featured ? 1 : 0,
            validated.data.is_published ? 1 : 0,
            pubAt,
            validated.data.seo_title,
            validated.data.seo_description,
            now,
            now
          );

          replaceOutfitChildren(db, id, validated.data.media, validated.data.items, validated.data.collection_ids);
          const created = db.prepare('SELECT * FROM outfits WHERE id = ?').get(id);
          return sendJson(res, 201, { outfit: formatOutfit(created, true) });
        }

        if (pathname.startsWith('/api/admin/outfits/') && method === 'PUT') {
          const id = decodeURIComponent(pathname.slice('/api/admin/outfits/'.length));
          const existing = db.prepare('SELECT * FROM outfits WHERE id = ?').get(id);
          if (!existing) return sendJson(res, 404, { error: 'Outfit not found' });

          const body = await readJsonBody(req);
          const validated = validateOutfitPayload(body);
          if (validated.error) return sendJson(res, 400, { error: validated.error });

          const dup = db.prepare('SELECT id FROM outfits WHERE slug = ? AND id != ?').get(validated.data.slug, id);
          if (dup) return sendJson(res, 409, { error: 'Another outfit already uses this slug.' });

          const now = new Date().toISOString();
          const pubAt = validated.data.is_published
            ? existing.published_at || validated.data.published_at || now
            : existing.published_at;

          db.prepare(
            `UPDATE outfits SET
              title = ?, slug = ?, description = ?, cover_image = ?, aesthetic_id = ?,
              clothing_style = ?, silhouette = ?, colour_palette_json = ?, season = ?, occasion = ?,
              gender_presentation = ?, tags_json = ?, is_featured = ?, is_published = ?,
              published_at = ?, seo_title = ?, seo_description = ?, updated_at = ?
             WHERE id = ?`
          ).run(
            validated.data.title,
            validated.data.slug,
            validated.data.description,
            validated.data.cover_image,
            validated.data.aesthetic_id || null,
            validated.data.clothing_style,
            validated.data.silhouette,
            JSON.stringify(validated.data.colour_palette),
            validated.data.season,
            validated.data.occasion,
            validated.data.gender_presentation,
            JSON.stringify(validated.data.tags),
            validated.data.is_featured ? 1 : 0,
            validated.data.is_published ? 1 : 0,
            pubAt,
            validated.data.seo_title,
            validated.data.seo_description,
            now,
            id
          );

          replaceOutfitChildren(db, id, validated.data.media, validated.data.items, validated.data.collection_ids);
          const updated = db.prepare('SELECT * FROM outfits WHERE id = ?').get(id);
          return sendJson(res, 200, { outfit: formatOutfit(updated, true) });
        }

        if (pathname.startsWith('/api/admin/outfits/') && method === 'DELETE') {
          const id = decodeURIComponent(pathname.slice('/api/admin/outfits/'.length));
          const result = db.prepare('DELETE FROM outfits WHERE id = ?').run(id);
          if (result.changes === 0) return sendJson(res, 404, { error: 'Outfit not found' });
          return sendJson(res, 200, { deleted: true });
        }

        // Admin Aesthetics CRUD
        if (pathname === '/api/admin/aesthetics' && method === 'GET') {
          const rows = db.prepare('SELECT * FROM aesthetics ORDER BY display_order ASC, name ASC').all();
          return sendJson(res, 200, { aesthetics: rows.map((r) => formatAesthetic(r, true)) });
        }

        if (pathname === '/api/admin/aesthetics' && method === 'POST') {
          const body = await readJsonBody(req);
          const name = String(body.name || '').trim();
          const slug = String(body.slug || '').trim().toLowerCase();
          if (name.length < 2 || !SLUG_RE.test(slug)) {
            return sendJson(res, 400, { error: 'Valid name and lowercase hyphenated slug required.' });
          }
          if (!isSafeImageUrl(body.cover_image)) {
            return sendJson(res, 400, { error: 'Cover image must be a relative / path or valid https:// URL.' });
          }
          const dup = db.prepare('SELECT id FROM aesthetics WHERE slug = ?').get(slug);
          if (dup) return sendJson(res, 409, { error: 'Aesthetic slug already exists.' });

          const id = crypto.randomUUID();
          db.prepare(
            `INSERT INTO aesthetics (id, name, slug, description, cover_image, tags_json, display_order, is_published)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            id,
            name,
            slug,
            String(body.description || '').trim(),
            String(body.cover_image || '').trim(),
            JSON.stringify(Array.isArray(body.tags) ? body.tags : []),
            Number(body.display_order) || 0,
            body.is_published ? 1 : 0
          );
          const row = db.prepare('SELECT * FROM aesthetics WHERE id = ?').get(id);
          return sendJson(res, 201, { aesthetic: formatAesthetic(row, true) });
        }

        if (pathname.startsWith('/api/admin/aesthetics/') && method === 'PUT') {
          const id = decodeURIComponent(pathname.slice('/api/admin/aesthetics/'.length));
          const existing = db.prepare('SELECT * FROM aesthetics WHERE id = ?').get(id);
          if (!existing) return sendJson(res, 404, { error: 'Aesthetic not found' });
          const body = await readJsonBody(req);
          const name = String(body.name || '').trim();
          const slug = String(body.slug || '').trim().toLowerCase();
          if (name.length < 2 || !SLUG_RE.test(slug)) {
            return sendJson(res, 400, { error: 'Valid name and slug required.' });
          }
          if (!isSafeImageUrl(body.cover_image)) {
            return sendJson(res, 400, { error: 'Cover image must be a relative / path or valid https:// URL.' });
          }
          const dup = db.prepare('SELECT id FROM aesthetics WHERE slug = ? AND id != ?').get(slug, id);
          if (dup) return sendJson(res, 409, { error: 'Slug already in use.' });

          db.prepare(
            `UPDATE aesthetics SET name = ?, slug = ?, description = ?, cover_image = ?, tags_json = ?,
             display_order = ?, is_published = ?, updated_at = datetime('now') WHERE id = ?`
          ).run(
            name,
            slug,
            String(body.description || '').trim(),
            String(body.cover_image || '').trim(),
            JSON.stringify(Array.isArray(body.tags) ? body.tags : []),
            Number(body.display_order) || 0,
            body.is_published ? 1 : 0,
            id
          );
          const row = db.prepare('SELECT * FROM aesthetics WHERE id = ?').get(id);
          return sendJson(res, 200, { aesthetic: formatAesthetic(row, true) });
        }

        if (pathname.startsWith('/api/admin/aesthetics/') && method === 'DELETE') {
          const id = decodeURIComponent(pathname.slice('/api/admin/aesthetics/'.length));
          const resDel = db.prepare('DELETE FROM aesthetics WHERE id = ?').run(id);
          if (resDel.changes === 0) return sendJson(res, 404, { error: 'Aesthetic not found' });
          return sendJson(res, 200, { deleted: true });
        }

        // Admin Collections CRUD
        if (pathname === '/api/admin/collections' && method === 'GET') {
          const rows = db.prepare('SELECT * FROM collections ORDER BY display_order ASC, created_at DESC').all();
          return sendJson(res, 200, { collections: rows.map((r) => formatCollection(r, false)) });
        }

        if (pathname === '/api/admin/collections' && method === 'POST') {
          const body = await readJsonBody(req);
          const title = String(body.title || '').trim();
          const slug = String(body.slug || '').trim().toLowerCase();
          if (title.length < 2 || !SLUG_RE.test(slug)) {
            return sendJson(res, 400, { error: 'Valid title and slug required.' });
          }
          if (!isSafeImageUrl(body.cover_image)) {
            return sendJson(res, 400, { error: 'Cover image must be a relative / path or valid https:// URL.' });
          }
          const dup = db.prepare('SELECT id FROM collections WHERE slug = ?').get(slug);
          if (dup) return sendJson(res, 409, { error: 'Collection slug already exists.' });

          const id = crypto.randomUUID();
          const paletteJson = JSON.stringify(
            Array.isArray(body.colour_palette)
              ? body.colour_palette.map((c) => String(c).trim()).filter(Boolean)
              : []
          );
          const displayOrder = Number(body.display_order) || 0;
          const chapterNumber = Number(body.chapter_number) || displayOrder || 1;
          db.prepare(
            `INSERT INTO collections (id, title, slug, description, cover_image, chapter_number, season, colour_palette_json, is_featured, is_published, display_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            id,
            title,
            slug,
            String(body.description || '').trim(),
            String(body.cover_image || '').trim(),
            chapterNumber,
            String(body.season || '').trim(),
            paletteJson,
            body.is_featured ? 1 : 0,
            body.is_published ? 1 : 0,
            displayOrder
          );

          replaceCollectionOutfits(db, id, body.outfit_ids);
          const row = db.prepare('SELECT * FROM collections WHERE id = ?').get(id);
          return sendJson(res, 201, { collection: formatCollection(row, false) });
        }

        if (pathname.startsWith('/api/admin/collections/') && method === 'PUT') {
          const id = decodeURIComponent(pathname.slice('/api/admin/collections/'.length));
          const existing = db.prepare('SELECT * FROM collections WHERE id = ?').get(id);
          if (!existing) return sendJson(res, 404, { error: 'Collection not found' });
          const body = await readJsonBody(req);
          const title = String(body.title || '').trim();
          const slug = String(body.slug || '').trim().toLowerCase();
          if (title.length < 2 || !SLUG_RE.test(slug)) {
            return sendJson(res, 400, { error: 'Valid title and slug required.' });
          }
          if (!isSafeImageUrl(body.cover_image)) {
            return sendJson(res, 400, { error: 'Cover image must be a relative / path or valid https:// URL.' });
          }
          const dup = db.prepare('SELECT id FROM collections WHERE slug = ? AND id != ?').get(slug, id);
          if (dup) return sendJson(res, 409, { error: 'Collection slug already in use.' });

          const paletteJson = JSON.stringify(
            Array.isArray(body.colour_palette)
              ? body.colour_palette.map((c) => String(c).trim()).filter(Boolean)
              : parseJsonSafe(existing.colour_palette_json, [])
          );
          const displayOrder = Number(body.display_order) || 0;
          const chapterNumber = Number(body.chapter_number) || existing.chapter_number || displayOrder || 1;
          db.prepare(
            `UPDATE collections SET title = ?, slug = ?, description = ?, cover_image = ?, chapter_number = ?, season = ?,
             colour_palette_json = ?, is_featured = ?, is_published = ?, display_order = ?, updated_at = datetime('now') WHERE id = ?`
          ).run(
            title,
            slug,
            String(body.description || '').trim(),
            String(body.cover_image || '').trim(),
            chapterNumber,
            String(body.season || '').trim(),
            paletteJson,
            body.is_featured ? 1 : 0,
            body.is_published ? 1 : 0,
            displayOrder,
            id
          );

          replaceCollectionOutfits(db, id, body.outfit_ids);
          const row = db.prepare('SELECT * FROM collections WHERE id = ?').get(id);
          return sendJson(res, 200, { collection: formatCollection(row, false) });
        }

        if (pathname.startsWith('/api/admin/collections/') && method === 'DELETE') {
          const id = decodeURIComponent(pathname.slice('/api/admin/collections/'.length));
          const resDel = db.prepare('DELETE FROM collections WHERE id = ?').run(id);
          if (resDel.changes === 0) return sendJson(res, 404, { error: 'Collection not found' });
          return sendJson(res, 200, { deleted: true });
        }

        // Admin Site Settings
        if (pathname === '/api/admin/settings' && method === 'PUT') {
          const body = await readJsonBody(req);
          const upsert = db.prepare(
            `INSERT INTO site_settings (id, setting_key, setting_value, updated_at)
             VALUES (?, ?, ?, datetime('now'))
             ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = datetime('now')`
          );
          for (const [key, val] of Object.entries(body.settings || {})) {
            if (!/^[a-z0-9_]{2,64}$/.test(key)) continue;
            if (typeof val !== 'string') {
              return sendJson(res, 400, { error: `${key} must be a string value.` });
            }
            if ((key === 'pinterest_url' || key === 'instagram_url') && val.trim()) {
              if (!isValidHttpUrl(val)) {
                return sendJson(res, 400, { error: `${key} must be a valid https:// URL or blank.` });
              }
            }
            if ((key === 'hero_image' || key === 'about_image') && val.trim() && !isSafeImageUrl(val)) {
              return sendJson(res, 400, { error: `${key} must be a relative / path or valid https:// URL.` });
            }
            if (key === 'contact_email' && val.trim() && !EMAIL_RE.test(val.trim())) {
              return sendJson(res, 400, { error: 'contact_email must be a valid email address or blank.' });
            }
            upsert.run(crypto.randomUUID(), key, JSON.stringify(val));
          }
          return sendJson(res, 200, { settings: getSettingsObject() });
        }

        // Admin Media Management
        if (pathname === '/api/admin/media' && method === 'GET') {
          const rows = db.prepare('SELECT * FROM media_assets ORDER BY created_at DESC').all();
          return sendJson(res, 200, { media: rows });
        }

        if (pathname === '/api/admin/upload' && method === 'POST') {
          const body = await readJsonBody(req);
          const bucket = String(body.bucket || 'supporting-media');
          const mimeType = String(body.mime_type || '').toLowerCase();
          const altText = String(body.alt_text || '').trim().slice(0, 240);
          const assocType = String(body.associated_entity_type || 'general').slice(0, 40);
          const assocId = body.associated_entity_id ? String(body.associated_entity_id) : null;
          const base64Data = String(body.data_base64 || '');

          if (!ALLOWED_BUCKETS.has(bucket)) {
            return sendJson(res, 400, { error: 'Invalid target storage bucket.' });
          }
          const ext = extensionForMime(mimeType);
          if (!ext) {
            return sendJson(res, 400, { error: 'Only JPEG, PNG, and WebP images are permitted.' });
          }
          const rawB64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
          const buffer = Buffer.from(rawB64, 'base64');
          if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
            return sendJson(res, 400, { error: 'Image must be non-empty and under 10 MB.' });
          }
          if (!isValidImageMagic(buffer, mimeType)) {
            return sendJson(res, 400, { error: 'Uploaded file signature does not match declared image type.' });
          }

          const bucketDir = path.join(uploadsDir, bucket);
          if (!fs.existsSync(bucketDir)) fs.mkdirSync(bucketDir, { recursive: true });
          const fileName = `${crypto.randomUUID()}.${ext}`;
          const storagePath = `${bucket}/${fileName}`;
          const writtenPath = path.resolve(bucketDir, fileName);
          fs.writeFileSync(writtenPath, buffer);

          const publicUrl = `/uploads/${storagePath}`;
          const id = crypto.randomUUID();
          try {
            db.prepare(
              `INSERT INTO media_assets (id, bucket_name, storage_path, public_url, alt_text, mime_type, file_size, associated_entity_type, associated_entity_id, is_public)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
            ).run(id, bucket, storagePath, publicUrl, altText, mimeType, buffer.length, assocType, assocId);
          } catch (dbErr) {
            if (fs.existsSync(writtenPath)) fs.unlinkSync(writtenPath);
            throw dbErr;
          }

          const asset = db.prepare('SELECT * FROM media_assets WHERE id = ?').get(id);
          return sendJson(res, 201, { asset });
        }

        if (pathname.startsWith('/api/admin/media/') && method === 'PUT') {
          const id = decodeURIComponent(pathname.slice('/api/admin/media/'.length));
          const body = await readJsonBody(req);
          const altText = String(body.alt_text || '').trim().slice(0, 240);
          db.prepare('UPDATE media_assets SET alt_text = ? WHERE id = ?').run(altText, id);
          const asset = db.prepare('SELECT * FROM media_assets WHERE id = ?').get(id);
          if (!asset) return sendJson(res, 404, { error: 'Media asset not found' });
          return sendJson(res, 200, { asset });
        }

        if (pathname.startsWith('/api/admin/media/') && method === 'DELETE') {
          const id = decodeURIComponent(pathname.slice('/api/admin/media/'.length));
          const existing = db.prepare('SELECT * FROM media_assets WHERE id = ?').get(id);
          if (!existing) return sendJson(res, 404, { error: 'Media asset not found' });
          const fullPath = path.resolve(uploadsDir, existing.storage_path);
          if (fullPath.startsWith(`${uploadsDir}${path.sep}`) && fs.existsSync(fullPath)) {
            fs.unlinkSync(fullPath);
          }
          db.prepare('DELETE FROM media_assets WHERE id = ?').run(id);
          return sendJson(res, 200, { deleted: true });
        }

        // Admin Newsletter & Contact Management
        if (pathname === '/api/admin/newsletter' && method === 'GET') {
          const rows = db.prepare('SELECT * FROM newsletter_subscribers ORDER BY created_at DESC').all();
          return sendJson(res, 200, { subscribers: rows });
        }

        if (pathname.startsWith('/api/admin/newsletter/') && method === 'PUT') {
          const id = decodeURIComponent(pathname.slice('/api/admin/newsletter/'.length));
          const body = await readJsonBody(req);
          const status = body.status === 'unsubscribed' ? 'unsubscribed' : 'active';
          db.prepare('UPDATE newsletter_subscribers SET status = ? WHERE id = ?').run(status, id);
          return sendJson(res, 200, { updated: true });
        }

        if (pathname.startsWith('/api/admin/newsletter/') && method === 'DELETE') {
          const id = decodeURIComponent(pathname.slice('/api/admin/newsletter/'.length));
          db.prepare('DELETE FROM newsletter_subscribers WHERE id = ?').run(id);
          return sendJson(res, 200, { deleted: true });
        }

        if (pathname === '/api/admin/messages' && method === 'GET') {
          const rows = db.prepare('SELECT * FROM contact_messages ORDER BY created_at DESC').all();
          return sendJson(res, 200, { messages: rows });
        }

        if (pathname.startsWith('/api/admin/messages/') && method === 'PUT') {
          const id = decodeURIComponent(pathname.slice('/api/admin/messages/'.length));
          const body = await readJsonBody(req);
          if (!['new', 'read', 'replied', 'archived'].includes(body.status)) {
            return sendJson(res, 400, { error: 'Invalid message status' });
          }
          db.prepare('UPDATE contact_messages SET status = ? WHERE id = ?').run(body.status, id);
          return sendJson(res, 200, { updated: true });
        }

        if (pathname.startsWith('/api/admin/messages/') && method === 'DELETE') {
          const id = decodeURIComponent(pathname.slice('/api/admin/messages/'.length));
          db.prepare('DELETE FROM contact_messages WHERE id = ?').run(id);
          return sendJson(res, 200, { deleted: true });
        }
      }

      return sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      const status = err?.status || 500;
      if (status >= 500) {
        console.error('API server error:', err);
        return sendJson(res, status, { error: 'Internal server error' });
      }
      const message = err instanceof Error ? err.message : 'Request failed';
      return sendJson(res, status, { error: message });
    }
  });

  return { server, db };
}

function validateOutfitPayload(body) {
  const title = String(body.title || '').trim();
  const slug = String(body.slug || '').trim().toLowerCase();
  const description = String(body.description || '').trim();
  const coverImage = String(body.cover_image || '').trim();
  const season = String(body.season || 'All-Season').trim();
  const gender = String(body.gender_presentation || 'Unisex').trim();

  if (title.length < 2 || title.length > 140) {
    return { error: 'Title must be between 2 and 140 characters.' };
  }
  if (!SLUG_RE.test(slug)) {
    return { error: 'Slug must use lowercase letters, numbers, and single hyphens.' };
  }
  if (!isSafeImageUrl(coverImage)) {
    return { error: 'Cover image must be a relative / path or valid https:// URL.' };
  }
  if (!ALLOWED_SEASONS.has(season)) {
    return { error: 'Invalid season value.' };
  }
  if (!ALLOWED_GENDERS.has(gender)) {
    return { error: 'Invalid gender presentation value.' };
  }

  const rawItems = Array.isArray(body.items) ? body.items : [];
  const cleanItems = [];
  for (let i = 0; i < rawItems.length; i++) {
    const it = rawItems[i];
    const cat = String(it.item_category || '').trim();
    const itemName = String(it.item_name || '').trim();
    const extUrl = String(it.external_url || '').trim();
    if (!ALLOWED_ITEM_CATEGORIES.has(cat)) {
      return { error: `Invalid item category: ${cat}` };
    }
    if (!itemName) {
      return { error: 'Each outfit piece must include an item name.' };
    }
    if (extUrl && !isValidHttpUrl(extUrl)) {
      return { error: 'External item URLs must be valid https:// or http:// URLs.' };
    }
    if (!isSafeImageUrl(it.image_url)) {
      return { error: 'Outfit item image URLs must be relative / paths or valid https:// URLs.' };
    }
    cleanItems.push({
      item_category: cat,
      item_name: itemName.slice(0, 120),
      description: String(it.description || '').trim(),
      image_url: String(it.image_url || '').trim(),
      external_url: extUrl,
      display_order: i + 1,
    });
  }

  const rawMedia = Array.isArray(body.media) ? body.media : [];
  for (const m of rawMedia) {
    if (!isSafeImageUrl(m?.image_url)) {
      return { error: 'Gallery image URLs must be relative / paths or valid https:// URLs.' };
    }
  }
  const cleanMedia = rawMedia
    .filter((m) => String(m?.image_url || '').trim())
    .map((m, idx) => ({
      image_url: String(m.image_url).trim(),
      alt_text: String(m.alt_text || '').trim(),
      display_order: idx + 1,
    }));

  return {
    data: {
      title,
      slug,
      description,
      cover_image: coverImage,
      aesthetic_id: body.aesthetic_id ? String(body.aesthetic_id).trim() : null,
      clothing_style: String(body.clothing_style || '').trim(),
      silhouette: String(body.silhouette || '').trim(),
      colour_palette: Array.isArray(body.colour_palette)
        ? body.colour_palette.map((c) => String(c).trim()).filter(Boolean)
        : [],
      season,
      occasion: String(body.occasion || 'Everyday').trim(),
      gender_presentation: gender,
      tags: Array.isArray(body.tags) ? body.tags.map((t) => String(t).trim()).filter(Boolean) : [],
      is_featured: Boolean(body.is_featured),
      is_published: Boolean(body.is_published),
      published_at: body.published_at || null,
      seo_title: String(body.seo_title || '').trim(),
      seo_description: String(body.seo_description || '').trim(),
      media: cleanMedia,
      items: cleanItems,
      collection_ids: Array.isArray(body.collection_ids)
        ? body.collection_ids.map((cid) => String(cid).trim()).filter(Boolean)
        : null,
    },
  };
}

function replaceOutfitChildren(db, outfitId, media, items, collectionIds = null) {
  db.prepare('DELETE FROM outfit_media WHERE outfit_id = ?').run(outfitId);
  db.prepare('DELETE FROM outfit_items WHERE outfit_id = ?').run(outfitId);

  const insMedia = db.prepare(
    'INSERT INTO outfit_media (id, outfit_id, image_url, alt_text, display_order) VALUES (?, ?, ?, ?, ?)'
  );
  for (const m of media) {
    insMedia.run(crypto.randomUUID(), outfitId, m.image_url, m.alt_text, m.display_order);
  }

  const insItem = db.prepare(
    'INSERT INTO outfit_items (id, outfit_id, item_category, item_name, description, image_url, external_url, display_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const it of items) {
    insItem.run(
      crypto.randomUUID(),
      outfitId,
      it.item_category,
      it.item_name,
      it.description,
      it.image_url,
      it.external_url,
      it.display_order
    );
  }

  if (Array.isArray(collectionIds)) {
    const existingRows = db
      .prepare('SELECT collection_id FROM collection_outfits WHERE outfit_id = ?')
      .all(outfitId);
    const existingSet = new Set(existingRows.map((r) => r.collection_id));
    const desiredSet = new Set(collectionIds.filter(Boolean).map(String));
    const delLink = db.prepare('DELETE FROM collection_outfits WHERE outfit_id = ? AND collection_id = ?');
    for (const cid of existingSet) {
      if (!desiredSet.has(cid)) delLink.run(outfitId, cid);
    }
    const insLink = db.prepare(
      'INSERT OR IGNORE INTO collection_outfits (id, collection_id, outfit_id, display_order) VALUES (?, ?, ?, ?)'
    );
    const maxStmt = db.prepare(
      'SELECT COALESCE(MAX(display_order), 0) AS max_order FROM collection_outfits WHERE collection_id = ?'
    );
    for (const cid of desiredSet) {
      if (!existingSet.has(cid)) {
        const nextOrder = (maxStmt.get(cid)?.max_order ?? 0) + 1;
        insLink.run(crypto.randomUUID(), cid, outfitId, nextOrder);
      }
    }
  }
}

function replaceCollectionOutfits(db, collectionId, outfitIds) {
  if (!Array.isArray(outfitIds)) return;
  db.prepare('DELETE FROM collection_outfits WHERE collection_id = ?').run(collectionId);
  const ins = db.prepare(
    'INSERT OR IGNORE INTO collection_outfits (id, collection_id, outfit_id, display_order) VALUES (?, ?, ?, ?)'
  );
  outfitIds.forEach((oid, idx) => {
    if (oid) ins.run(crypto.randomUUID(), collectionId, String(oid), idx + 1);
  });
}

function computeFacets(db, publishedRows) {
  const styles = new Set();
  const silhouettes = new Set();
  const colours = new Set();
  const seasons = new Set();
  const occasions = new Set();
  const genders = new Set();
  const aesIds = new Set();

  for (const r of publishedRows) {
    if (r.clothing_style) styles.add(r.clothing_style);
    if (r.silhouette) silhouettes.add(r.silhouette);
    if (r.season) seasons.add(r.season);
    if (r.occasion) occasions.add(r.occasion);
    if (r.gender_presentation) genders.add(r.gender_presentation);
    if (r.aesthetic_id) aesIds.add(r.aesthetic_id);
    for (const c of parseJsonSafe(r.colour_palette_json, [])) colours.add(c);
  }

  const aesthetics = db
    .prepare('SELECT id, name, slug FROM aesthetics WHERE is_published = 1 ORDER BY display_order ASC')
    .all()
    .filter((a) => aesIds.has(a.id));

  return {
    aesthetics,
    styles: Array.from(styles).sort(),
    silhouettes: Array.from(silhouettes).sort(),
    colours: Array.from(colours).sort(),
    seasons: Array.from(seasons),
    occasions: Array.from(occasions).sort(),
    genders: Array.from(genders),
  };
}

export const createOffscriptServer = createThreadsServer;

// Run standalone if invoked directly
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.THREADS_API_PORT || process.env.OFFSCRIPT_API_PORT || 8787);
  const { server } = createThreadsServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(`THREADZZ parity API listening on http://127.0.0.1:${port}`);
  });
}
