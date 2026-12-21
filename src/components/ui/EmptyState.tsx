import type { ReactNode } from 'react';
import { EditorialButton } from './EditorialButton';

interface EmptyStateProps {
  label?: string;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  children?: ReactNode;
}

export function EmptyState({
  label = 'ARCHIVE INDEX',
  title,
  description,
  actionLabel,
  onAction,
  children,
}: EmptyStateProps) {
  return (
    <div className="border border-[#D8D1C5] bg-[#EAE5DC]/45 px-6 py-16 text-center md:px-12">
      <p className="editorial-label text-[#63605B]">{label}</p>
      <h3 className="mt-3 font-editorial text-3xl text-[#171717] md:text-4xl">{title}</h3>
      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#30302E]">{description}</p>
      {actionLabel && onAction && (
        <div className="mt-7">
          <EditorialButton variant="outline" onClick={onAction}>
            {actionLabel}
          </EditorialButton>
        </div>
      )}
      {children}
    </div>
  );
}
