import { useEffect } from 'react';
import { resolveAbsoluteUrl } from '@/utils/pinterest';

interface SeoHeadProps {
  title: string;
  description: string;
  path?: string;
  image?: string;
  type?: 'website' | 'article';
  noIndex?: boolean;
  structuredData?: Record<string, unknown>;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function SeoHead({
  title,
  description,
  path,
  image = '/images/hero-main.jpg',
  type = 'website',
  noIndex = false,
  structuredData,
}: SeoHeadProps) {
  useEffect(() => {
    document.title = title;
    const canonicalUrl = resolveAbsoluteUrl(path || window.location.pathname);
    const absoluteImage = resolveAbsoluteUrl(image);

    upsertMeta('name', 'description', description);
    upsertMeta('name', 'robots', noIndex ? 'noindex, nofollow' : 'index, follow');

    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:type', type);
    upsertMeta('property', 'og:url', canonicalUrl);
    if (absoluteImage) upsertMeta('property', 'og:image', absoluteImage);

    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', description);
    if (absoluteImage) upsertMeta('name', 'twitter:image', absoluteImage);

    let canonicalEl = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonicalEl) {
      canonicalEl = document.createElement('link');
      canonicalEl.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.setAttribute('href', canonicalUrl);

    const existingLd = document.getElementById('threads-json-ld');
    if (structuredData) {
      const script = existingLd || document.createElement('script');
      script.id = 'threads-json-ld';
      script.setAttribute('type', 'application/ld+json');
      script.textContent = JSON.stringify(structuredData);
      if (!existingLd) document.head.appendChild(script);
    } else if (existingLd) {
      existingLd.remove();
    }
  }, [title, description, path, image, type, noIndex, structuredData]);

  return null;
}
