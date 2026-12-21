import fs from 'node:fs';
import path from 'node:path';
import { SEED_AESTHETICS, SEED_COLLECTIONS, SEED_OUTFITS } from '../server/seedData.mjs';

const rawSiteUrl = process.env.VITE_SITE_URL || process.env.CF_PAGES_URL || '';
const requireProdSiteUrl = process.env.CI_REQUIRE_SITE_URL === '1' || process.env.WORKERS_CI === '1';
if (requireProdSiteUrl) {
  let invalid = !rawSiteUrl.trim();
  if (!invalid) {
    try {
      const parsed = new URL(rawSiteUrl.trim());
      invalid =
        (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
        parsed.hostname === 'localhost' ||
        parsed.hostname === '127.0.0.1';
    } catch {
      invalid = true;
    }
  }
  if (invalid) {
    console.error(
      'ERROR: VITE_SITE_URL must be set to the production origin (not localhost) when building in CI.'
    );
    process.exit(1);
  }
}

const siteUrl = (rawSiteUrl || 'http://localhost:5173').replace(/\/$/, '');
const dbPath = process.env.THREADS_DB_PATH || process.env.OFFSCRIPT_DB_PATH || './data/threads.sqlite';

let outfitSlugs = [];
let aestheticSlugs = [];
let collectionSlugs = [];

if (fs.existsSync(dbPath) && !process.env.CF_PAGES) {
  try {
    const { createDatabase } = await import('../server/db.mjs');
    const db = createDatabase(dbPath);
    outfitSlugs = db.prepare('SELECT slug, updated_at FROM outfits WHERE is_published = 1').all();
    aestheticSlugs = db.prepare('SELECT slug, updated_at FROM aesthetics WHERE is_published = 1').all();
    collectionSlugs = db.prepare('SELECT slug, updated_at FROM collections WHERE is_published = 1').all();
  } catch {
    // Fallback cleanly to canonical seed entries if node:sqlite is unavailable in CI
  }
}

if (outfitSlugs.length === 0) {
  outfitSlugs = SEED_OUTFITS.filter((o) => o.is_published).map((o) => ({
    slug: o.slug,
    updated_at: o.published_at || '2026-12-17',
  }));
  aestheticSlugs = SEED_AESTHETICS.filter((a) => a.is_published).map((a) => ({
    slug: a.slug,
    updated_at: '2026-12-17',
  }));
  collectionSlugs = SEED_COLLECTIONS.filter((c) => c.is_published).map((c) => ({
    slug: c.slug,
    updated_at: '2026-12-17',
  }));
}

const staticRoutes = ['/', '/discover', '/aesthetics', '/collections', '/saved', '/about', '/contact', '/privacy', '/terms'];

const urls = [
  ...staticRoutes.map((route) => ({ loc: `${siteUrl}${route}`, changefreq: 'weekly', priority: route === '/' ? '1.0' : '0.8' })),
  ...outfitSlugs.map((r) => ({ loc: `${siteUrl}/outfit/${r.slug}`, lastmod: r.updated_at?.slice(0, 10), changefreq: 'monthly', priority: '0.9' })),
  ...aestheticSlugs.map((r) => ({ loc: `${siteUrl}/aesthetics/${r.slug}`, lastmod: r.updated_at?.slice(0, 10), changefreq: 'weekly', priority: '0.8' })),
  ...collectionSlugs.map((r) => ({ loc: `${siteUrl}/collections/${r.slug}`, lastmod: r.updated_at?.slice(0, 10), changefreq: 'weekly', priority: '0.8' })),
];

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${escapeXml(u.loc)}</loc>${u.lastmod ? `\n    <lastmod>${escapeXml(u.lastmod)}</lastmod>` : ''}
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>
`;

const robotsTxt = `User-agent: *
Allow: /
Disallow: /studio
Disallow: /studio/

Sitemap: ${siteUrl}/sitemap.xml
`;

fs.mkdirSync(path.resolve('./public'), { recursive: true });
fs.writeFileSync(path.resolve('./public/sitemap.xml'), sitemapXml);
fs.writeFileSync(path.resolve('./public/robots.txt'), robotsTxt);
console.log(`Generated public/sitemap.xml (${urls.length} URLs) and public/robots.txt`);
