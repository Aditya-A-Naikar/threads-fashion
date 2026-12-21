import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Computes CSP SHA-256 hashes for every inline <style> block in <outDir>/index.html
 * and writes a tightened <outDir>/_headers without 'unsafe-inline' or unused
 * Google Fonts origins. Keeps public/_headers free of static hashes.
 */
const outDir = path.resolve(process.argv[2] || 'dist');
const templatePath = path.resolve('public/_headers');
const indexPath = path.join(outDir, 'index.html');
const destHeadersPath = path.join(outDir, '_headers');

if (!fs.existsSync(indexPath)) {
  throw new Error(`Missing built HTML at ${indexPath}`);
}
if (!fs.existsSync(templatePath)) {
  throw new Error(`Missing headers template at ${templatePath}`);
}

const html = fs.readFileSync(indexPath, 'utf8');
const styleHashes = [];
const stylePattern = /<style(?:\s[^>]*)?>([\s\S]*?)<\/style>/gi;
let match;
while ((match = stylePattern.exec(html)) !== null) {
  const hash = crypto.createHash('sha256').update(match[1], 'utf8').digest('base64');
  styleHashes.push(`'sha256-${hash}'`);
}

if (styleHashes.length === 0) {
  throw new Error(`Expected at least one inlined <style> block in ${indexPath}`);
}

const template = fs.readFileSync(templatePath, 'utf8');
const styleSrcDirective = `style-src 'self' ${styleHashes.join(' ')};`;
if (!/style-src\s+[^;]+;/i.test(template)) {
  throw new Error(`Missing style-src directive in ${templatePath}`);
}

const updated = template.replace(/style-src\s+[^;]+;/i, styleSrcDirective);

if (/'unsafe-inline'/i.test(updated) || /'unsafe-eval'/i.test(updated)) {
  throw new Error('Refusing to emit _headers containing unsafe-inline or unsafe-eval');
}
if (/fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(updated)) {
  throw new Error('Refusing to emit _headers containing unused Google Fonts domains');
}

fs.writeFileSync(destHeadersPath, updated, 'utf8');
console.log(`Updated ${path.relative(process.cwd(), destHeadersPath)} with ${styleHashes.length} style-src SHA-256 hash(es): ${styleHashes.join(' ')}`);
