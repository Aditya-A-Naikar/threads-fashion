import { clsx } from 'clsx';

export function OutfitGridSkeleton({ count = 6, columns = 3 }: { count?: number; columns?: 2 | 3 | 4 }) {
  const gridCols =
    columns === 4
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
      : columns === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  return (
    <div className={clsx('grid gap-x-6 gap-y-12', gridCols)} aria-busy="true" aria-label="Loading outfits">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="animate-pulse space-y-3">
          <div className={clsx('w-full bg-[#EAE5DC]', idx % 3 === 1 ? 'aspect-[4/5]' : 'aspect-[2/3]')} />
          <div className="h-2.5 w-24 bg-[#EAE5DC]" />
          <div className="h-5 w-4/5 bg-[#EAE5DC]" />
          <div className="h-3 w-1/2 bg-[#EAE5DC]" />
        </div>
      ))}
    </div>
  );
}

export function PageLoader({ label = 'Loading archive…' }: { label?: string }) {
  return (
    <div className="flex min-h-[45vh] items-center justify-center px-6">
      <div className="text-center">
        <p className="editorial-label text-[#63605B]">{label}</p>
        <div className="mx-auto mt-4 h-[1px] w-32 overflow-hidden bg-[#D8D1C5]">
          <div className="h-full w-1/2 animate-pulse bg-[#171717]" />
        </div>
      </div>
    </div>
  );
}
