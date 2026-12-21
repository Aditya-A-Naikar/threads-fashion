import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { fetchPublishedCollections } from '@/services/api';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { SeoHead } from '@/components/editorial/SeoHead';
import { EditorialImage } from '@/components/ui/EditorialImage';
import { OutfitGridSkeleton } from '@/components/ui/LoadingStates';
import { EmptyState } from '@/components/ui/EmptyState';

export function CollectionsPage() {
  const { settings } = useSiteSettings();
  const { data: collections = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['collections', 'published'],
    queryFn: () => fetchPublishedCollections(false),
  });

  return (
    <>
      <SeoHead
        title={`Editorial Collections — ${settings.brand_name || 'THREADZZ'}`}
        description="Curated outfit chapters across City Nights, Back-to-Campus Fits, The Outerwear Edit, The Denim Edit, Soft Minimalism, and Streetwear Files."
        path="/collections"
      />

      <div className="mx-auto max-w-editorial px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
        <div className="border-b border-[#D8D1C5] pb-8">
          <p className="editorial-label text-[#63605B]">CURATED CHAPTERS / COLLECTIONS</p>
          <h1 className="mt-3 font-editorial text-5xl text-[#171717] md:text-6xl">
            Editorial Collections
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#30302E]">
            Focused chapters of Gen Z outfits edited by environment, outerwear silhouette, palette,
            and everyday dressing context.
          </p>
        </div>

        <div className="pt-12">
          {isLoading ? (
            <OutfitGridSkeleton count={4} columns={2} />
          ) : isError ? (
            <EmptyState
              label="LOAD ERROR"
              title="Unable to load collections."
              description="Try refreshing the page."
              actionLabel="Retry"
              onAction={() => void refetch()}
            />
          ) : collections.length === 0 ? (
            <EmptyState
              label="NO COLLECTIONS"
              title="No collections published yet."
              description="Collections published in the Studio dashboard appear here."
            />
          ) : (
            <div className="space-y-16">
              {collections.map((col, idx) => {
                const chapterLabel = String(col.chapter_number || idx + 1).padStart(2, '0');
                const previewOutfits = col.outfits.slice(0, 3);
                const extraCount = Math.max(0, col.outfit_count - 3);

                return (
                  <article
                    key={col.id}
                    className="grid grid-cols-1 items-center gap-8 border-b border-[#D8D1C5] pb-14 lg:grid-cols-12 lg:gap-12"
                  >
                    {/* Cover Photo (Always first on mobile; alternates subtly or anchors left on desktop) */}
                    <div className="lg:col-span-6">
                      <Link to={`/collections/${col.slug}`} className="group block">
                        <EditorialImage
                          src={col.cover_image}
                          alt={col.title}
                          aspect="4/5"
                          imgClassName="group-hover:scale-[1.025]"
                        />
                      </Link>
                    </div>

                    {/* Right Editorial Summary & 3 Collection-Only Thumbnails */}
                    <div className="space-y-5 lg:col-span-6">
                      <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-mono uppercase tracking-[0.14em] text-[#63605B]">
                        <span className="text-[#6E2530]">CHAPTER {chapterLabel}</span>
                        {col.season && (
                          <>
                            <span>·</span>
                            <span>{col.season}</span>
                          </>
                        )}
                        <span>·</span>
                        <span>
                          {col.outfit_count} {col.outfit_count === 1 ? 'Outfit' : 'Outfits'}
                        </span>
                      </div>

                      <h2 className="font-editorial text-4xl text-[#171717] sm:text-5xl">
                        <Link to={`/collections/${col.slug}`} className="editorial-underline">
                          {col.title}
                        </Link>
                      </h2>

                      <p className="max-w-lg text-sm leading-relaxed text-[#30302E]">
                        {col.description}
                      </p>

                      {col.colour_palette && col.colour_palette.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {col.colour_palette.slice(0, 5).map((colour) => (
                            <span
                              key={colour}
                              className="border border-[#D8D1C5] bg-[#EAE5DC]/50 px-2 py-0.5 font-mono text-[10px] text-[#30302E]"
                            >
                              {colour}
                            </span>
                          ))}
                        </div>
                      )}

                      {previewOutfits.length > 0 && (
                        <div className="space-y-2 pt-2">
                          <div className="grid grid-cols-3 gap-3">
                            {previewOutfits.map((outfit) => (
                              <Link
                                key={outfit.id}
                                to={`/outfit/${outfit.slug}`}
                                className="group block"
                                title={outfit.title}
                              >
                                <EditorialImage
                                  src={outfit.cover_image}
                                  alt={outfit.title}
                                  aspect="2/3"
                                  imgClassName="group-hover:scale-[1.03]"
                                />
                              </Link>
                            ))}
                          </div>
                          {extraCount > 0 && (
                            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#63605B]">
                              + {extraCount} more curated {extraCount === 1 ? 'look' : 'looks'} inside
                            </p>
                          )}
                        </div>
                      )}

                      <div className="pt-2">
                        <Link
                          to={`/collections/${col.slug}`}
                          className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.14em] text-[#171717] hover:text-[#6E2530]"
                        >
                          Explore Collection <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
