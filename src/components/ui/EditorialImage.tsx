import { useEffect, useRef, useState } from 'react';
import { clsx } from 'clsx';

interface EditorialImageProps {
  src: string;
  alt: string;
  aspect?: '2/3' | '4/5' | '3/4' | '1/1' | 'auto';
  sizes?: string;
  className?: string;
  imgClassName?: string;
  eager?: boolean;
}

const FALLBACK_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600"><rect width="400" height="600" fill="#EAE5DC"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#63605B" font-family="Georgia,serif" font-size="18" letter-spacing="4">THREADZZ</text></svg>'
  );

const ASPECT_CLASSES = {
  '2/3': 'aspect-[2/3]',
  '4/5': 'aspect-[4/5]',
  '3/4': 'aspect-[3/4]',
  '1/1': 'aspect-square',
  auto: '',
};

const INTRINSIC_DIMS: Record<NonNullable<EditorialImageProps['aspect']>, { width?: number; height?: number }> = {
  '2/3': { width: 832, height: 1248 },
  '4/5': { width: 800, height: 1000 },
  '3/4': { width: 864, height: 1152 },
  '1/1': { width: 800, height: 800 },
  auto: {},
};

export function EditorialImage({
  src,
  alt,
  aspect = '2/3',
  sizes = '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw',
  className,
  imgClassName,
  eager = false,
}: EditorialImageProps) {
  const [errored, setErrored] = useState(false);
  const [webpFailed, setWebpFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setErrored(false);
    setWebpFailed(false);
    if (!src) {
      setLoaded(true);
      return;
    }
    if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [src]);

  const effectiveSrc = !src || errored ? FALLBACK_SVG : src;
  // Use sibling WebP for local editorial JPEGs while preserving original .jpg files for Pinterest & fallback
  const localWebpSrc =
    !errored && !webpFailed && /^\/images\/.+\.jpe?g$/i.test(src)
      ? src.replace(/\.jpe?g$/i, '.webp')
      : null;

  const dims = INTRINSIC_DIMS[aspect];

  return (
    <div className={clsx('relative overflow-hidden bg-[#EAE5DC]', ASPECT_CLASSES[aspect], className)}>
      <picture className="block h-full w-full">
        {localWebpSrc && <source srcSet={localWebpSrc} type="image/webp" sizes={sizes} />}
        <img
          ref={imgRef}
          src={effectiveSrc}
          alt={alt}
          width={dims.width}
          height={dims.height}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={eager ? 'high' : 'auto'}
          onLoad={() => setLoaded(true)}
          onError={() => {
            if (localWebpSrc) {
              setWebpFailed(true);
              return;
            }
            setErrored(true);
            setLoaded(true);
          }}
          className={clsx(
            'h-full w-full object-cover object-center transition-all duration-700 ease-out',
            loaded ? 'opacity-100' : 'opacity-0',
            imgClassName
          )}
        />
      </picture>
    </div>
  );
}
