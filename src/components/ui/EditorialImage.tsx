import { useState } from 'react';
import { clsx } from 'clsx';

interface EditorialImageProps {
  src: string;
  alt: string;
  aspect?: '2/3' | '4/5' | '3/4' | '1/1' | 'auto';
  className?: string;
  imgClassName?: string;
  eager?: boolean;
}

const FALLBACK_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600"><rect width="400" height="600" fill="#EAE5DC"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#898680" font-family="Georgia,serif" font-size="18" letter-spacing="4">THREADZZ</text></svg>'
  );

const ASPECT_CLASSES = {
  '2/3': 'aspect-[2/3]',
  '4/5': 'aspect-[4/5]',
  '3/4': 'aspect-[3/4]',
  '1/1': 'aspect-square',
  auto: '',
};

export function EditorialImage({
  src,
  alt,
  aspect = '2/3',
  className,
  imgClassName,
  eager = false,
}: EditorialImageProps) {
  const [errored, setErrored] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const effectiveSrc = !src || errored ? FALLBACK_SVG : src;

  return (
    <div className={clsx('relative overflow-hidden bg-[#EAE5DC]', ASPECT_CLASSES[aspect], className)}>
      <img
        src={effectiveSrc}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => {
          setErrored(true);
          setLoaded(true);
        }}
        className={clsx(
          'h-full w-full object-cover object-center transition-all duration-700 ease-out',
          loaded ? 'opacity-100' : 'opacity-0',
          imgClassName
        )}
      />
    </div>
  );
}
