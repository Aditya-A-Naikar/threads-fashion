const SESSION_STORAGE_KEY = 'threads_anon_session_id';

export function getAnonymousSessionId(): string {
  try {
    const existing = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (existing) return existing;
    const generated = crypto.randomUUID();
    window.localStorage.setItem(SESSION_STORAGE_KEY, generated);
    return generated;
  } catch {
    return 'anonymous';
  }
}
