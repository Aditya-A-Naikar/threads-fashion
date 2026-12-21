import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve('./dist');
const sitemapPath = path.join(distDir, 'sitemap.xml');
const robotsPath = path.join(distDir, 'robots.txt');
const expectedOriginRaw = process.env.VITE_SITE_URL || '';

const failures = [];

if (!fs.existsSync(sitemapPath)) {
  failures.push('Missing dist/sitemap.xml');
}
if (!fs.existsSync(robotsPath)) {
  failures.push('Missing dist/robots.txt');
}

let expectedOrigin = '';
if (expectedOriginRaw) {
  try {
    const parsed = new URL(expectedOriginRaw);
    expectedOrigin = parsed.origin;
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
      failures.push(`VITE_SITE_URL must not point to localhost (${expectedOriginRaw})`);
    }
  } catch {
    failures.push(`VITE_SITE_URL is not a valid URL (${expectedOriginRaw})`);
  }
}

if (fs.existsSync(sitemapPath)) {
  const xml = fs.readFileSync(sitemapPath, 'utf8');
  if (!xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">') || !xml.includes('</urlset>')) {
    failures.push('dist/sitemap.xml is missing valid <urlset> wrapper');
  }
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  if (locs.length < 10) {
    failures.push(`dist/sitemap.xml contains unexpectedly few URLs (${locs.length})`);
  }
  for (const loc of locs) {
    if (loc.includes('localhost') || loc.includes('127.0.0.1')) {
      failures.push(`dist/sitemap.xml leaks localhost URL: ${loc}`);
      break;
    }
    if (/\/studio(\/|$)/.test(loc)) {
      failures.push(`dist/sitemap.xml must not include admin route: ${loc}`);
      break;
    }
    if (expectedOrigin && !loc.startsWith(`${expectedOrigin}/`) && loc !== expectedOrigin) {
      failures.push(`dist/sitemap.xml URL origin mismatch (${loc}, expected ${expectedOrigin})`);
      break;
    }
  }
}

if (fs.existsSync(robotsPath)) {
  const robots = fs.readFileSync(robotsPath, 'utf8');
  if (!robots.includes('Disallow: /studio')) {
    failures.push('dist/robots.txt must disallow /studio');
  }
  if (robots.includes('localhost') || robots.includes('127.0.0.1')) {
    failures.push('dist/robots.txt leaks localhost reference');
  }
  const sitemapLine = robots
    .split(/\r?\n/)
    .find((line) => line.toLowerCase().startsWith('sitemap:'));
  if (!sitemapLine) {
    failures.push('dist/robots.txt is missing Sitemap directive');
  } else if (expectedOrigin && sitemapLine.trim() !== `Sitemap: ${expectedOrigin}/sitemap.xml`) {
    failures.push(`dist/robots.txt Sitemap URL mismatch (${sitemapLine.trim()})`);
  }
}

if (failures.length > 0) {
  console.error('SEO verification failed:');
  for (const msg of failures) console.error(` - ${msg}`);
  process.exit(1);
}

console.log('SEO verification passed: dist/sitemap.xml and dist/robots.txt look clean.');
