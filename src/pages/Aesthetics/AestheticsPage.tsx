import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { fetchPublishedAesthetics } from '@/services/api';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { SeoHead } from '@/components/editorial/SeoHead';
import { EditorialImage } from '@/components/ui/EditorialImage';
import { OutfitGridSkeleton } from '@/components/ui/LoadingStates';
import { EmptyState } from '@/components/ui/EmptyState';

export function AestheticsPage() {
  const { settings } = useSiteSettings();
  const { data: aesthetics = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['aesthetics', 'published'],
    queryFn: fetchPublishedAesthetics,
  });

  return (
    <>
      <SeoHead
        title={`Aesthetics Directory — ${settings.brand_name || 'THREADZZ'}`}
        description="Explore Gen Z fashion aesthetics from Streetwear and Y2K to Quiet Luxury, Gorpcore, Clean Girl, and Coquette."
        path="/aesthetics"
      />

      <div className="mx-auto max-w-editorial px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
        <div className="border-b border-[#D8D1C5] pb-8">
          <p className="editorial-label text-[#63605B]">DIRECTORY / GEN Z AESTHETICS</p>
          <h1 className="mt-3 font-editorial text-5xl text-[#171717] md:text-6xl">
            Explore the Aesthetics
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#30302E]">
            {aesthetics.length > 0 ? `${aesthetics.length} distinct` : 'Distinct'} visual languages shaping contemporary Gen Z dressing—each indexed with
            curated outfit references, garment notes, and pin-ready frames.
          </p>
        </div>

        <div className="pt-12">
          {isLoading ? (
            <OutfitGridSkeleton count={6} columns={3} />
          ) : isError ? (
            <EmptyState
              label="LOAD ERROR"
              title="Unable to load aesthetics."
              description="Please check your connection and try again."
              actionLabel="Retry"
              onAction={() => void refetch()}
            />
          ) : aesthetics.length === 0 ? (
            <EmptyState
              label="EMPTY DIRECTORY"
              title="No aesthetics published yet."
              description="Publish aesthetics from the Studio dashboard to populate this directory."
            />
          ) : (
            <div className="grid grid-cols-1 gap-x-8 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
              {aesthetics.map((aes, idx) => (
                <article key={aes.id} className="group border-b border-[#D8D1C5] pb-6">
                  <Link to={`/aesthetics/${aes.slug}`} className="block">
                    <EditorialImage
                      src={aes.cover_image}
                      alt={`${aes.name} fashion aesthetic cover`}
                      aspect={idx % 2 === 0 ? '2/3' : '4/5'}
                      imgClassName="group-hover:scale-[1.03]"
                    />
                  </Link>

                  <div className="mt-4 flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.14em] text-[#63605B]">
                    <span>INDEX {String(idx + 1).padStart(2, '0')}</span>
                    <span>
                      {aes.outfit_count} {aes.outfit_count === 1 ? 'Outfit' : 'Outfits'}
                    </span>
                  </div>

                  <h2 className="mt-2 font-editorial text-3xl text-[#171717]">
                    <Link to={`/aesthetics/${aes.slug}`} className="editorial-underline">
                      {aes.name}
                    </Link>
                  </h2>

                  <p className="mt-2 text-sm leading-relaxed text-[#30302E]">{aes.description}</p>

                  {aes.tags.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {aes.tags.slice(0, 4).map((t) => (
                        <span
                          key={t}
                          className="border border-[#D8D1C5] px-2 py-0.5 font-mono text-[10px] text-[#63605B]"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}

                  <Link
                    to={`/aesthetics/${aes.slug}`}
                    className="mt-4 inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.14em] text-[#171717] hover:text-[#6E2530]"
                  >
                    Explore Aesthetic <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
