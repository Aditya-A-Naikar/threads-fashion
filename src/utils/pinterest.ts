export function resolveAbsoluteUrl(pathOrUrl: string): string {
  if (!pathOrUrl) return '';
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const fallbackOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
  const base = (import.meta.env.VITE_SITE_URL as string | undefined)?.trim() || fallbackOrigin;
  const cleanBase = base.replace(/\/$/, '');
  const cleanPath = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return `${cleanBase}${cleanPath}`;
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
    description: params.description.slice(0, 500),
  });
  return `https://www.pinterest.com/pin/create/button/?${query.toString()}`;
}
