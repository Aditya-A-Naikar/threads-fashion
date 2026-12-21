import type { SupabaseClient } from '@supabase/supabase-js';

export const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim().replace(/\/+$/, '') || '';
export const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

let clientPromise: Promise<SupabaseClient> | null = null;

/**
 * Checks whether a Supabase Auth session key exists in localStorage without
 * downloading the @supabase/supabase-js SDK on anonymous public visits.
 */
export function hasStoredSupabaseSession(): boolean {
  if (!isSupabaseConfigured || typeof window === 'undefined') return false;
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && /^sb-.+-auth-token$/.test(key) && window.localStorage.getItem(key)) {
        return true;
      }
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * Lazily loads @supabase/supabase-js on demand so public visitors only pay for
 * lightweight PostgREST fetch calls while Studio & authenticated sessions retain
 * the full Auth/Storage/DB SDK.
 */
export async function getSupabaseClient(): Promise<SupabaseClient | null> {
  if (!isSupabaseConfigured) return null;
  if (!clientPromise) {
    clientPromise = import('@supabase/supabase-js').then(({ createClient }) =>
      createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
        },
      })
    );
  }
  return clientPromise;
}
