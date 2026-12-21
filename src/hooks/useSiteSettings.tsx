import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchSiteSettings } from '@/services/api';
import type { SiteSettings } from '@/types';

const DEFAULT_SETTINGS: SiteSettings = {
  brand_name: 'THREADZZ',
  logo_text: 'THREADZZ',
  tagline: 'Your style. Your rules. No repeats.',
  website_description:
    'An independent Gen Z fashion editorial and outfit discovery archive. Curated daily silhouettes, street aesthetics, outerwear studies, and pin-ready styling references.',
  pinterest_url: '',
  instagram_url: '',
  contact_email: '',
  hero_heading: 'Fits that speak before you do.',
  hero_description:
    'An ever-evolving edit of Gen Z outfits, personal aesthetics, statement outerwear, and everyday style inspiration.',
  hero_image: '/images/hero-main.jpg',
  hero_metadata: 'ISSUE 05 / AUTUMN–WINTER ARCHIVE / PIN-READY EDIT',
  featured_collection_slug: 'the-outerwear-edit',
  about_heading: 'Dressing without the script.',
  about_intro:
    'THREADZZ is an independent digital fashion publication and outfit index built around how Gen Z actually gets dressed—layered, unhurried, and allergic to repeat formulas.',
  about_story:
    'We treat everyday street style with the framing of a print magazine and the utility of a living moodboard.',
  about_image: '/images/about-editorial.jpg',
  footer_description:
    'A digital fashion editorial and outfit-discovery archive dedicated to contemporary Gen Z silhouettes, aesthetics, and Pinterest-ready styling notes.',
  newsletter_heading: 'The weekly outfit dispatch.',
  newsletter_description:
    'Receive newly archived fits, aesthetic breakdowns, and seasonal collection notes when fresh edits publish.',
};

interface SiteSettingsContextValue {
  settings: SiteSettings;
  isLoading: boolean;
  dataUpdatedAt: number;
  refetch: () => void;
}

const SiteSettingsContext = createContext<SiteSettingsContextValue>({
  settings: DEFAULT_SETTINGS,
  isLoading: false,
  dataUpdatedAt: 0,
  refetch: () => undefined,
});

export function SiteSettingsProvider({ children }: { children: ReactNode }) {
  const { data, isLoading, dataUpdatedAt, refetch } = useQuery({
    queryKey: ['site-settings'],
    queryFn: fetchSiteSettings,
    staleTime: 60_000,
  });

  const merged = useMemo<SiteSettings>(
    () => ({
      ...DEFAULT_SETTINGS,
      ...(data || {}),
    }),
    [data]
  );

  const stableRefetch = useCallback(() => {
    void refetch();
  }, [refetch]);

  const value = useMemo<SiteSettingsContextValue>(
    () => ({
      settings: merged,
      isLoading,
      dataUpdatedAt,
      refetch: stableRefetch,
    }),
    [merged, isLoading, dataUpdatedAt, stableRefetch]
  );

  return (
    <SiteSettingsContext.Provider value={value}>
      {children}
    </SiteSettingsContext.Provider>
  );
}

export function useSiteSettings() {
  return useContext(SiteSettingsContext);
}
