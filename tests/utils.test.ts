import { describe, expect, it } from 'vitest';
import { slugify } from '../src/utils/slugify';
import { buildPinterestShareUrl } from '../src/utils/pinterest';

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
