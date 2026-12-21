import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ArrowUpRight, Bookmark } from 'lucide-react';
import { clsx } from 'clsx';
import {
  fetchPublishedAesthetics,
  fetchPublishedCollections,
  fetchPublishedOutfits,
} from '@/services/api';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { safeExternalUrl } from '@/utils/pinterest';
import { SeoHead } from '@/components/editorial/SeoHead';
import { EditorialImage } from '@/components/ui/EditorialImage';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { FilterSelect } from '@/components/ui/FilterSelect';
import { OutfitCard } from '@/components/outfits/OutfitCard';
import { OutfitGridSkeleton } from '@/components/ui/LoadingStates';
import { NewsletterForm } from '@/components/forms/NewsletterForm';
import type { OutfitQueryParams } from '@/types';

export function HomePage() {
  const { settings } = useSiteSettings();
  const [indexFilters, setIndexFilters] = useState<OutfitQueryParams>({
    sort: 'newest',
    limit: 6,
  });

  const { data: latestRes, isLoading: loadingLatest, isError: errorLatest, refetch: refetchLatest } = useQuery({
    queryKey: ['outfits', 'home-latest'],
    queryFn: () => fetchPublishedOutfits({ sort: 'newest', limit: 5 }),
  });

  const { data: aesthetics = [], isLoading: loadingAesthetics } = useQuery({
    queryKey: ['aesthetics', 'published'],
    queryFn: fetchPublishedAesthetics,
  });

  const { data: indexRes, isLoading: loadingIndex, isError: errorIndex, refetch: refetchIndex } = useQuery({
    queryKey: ['outfits', 'home-index', indexFilters],
    queryFn: () => fetchPublishedOutfits(indexFilters),
  });

  const { data: featuredCollections = [] } = useQuery({
    queryKey: ['collections', 'featured'],
    queryFn: () => fetchPublishedCollections(true),
  });

  const pinterestHref = safeExternalUrl(settings.pinterest_url);

  const latestOutfits = latestRes?.outfits || [];
  const leadOutfit = latestOutfits[0];
  const secondaryLatest = latestOutfits.slice(1, 5);
  const facets = indexRes?.facets;

  const spotlightCollection =
    featuredCollections.find((c) => c.slug === settings.featured_collection_slug) ||
    featuredCollections.find((c) => c.slug === 'the-outerwear-edit') ||
    featuredCollections[0];

  const curatedGridCollections = featuredCollections
    .filter((c) => c.id !== spotlightCollection?.id)
    .slice(0, 6);

  const updateIndexFilter = (patch: Partial<OutfitQueryParams>) => {
    setIndexFilters((prev) => ({ ...prev, ...patch }));
  };

  return (
    <>
      <SeoHead
        title={`${settings.brand_name || 'THREADZZ'} — ${settings.tagline || 'Gen Z Fashion Editorial & Outfit Discovery'}`}
        description={settings.website_description}
        path="/"
        image={settings.hero_image}
      />

      {/* SECTION 1: ASYMMETRIC EDITORIAL HERO */}
      <section className="border-b border-[#D8D1C5]">
        <div className="mx-auto grid max-w-editorial grid-cols-1 lg:grid-cols-12">
          {/* Left Editorial Column */}
          <div className="flex flex-col justify-between px-4 py-12 sm:px-6 lg:col-span-6 lg:border-r lg:border-[#D8D1C5] lg:px-10 lg:py-16">
            <div className="space-y-8">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D8D1C5] pb-4">
                <span className="editorial-label text-[#63605B]">
                  {settings.hero_metadata || 'ISSUE 05 / ARCHIVE / PIN-READY EDIT'}
                </span>
                <span className="editorial-label text-[#6E2530]">GEN Z OUTFIT INDEX</span>
              </div>

              <h1 className="font-editorial text-5xl leading-[0.98] tracking-tight text-[#171717] sm:text-6xl xl:text-[4.5rem]">
                {settings.hero_heading || 'Fits that speak before you do.'}
              </h1>

              <p className="max-w-md text-base leading-relaxed text-[#30302E]">
                {settings.hero_description ||
                  'An ever-evolving edit of Gen Z outfits, personal aesthetics, statement outerwear, and everyday style inspiration.'}
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <Link to="/discover">
                  <EditorialButton size="lg">
                    Discover Outfits <ArrowRight className="h-3.5 w-3.5" />
                  </EditorialButton>
                </Link>
                <Link to="/collections/the-outerwear-edit">
                  <EditorialButton variant="outline" size="lg">
                    The Outerwear Edit
                  </EditorialButton>
                </Link>
              </div>
            </div>

            {/* Subtle Pinterest Editorial Callout & Index Metrics */}
            <div className="mt-14 grid grid-cols-2 gap-6 border-t border-[#D8D1C5] pt-6 sm:grid-cols-3">
              <div>
                <p className="editorial-label text-[#63605B]">CURATED FITS</p>
                <p className="mt-1 font-editorial text-2xl text-[#171717]">
                  {latestRes?.total ?? '—'} Archived
                </p>
              </div>
              <div>
                <p className="editorial-label text-[#63605B]">AESTHETICS</p>
                <p className="mt-1 font-editorial text-2xl text-[#171717]">
                  {aesthetics.length || '—'} Styles
                </p>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <p className="editorial-label text-[#63605B]">PINTEREST</p>
                {pinterestHref ? (
                  <a
                    href={pinterestHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-[#6E2530] hover:underline"
                  >
                    Save on Pinterest <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <Link
                    to="/saved"
                    className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-[#171717] hover:text-[#6E2530]"
                  >
                    <Bookmark className="h-3.5 w-3.5" /> Save to Moodboard
                  </Link>
                )}
              </div>
            </div>
          </div>

          {/* Right Offset Visual Plate */}
          <div className="relative bg-[#EAE5DC]/40 p-4 sm:p-8 lg:col-span-6 lg:p-12">
            <div className="mx-auto max-w-lg lg:ml-auto lg:mr-0">
              <div className="mb-3 flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.16em] text-[#63605B]">
                <span>PLATE 01 / FEATURED SILHOUETTE</span>
                <span>2:3 EDITORIAL FRAME</span>
              </div>
              <Link to={leadOutfit ? `/outfit/${leadOutfit.slug}` : '/discover'} className="group block">
                <EditorialImage
                  src={settings.hero_image || '/images/hero-main.jpg'}
                  alt="Gen Z editorial silhouette wearing oversized charcoal wool coat and wide denim"
                  aspect="2/3"
                  sizes="(max-width: 1024px) 100vw, 512px"
                  eager
                  imgClassName="group-hover:scale-[1.02]"
                />
              </Link>
              {leadOutfit && (
                <div className="mt-4 flex items-baseline justify-between gap-4 border-t border-[#D8D1C5] pt-3">
                  <Link
                    to={`/outfit/${leadOutfit.slug}`}
                    className="font-editorial text-xl text-[#171717] hover:text-[#6E2530]"
                  >
                    {leadOutfit.title}
                  </Link>
                  <span className="editorial-label shrink-0 text-[#63605B]">
                    {leadOutfit.aesthetic?.name || leadOutfit.season}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: THE LATEST EDIT (Asymmetric Editorial Spread) */}
      <section className="border-b border-[#D8D1C5] py-16 lg:py-24">
        <div className="mx-auto max-w-editorial px-4 sm:px-6 lg:px-10">
          <div className="mb-12 flex flex-col justify-between gap-4 border-b border-[#D8D1C5] pb-6 md:flex-row md:items-end">
            <div>
              <p className="editorial-label text-[#63605B]">01 / THE LATEST EDIT</p>
              <h2 className="mt-2 font-editorial text-4xl text-[#171717] md:text-5xl">
                Recent silhouettes off the roll.
              </h2>
            </div>
            <Link
              to="/discover"
              className="editorial-underline inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.14em] text-[#171717]"
            >
              View Full Archive <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loadingLatest ? (
            <OutfitGridSkeleton count={4} columns={3} />
          ) : errorLatest ? (
            <div className="border border-[#D8D1C5] bg-[#EAE5DC]/40 px-6 py-12 text-center">
              <p className="font-editorial text-2xl text-[#171717]">Unable to load the latest edit.</p>
              <button
                type="button"
                onClick={() => void refetchLatest()}
                className="mt-4 font-mono text-xs uppercase tracking-[0.14em] text-[#6E2530] underline"
              >
                Retry
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
              {leadOutfit && (
                <div className="lg:col-span-5">
                  <OutfitCard
                    outfit={leadOutfit}
                    aspect="2/3"
                    showDate
                    showTags
                    indexLabel="LEAD / 01"
                  />
                </div>
              )}
              <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:col-span-7">
                {secondaryLatest.map((outfit, idx) => (
                  <div key={outfit.id} className={idx % 2 === 1 ? 'sm:mt-10' : ''}>
                    <OutfitCard
                      outfit={outfit}
                      aspect={idx % 2 === 0 ? '4/5' : '2/3'}
                      showDate
                      showTags
                      indexLabel={`0${idx + 2}`}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* SECTION 3: EXPLORE THE AESTHETICS */}
      <section className="border-b border-[#D8D1C5] bg-[#EAE5DC]/35 py-16 lg:py-24">
        <div className="mx-auto max-w-editorial px-4 sm:px-6 lg:px-10">
          <div className="mb-12 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="editorial-label text-[#63605B]">02 / AESTHETIC DIRECTORY</p>
              <h2 className="mt-2 font-editorial text-4xl text-[#171717] md:text-5xl">
                Explore the aesthetics.
              </h2>
            </div>
            <Link
              to="/aesthetics"
              className="editorial-underline inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.14em] text-[#171717]"
            >
              All Aesthetics ({aesthetics.length}) <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loadingAesthetics ? (
            <OutfitGridSkeleton count={4} columns={4} />
          ) : (
            <div className="grid grid-cols-2 gap-x-5 gap-y-10 md:grid-cols-3 lg:grid-cols-4">
              {aesthetics.map((aes, index) => (
                <Link
                  key={aes.id}
                  to={`/aesthetics/${aes.slug}`}
                  className="group block border-b border-[#D8D1C5] pb-4"
                >
                  <EditorialImage
                    src={aes.cover_image}
                    alt={`${aes.name} Gen Z fashion aesthetic`}
                    aspect={index % 3 === 1 ? '4/5' : '2/3'}
                    sizes="(max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw"
                    imgClassName="group-hover:scale-[1.03]"
                  />
                  <div className="mt-3 flex items-baseline justify-between gap-2">
                    <h3 className="font-editorial text-xl text-[#171717] group-hover:text-[#6E2530] sm:text-2xl">
                      {aes.name}
                    </h3>
                    <span className="font-mono text-[10px] text-[#63605B]">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#30302E]">
                    {aes.description}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* SECTION 4: THE OUTFIT INDEX (Interactive Custom FilterSelect Browser) */}
      <section className="border-b border-[#D8D1C5] py-16 lg:py-24">
        <div className="mx-auto max-w-editorial px-4 sm:px-6 lg:px-10">
          <div className="mb-8 flex flex-col justify-between gap-4 border-b border-[#D8D1C5] pb-6 md:flex-row md:items-end">
            <div>
              <p className="editorial-label text-[#63605B]">03 / THE OUTFIT INDEX</p>
              <h2 className="mt-2 font-editorial text-4xl text-[#171717] md:text-5xl">
                Filter by silhouette, palette &amp; mood.
              </h2>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => updateIndexFilter({ sort: 'newest' })}
                className={clsx(
                  'border px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.14em] transition-colors',
                  indexFilters.sort === 'newest'
                    ? 'border-[#171717] bg-[#171717] text-[#F5F2EC]'
                    : 'border-[#D8D1C5] text-[#30302E] hover:border-[#171717]'
                )}
              >
                Recently Added
              </button>
              <button
                type="button"
                onClick={() => updateIndexFilter({ sort: 'most_saved' })}
                className={clsx(
                  'border px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.14em] transition-colors',
                  indexFilters.sort === 'most_saved'
                    ? 'border-[#171717] bg-[#171717] text-[#F5F2EC]'
                    : 'border-[#D8D1C5] text-[#30302E] hover:border-[#171717]'
                )}
              >
                Popular
              </button>
            </div>
          </div>

          {/* Reusable Custom Filter Dropdowns */}
          {facets && (
            <div className="mb-10 grid grid-cols-2 gap-3 border-b border-[#D8D1C5] pb-6 sm:grid-cols-3 lg:grid-cols-7">
              {facets.aesthetics.length > 0 && (
                <FilterSelect
                  label="Filter by aesthetic"
                  placeholder="All Aesthetics"
                  value={indexFilters.aesthetic || ''}
                  options={facets.aesthetics.map((a) => ({ value: a.slug, label: a.name }))}
                  onChange={(val) => updateIndexFilter({ aesthetic: val || undefined })}
                />
              )}

              {facets.styles.length > 0 && (
                <FilterSelect
                  label="Filter by clothing style"
                  placeholder="All Clothing Styles"
                  value={indexFilters.style || ''}
                  options={facets.styles.map((s) => ({ value: s, label: s }))}
                  onChange={(val) => updateIndexFilter({ style: val || undefined })}
                />
              )}

              {facets.silhouettes?.length > 0 && (
                <FilterSelect
                  label="Filter by silhouette"
                  placeholder="All Silhouettes"
                  value={indexFilters.silhouette || ''}
                  options={facets.silhouettes.map((s) => ({ value: s, label: s }))}
                  onChange={(val) => updateIndexFilter({ silhouette: val || undefined })}
                />
              )}

              {facets.colours.length > 0 && (
                <FilterSelect
                  label="Filter by colour palette"
                  placeholder="All Colours"
                  value={indexFilters.colour || ''}
                  options={facets.colours.map((c) => ({ value: c, label: c }))}
                  onChange={(val) => updateIndexFilter({ colour: val || undefined })}
                />
              )}

              {facets.seasons.length > 0 && (
                <FilterSelect
                  label="Filter by season"
                  placeholder="All Seasons"
                  value={indexFilters.season || ''}
                  options={facets.seasons.map((s) => ({ value: s, label: s }))}
                  onChange={(val) => updateIndexFilter({ season: val || undefined })}
                />
              )}

              {facets.occasions.length > 0 && (
                <FilterSelect
                  label="Filter by occasion"
                  placeholder="All Occasions"
                  value={indexFilters.occasion || ''}
                  options={facets.occasions.map((o) => ({ value: o, label: o }))}
                  onChange={(val) => updateIndexFilter({ occasion: val || undefined })}
                />
              )}

              {facets.genders.length > 0 && (
                <FilterSelect
                  label="Filter by presentation"
                  placeholder="All Presentations"
                  value={indexFilters.gender || ''}
                  align="right"
                  options={facets.genders.map((g) => ({ value: g, label: g }))}
                  onChange={(val) => updateIndexFilter({ gender: val || undefined })}
                />
              )}
            </div>
          )}

          {loadingIndex ? (
            <OutfitGridSkeleton count={6} columns={3} />
          ) : errorIndex ? (
            <div className="border border-[#D8D1C5] bg-[#EAE5DC]/40 px-6 py-12 text-center">
              <p className="font-editorial text-2xl text-[#171717]">Unable to load the outfit index.</p>
              <button
                type="button"
                onClick={() => void refetchIndex()}
                className="mt-4 font-mono text-xs uppercase tracking-[0.14em] text-[#6E2530] underline"
              >
                Retry
              </button>
            </div>
          ) : (indexRes?.outfits || []).length === 0 ? (
            <div className="border border-[#D8D1C5] bg-[#EAE5DC]/40 px-6 py-12 text-center">
              <p className="font-editorial text-2xl text-[#171717]">No matching fits in this filter combination.</p>
              <button
                type="button"
                onClick={() => setIndexFilters({ sort: 'newest', limit: 6 })}
                className="mt-4 font-mono text-xs uppercase tracking-[0.14em] text-[#6E2530] underline"
              >
                Reset Index Filters
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
                {(indexRes?.outfits || []).map((outfit, idx) => (
                  <OutfitCard
                    key={outfit.id}
                    outfit={outfit}
                    aspect={idx % 2 === 0 ? '2/3' : '4/5'}
                  />
                ))}
              </div>
              <div className="mt-12 flex justify-center">
                <Link to="/discover">
                  <EditorialButton variant="outline" size="lg">
                    Open Full Discover Archive ({indexRes?.total ?? 0})
                  </EditorialButton>
                </Link>
              </div>
            </>
          )}
        </div>
      </section>

      {/* SECTION 5: FEATURED COLLECTION SPOTLIGHT + COLLECTION CHAPTERS */}
      {spotlightCollection && (
        <section className="border-b border-[#D8D1C5] bg-[#171717] py-16 text-[#F5F2EC] lg:py-24">
          <div className="mx-auto max-w-editorial px-4 sm:px-6 lg:px-10">
            <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-5">
                <p className="editorial-label text-[#DDD3F3]">
                  04 / FEATURED COLLECTION · CHAPTER{' '}
                  {String(spotlightCollection.chapter_number || 1).padStart(2, '0')}
                  {spotlightCollection.season ? ` · ${spotlightCollection.season}` : ''}
                </p>
                <h2 className="font-editorial text-4xl leading-tight sm:text-5xl">
                  {spotlightCollection.title}
                </h2>
                <p className="text-sm leading-relaxed text-[#EAE5DC]/85">
                  {spotlightCollection.description}
                </p>
                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <Link to={`/collections/${spotlightCollection.slug}`}>
                    <EditorialButton
                      variant="secondary"
                      size="lg"
                      className="bg-[#F5F2EC] text-[#171717] hover:bg-[#EAE5DC]"
                    >
                      Explore Collection ({spotlightCollection.outfit_count}) <ArrowRight className="h-3.5 w-3.5" />
                    </EditorialButton>
                  </Link>
                  <Link
                    to="/collections"
                    className="font-mono text-xs uppercase tracking-[0.14em] text-[#DDD3F3] underline-offset-4 hover:underline"
                  >
                    All Collections
                  </Link>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:col-span-7">
                <div className="mt-6">
                  <Link to={`/collections/${spotlightCollection.slug}`} className="group block">
                    <EditorialImage
                      src={spotlightCollection.cover_image}
                      alt={spotlightCollection.title}
                      aspect="2/3"
                      imgClassName="group-hover:scale-[1.03]"
                    />
                  </Link>
                </div>
                <div className="space-y-4">
                  {(spotlightCollection.outfits || []).slice(0, 2).map((o) => (
                    <Link key={o.id} to={`/outfit/${o.slug}`} className="group block">
                      <EditorialImage
                        src={o.cover_image}
                        alt={o.title}
                        aspect="4/5"
                        imgClassName="group-hover:scale-[1.03]"
                      />
                      <p className="mt-2 font-editorial text-lg text-[#F5F2EC]">{o.title}</p>
                    </Link>
                  ))}
                </div>
              </div>
            </div>

            {curatedGridCollections.length > 0 && (
              <div className="mt-16 border-t border-[#30302E] pt-12">
                <div className="mb-8 flex items-baseline justify-between">
                  <p className="editorial-label text-[#DDD3F3]">CURATED CHAPTERS</p>
                  <Link
                    to="/collections"
                    className="font-mono text-xs uppercase tracking-[0.14em] text-[#EAE5DC] hover:text-[#DDD3F3]"
                  >
                    View Complete Library →
                  </Link>
                </div>
                <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-6">
                  {curatedGridCollections.map((col) => (
                    <Link key={col.id} to={`/collections/${col.slug}`} className="group block">
                      <EditorialImage
                        src={col.cover_image}
                        alt={col.title}
                        aspect="2/3"
                        sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 17vw"
                        imgClassName="group-hover:scale-[1.03]"
                      />
                      <p className="mt-2.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#B5B0A8]">
                        CH {String(col.chapter_number || col.display_order || 1).padStart(2, '0')} · {col.outfit_count} FITS
                      </p>
                      <h3 className="mt-0.5 font-editorial text-lg text-[#F5F2EC] group-hover:text-[#DDD3F3]">
                        {col.title}
                      </h3>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* SECTION 6: PINTEREST DESTINATION */}
      <section className="border-b border-[#D8D1C5] bg-[#EAE5DC]/50 py-16 lg:py-24">
        <div className="mx-auto grid max-w-editorial grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-10">
          <div className="space-y-5 lg:col-span-7">
            <p className="editorial-label text-[#6E2530]">05 / PINTEREST DESTINATION</p>
            <h2 className="font-editorial text-4xl leading-[1.05] text-[#171717] sm:text-5xl lg:text-6xl">
              Save the fit. Make it yours.
            </h2>
            <p className="max-w-lg text-base leading-relaxed text-[#30302E]">
              Your next outfit idea is one pin away. Every THREADZZ page is composed around
              2:3 and 4:5 vertical styling frames with direct one-click pinning.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              {pinterestHref ? (
                <a href={pinterestHref} target="_blank" rel="noopener noreferrer">
                  <EditorialButton variant="cherry" size="lg">
                    Visit Pinterest Profile <ArrowUpRight className="h-4 w-4" />
                  </EditorialButton>
                </a>
              ) : (
                <Link to="/discover?sort=most_saved">
                  <EditorialButton variant="cherry" size="lg">
                    Browse Pin-Ready Outfits <ArrowRight className="h-4 w-4" />
                  </EditorialButton>
                </Link>
              )}
              <Link
                to="/saved"
                className="font-mono text-xs uppercase tracking-[0.14em] text-[#171717] underline-offset-4 hover:underline"
              >
                View Saved Moodboard
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 lg:col-span-5">
            {latestOutfits.slice(0, 2).map((o, idx) => (
              <Link key={o.id} to={`/outfit/${o.slug}`} className={clsx('block', idx === 1 && 'mt-8')}>
                <EditorialImage
                  src={o.cover_image}
                  alt={o.title}
                  aspect="2/3"
                  imgClassName="hover:scale-[1.02]"
                />
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 7: NEWSLETTER EDITORIAL DISPATCH */}
      <section className="py-16 lg:py-24">
        <div className="mx-auto grid max-w-editorial grid-cols-1 gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-10">
          <div className="lg:col-span-6">
            <p className="editorial-label text-[#63605B]">06 / DISPATCH</p>
            <h2 className="mt-2 font-editorial text-4xl text-[#171717] sm:text-5xl">
              {settings.newsletter_heading || 'The weekly outfit dispatch.'}
            </h2>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-[#30302E]">
              {settings.newsletter_description}
            </p>
          </div>
          <div className="flex items-center lg:col-span-6">
            <div className="w-full max-w-xl border border-[#D8D1C5] bg-[#EAE5DC]/35 p-6 sm:p-8">
              <NewsletterForm idPrefix="home-nl" />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
