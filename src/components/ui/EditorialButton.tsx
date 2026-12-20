import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { clsx } from 'clsx';

interface EditorialButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'cherry';
  size?: 'sm' | 'md' | 'lg';
}

export const EditorialButton = forwardRef<HTMLButtonElement, EditorialButtonProps>(
  ({ variant = 'primary', size = 'md', className, type = 'button', ...props }, ref) => {
    const variants = {
      primary:
        'bg-[#171717] text-[#F5F2EC] border border-[#171717] hover:bg-[#30302E] hover:border-[#30302E]',
      secondary:
        'bg-[#EAE5DC] text-[#171717] border border-[#D8D1C5] hover:bg-[#DFD8CB]',
      outline:
        'bg-transparent text-[#171717] border border-[#171717] hover:bg-[#171717] hover:text-[#F5F2EC]',
      ghost:
        'bg-transparent text-[#30302E] border border-transparent hover:text-[#171717] hover:bg-[#EAE5DC]/60',
      cherry:
        'bg-[#6E2530] text-[#F5F2EC] border border-[#6E2530] hover:bg-[#521A23] hover:border-[#521A23]',
    };

    const sizes = {
      sm: 'px-3.5 py-2 text-[11px]',
      md: 'px-5 py-2.5 text-xs',
      lg: 'px-7 py-3.5 text-xs',
    };

    return (
      <button
        ref={ref}
        type={type}
        className={clsx(
          'inline-flex items-center justify-center gap-2 font-mono uppercase tracking-[0.14em] transition-colors duration-200 disabled:opacity-45 disabled:pointer-events-none',
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);

EditorialButton.displayName = 'EditorialButton';
