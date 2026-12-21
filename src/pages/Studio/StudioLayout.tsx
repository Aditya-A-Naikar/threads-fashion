import { useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  FolderKanban,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Palette,
  Settings,
  Shirt,
  X,
} from 'lucide-react';
import { clsx } from 'clsx';
import { useAuth } from '@/hooks/useAuth';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { backendMode } from '@/services/api';
import { PageLoader } from '@/components/ui/LoadingStates';
import { ThreadsLogo } from '@/components/editorial/ThreadsLogo';

const STUDIO_LINKS = [
  { to: '/studio', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/studio/outfits', label: 'Outfits', icon: Shirt },
  { to: '/studio/aesthetics', label: 'Aesthetics', icon: Palette },
  { to: '/studio/collections', label: 'Collections', icon: FolderKanban },
  { to: '/studio/media', label: 'Media Library', icon: ImageIcon },
  { to: '/studio/inbox', label: 'Inbox & Dispatch', icon: Mail },
  { to: '/studio/settings', label: 'Site Settings', icon: Settings },
];

export function StudioLayout() {
  const { user, isAdmin, loading, logout } = useAuth();
  const { settings } = useSiteSettings();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [logoutError, setLogoutError] = useState('');

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F2EC]">
        <PageLoader label="Verifying studio credentials…" />
      </div>
    );
  }

  if (!user || !isAdmin) {
    return <Navigate to="/studio/login" replace />;
  }

  const handleLogout = async () => {
    setLogoutError('');
    try {
      await logout();
      navigate('/studio/login', { replace: true });
    } catch (err) {
      setLogoutError(err instanceof Error ? err.message : 'Sign-out failed. Please retry.');
    }
  };

  const navContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="border-b border-[#D8D1C5] px-5 py-5">
          <Link to="/" aria-label="THREADZZ home">
            <ThreadsLogo
              customText={settings.logo_text || settings.brand_name || 'THREADZZ'}
              variant="light"
              size="sm"
            />
          </Link>
          <p className="mt-2 editorial-label text-[#6E2530]">EDITORIAL STUDIO</p>
        </div>

        <nav aria-label="Studio navigation" className="space-y-1 p-3">
          {STUDIO_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  clsx(
                    'flex items-center gap-3 px-3 py-2.5 text-xs font-medium uppercase tracking-[0.12em] transition-colors',
                    isActive
                      ? 'bg-[#171717] text-[#F5F2EC]'
                      : 'text-[#30302E] hover:bg-[#EAE5DC] hover:text-[#171717]'
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-[#D8D1C5] p-4">
        <div className="text-xs text-[#30302E]">
          <p className="font-medium text-[#171717]">{user.display_name}</p>
          <p className="truncate font-mono text-[10px] text-[#63605B]">{user.email}</p>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[#63605B]">
            Backend: {backendMode === 'supabase' ? 'Supabase' : 'Local SQLite'}
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <Link
            to="/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-between border border-[#D8D1C5] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#171717] hover:border-[#171717]"
          >
            View Live Site <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex items-center justify-between border border-[#D8D1C5] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#6E2530] hover:border-[#6E2530]"
          >
            Sign Out <LogOut className="h-3.5 w-3.5" />
          </button>
          {logoutError && (
            <p role="alert" className="font-mono text-[10px] text-[#6E2530]">
              {logoutError}
            </p>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F5F2EC] text-[#171717]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-[#D8D1C5] bg-[#EAE5DC]/45 lg:block">
        <div className="sticky top-0 h-screen">{navContent}</div>
      </aside>

      {/* Mobile Header + Drawer */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#D8D1C5] bg-[#F5F2EC] px-4 lg:hidden">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label="Toggle studio menu"
            className="p-1.5 text-[#171717]"
          >
            {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <span className="font-editorial text-xl tracking-[0.14em] uppercase">STUDIO</span>
          <Link to="/" className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#63605B]">
            Live Site ↗
          </Link>
        </header>

        {sidebarOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <div className="w-72 border-r border-[#D8D1C5] bg-[#F5F2EC]">{navContent}</div>
            <button
              type="button"
              aria-label="Close studio menu backdrop"
              onClick={() => setSidebarOpen(false)}
              className="flex-1 bg-[#171717]/30"
            />
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
