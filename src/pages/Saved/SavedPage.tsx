import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { fetchOutfitsByIds } from '@/services/api';
import { useSavedOutfits } from '@/hooks/useSavedOutfits';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { SeoHead } from '@/components/editorial/SeoHead';
import { OutfitCard } from '@/components/outfits/OutfitCard';
import { OutfitGridSkeleton } from '@/components/ui/LoadingStates';
import { EmptyState } from '@/components/ui/EmptyState';

export function SavedPage() {
  const { settings } = useSiteSettings();
  const { savedIds, removeSaved } = useSavedOutfits();
  const navigate = useNavigate();

  const { data: outfits = [], isLoading } = useQuery({
    queryKey: ['outfits', 'saved', savedIds],
    queryFn: () => fetchOutfitsByIds(savedIds),
    enabled: savedIds.length > 0,
  });

  // Preserve save order
  const orderedOutfits = savedIds
    .map((id) => outfits.find((o) => o.id === id))
    .filter((o): o is NonNullable<typeof o> => Boolean(o));

  return (
    <>
      <SeoHead
        title={`Saved Outfits — ${settings.brand_name || 'THREADZZ'}`}
        description="Your personal THREADZZ outfit moodboard saved locally in your browser."
        path="/saved"
      />

      <div className="mx-auto max-w-editorial px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
        <div className="border-b border-[#D8D1C5] pb-8">
          <p className="editorial-label text-[#898680]">PERSONAL MOODBOARD</p>
          <div className="mt-3 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h1 className="font-editorial text-5xl text-[#171717] md:text-6xl">
                Saved Outfits
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#30302E]">
                Fits saved directly in your browser without requiring an account. Revisit, share to
                Pinterest, or edit your rotation anytime.
              </p>
            </div>
            <span className="font-mono text-xs uppercase tracking-[0.14em] text-[#898680]">
              {savedIds.length} {savedIds.length === 1 ? 'Saved Fit' : 'Saved Fits'}
            </span>
          </div>
        </div>

        <div className="pt-12">
          {savedIds.length === 0 ? (
            <EmptyState
              label="EMPTY MOODBOARD"
              title="No outfits saved yet."
              description="Tap the bookmark icon on any look in Discover or Collections to build your personal rotation."
              actionLabel="Discover Outfits"
              onAction={() => navigate('/discover')}
            />
          ) : isLoading ? (
            <OutfitGridSkeleton count={3} columns={3} />
          ) : orderedOutfits.length === 0 ? (
            <EmptyState
              label="ARCHIVE UPDATED"
              title="Your previously saved outfits are no longer published."
              description="Explore the latest published outfits to start a fresh rotation."
              actionLabel="Browse Discover"
              onAction={() => navigate('/discover')}
            />
          ) : (
            <div className="grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {orderedOutfits.map((outfit) => (
                <div key={outfit.id} className="space-y-2">
                  <OutfitCard outfit={outfit} aspect="2/3" showTags />
                  <div className="flex items-center justify-between border-t border-[#D8D1C5] pt-2">
                    <Link
                      to={`/outfit/${outfit.slug}`}
                      className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#30302E] hover:text-[#171717]"
                    >
                      Open Breakdown
                    </Link>
                    <button
                      type="button"
                      onClick={() => void removeSaved(outfit.id)}
                      className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#6E2530] hover:underline"
                    >
                      <Trash2 className="h-3 w-3" /> Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
