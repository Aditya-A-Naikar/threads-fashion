import { describe, expect, it } from 'vitest';
import { slugify } from '../src/utils/slugify';
import { buildPinterestShareUrl, isSafeImageUrl, resolveAbsoluteUrl, safeExternalUrl } from '../src/utils/pinterest';

describe('slugify', () => {
  it('converts editorial titles into clean lowercase slugs', () => {
    expect(slugify('Oversized Denim & Weekend Fit!')).toBe('oversized-denim-weekend-fit');
    expect(slugify('  Quiet Luxury — Cashmere 04  ')).toBe('quiet-luxury-cashmere-04');
  });
});

describe('buildPinterestShareUrl', () => {
  it('encodes outfit URL, vertical media URL, and description for Pinterest', () => {
    const shareUrl = buildPinterestShareUrl({
      pagePath: '/outfit/charcoal-overcoat-wide-vintage-denim',
      mediaPath: '/images/hero-main.jpg',
      description: 'Charcoal overcoat and wide denim',
    });
    expect(shareUrl.startsWith('https://www.pinterest.com/pin/create/button/?')).toBe(true);
    const parsed = new URL(shareUrl);
    expect(parsed.searchParams.get('url')).toContain('/outfit/charcoal-overcoat-wide-vintage-denim');
    expect(parsed.searchParams.get('media')).toContain('/images/hero-main.jpg');
    expect(parsed.searchParams.get('description')).toBe('Charcoal overcoat and wide denim');
  });
});

describe('safeExternalUrl', () => {
  it('allows only valid http and https URLs and blocks unsafe schemes', () => {
    expect(safeExternalUrl('https://www.pinterest.com/threadzz/')).toBe('https://www.pinterest.com/threadzz/');
    expect(safeExternalUrl('http://example.com/look')).toBe('http://example.com/look');
    expect(safeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(safeExternalUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(safeExternalUrl('not-a-url')).toBeNull();
    expect(safeExternalUrl('')).toBeNull();
    expect(safeExternalUrl(null)).toBeNull();
  });
});

describe('isSafeImageUrl & resolveAbsoluteUrl', () => {
  it('blocks unsafe image URL schemes and protocol-relative URLs', () => {
    expect(isSafeImageUrl('/images/hero-main.jpg')).toBe(true);
    expect(isSafeImageUrl('https://cdn.example.com/a.webp')).toBe(true);
    expect(isSafeImageUrl('')).toBe(true);
    expect(isSafeImageUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeImageUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeImageUrl('//evil.example/x.jpg')).toBe(false);
    expect(resolveAbsoluteUrl('//evil.example/x.jpg')).toBe('');
  });
});
