import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { fetchAestheticBySlug } from '@/services/api';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { SeoHead } from '@/components/editorial/SeoHead';
import { EditorialImage } from '@/components/ui/EditorialImage';
import { OutfitCard } from '@/components/outfits/OutfitCard';
import { PageLoader } from '@/components/ui/LoadingStates';
import { EmptyState } from '@/components/ui/EmptyState';

export function AestheticDetailPage() {
  const { slug = '' } = useParams();
  const { settings } = useSiteSettings();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['aesthetic', slug],
    queryFn: () => fetchAestheticBySlug(slug),
    enabled: Boolean(slug),
  });

  if (isLoading) return <PageLoader label="Loading aesthetic study…" />;

  if (isError || !data?.aesthetic) {
    return (
      <div className="mx-auto max-w-editorial px-4 py-16 sm:px-6 lg:px-10">
        <EmptyState
          label="404 / AESTHETIC"
          title="Aesthetic not found."
          description="This aesthetic category is not currently published."
          actionLabel="All Aesthetics"
          onAction={() => {
            window.location.href = '/aesthetics';
          }}
        />
      </div>
    );
  }

  const { aesthetic, outfits, related_aesthetics } = data;

  return (
    <>
      <SeoHead
        title={`${aesthetic.name} Outfits — ${settings.brand_name || 'THREADZZ'}`}
        description={aesthetic.description}
        path={`/aesthetics/${aesthetic.slug}`}
        image={aesthetic.cover_image}
      />

      <div className="mx-auto max-w-editorial px-4 py-10 sm:px-6 lg:px-10 lg:py-14">
        <div className="mb-8 border-b border-[#D8D1C5] pb-4">
          <Link
            to="/aesthetics"
            className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.14em] text-[#30302E] hover:text-[#171717]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> All Aesthetics
          </Link>
        </div>

        {/* Aesthetic Editorial Header */}
        <div className="grid grid-cols-1 items-center gap-10 border-b border-[#D8D1C5] pb-14 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <p className="editorial-label text-[#6E2530]">AESTHETIC STUDY</p>
            <h1 className="font-editorial text-5xl text-[#171717] sm:text-6xl">
              {aesthetic.name}
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-[#30302E]">
              {aesthetic.description}
            </p>
            {aesthetic.tags.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-2">
                {aesthetic.tags.map((tag) => (
                  <Link
                    key={tag}
                    to={`/discover?tag=${encodeURIComponent(tag)}`}
                    className="border border-[#D8D1C5] bg-[#EAE5DC]/60 px-3 py-1 font-mono text-[11px] text-[#171717] hover:border-[#171717]"
                  >
                    #{tag}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5">
            <div className="mx-auto max-w-sm">
              <EditorialImage
                src={aesthetic.cover_image}
                alt={`${aesthetic.name} editorial cover`}
                aspect="2/3"
                eager
              />
            </div>
          </div>
        </div>

        {/* Outfits Under This Aesthetic */}
        <section className="py-14">
          <div className="mb-8 flex items-baseline justify-between">
            <h2 className="font-editorial text-3xl text-[#171717]">
              Curated {aesthetic.name} Fits
            </h2>
            <span className="editorial-label text-[#898680]">
              {outfits.length} {outfits.length === 1 ? 'Outfit' : 'Outfits'}
            </span>
          </div>

          {outfits.length === 0 ? (
            <EmptyState
              label="ARCHIVING SOON"
              title={`No outfits published under ${aesthetic.name} yet.`}
              description="Explore the wider Discover archive or check related aesthetics below."
              actionLabel="Browse Discover"
              onAction={() => {
                window.location.href = '/discover';
              }}
            />
          ) : (
            <div className="grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {outfits.map((outfit, idx) => (
                <OutfitCard
                  key={outfit.id}
                  outfit={outfit}
                  aspect={idx % 2 === 0 ? '2/3' : '4/5'}
                  showDate
                  showTags
                />
              ))}
            </div>
          )}
        </section>

        {/* Related Aesthetics */}
        {related_aesthetics.length > 0 && (
          <section className="border-t border-[#D8D1C5] pt-14">
            <p className="editorial-label text-[#898680]">RELATED AESTHETICS</p>
            <h2 className="mt-2 font-editorial text-3xl text-[#171717]">Continue Exploring</h2>
            <div className="mt-8 grid grid-cols-2 gap-6 lg:grid-cols-4">
              {related_aesthetics.map((rel) => (
                <Link key={rel.id} to={`/aesthetics/${rel.slug}`} className="group block">
                  <EditorialImage
                    src={rel.cover_image}
                    alt={rel.name}
                    aspect="4/5"
                    imgClassName="group-hover:scale-[1.03]"
                  />
                  <p className="mt-3 font-editorial text-xl text-[#171717] group-hover:text-[#6E2530]">
                    {rel.name}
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
