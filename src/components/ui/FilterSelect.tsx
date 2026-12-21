import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { clsx } from 'clsx';

export interface FilterSelectOption {
  value: string;
  label: string;
}

interface FilterSelectProps {
  label: string;
  placeholder: string;
  value: string;
  options: FilterSelectOption[];
  onChange: (value: string) => void;
  variant?: 'default' | 'sort';
  align?: 'left' | 'right';
  className?: string;
}

export function FilterSelect({
  label,
  placeholder,
  value,
  options,
  onChange,
  variant = 'default',
  align = 'left',
  className,
}: FilterSelectProps) {
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxId = useId();
  const optionRefs = useRef<Array<HTMLLIElement | null>>([]);

  const allOptions: FilterSelectOption[] = [{ value: '', label: placeholder }, ...options];
  const selectedOption = allOptions.find((opt) => opt.value === value) || allOptions[0];
  const isFiltered = Boolean(value);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  useEffect(() => {
    if (open && highlightedIndex >= 0) {
      optionRefs.current[highlightedIndex]?.scrollIntoView({ block: 'nearest' });
    }
  }, [open, highlightedIndex]);

  const openMenu = () => {
    const currentIdx = allOptions.findIndex((o) => o.value === value);
    setHighlightedIndex(currentIdx >= 0 ? currentIdx : 0);
    setOpen(true);
  };

  const selectOption = (nextVal: string) => {
    onChange(nextVal);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        openMenu();
      } else {
        setHighlightedIndex((prev) => (prev + 1) % allOptions.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        openMenu();
      } else {
        setHighlightedIndex((prev) => (prev - 1 + allOptions.length) % allOptions.length);
      }
    } else if (e.key === 'Home' && open) {
      e.preventDefault();
      setHighlightedIndex(0);
    } else if (e.key === 'End' && open) {
      e.preventDefault();
      setHighlightedIndex(allOptions.length - 1);
    } else if ((e.key === 'Enter' || e.key === ' ') && open) {
      e.preventDefault();
      const target = allOptions[highlightedIndex];
      if (target) selectOption(target.value);
    } else if (e.key === 'Tab' && open) {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className={clsx('relative w-full', className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={`${label}: ${selectedOption.label}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={open && highlightedIndex >= 0 ? `${listboxId}-opt-${highlightedIndex}` : undefined}
        data-open={open ? 'true' : 'false'}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleKeyDown}
        className={clsx(
          'group relative flex h-10 w-full cursor-pointer items-center border px-3.5 pr-9 text-left text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#6E2530]',
          variant === 'sort'
            ? 'border-[#171717] bg-[#EAE5DC]/70 font-medium text-[#171717]'
            : isFiltered
              ? 'border-[#171717] bg-[#EAE5DC]/45 font-medium text-[#171717]'
              : 'border-[#D8D1C5] bg-[#F5F2EC] text-[#30302E] hover:border-[#63605B] hover:text-[#171717]'
        )}
      >
        <span className="block truncate">{selectedOption.label}</span>
        <ChevronDown
          aria-hidden="true"
          className={clsx(
            'pointer-events-none absolute right-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#171717] transition-opacity duration-200',
            open
              ? 'rotate-180 opacity-100'
              : 'opacity-70 [@media(hover:hover)]:opacity-20 group-hover:opacity-100 group-focus-visible:opacity-100'
          )}
        />
      </button>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={label}
          className={clsx(
            'absolute top-full z-50 mt-1 max-h-64 min-w-full w-max max-w-[min(280px,calc(100vw-2rem))] overflow-y-auto border border-[#171717] bg-[#F5F2EC] py-1 shadow-sm',
            align === 'right' ? 'right-0' : 'left-0'
          )}
        >
          {allOptions.map((opt, idx) => {
            const selected = opt.value === value;
            const highlighted = idx === highlightedIndex;
            return (
              <li
                key={opt.value || '__all__'}
                id={`${listboxId}-opt-${idx}`}
                ref={(el) => {
                  optionRefs.current[idx] = el;
                }}
                role="option"
                aria-selected={selected}
                onMouseEnter={() => setHighlightedIndex(idx)}
                onClick={() => selectOption(opt.value)}
                className={clsx(
                  'flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2 text-xs transition-colors',
                  highlighted ? 'bg-[#EAE5DC] text-[#171717]' : 'text-[#30302E]',
                  selected && 'font-medium text-[#171717]'
                )}
              >
                <span className="truncate">{opt.label}</span>
                {selected && <Check className="h-3 w-3 shrink-0 text-[#6E2530]" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
