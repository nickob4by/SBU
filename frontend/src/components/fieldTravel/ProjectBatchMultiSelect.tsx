import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export function parseProjectBatchList(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(trimmed);
    }
  }
  return out;
}

export function formatProjectBatchList(batches: string[]): string {
  return batches.join(', ');
}

interface ProjectBatchMultiSelectProps {
  value: string;
  options: { id: string; name: string }[];
  onChange: (nextValue: string) => void;
  placeholder?: string;
  compact?: boolean;
  ariaLabel?: string;
}

export const ProjectBatchMultiSelect: React.FC<ProjectBatchMultiSelectProps> = ({
  value,
  options,
  onChange,
  placeholder = 'Select project batch(es)...',
  compact = false,
  ariaLabel = 'Select project batches',
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const selectedList = useMemo(() => parseProjectBatchList(value), [value]);
  const selectedSet = useMemo(
    () => new Set(selectedList.map((b) => b.toLowerCase())),
    [selectedList]
  );

  // Merge configured batches with any legacy/custom batch names already stored on the schedule
  const mergedOptions = useMemo(() => {
    const list = [...options];
    const existingKeys = new Set(list.map((o) => o.name.toLowerCase()));
    for (const sel of selectedList) {
      if (!existingKeys.has(sel.toLowerCase())) {
        existingKeys.add(sel.toLowerCase());
        list.push({ id: `custom-${sel}`, name: sel });
      }
    }
    return list;
  }, [options, selectedList]);

  const toggleOption = (name: string) => {
    const key = name.toLowerCase();
    const next = selectedSet.has(key)
      ? selectedList.filter((item) => item.toLowerCase() !== key)
      : [...selectedList, name];
    onChange(formatProjectBatchList(next));
  };

  const handleSelectAll = () => {
    onChange(formatProjectBatchList(mergedOptions.map((o) => o.name)));
  };

  const handleClear = () => {
    onChange('');
  };

  const visibleLimit = compact ? 1 : 2;
  const visibleTags = selectedList.slice(0, visibleLimit);
  const overflowCount = selectedList.length - visibleTags.length;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full min-h-[40px] px-2.5 py-1.5 rounded-xl text-left text-xs flex items-center justify-between gap-2 bg-white dark:bg-slate-900 border transition-colors cursor-pointer ${
          open
            ? 'border-teal-500 ring-1 ring-teal-500/40'
            : 'border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-600'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1 min-w-0 flex-1">
          {selectedList.length === 0 ? (
            <span className="text-slate-400 truncate px-0.5">{placeholder}</span>
          ) : (
            <>
              {visibleTags.map((batch) => (
                <span
                  key={batch}
                  className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-200 border border-teal-200/80 dark:border-teal-800/70 truncate max-w-[140px]"
                >
                  {batch}
                </span>
              ))}
              {overflowCount > 0 && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10.5px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                  +{overflowCount}
                </span>
              )}
            </>
          )}
        </div>

        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
          strokeWidth={2}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-multiselectable="true"
          className="absolute left-0 right-0 min-w-[220px] z-40 mt-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden sbu-popover-enter"
        >
          <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 flex items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-slate-500 dark:text-slate-400">
              {selectedList.length} selected
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSelectAll}
                className="font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
              >
                Select All
              </button>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <button
                type="button"
                onClick={handleClear}
                className="font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:underline cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="max-h-52 overflow-y-auto py-1 scrollbar-thin divide-y divide-slate-100/80 dark:divide-slate-800/60">
            {mergedOptions.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-400">
                No project batches configured.
              </div>
            ) : (
              mergedOptions.map((opt) => {
                const isSelected = selectedSet.has(opt.name.toLowerCase());
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => toggleOption(opt.name)}
                    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-teal-50/80 dark:bg-teal-950/30 text-teal-900 dark:text-teal-100 font-semibold'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="truncate">{opt.name}</span>
                    <span
                      className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                        isSelected
                          ? 'bg-teal-600 border-teal-600 text-white'
                          : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3" strokeWidth={2.5} />}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
