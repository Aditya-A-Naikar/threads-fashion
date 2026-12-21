import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { fetchCollectionBySlug, fetchPublishedCollections } from '@/services/api';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { buildPinterestShareUrl } from '@/utils/pinterest';
import { SeoHead } from '@/components/editorial/SeoHead';
import { EditorialImage } from '@/components/ui/EditorialImage';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { OutfitCard } from '@/components/outfits/OutfitCard';
import { PageLoader } from '@/components/ui/LoadingStates';
import { EmptyState } from '@/components/ui/EmptyState';

export function CollectionDetailPage() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const { settings } = useSiteSettings();

  const { data: collection, isLoading, isError } = useQuery({
    queryKey: ['collection', slug],
    queryFn: () => fetchCollectionBySlug(slug),
    enabled: Boolean(slug),
  });

  const { data: allCollections = [] } = useQuery({
    queryKey: ['collections', 'published'],
    queryFn: () => fetchPublishedCollections(false),
  });

  if (isLoading) return <PageLoader label="Loading collection…" />;

  if (isError || !collection) {
    return (
      <div className="mx-auto max-w-editorial px-4 py-16 sm:px-6 lg:px-10">
        <EmptyState
          label="404 / COLLECTION"
          title="Collection not found."
          description="This editorial collection is unpublished or unavailable."
          actionLabel="All Collections"
          onAction={() => navigate('/collections')}
        />
      </div>
    );
  }

  const pinterestUrl = buildPinterestShareUrl({
    pagePath: `/collections/${collection.slug}`,
    mediaPath: collection.cover_image,
    description: `${collection.title} — ${collection.description}`,
  });

  const relatedCollections = allCollections
    .filter((c) => c.id !== collection.id)
    .slice(0, 3);

  return (
    <>
      <SeoHead
        title={`${collection.title} — ${settings.brand_name || 'THREADZZ'}`}
        description={collection.description}
        path={`/collections/${collection.slug}`}
        image={collection.cover_image}
      />

      <div className="mx-auto max-w-editorial px-4 py-10 sm:px-6 lg:px-10 lg:py-14">
        <div className="mb-8 border-b border-[#D8D1C5] pb-4">
          <Link
            to="/collections"
            className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.14em] text-[#30302E] hover:text-[#171717]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> All Collections
          </Link>
        </div>

        <div className="grid grid-cols-1 items-center gap-10 border-b border-[#D8D1C5] pb-14 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-6">
            <p className="editorial-label text-[#6E2530]">
              CHAPTER {String(collection.chapter_number || collection.display_order || 1).padStart(2, '0')}
              {collection.season ? ` · ${collection.season}` : ''}
              {` · ${collection.outfit_count} ${collection.outfit_count === 1 ? 'OUTFIT' : 'OUTFITS'}`}
            </p>
            <h1 className="font-editorial text-5xl text-[#171717] sm:text-6xl">
              {collection.title}
            </h1>
            <p className="max-w-lg text-base leading-relaxed text-[#30302E]">
              {collection.description}
            </p>
            {collection.colour_palette && collection.colour_palette.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {collection.colour_palette.map((colour) => (
                  <Link
                    key={colour}
                    to={`/discover?colour=${encodeURIComponent(colour)}`}
                    className="border border-[#D8D1C5] bg-[#EAE5DC]/60 px-2.5 py-1 font-mono text-[11px] text-[#171717] hover:border-[#171717]"
                  >
                    {colour}
                  </Link>
                ))}
              </div>
            )}
            <div className="pt-2">
              <a href={pinterestUrl} target="_blank" rel="noopener noreferrer">
                <EditorialButton variant="cherry" size="md">
                  Pin Collection to Pinterest <ArrowUpRight className="h-3.5 w-3.5" />
                </EditorialButton>
              </a>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="mx-auto max-w-md">
              <EditorialImage
                src={collection.cover_image}
                alt={collection.title}
                aspect="4/5"
                eager
              />
            </div>
          </div>
        </div>

        <section className="py-14">
          <div className="mb-10 flex items-baseline justify-between">
            <h2 className="font-editorial text-3xl text-[#171717]">Curated Looks</h2>
            <span className="editorial-label text-[#63605B]">
              {collection.outfits.length} Outfits
            </span>
          </div>

          {collection.outfits.length === 0 ? (
            <EmptyState
              label="CURATING"
              title="No outfits linked to this collection yet."
              description="New editorial looks for this chapter are being curated. Explore the wider archive meanwhile."
            />
          ) : (
            <div className="grid grid-cols-1 gap-x-6 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
              {collection.outfits.map((outfit, idx) => (
                <div key={outfit.id} className={idx % 3 === 1 ? 'lg:mt-6' : ''}>
                  <OutfitCard
                    outfit={outfit}
                    aspect={idx % 2 === 0 ? '2/3' : '4/5'}
                    showTags
                    indexLabel={String(idx + 1).padStart(2, '0')}
                  />
                </div>
              ))}
            </div>
          )}
        </section>

        {relatedCollections.length > 0 && (
          <section className="border-t border-[#D8D1C5] pt-14">
            <p className="editorial-label text-[#63605B]">MORE CHAPTERS</p>
            <h2 className="mt-2 font-editorial text-3xl text-[#171717]">Related Collections</h2>
            <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-3">
              {relatedCollections.map((rel) => (
                <Link key={rel.id} to={`/collections/${rel.slug}`} className="group block">
                  <EditorialImage
                    src={rel.cover_image}
                    alt={rel.title}
                    aspect="4/5"
                    imgClassName="group-hover:scale-[1.03]"
                  />
                  <p className="mt-3 editorial-label text-[#63605B]">
                    CHAPTER {String(rel.chapter_number || rel.display_order || 1).padStart(2, '0')} · {rel.outfit_count} FITS
                  </p>
                  <p className="mt-1 font-editorial text-2xl text-[#171717] group-hover:text-[#6E2530]">
                    {rel.title}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
