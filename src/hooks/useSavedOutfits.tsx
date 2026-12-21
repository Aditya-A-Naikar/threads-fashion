import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  addUserSavedOutfit,
  fetchUserSavedIds,
  recordContentEvent,
  removeUserSavedOutfit,
} from '@/services/api';
import { useAuth } from './useAuth';

const STORAGE_KEY = 'threads_saved_outfits_v1';
const LEGACY_STORAGE_KEY = 'offscript_saved_outfits_v1';

interface SavedOutfitsContextValue {
  savedIds: string[];
  isSaved: (outfitId: string) => boolean;
  toggleSave: (outfitId: string) => Promise<boolean>;
  removeSaved: (outfitId: string) => Promise<void>;
  count: number;
}

const SavedOutfitsContext = createContext<SavedOutfitsContextValue | null>(null);

function readLocalIds(): string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) ?? window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const ids = Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
    if (!window.localStorage.getItem(STORAGE_KEY) && ids.length > 0) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    }
    return ids;
  } catch {
    return [];
  }
}

function writeLocalIds(ids: string[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function SavedOutfitsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [savedIds, setSavedIds] = useState<string[]>(() => readLocalIds());
  const savedIdsRef = useRef<string[]>(savedIds);

  useEffect(() => {
    savedIdsRef.current = savedIds;
  }, [savedIds]);

  // Sync account-level saved outfits when authenticated, preserving local browser saves
  useEffect(() => {
    if (!user) return;
    let active = true;
    (async () => {
      try {
        const remoteIds = await fetchUserSavedIds();
        const localIds = readLocalIds();
        const merged = Array.from(new Set([...localIds, ...remoteIds]));
        const missingRemotely = localIds.filter((id) => !remoteIds.includes(id));
        if (missingRemotely.length > 0) {
          await Promise.allSettled(
            missingRemotely.map((id) => addUserSavedOutfit(id, user.id))
          );
        }
        if (active) {
          savedIdsRef.current = merged;
          setSavedIds(merged);
          writeLocalIds(merged);
        }
      } catch {
        // Keep local favourites working cleanly
      }
    })();
    return () => {
      active = false;
    };
  }, [user]);

  const isSaved = (outfitId: string) => savedIds.includes(outfitId);

  const toggleSave = async (outfitId: string): Promise<boolean> => {
    const current = savedIdsRef.current;
    const currentlySaved = current.includes(outfitId);
    const next = currentlySaved
      ? current.filter((id) => id !== outfitId)
      : [outfitId, ...current];

    savedIdsRef.current = next;
    setSavedIds(next);
    writeLocalIds(next);

    if (!currentlySaved) {
      void recordContentEvent(outfitId, 'save_action');
      if (user) {
        await addUserSavedOutfit(outfitId, user.id).catch(() => undefined);
      }
    } else if (user) {
      await removeUserSavedOutfit(outfitId, user.id).catch(() => undefined);
    }

    return !currentlySaved;
  };

  const removeSaved = async (outfitId: string) => {
    const next = savedIdsRef.current.filter((id) => id !== outfitId);
    savedIdsRef.current = next;
    setSavedIds(next);
    writeLocalIds(next);
    if (user) {
      await removeUserSavedOutfit(outfitId, user.id).catch(() => undefined);
    }
  };

  return (
    <SavedOutfitsContext.Provider
      value={{
        savedIds,
        isSaved,
        toggleSave,
        removeSaved,
        count: savedIds.length,
      }}
    >
      {children}
    </SavedOutfitsContext.Provider>
  );
}

export function useSavedOutfits() {
  const ctx = useContext(SavedOutfitsContext);
  if (!ctx) throw new Error('useSavedOutfits must be used inside SavedOutfitsProvider');
  return ctx;
}
