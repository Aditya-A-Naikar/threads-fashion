import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  Check,
  Copy,
  Share2,
} from 'lucide-react';
import { clsx } from 'clsx';
import { fetchOutfitBySlug, recordContentEvent } from '@/services/api';
import { useSavedOutfits } from '@/hooks/useSavedOutfits';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { buildPinterestShareUrl, resolveAbsoluteUrl, safeExternalUrl } from '@/utils/pinterest';
import { SeoHead } from '@/components/editorial/SeoHead';
import { EditorialImage } from '@/components/ui/EditorialImage';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { OutfitCard } from '@/components/outfits/OutfitCard';
import { PageLoader } from '@/components/ui/LoadingStates';
import { EmptyState } from '@/components/ui/EmptyState';

export function OutfitDetailPage() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const { settings } = useSiteSettings();
  const { isSaved, toggleSave } = useSavedOutfits();

  const [activeImage, setActiveImage] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['outfit', slug],
    queryFn: () => fetchOutfitBySlug(slug),
    enabled: Boolean(slug),
  });

  const outfit = data?.outfit;
  const related = data?.related || [];

  useEffect(() => {
    if (outfit?.cover_image) {
      setActiveImage(outfit.cover_image);
    }
  }, [outfit?.id, outfit?.cover_image]);

  // Record outfit view cleanly once per outfit ID
  useEffect(() => {
    if (outfit?.id) {
      void recordContentEvent(outfit.id, 'outfit_view');
    }
  }, [outfit?.id]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  if (isLoading) return <PageLoader label="Loading outfit study…" />;

  if (isError || !outfit) {
    return (
      <div className="mx-auto max-w-editorial px-4 py-16 sm:px-6 lg:px-10">
        <EmptyState
          label="404 / ARCHIVE ENTRY"
          title="Outfit not found or unpublished."
          description="This outfit entry may have been archived or moved."
          actionLabel="Back to Discover"
          onAction={() => navigate('/discover')}
        />
      </div>
    );
  }

  const gallery = [
    { image_url: outfit.cover_image, alt_text: outfit.title },
    ...(outfit.media || []).filter((m) => m.image_url !== outfit.cover_image),
  ].filter((m) => m.image_url);

  const displayedImage = activeImage || outfit.cover_image;
  const saved = isSaved(outfit.id);

  const pinterestUrl = buildPinterestShareUrl({
    pagePath: `/outfit/${outfit.slug}`,
    mediaPath: displayedImage,
    description: `${outfit.title} — ${outfit.description}`,
  });

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(resolveAbsoluteUrl(`/outfit/${outfit.slug}`));
      setCopied(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleNativeShare = async () => {
    if (!navigator.share) return;
    try {
      await navigator.share({
        title: outfit.title,
        text: outfit.description,
        url: resolveAbsoluteUrl(`/outfit/${outfit.slug}`),
      });
    } catch {
      // Cancelled by user
    }
  };

  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <>
      <SeoHead
        title={outfit.seo_title || `${outfit.title} — ${settings.brand_name || 'THREADZZ'}`}
        description={outfit.seo_description || outfit.description}
        path={`/outfit/${outfit.slug}`}
        image={outfit.cover_image}
        type="article"
        structuredData={{
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: outfit.title,
          description: outfit.seo_description || outfit.description,
          image: resolveAbsoluteUrl(outfit.cover_image),
          datePublished: outfit.published_at || outfit.created_at,
          publisher: {
            '@type': 'Organization',
            name: settings.brand_name || 'THREADZZ',
          },
        }}
      />

      <div className="mx-auto max-w-editorial px-4 py-8 sm:px-6 lg:px-10 lg:py-14">
        {/* Breadcrumb */}
        <div className="mb-8 flex items-center justify-between border-b border-[#D8D1C5] pb-4">
          <Link
            to="/discover"
            className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.14em] text-[#30302E] hover:text-[#171717]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Archive
          </Link>
          {outfit.aesthetic && (
            <Link
              to={`/aesthetics/${outfit.aesthetic.slug}`}
              className="editorial-label text-[#6E2530] hover:underline"
            >
              {outfit.aesthetic.name}
            </Link>
          )}
        </div>

        {/* Main Asymmetric Two-Column Study */}
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-14">
          {/* Left: High-Res Vertical Gallery */}
          <div className="space-y-4 lg:col-span-6">
            <EditorialImage
              src={displayedImage}
              alt={
                gallery.find((g) => g.image_url === displayedImage)?.alt_text ||
                `${outfit.title} editorial look`
              }
              aspect="2/3"
              sizes="(max-width: 1024px) 100vw, 600px"
              eager
            />

            {gallery.length > 1 && (
              <div className="grid grid-cols-4 gap-3 sm:grid-cols-5">
                {gallery.map((media, idx) => (
                  <button
                    key={`${media.image_url}-${idx}`}
                    type="button"
                    onClick={() => setActiveImage(media.image_url)}
                    aria-label={`View photo ${idx + 1} of ${outfit.title}`}
                    className={clsx(
                      'border p-0.5 transition-colors',
                      displayedImage === media.image_url
                        ? 'border-[#171717]'
                        : 'border-transparent opacity-70 hover:opacity-100'
                    )}
                  >
                    <EditorialImage
                      src={media.image_url}
                      alt={media.alt_text || `${outfit.title} detail ${idx + 1}`}
                      aspect="3/4"
                      sizes="(max-width: 640px) 25vw, 120px"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Editorial Breakdown & Sharing */}
          <div className="space-y-8 lg:col-span-6">
            <div className="space-y-4 border-b border-[#D8D1C5] pb-8">
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono uppercase tracking-[0.14em] text-[#63605B]">
                {outfit.aesthetic && <span>{outfit.aesthetic.name}</span>}
                <span>·</span>
                <span>{outfit.season}</span>
                <span>·</span>
                <span>{outfit.gender_presentation}</span>
                {outfit.published_at && (
                  <>
                    <span>·</span>
                    <time dateTime={outfit.published_at}>
                      {new Date(outfit.published_at).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </time>
                  </>
                )}
              </div>

              <h1 className="font-editorial text-4xl leading-tight text-[#171717] sm:text-5xl">
                {outfit.title}
              </h1>

              <p className="text-base leading-relaxed text-[#30302E]">{outfit.description}</p>

              {/* Pinterest & Save Actions */}
              <div className="flex flex-wrap items-center gap-3 pt-3">
                <a
                  href={pinterestUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => void recordContentEvent(outfit.id, 'pinterest_share')}
                >
                  <EditorialButton variant="cherry" size="md">
                    Pin to Pinterest <ArrowUpRight className="h-3.5 w-3.5" />
                  </EditorialButton>
                </a>

                <EditorialButton
                  variant={saved ? 'primary' : 'outline'}
                  size="md"
                  onClick={() => void toggleSave(outfit.id)}
                  aria-pressed={saved}
                >
                  <Bookmark className={clsx('h-3.5 w-3.5', saved && 'fill-current')} />
                  {saved ? 'Saved to Archive' : 'Save Fit'}
                </EditorialButton>

                <EditorialButton variant="secondary" size="md" onClick={handleCopyLink}>
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Link Copied' : 'Copy Link'}
                </EditorialButton>

                {canNativeShare && (
                  <EditorialButton
                    variant="ghost"
                    size="md"
                    onClick={handleNativeShare}
                    aria-label="Share outfit"
                  >
                    <Share2 className="h-4 w-4" />
                  </EditorialButton>
                )}
              </div>
            </div>

            {/* Metadata Grid */}
            <dl className="grid grid-cols-2 gap-4 border-b border-[#D8D1C5] pb-8 text-xs sm:grid-cols-4">
              <div>
                <dt className="editorial-label text-[#63605B]">Style</dt>
                <dd className="mt-1 font-medium text-[#171717]">{outfit.clothing_style || 'Editorial'}</dd>
              </div>
              <div>
                <dt className="editorial-label text-[#63605B]">Silhouette</dt>
                <dd className="mt-1 font-medium text-[#171717]">{outfit.silhouette || outfit.clothing_style || 'Relaxed'}</dd>
              </div>
              <div>
                <dt className="editorial-label text-[#63605B]">Occasion</dt>
                <dd className="mt-1 font-medium text-[#171717]">{outfit.occasion}</dd>
              </div>
              <div>
                <dt className="editorial-label text-[#63605B]">Presentation</dt>
                <dd className="mt-1 font-medium text-[#171717]">{outfit.gender_presentation}</dd>
              </div>
              {outfit.colour_palette.length > 0 && (
                <div className="col-span-2 sm:col-span-3">
                  <dt className="editorial-label text-[#63605B]">Colour Palette</dt>
                  <dd className="mt-2 flex flex-wrap gap-2">
                    {outfit.colour_palette.map((colour) => (
                      <Link
                        key={colour}
                        to={`/discover?colour=${encodeURIComponent(colour)}`}
                        className="border border-[#D8D1C5] bg-[#EAE5DC]/50 px-2.5 py-1 font-mono text-[11px] text-[#171717] hover:border-[#171717]"
                      >
                        {colour}
                      </Link>
                    ))}
                  </dd>
                </div>
              )}
              {outfit.tags.length > 0 && (
                <div className="col-span-2 sm:col-span-3">
                  <dt className="editorial-label text-[#63605B]">Tags</dt>
                  <dd className="mt-2 flex flex-wrap gap-1.5">
                    {outfit.tags.map((tag) => (
                      <Link
                        key={tag}
                        to={`/discover?tag=${encodeURIComponent(tag)}`}
                        className="border border-[#D8D1C5] px-2.5 py-0.5 font-mono text-[11px] text-[#30302E] hover:border-[#171717]"
                      >
                        #{tag}
                      </Link>
                    ))}
                  </dd>
                </div>
              )}
            </dl>

            {/* Outfit Styling Breakdown (No fake prices, stock, or checkout) */}
            {(outfit.items || []).length > 0 && (
              <div className="space-y-4">
                <div className="flex items-baseline justify-between">
                  <h2 className="font-editorial text-2xl text-[#171717]">Outfit Breakdown</h2>
                  <span className="editorial-label text-[#63605B]">
                    {outfit.items!.length} Styling Pieces
                  </span>
                </div>

                <div className="divide-y divide-[#D8D1C5] border-y border-[#D8D1C5]">
                  {outfit.items!.map((item, idx) => (
                    <div
                      key={item.id || `${item.item_name}-${idx}`}
                      className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
                    >
                      <div className="flex items-start gap-4">
                        {item.image_url && (
                          <div className="w-14 shrink-0">
                            <EditorialImage src={item.image_url} alt={item.item_name} aspect="1/1" />
                          </div>
                        )}
                        <div>
                          <span className="editorial-label text-[#6E2530]">{item.item_category}</span>
                          <h3 className="mt-0.5 font-sans text-sm font-semibold text-[#171717]">
                            {item.item_name}
                          </h3>
                          {item.description && (
                            <p className="mt-1 text-xs leading-relaxed text-[#30302E]">
                              {item.description}
                            </p>
                          )}
                        </div>
                      </div>

                      {safeExternalUrl(item.external_url) && (
                        <a
                          href={safeExternalUrl(item.external_url)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => void recordContentEvent(outfit.id, 'external_link_click')}
                          className="inline-flex shrink-0 items-center gap-1 border border-[#171717] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#171717] hover:bg-[#171717] hover:text-[#F5F2EC]"
                        >
                          Source Reference <ArrowUpRight className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Featured in Collections */}
            {(outfit.collections || []).length > 0 && (
              <div className="border border-[#D8D1C5] bg-[#EAE5DC]/45 p-5">
                <p className="editorial-label text-[#63605B]">Featured in Collections</p>
                <div className="mt-2.5 flex flex-wrap gap-3">
                  {outfit.collections!.map((col) => (
                    <Link
                      key={col.id}
                      to={`/collections/${col.slug}`}
                      className="editorial-underline font-editorial text-xl text-[#171717]"
                    >
                      {col.title} →
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Related Outfits from Real DB Relationships */}
        {related.length > 0 && (
          <section className="mt-20 border-t border-[#D8D1C5] pt-14">
            <div className="mb-10 flex items-end justify-between">
              <div>
                <p className="editorial-label text-[#63605B]">RELATED ARCHIVE</p>
                <h2 className="mt-2 font-editorial text-3xl text-[#171717] sm:text-4xl">
                  Similar silhouettes &amp; palettes
                </h2>
              </div>
              <Link
                to="/discover"
                className="font-mono text-xs uppercase tracking-[0.14em] text-[#171717] hover:text-[#6E2530]"
              >
                Explore More →
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
              {related.map((rel) => (
                <OutfitCard key={rel.id} outfit={rel} aspect="2/3" />
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
