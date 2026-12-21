import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { fetchPublishedAesthetics } from '@/services/api';
import { safeExternalUrl } from '@/utils/pinterest';
import { NewsletterForm } from '@/components/forms/NewsletterForm';
import { ThreadsLogo } from '@/components/editorial/ThreadsLogo';

export function Footer() {
  const { settings } = useSiteSettings();
  const { data: aesthetics = [] } = useQuery({
    queryKey: ['aesthetics', 'published'],
    queryFn: fetchPublishedAesthetics,
    staleTime: 120_000,
  });

  const year = new Date().getFullYear();
  const pinterestHref = safeExternalUrl(settings.pinterest_url);
  const instagramHref = safeExternalUrl(settings.instagram_url);

  return (
    <footer className="border-t border-[#D8D1C5] bg-[#EAE5DC]/60 text-[#171717]">
      <div className="mx-auto max-w-editorial px-4 py-16 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 gap-12 md:grid-cols-12">
          {/* Brand Column */}
          <div className="space-y-4 md:col-span-4">
            <Link to="/" className="inline-block" aria-label={`${settings.brand_name || 'THREADZZ'} home`}>
              <ThreadsLogo
                customText={settings.logo_text || settings.brand_name || 'THREADZZ'}
                variant="light"
                size="lg"
              />
            </Link>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#6E2530]">
              {settings.tagline}
            </p>
            <p className="max-w-sm text-sm leading-relaxed text-[#30302E]">
              {settings.footer_description}
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              {pinterestHref && (
                <a
                  href={pinterestHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 border border-[#171717] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] hover:bg-[#171717] hover:text-[#F5F2EC]"
                >
                  Pinterest <ExternalLink className="h-3 w-3" />
                </a>
              )}
              {instagramHref && (
                <a
                  href={instagramHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 border border-[#D8D1C5] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] hover:border-[#171717]"
                >
                  Instagram <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>

          {/* Explore Links */}
          <div className="space-y-3 md:col-span-2">
            <p className="editorial-label text-[#63605B]">Explore</p>
            <ul className="space-y-2.5 text-sm text-[#30302E]">
              <li><Link to="/discover" className="editorial-underline hover:text-[#171717]">Discover Fits</Link></li>
              <li><Link to="/aesthetics" className="editorial-underline hover:text-[#171717]">Aesthetics</Link></li>
              <li><Link to="/collections" className="editorial-underline hover:text-[#171717]">Collections</Link></li>
              <li><Link to="/collections/the-outerwear-edit" className="editorial-underline hover:text-[#171717]">The Outerwear Edit</Link></li>
              <li><Link to="/saved" className="editorial-underline hover:text-[#171717]">Saved Archive</Link></li>
              <li><Link to="/about" className="editorial-underline hover:text-[#171717]">About</Link></li>
              <li><Link to="/contact" className="editorial-underline hover:text-[#171717]">Contact</Link></li>
            </ul>
          </div>

          {/* Aesthetics Directory Links */}
          <div className="space-y-3 md:col-span-2">
            <p className="editorial-label text-[#63605B]">Aesthetics</p>
            <ul className="space-y-2.5 text-sm text-[#30302E]">
              {aesthetics.slice(0, 6).map((a) => (
                <li key={a.id}>
                  <Link to={`/aesthetics/${a.slug}`} className="editorial-underline hover:text-[#171717]">
                    {a.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Newsletter Column */}
          <div className="space-y-4 md:col-span-4">
            <p className="editorial-label text-[#63605B]">Editorial Dispatch</p>
            <h3 className="font-editorial text-2xl text-[#171717]">
              {settings.newsletter_heading || 'The weekly outfit dispatch.'}
            </h3>
            <p className="text-xs leading-relaxed text-[#30302E]">
              {settings.newsletter_description}
            </p>
            <NewsletterForm compact idPrefix="footer-nl" />
          </div>
        </div>

        {/* Bottom Legal Rule */}
        <div className="mt-14 flex flex-col items-start justify-between gap-4 border-t border-[#D8D1C5] pt-6 text-xs text-[#63605B] sm:flex-row sm:items-center">
          <p>
            © {year} {settings.brand_name || 'THREADZZ'}. Digital Gen Z fashion archive.
          </p>
          <div className="flex flex-wrap items-center gap-6">
            <Link to="/privacy" className="hover:text-[#171717]">Privacy Policy</Link>
            <Link to="/terms" className="hover:text-[#171717]">Terms of Use</Link>
            <Link to="/studio" className="font-mono text-[10px] uppercase tracking-[0.14em] hover:text-[#171717]">
              Studio
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
