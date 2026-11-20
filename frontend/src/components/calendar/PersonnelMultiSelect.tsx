import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface PersonnelPickerOption {
  id: string;
  name: string;
  username?: string;
  personnel_type?: string;
  is_active?: boolean;
}

interface PersonnelMultiSelectProps {
  options: PersonnelPickerOption[];
  selectedValues: string[];
  onChange: (nextValues: string[]) => void;
  /** Which field on `PersonnelPickerOption` is stored in `selectedValues` (`'id'` for tasks, `'name'` for events). */
  valueKey?: 'id' | 'name';
  multiple?: boolean;
  placeholder?: string;
  searchPlaceholder?: string;
  ariaLabel?: string;
  emptyText?: string;
}

export const PersonnelMultiSelect: React.FC<PersonnelMultiSelectProps> = ({
  options,
  selectedValues,
  onChange,
  valueKey = 'id',
  multiple = true,
  placeholder = 'Select personnel...',
  searchPlaceholder = 'Search by name or role...',
  ariaLabel = 'Select personnel',
  emptyText = 'No matching personnel found.',
}) => {
  const listboxId = useId();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [dropdownRect, setDropdownRect] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
    maxHeight: number;
  } | null>(null);

  const triggerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const getOptionValue = (opt: PersonnelPickerOption) =>
    valueKey === 'name' ? opt.name : opt.id;

  const selectedSet = useMemo(() => new Set(selectedValues), [selectedValues]);

  // Include any legacy/inactive selected values so they remain visible & removable as chips
  const mergedOptions = useMemo(() => {
    const list = [...options];
    const seen = new Set(list.map((o) => getOptionValue(o)));
    for (const val of selectedValues) {
      if (val && !seen.has(val)) {
        seen.add(val);
        list.push({
          id: val,
          name: val,
          personnel_type: undefined,
          is_active: true,
        });
      }
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options, selectedValues, valueKey]);

  const optionByValue = useMemo(() => {
    const map = new Map<string, PersonnelPickerOption>();
    for (const opt of mergedOptions) {
      map.set(getOptionValue(opt), opt);
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mergedOptions, valueKey]);

  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return mergedOptions;
    return mergedOptions.filter((opt) => {
      const hay = `${opt.name} ${opt.personnel_type || ''} ${opt.username || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [mergedOptions, search]);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const rawZoom = parseFloat(window.getComputedStyle(document.documentElement).zoom || '1');
    const zoom = Number.isFinite(rawZoom) && rawZoom > 0 ? rawZoom : 1;

    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < 210 && spaceAbove > spaceBelow;

    if (openUpward) {
      setDropdownRect({
        bottom: (window.innerHeight - rect.top + 4) / zoom,
        left: rect.left / zoom,
        width: rect.width / zoom,
        maxHeight: Math.max(150, Math.min(260, spaceAbove / zoom)),
      });
    } else {
      setDropdownRect({
        top: (rect.bottom + 4) / zoom,
        left: rect.left / zoom,
        width: rect.width / zoom,
        maxHeight: Math.max(150, Math.min(260, spaceBelow / zoom)),
      });
    }
  };

  useEffect(() => {
    if (!open) {
      setSearch('');
      return;
    }

    updatePosition();
    const rafId = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus({ preventScroll: true });
    });

    const handleReposition = () => updatePosition();
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };

    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey, true);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey, true);
    };
  }, [open]);

  const toggleValue = (val: string) => {
    if (!multiple) {
      onChange(selectedSet.has(val) ? [] : [val]);
      setOpen(false);
      return;
    }
    if (selectedSet.has(val)) {
      onChange(selectedValues.filter((item) => item !== val));
    } else {
      onChange([...selectedValues, val]);
    }
  };

  const removeValue = (e: React.MouseEvent, val: string) => {
    e.stopPropagation();
    onChange(selectedValues.filter((item) => item !== val));
  };

  const handleSelectAllMatching = () => {
    if (!multiple) return;
    const next = new Set(selectedValues);
    for (const opt of filteredOptions) {
      next.add(getOptionValue(opt));
    }
    onChange(Array.from(next));
  };

  const handleClear = () => {
    onChange([]);
  };

  return (
    <div ref={triggerRef} className="relative">
      <div
        role="combobox"
        tabIndex={0}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={listboxId}
        aria-haspopup="listbox"
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setOpen((prev) => !prev);
          }
        }}
        className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-xl border bg-white dark:bg-slate-950 text-xs transition-colors cursor-pointer flex items-center justify-between gap-2 select-none ${
          open
            ? 'border-teal-500 ring-2 ring-teal-500/20'
            : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
          {selectedValues.length === 0 ? (
            <span className="px-1 text-slate-400 dark:text-slate-500 truncate">
              {placeholder}
            </span>
          ) : (
            selectedValues.map((val) => {
              const opt = optionByValue.get(val);
              const label = opt?.name || val;
              const role = opt?.personnel_type;
              return (
                <span
                  key={val}
                  className="inline-flex items-center gap-1 max-w-full px-2 py-0.5 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/70 text-[11px] font-medium text-[#004E64] dark:text-teal-200"
                >
                  <span className="truncate">
                    {label}
                    {role ? (
                      <span className="text-teal-700/75 dark:text-teal-300/75"> · {role}</span>
                    ) : null}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${label}`}
                    onClick={(e) => removeValue(e, val)}
                    className="p-0.5 rounded hover:bg-teal-200/70 dark:hover:bg-teal-800/70 text-teal-700 dark:text-teal-300 shrink-0 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              );
            })
          )}
        </div>

        <ChevronDown
          className={`w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0 transition-transform ${
            open ? 'rotate-180 text-teal-600 dark:text-teal-400' : ''
          }`}
        />
      </div>

      {open &&
        dropdownRect &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-multiselectable={multiple}
            style={{
              position: 'fixed',
              top: dropdownRect.top,
              bottom: dropdownRect.bottom,
              left: dropdownRect.left,
              width: dropdownRect.width,
            }}
            className="z-[80] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col text-left"
          >
            {/* Search Input */}
            <div className="p-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  className="w-full pl-8 pr-7 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                />
                {search && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            {/* Select all matching / Clear helper bar */}
            <div className="px-2.5 py-1.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px] bg-white dark:bg-slate-900 select-none">
              <span className="text-slate-500 dark:text-slate-400 font-medium tabular-nums">
                {selectedValues.length} selected
              </span>
              <div className="flex items-center gap-2.5">
                {multiple && filteredOptions.length > 0 && (
                  <button
                    type="button"
                    onClick={handleSelectAllMatching}
                    className="font-semibold text-[#006784] dark:text-teal-300 hover:underline cursor-pointer"
                  >
                    Select all matching
                  </button>
                )}
                {selectedValues.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClear}
                    className="font-semibold text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {/* Option Rows */}
            <div
              style={{ maxHeight: dropdownRect.maxHeight }}
              className="overflow-y-auto overscroll-contain divide-y divide-slate-100/80 dark:divide-slate-800/80"
            >
              {filteredOptions.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  {emptyText}
                </div>
              ) : (
                filteredOptions.map((opt) => {
                  const val = getOptionValue(opt);
                  const isSelected = selectedSet.has(val);
                  return (
                    <button
                      key={val}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => toggleValue(val)}
                      className={`w-full px-3 py-2 flex items-center gap-2.5 text-left text-xs transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-teal-50/80 dark:bg-teal-950/40 text-slate-900 dark:text-slate-100'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          isSelected
                            ? 'bg-teal-600 border-teal-600 text-white'
                            : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3" strokeWidth={2.75} />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-xs truncate">{opt.name}</p>
                        {opt.personnel_type && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {opt.personnel_type}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
