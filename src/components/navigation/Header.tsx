import { useEffect, useState, type FormEvent } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Bookmark, ExternalLink, Menu, Search, X } from 'lucide-react';
import { clsx } from 'clsx';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { useSavedOutfits } from '@/hooks/useSavedOutfits';
import { safeExternalUrl } from '@/utils/pinterest';
import { ThreadsLogo } from '@/components/editorial/ThreadsLogo';

const NAV_ITEMS = [
  { to: '/', label: 'Home', end: true },
  { to: '/discover', label: 'Discover' },
  { to: '/aesthetics', label: 'Aesthetics' },
  { to: '/collections', label: 'Collections' },
  { to: '/about', label: 'About' },
];

export function Header() {
  const { settings } = useSiteSettings();
  const { count: savedCount } = useSavedOutfits();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const pinterestHref = safeExternalUrl(settings.pinterest_url);

  useEffect(() => {
    if (!mobileOpen && !searchOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, searchOpen]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    setSearchOpen(false);
    setMobileOpen(false);
    if (trimmed) {
      navigate(`/discover?q=${encodeURIComponent(trimmed)}`);
    } else {
      navigate('/discover');
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#D8D1C5] bg-[#F5F2EC]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-editorial items-center justify-between gap-3 px-4 sm:px-6 lg:px-10">
        {/* Left: Mobile Menu + Brand Wordmark */}
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setSearchOpen(false);
              setMobileOpen((v) => !v);
            }}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="-ml-1.5 p-1.5 text-[#171717] transition-colors hover:text-[#6E2530] lg:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className="shrink-0 py-1"
            aria-label={`${settings.brand_name || 'THREADZZ'} home`}
          >
            <ThreadsLogo
              customText={settings.logo_text || settings.brand_name || 'THREADZZ'}
              variant="light"
              size="md"
            />
          </Link>
        </div>

        {/* Center: Primary Desktop Navigation */}
        <nav aria-label="Main navigation" className="hidden items-center gap-7 lg:flex">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                clsx(
                  'editorial-underline py-1 text-xs font-medium uppercase tracking-[0.14em] transition-colors whitespace-nowrap',
                  isActive ? 'text-[#171717]' : 'text-[#63605B] hover:text-[#171717]'
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Right: Utility Actions */}
        <div className="flex shrink-0 items-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              setSearchOpen((v) => !v);
            }}
            aria-label="Toggle archive search"
            aria-expanded={searchOpen}
            className="flex items-center gap-1.5 text-xs uppercase tracking-[0.12em] text-[#30302E] transition-colors hover:text-[#171717]"
          >
            <Search className="h-4 w-4" />
            <span className="hidden sm:inline">Search</span>
          </button>

          <Link
            to="/saved"
            aria-label={`Saved outfits (${savedCount})`}
            className="flex items-center gap-1.5 text-xs uppercase tracking-[0.12em] text-[#30302E] transition-colors hover:text-[#171717]"
          >
            <Bookmark className={clsx('h-4 w-4', savedCount > 0 && 'fill-[#6E2530] text-[#6E2530]')} />
            <span className="hidden sm:inline">Saved</span>
            <span className="font-mono text-[11px] text-[#63605B]">({savedCount})</span>
          </Link>

          {pinterestHref ? (
            <a
              href={pinterestHref}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden items-center gap-1 border border-[#171717] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#171717] transition-colors hover:bg-[#171717] hover:text-[#F5F2EC] md:inline-flex"
            >
              <span>Pinterest</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          ) : (
            <Link
              to="/discover?sort=most_saved"
              className="hidden items-center gap-1 border border-[#D8D1C5] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#30302E] transition-colors hover:border-[#171717] hover:text-[#171717] md:inline-flex"
            >
              <span>Pin Archive</span>
            </Link>
          )}
        </div>
      </div>

      {/* Inline Search Drawer */}
      {searchOpen && (
        <div className="border-t border-[#D8D1C5] bg-[#EAE5DC]/75 px-4 py-3 sm:px-6 lg:px-10">
          <form onSubmit={handleSearchSubmit} className="mx-auto flex max-w-2xl items-center gap-3">
            <label htmlFor="header-search-input" className="sr-only">
              Search outfits, aesthetics, or pieces
            </label>
            <input
              id="header-search-input"
              type="search"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search coats, city nights, campus denim, silhouettes..."
              className="w-full border-b border-[#63605B] bg-transparent py-1.5 text-sm text-[#171717] placeholder:text-[#63605B] focus:border-[#171717] focus:outline-none"
            />
            <button
              type="submit"
              className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#171717] hover:text-[#6E2530]"
            >
              Search
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              aria-label="Close search"
              className="p-1 text-[#63605B] hover:text-[#171717]"
            >
              <X className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-[#D8D1C5] bg-[#F5F2EC] px-6 py-6 lg:hidden">
          <nav aria-label="Mobile navigation" className="flex flex-col space-y-4">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  clsx(
                    'font-editorial text-2xl tracking-wide',
                    isActive ? 'text-[#6E2530]' : 'text-[#171717]'
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
            <div className="flex flex-wrap gap-4 border-t border-[#D8D1C5] pt-4">
              <Link
                to="/saved"
                onClick={() => setMobileOpen(false)}
                className="editorial-label text-[#30302E]"
              >
                Saved Outfits ({savedCount})
              </Link>
              <Link
                to="/contact"
                onClick={() => setMobileOpen(false)}
                className="editorial-label text-[#30302E]"
              >
                Contact
              </Link>
              {pinterestHref && (
                <a
                  href={pinterestHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="editorial-label text-[#6E2530]"
                >
                  Pinterest Profile ↗
                </a>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
