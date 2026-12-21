import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { getCurrentUser, signInWithEmail, signOut as apiSignOut } from '@/services/api';
import { getSupabaseClient, hasStoredSupabaseSession, isSupabaseConfigured } from '@/lib/supabase';
import type { AuthUser } from '@/types';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const requestSeqRef = useRef(0);
  const mountedRef = useRef(true);

  const refresh = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    try {
      const current = await getCurrentUser();
      if (mountedRef.current && seq === requestSeqRef.current) {
        setUser(current);
      }
    } catch {
      if (mountedRef.current && seq === requestSeqRef.current) {
        setUser(null);
      }
    } finally {
      if (mountedRef.current && seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    if (isSupabaseConfigured) {
      const isStudioRoute =
        typeof window !== 'undefined' && window.location.pathname.startsWith('/studio');
      // Avoid downloading @supabase/supabase-js for anonymous visitors browsing public pages
      if (!hasStoredSupabaseSession() && !isStudioRoute) {
        setUser(null);
        setLoading(false);
        return () => {
          mountedRef.current = false;
        };
      }

      let timerId: number | null = null;
      let unsubscribe: (() => void) | null = null;
      void getSupabaseClient()
        .then((client) => {
          if (!mountedRef.current || !client) {
            if (mountedRef.current) setLoading(false);
            return;
          }
          const { data } = client.auth.onAuthStateChange((_event, _session) => {
            // Defer async auth/profile fetches out of Supabase's internal auth callback lock
            if (timerId !== null) window.clearTimeout(timerId);
            timerId = window.setTimeout(() => {
              void refresh();
            }, 0);
          });
          unsubscribe = () => data.subscription.unsubscribe();
        })
        .catch(() => {
          if (mountedRef.current) setLoading(false);
        });

      return () => {
        mountedRef.current = false;
        if (timerId !== null) window.clearTimeout(timerId);
        unsubscribe?.();
      };
    }

    void refresh();
    return () => {
      mountedRef.current = false;
    };
  }, [refresh]);

  const login = async (email: string, password: string) => {
    const loggedIn = await signInWithEmail(email, password);
    requestSeqRef.current += 1;
    setUser(loggedIn);
    setLoading(false);
    return loggedIn;
  };

  const logout = async () => {
    await apiSignOut();
    requestSeqRef.current += 1;
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAdmin: user?.role === 'admin',
        login,
        logout,
        refresh,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
