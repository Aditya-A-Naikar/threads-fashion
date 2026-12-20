import { clsx } from 'clsx';

interface ThreadsLogoProps {
  customText?: string;
  variant?: 'light' | 'dark' | 'lavender-badge';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function ThreadsLogo({
  customText,
  variant = 'light',
  size = 'md',
  className,
}: ThreadsLogoProps) {
  const normalized = (customText || 'THREADZZ').trim();
  const isDefaultBrand = normalized.toUpperCase() === 'THREADZZ';

  const sizeClasses = {
    sm: 'text-xl sm:text-2xl',
    md: 'text-2xl sm:text-[1.75rem]',
    lg: 'text-3xl sm:text-4xl',
  };

  if (!isDefaultBrand) {
    return (
      <span
        className={clsx(
          'inline-flex items-center font-editorial font-semibold tracking-[0.16em] uppercase leading-none whitespace-nowrap not-italic',
          variant === 'dark' ? 'text-[#DDD3F3]' : 'text-[#171717]',
          sizeClasses[size],
          className
        )}
      >
        {normalized}
      </span>
    );
  }

  if (variant === 'lavender-badge') {
    return (
      <span
        aria-label="THREADZZ"
        className={clsx(
          'inline-flex items-center bg-[#171717] px-3 py-1.5 text-[#DDD3F3] leading-none whitespace-nowrap',
          className
        )}
      >
        <span className="font-editorial font-semibold tracking-[0.16em] uppercase not-italic text-lg sm:text-xl">
          THREADZZ
        </span>
      </span>
    );
  }

  return (
    <span
      aria-label="THREADZZ"
      className={clsx(
        'inline-flex items-center gap-2.5 leading-none whitespace-nowrap select-none',
        className
      )}
    >
      {/* Bespoke geometric T monogram aligned with black & pale-lavender editorial identity */}
      <span
        aria-hidden="true"
        className={clsx(
          'inline-flex h-6 w-6 shrink-0 items-center justify-center border transition-colors',
          variant === 'dark'
            ? 'border-[#DDD3F3]/40 bg-[#171717] text-[#DDD3F3]'
            : 'border-[#171717] bg-[#171717] text-[#DDD3F3]'
        )}
      >
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none">
          <path d="M5 6.5H19V8.8H13.2V18.5H10.8V8.8H5V6.5Z" fill="currentColor" />
        </svg>
      </span>
      <span
        className={clsx(
          'font-editorial font-semibold tracking-[0.16em] uppercase not-italic',
          variant === 'dark' ? 'text-[#DDD3F3]' : 'text-[#171717]',
          sizeClasses[size]
        )}
      >
        THREADZZ
      </span>
    </span>
  );
}
