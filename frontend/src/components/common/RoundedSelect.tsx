import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check } from 'lucide-react';

export interface RoundedSelectOption {
  value: string;
  label: string;
  badge?: string;
  group?: string;
  disabled?: boolean;
}

interface RoundedSelectProps {
  value: string;
  options: RoundedSelectOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
  align?: 'left' | 'right';
  menuWidthClass?: string;
  wrapperClassName?: string;
  triggerClassName?: string;
  prefixIcon?: React.ReactNode;
  placeholder?: string;
  disabled?: boolean;
  title?: string;
}

export const RoundedSelect: React.FC<RoundedSelectProps> = ({
  value,
  options,
  onChange,
  ariaLabel,
  size = 'md',
  align = 'left',
  menuWidthClass = 'min-w-[180px] w-max',
  wrapperClassName = 'inline-block shrink-0',
  triggerClassName = '',
  prefixIcon,
  placeholder = 'Select...',
  disabled = false,
  title,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const activeOption = options.find((opt) => opt.value === value);
  const sizeClasses =
    size === 'sm'
      ? 'h-8 px-2.5 text-xs'
      : 'h-9 px-3 py-1.5 text-sm';

  return (
    <div ref={containerRef} className={`relative ${wrapperClassName}`}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        title={title}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen && !disabled}
        onClick={() => {
          if (disabled) return;
          setIsOpen((open) => !open);
        }}
        className={`inline-flex items-center justify-between gap-2 rounded-xl border border-slate-200/90 dark:border-slate-700 font-semibold focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006784] dark:focus-visible:outline-teal-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15 transition-[background-color,border-color,color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] whitespace-nowrap ${
          disabled
            ? 'bg-slate-100/70 dark:bg-slate-800/50 text-slate-400 dark:text-slate-500 opacity-70 cursor-not-allowed'
            : 'bg-slate-50/80 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-100/80 dark:hover:bg-slate-700/80 cursor-pointer'
        } ${sizeClasses} ${triggerClassName}`}
      >
        <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
          {prefixIcon}
          <span className="truncate">{activeOption ? activeOption.label : placeholder}</span>
        </span>
        <ChevronDown
          className={`w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : 'rotate-0'
          }`}
        />
      </button>

      <div
        role="listbox"
        aria-label={ariaLabel}
        aria-hidden={!isOpen || disabled}
        className={`absolute ${align === 'right' ? 'right-0 origin-top-right' : 'left-0 origin-top-left'} mt-1.5 ${menuWidthClass} max-h-72 overflow-y-auto rounded-2xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg shadow-slate-900/10 p-1.5 space-y-0.5 z-50 transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isOpen && !disabled
            ? 'opacity-100 scale-100 pointer-events-auto visible'
            : 'opacity-0 scale-95 pointer-events-none invisible'
        }`}
      >
        {options.map((opt, idx) => {
          const isSelected = opt.value === value;
          const prevGroup = idx > 0 ? options[idx - 1].group : undefined;
          const showGroupHeader = Boolean(opt.group && opt.group !== prevGroup);

          return (
            <React.Fragment key={opt.value}>
              {showGroupHeader && (
                <div className="px-3 pt-2 pb-1 mt-1 border-t border-slate-100 dark:border-slate-800 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {opt.group}
                </div>
              )}
              <button
                type="button"
                role="option"
                aria-selected={isSelected}
                disabled={opt.disabled}
                tabIndex={isOpen ? 0 : -1}
                onClick={() => {
                  if (opt.disabled) return;
                  onChange(opt.value);
                  setIsOpen(false);
                }}
                className={`w-full rounded-xl px-3 py-2 text-left text-sm flex items-center justify-between gap-3 transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#006784] dark:focus-visible:outline-teal-400 ${
                  opt.disabled
                    ? 'opacity-40 cursor-not-allowed text-slate-400'
                    : isSelected
                    ? 'bg-teal-50/80 dark:bg-teal-950/50 text-teal-800 dark:text-teal-200 font-semibold cursor-pointer'
                    : 'text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-50 dark:hover:bg-slate-800/70 cursor-pointer'
                }`}
              >
                <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums">
                  {opt.label}
                </span>
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  {opt.badge && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums whitespace-nowrap ${
                        isSelected
                          ? 'bg-teal-100/80 dark:bg-teal-900/60 text-teal-800 dark:text-teal-200'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {opt.badge}
                    </span>
                  )}
                  {isSelected && (
                    <Check className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                  )}
                </span>
              </button>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
