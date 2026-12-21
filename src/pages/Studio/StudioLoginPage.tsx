import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { backendMode, requestPasswordReset } from '@/services/api';
import { SeoHead } from '@/components/editorial/SeoHead';
import { ThreadsLogo } from '@/components/editorial/ThreadsLogo';
import { EditorialButton } from '@/components/ui/EditorialButton';

export function StudioLoginPage() {
  const { user, isAdmin, loading, login, logout } = useAuth();
  const { settings } = useSiteSettings();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [resetNotice, setResetNotice] = useState('');

  if (!loading && user && isAdmin) {
    return <Navigate to="/studio" replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setResetNotice('');
    setSubmitting(true);
    try {
      const authed = await login(email.trim(), password);
      if (authed.role !== 'admin') {
        setError('This account does not hold administrator privileges.');
        return;
      }
      navigate('/studio', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async () => {
    setError('');
    setResetNotice('');
    if (!email.trim()) {
      setError('Enter your administrator email address first to request a reset.');
      return;
    }
    try {
      await requestPasswordReset(email.trim());
      setResetNotice('Password reset instructions sent if the account exists.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initiate password reset.');
    }
  };

  return (
    <>
      <SeoHead
        title={`Studio Sign In — ${settings.brand_name || 'THREADZZ'}`}
        description="Private administrator access for THREADZZ Studio."
        path="/studio/login"
        noIndex
      />

      <div className="flex min-h-screen flex-col justify-between bg-[#F5F2EC] px-4 py-10 sm:px-6">
        <div className="mx-auto flex w-full max-w-md items-center justify-between border-b border-[#D8D1C5] pb-4">
          <Link to="/" aria-label="THREADZZ home">
            <ThreadsLogo
              customText={settings.logo_text || settings.brand_name || 'THREADZZ'}
              variant="light"
              size="sm"
            />
          </Link>
          <span className="editorial-label text-[#63605B]">STUDIO ACCESS</span>
        </div>

        <div className="mx-auto my-auto w-full max-w-md border border-[#D8D1C5] bg-[#EAE5DC]/45 p-7 sm:p-10">
          <div className="mb-6 flex items-center gap-2 text-[#6E2530]">
            <Lock className="h-4 w-4" />
            <span className="editorial-label">PRIVATE EDITORIAL WORKSPACE</span>
          </div>

          <h1 className="font-editorial text-4xl text-[#171717]">Sign in to Studio</h1>
          <p className="mt-2 text-xs leading-relaxed text-[#30302E]">
            Restricted to authorized administrators. Public registration is disabled.
          </p>

          {user && !isAdmin && (
            <div className="mt-6 border border-[#6E2530] bg-[#F5F2EC] p-4 text-xs text-[#30302E]">
              <p className="font-medium text-[#171717]">
                Signed in as {user.email} (role: {user.role}).
              </p>
              <p className="mt-1">Administrator role is required to open <code className="font-mono">/studio</code>.</p>
              <button
                type="button"
                onClick={() => void logout()}
                className="mt-3 font-mono text-[11px] uppercase tracking-[0.14em] text-[#6E2530] underline"
              >
                Sign out and switch account
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="studio-email" className="editorial-label block text-[#30302E]">
                Administrator Email
              </label>
              <input
                id="studio-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3.5 py-2.5 text-sm text-[#171717] focus:border-[#171717] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="studio-password" className="editorial-label block text-[#30302E]">
                Password
              </label>
              <input
                id="studio-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3.5 py-2.5 text-sm text-[#171717] focus:border-[#171717] focus:outline-none"
              />
            </div>

            {error && (
              <p role="alert" className="font-mono text-xs text-[#6E2530]">
                {error}
              </p>
            )}
            {resetNotice && (
              <p role="status" className="font-mono text-xs text-[#171717]">
                {resetNotice}
              </p>
            )}

            <EditorialButton type="submit" size="lg" className="w-full" disabled={submitting}>
              {submitting ? 'Verifying…' : 'Enter Studio'}
            </EditorialButton>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={handleReset}
                className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#63605B] hover:text-[#171717]"
              >
                Reset Password
              </button>
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#63605B]">
                Mode: {backendMode === 'supabase' ? 'Supabase' : 'Local Parity DB'}
              </span>
            </div>
          </form>

          <div className="mt-6 border-t border-[#D8D1C5] pt-4 text-[11px] leading-relaxed text-[#63605B]">
            First-time setup: run <code className="font-mono text-[#171717]">npm run bootstrap-admin</code>{' '}
            locally, or promote your Supabase Auth user in <code className="font-mono text-[#171717]">public.profiles</code>.
          </div>
        </div>

        <div className="mx-auto w-full max-w-md pt-4 text-center">
          <Link to="/" className="font-mono text-xs uppercase tracking-[0.14em] text-[#63605B] hover:text-[#171717]">
            ← Return to Public Site
          </Link>
        </div>
      </div>
    </>
  );
}
