import { Link } from 'react-router-dom';
import { Bookmark, ExternalLink } from 'lucide-react';
import { clsx } from 'clsx';
import { EditorialImage } from '@/components/ui/EditorialImage';
import { useSavedOutfits } from '@/hooks/useSavedOutfits';
import { buildPinterestShareUrl } from '@/utils/pinterest';
import { recordContentEvent } from '@/services/api';
import type { Outfit } from '@/types';

interface OutfitCardProps {
  outfit: Outfit;
  aspect?: '2/3' | '4/5' | '3/4';
  sizes?: string;
  showDate?: boolean;
  showTags?: boolean;
  indexLabel?: string;
  eager?: boolean;
}

export function OutfitCard({
  outfit,
  aspect = '2/3',
  sizes,
  showDate = false,
  showTags = false,
  indexLabel,
  eager = false,
}: OutfitCardProps) {
  const { isSaved, toggleSave } = useSavedOutfits();
  const saved = isSaved(outfit.id);

  const pinterestUrl = buildPinterestShareUrl({
    pagePath: `/outfit/${outfit.slug}`,
    mediaPath: outfit.cover_image,
    description: `${outfit.title} — ${outfit.description}`,
  });

  return (
    <article className="group flex flex-col">
      <div className="relative">
        <Link to={`/outfit/${outfit.slug}`} className="block overflow-hidden">
          <EditorialImage
            src={outfit.cover_image}
            alt={`${outfit.title} — ${outfit.aesthetic?.name || 'Gen Z outfit editorial'}`}
            aspect={aspect}
            sizes={sizes}
            eager={eager}
            imgClassName="group-hover:scale-[1.03]"
          />
        </Link>

        {/* Subtle Top Corner Index & Action Overlay */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-3">
          {indexLabel ? (
            <span className="bg-[#F5F2EC]/90 px-2 py-0.5 font-mono text-[10px] tracking-[0.14em] text-[#171717]">
              {indexLabel}
            </span>
          ) : (
            <span />
          )}

          <div className="pointer-events-auto flex items-center gap-1.5">
            <a
              href={pinterestUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void recordContentEvent(outfit.id, 'pinterest_share')}
              aria-label={`Pin ${outfit.title} to Pinterest`}
              title="Pin to Pinterest"
              className="flex h-8 w-8 items-center justify-center border border-[#D8D1C5]/80 bg-[#F5F2EC]/92 text-[#171717] opacity-90 transition-all hover:border-[#6E2530] hover:bg-[#6E2530] hover:text-[#F5F2EC] sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={() => void toggleSave(outfit.id)}
              aria-label={saved ? `Remove ${outfit.title} from saved` : `Save ${outfit.title}`}
              aria-pressed={saved}
              className={clsx(
                'flex h-8 w-8 items-center justify-center border transition-colors',
                saved
                  ? 'border-[#6E2530] bg-[#6E2530] text-[#F5F2EC]'
                  : 'border-[#D8D1C5]/80 bg-[#F5F2EC]/92 text-[#171717] hover:border-[#171717]'
              )}
            >
              <Bookmark className={clsx('h-3.5 w-3.5', saved && 'fill-current')} />
            </button>
          </div>
        </div>
      </div>

      {/* Editorial Caption */}
      <div className="mt-3.5 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-[0.15em] text-[#63605B]">
          <span>
            {outfit.aesthetic ? (
              <Link to={`/aesthetics/${outfit.aesthetic.slug}`} className="hover:text-[#6E2530]">
                {outfit.aesthetic.name}
              </Link>
            ) : (
              outfit.season
            )}
          </span>
          {showDate && outfit.published_at && (
            <time dateTime={outfit.published_at}>
              {new Date(outfit.published_at).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
              })}
            </time>
          )}
        </div>

        <h3 className="font-editorial text-xl leading-snug text-[#171717] sm:text-2xl">
          <Link to={`/outfit/${outfit.slug}`} className="editorial-underline">
            {outfit.title}
          </Link>
        </h3>

        <div className="flex items-center justify-between text-xs text-[#30302E]">
          <span>
            {outfit.season} · {outfit.gender_presentation}
          </span>
          <Link
            to={`/outfit/${outfit.slug}`}
            className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#63605B] hover:text-[#171717]"
          >
            View Fit →
          </Link>
        </div>

        {showTags && outfit.tags.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1.5">
            {outfit.tags.slice(0, 3).map((tag) => (
              <Link
                key={tag}
                to={`/discover?tag=${encodeURIComponent(tag)}`}
                className="border border-[#D8D1C5] px-2 py-0.5 font-mono text-[10px] text-[#63605B] hover:border-[#171717] hover:text-[#171717]"
              >
                #{tag}
              </Link>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
