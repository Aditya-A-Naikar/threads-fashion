export function resolveAbsoluteUrl(pathOrUrl: string): string {
  if (!pathOrUrl) return '';
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  if (pathOrUrl.startsWith('//')) return '';
  const fallbackOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
  const base = (import.meta.env.VITE_SITE_URL as string | undefined)?.trim() || fallbackOrigin;
  const cleanBase = base.replace(/\/$/, '');
  const cleanPath = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return `${cleanBase}${cleanPath}`;
}

export function safeExternalUrl(raw?: string | null): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function isSafeImageUrl(raw?: string | null): boolean {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  return Boolean(safeExternalUrl(trimmed));
}

export function buildPinterestShareUrl(params: {
  pagePath: string;
  mediaPath: string;
  description: string;
}): string {
  const url = resolveAbsoluteUrl(params.pagePath);
  const media = resolveAbsoluteUrl(params.mediaPath);
  const query = new URLSearchParams({
    url,
    media,
    description: String(params.description || '').slice(0, 500),
  });
  return `https://www.pinterest.com/pin/create/button/?${query.toString()}`;
}
