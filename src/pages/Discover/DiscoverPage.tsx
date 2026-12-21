import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { fetchPublishedOutfits } from '@/services/api';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { SeoHead } from '@/components/editorial/SeoHead';
import { OutfitCard } from '@/components/outfits/OutfitCard';
import { OutfitGridSkeleton } from '@/components/ui/LoadingStates';
import { EmptyState } from '@/components/ui/EmptyState';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { FilterSelect } from '@/components/ui/FilterSelect';
import type { OutfitQueryParams } from '@/types';

export function DiscoverPage() {
  const { settings } = useSiteSettings();
  const [searchParams, setSearchParams] = useSearchParams();

  const queryParams: OutfitQueryParams = useMemo(
    () => ({
      q: searchParams.get('q') || '',
      aesthetic: searchParams.get('aesthetic') || '',
      colour: searchParams.get('colour') || '',
      season: searchParams.get('season') || '',
      occasion: searchParams.get('occasion') || '',
      gender: searchParams.get('gender') || '',
      style: searchParams.get('style') || '',
      silhouette: searchParams.get('silhouette') || '',
      collection: searchParams.get('collection') || '',
      tag: searchParams.get('tag') || '',
      sort: (searchParams.get('sort') as OutfitQueryParams['sort']) || 'newest',
      page: Math.max(1, Math.floor(Number(searchParams.get('page') || '1') || 1)),
      limit: 12,
    }),
    [searchParams]
  );

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['outfits', 'discover', queryParams],
    queryFn: () => fetchPublishedOutfits(queryParams),
  });

  const updateParam = (key: string, value: string, replace = false) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setSearchParams(next, { replace });
  };

  const resetAllFilters = () => {
    setSearchParams({});
  };

  const hasActiveFilters = Boolean(
    queryParams.q ||
      queryParams.aesthetic ||
      queryParams.colour ||
      queryParams.season ||
      queryParams.occasion ||
      queryParams.gender ||
      queryParams.style ||
      queryParams.silhouette ||
      queryParams.collection ||
      queryParams.tag
  );

  const facets = data?.facets;
  const outfits = data?.outfits || [];
  const totalPages = data?.totalPages || 1;
  const currentPage = data?.page || 1;

  return (
    <>
      <SeoHead
        title={`Discover Outfits — ${settings.brand_name || 'THREADZZ'}`}
        description="Search and filter Gen Z outfits by aesthetic, clothing style, silhouette, colour palette, season, and occasion."
        path="/discover"
      />

      <div className="mx-auto max-w-editorial px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
        {/* Page Header */}
        <div className="border-b border-[#D8D1C5] pb-8">
          <p className="editorial-label text-[#63605B]">OUTFIT ARCHIVE / DISCOVER</p>
          <div className="mt-3 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <h1 className="font-editorial text-5xl text-[#171717] md:text-6xl">
                The Outfit Archive
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#30302E]">
                Browse Gen Z silhouettes by mood, outerwear proportion, colour palette, and season.
                {typeof data?.total === 'number' && (
                  <span className="ml-2 font-mono text-xs text-[#63605B]">
                    ({data.total} {data.total === 1 ? 'fit' : 'fits'})
                  </span>
                )}
              </p>
            </div>

            {/* Search Input */}
            <div className="relative w-full md:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#63605B]" />
              <label htmlFor="discover-search" className="sr-only">
                Search outfits
              </label>
              <input
                id="discover-search"
                type="search"
                value={queryParams.q || ''}
                onChange={(e) => updateParam('q', e.target.value, true)}
                placeholder="Search coats, city nights, denim…"
                className="h-10 w-full border border-[#D8D1C5] bg-[#F5F2EC] pl-9 pr-3 text-sm text-[#171717] placeholder:text-[#63605B] focus:border-[#171717] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Reusable Custom Filter Dropdowns */}
        <div className="border-b border-[#D8D1C5] py-5">
          <div className="mb-3 flex items-center justify-between">
            <span className="inline-flex items-center gap-2 editorial-label text-[#63605B]">
              <SlidersHorizontal className="h-3.5 w-3.5" /> Filter Archive
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.14em] text-[#6E2530] hover:underline"
              >
                <X className="h-3 w-3" /> Clear All
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-8">
            <FilterSelect
              label="Filter by aesthetic"
              placeholder="All Aesthetics"
              value={queryParams.aesthetic || ''}
              options={(facets?.aesthetics || []).map((a) => ({ value: a.slug, label: a.name }))}
              onChange={(val) => updateParam('aesthetic', val)}
            />

            <FilterSelect
              label="Filter by clothing style"
              placeholder="All Clothing Styles"
              value={queryParams.style || ''}
              options={(facets?.styles || []).map((s) => ({ value: s, label: s }))}
              onChange={(val) => updateParam('style', val)}
            />

            <FilterSelect
              label="Filter by colour"
              placeholder="All Colours"
              value={queryParams.colour || ''}
              options={(facets?.colours || []).map((c) => ({ value: c, label: c }))}
              onChange={(val) => updateParam('colour', val)}
            />

            <FilterSelect
              label="Filter by season"
              placeholder="All Seasons"
              value={queryParams.season || ''}
              options={(facets?.seasons || []).map((s) => ({ value: s, label: s }))}
              onChange={(val) => updateParam('season', val)}
            />

            <FilterSelect
              label="Filter by occasion"
              placeholder="All Occasions"
              value={queryParams.occasion || ''}
              options={(facets?.occasions || []).map((o) => ({ value: o, label: o }))}
              onChange={(val) => updateParam('occasion', val)}
            />

            <FilterSelect
              label="Filter by gender presentation"
              placeholder="All Presentations"
              value={queryParams.gender || ''}
              options={(facets?.genders || []).map((g) => ({ value: g, label: g }))}
              onChange={(val) => updateParam('gender', val)}
            />

            <FilterSelect
              label="Filter by silhouette"
              placeholder="All Silhouettes"
              value={queryParams.silhouette || ''}
              options={(facets?.silhouettes || []).map((s) => ({ value: s, label: s }))}
              onChange={(val) => updateParam('silhouette', val)}
            />

            <FilterSelect
              label="Sort outfits"
              placeholder="Sort: Newest"
              value={queryParams.sort || 'newest'}
              variant="sort"
              align="right"
              options={[
                { value: 'newest', label: 'Sort: Newest' },
                { value: 'most_saved', label: 'Sort: Most Saved' },
                { value: 'featured', label: 'Sort: Featured' },
              ]}
              onChange={(val) => updateParam('sort', val || 'newest')}
            />
          </div>

          {queryParams.tag && (
            <div className="mt-3 flex items-center gap-2">
              <span className="editorial-label text-[#63605B]">Active Tag:</span>
              <button
                type="button"
                onClick={() => updateParam('tag', '')}
                className="inline-flex items-center gap-1 border border-[#6E2530] bg-[#6E2530] px-2.5 py-0.5 font-mono text-[11px] text-[#F5F2EC]"
              >
                #{queryParams.tag} <X className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>

        {/* Results */}
        <div className="pt-10">
          {isLoading ? (
            <OutfitGridSkeleton count={6} columns={3} />
          ) : isError ? (
            <EmptyState
              label="CONNECTION ERROR"
              title="Unable to load outfits right now."
              description={error instanceof Error ? error.message : 'Please try refreshing the archive.'}
              actionLabel="Retry Request"
              onAction={() => void refetch()}
            />
          ) : outfits.length === 0 ? (
            <EmptyState
              label="NO MATCHES"
              title="Nothing in this cut yet."
              description="No published outfits match your current filters. Clear a few selections to reopen the wider index."
              actionLabel="Reset All Filters"
              onAction={resetAllFilters}
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-x-6 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
                {outfits.map((outfit, idx) => (
                  <div key={outfit.id} className={idx % 3 === 1 ? 'lg:mt-8' : ''}>
                    <OutfitCard
                      outfit={outfit}
                      aspect={idx % 2 === 0 ? '2/3' : '4/5'}
                      eager={idx === 0}
                      showDate
                      showTags
                    />
                  </div>
                ))}
              </div>

              {totalPages > 1 && (
                <div className="mt-16 flex items-center justify-center gap-4 border-t border-[#D8D1C5] pt-8">
                  <EditorialButton
                    variant="outline"
                    size="sm"
                    disabled={currentPage <= 1}
                    onClick={() => updateParam('page', String(currentPage - 1))}
                  >
                    Previous
                  </EditorialButton>
                  <span className="font-mono text-xs text-[#63605B]">
                    Page {currentPage} of {totalPages}
                  </span>
                  <EditorialButton
                    variant="outline"
                    size="sm"
                    disabled={currentPage >= totalPages}
                    onClick={() => updateParam('page', String(currentPage + 1))}
                  >
                    Next
                  </EditorialButton>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
