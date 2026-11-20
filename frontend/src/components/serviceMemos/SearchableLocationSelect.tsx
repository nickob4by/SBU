import React, { useState, useRef, useEffect, useMemo } from 'react';
import { MapPin, Search, ChevronDown, Check } from 'lucide-react';
import { BarangayItem } from '../../types/auth';

interface SearchableLocationSelectProps {
  value: string;
  onChange: (value: string) => void;
  memoBarangays: string[];
  allBarangays: BarangayItem[];
  hasError?: boolean;
  placeholder?: string;
  allOptionsLabel?: string;
  visitedBarangays?: string[] | Set<string>;
  prioritizeUnvisited?: boolean;
  allowClear?: boolean;
  clearLabel?: string;
  compact?: boolean;
  wrapperClassName?: string;
  countsByLabel?: Record<string, number>;
}

interface LocationOption {
  label: string;
  sub: string;
  isVisited: boolean;
}

export const SearchableLocationSelect: React.FC<SearchableLocationSelectProps> = ({
  value,
  onChange,
  memoBarangays,
  allBarangays,
  hasError = false,
  placeholder = 'Select Barangay / Location...',
  allOptionsLabel = 'All Barangays & Sitios',
  visitedBarangays,
  prioritizeUnvisited = false,
  allowClear = false,
  clearLabel = 'All Locations',
  compact = false,
  wrapperClassName = '',
  countsByLabel,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener('mousedown', handleOutside);
      return () => document.removeEventListener('mousedown', handleOutside);
    }
  }, [open]);

  const visitedSet = useMemo(() => {
    const set = new Set<string>();
    if (!visitedBarangays) return set;
    visitedBarangays.forEach((b) => set.add(b.trim().toLowerCase()));
    return set;
  }, [visitedBarangays]);

  const { targetOptions, unvisitedOptions, visitedOptions, otherOptions } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const targetSet = new Set(memoBarangays.map((b) => b.toLowerCase()));

    const targets: LocationOption[] = memoBarangays
      .filter((b) => !q || b.toLowerCase().includes(q))
      .map((name) => ({
        label: name,
        sub: 'Target Memo Barangay',
        isVisited: visitedSet.has(name.trim().toLowerCase()),
      }));

    const unvisited: LocationOption[] = [];
    const visited: LocationOption[] = [];
    const others: LocationOption[] = [];
    const seen = new Set(memoBarangays.map((b) => b.toLowerCase()));

    for (const item of allBarangays) {
      const key = item.name.trim().toLowerCase();
      if (seen.has(key) || targetSet.has(key)) continue;
      if (
        !q ||
        key.includes(q) ||
        (item.municipality && item.municipality.toLowerCase().includes(q))
      ) {
        seen.add(key);
        const isVisited = visitedSet.has(key);
        const opt: LocationOption = {
          label: item.name,
          sub: item.municipality || 'Davao del Sur / Occidental',
          isVisited,
        };
        if (prioritizeUnvisited) {
          if (isVisited) {
            visited.push(opt);
          } else {
            unvisited.push(opt);
          }
        } else {
          others.push(opt);
        }
      }
    }

    return {
      targetOptions: targets,
      unvisitedOptions: unvisited,
      visitedOptions: visited,
      otherOptions: others,
    };
  }, [query, memoBarangays, allBarangays, visitedSet, prioritizeUnvisited]);

  const renderOptionButton = (opt: LocationOption, keyPrefix: string, showStatusBadge = false) => {
    const selected = value === opt.label;
    const countVal = countsByLabel?.[opt.label];
    return (
      <button
        key={`${keyPrefix}-${opt.label}`}
        type="button"
        onClick={() => {
          onChange(opt.label);
          setOpen(false);
        }}
        className={`w-full ${compact ? 'min-h-[38px] py-1.5' : 'min-h-[44px] py-2'} px-3 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
          selected
            ? 'bg-teal-500/15 text-teal-800 dark:text-teal-200 font-semibold'
            : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium text-slate-900 dark:text-slate-100">{opt.label}</div>
          <div className="text-[10px] text-slate-400 truncate">{opt.sub}</div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {countVal !== undefined && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
              {countVal.toLocaleString()}
            </span>
          )}
          {showStatusBadge && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                opt.isVisited
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
              }`}
            >
              {opt.isVisited ? 'Visited' : 'Unvisited'}
            </span>
          )}
          {selected && <Check className="w-3.5 h-3.5 text-teal-600 shrink-0" strokeWidth={2} />}
        </div>
      </button>
    );
  };

  const hasAnyOptions =
    targetOptions.length > 0 ||
    unvisitedOptions.length > 0 ||
    visitedOptions.length > 0 ||
    otherOptions.length > 0;

  return (
    <div ref={containerRef} className={`relative ${wrapperClassName}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full px-3 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
          compact
            ? `h-9 py-1.5 rounded-xl bg-slate-50/80 dark:bg-slate-800 border ${
                hasError
                  ? 'border-rose-500 ring-2 ring-rose-500/20'
                  : open
                  ? 'border-teal-600 ring-2 ring-teal-600/15'
                  : 'border-slate-200/90 dark:border-slate-700 hover:bg-slate-100/80 dark:hover:bg-slate-700/80'
              }`
            : `min-h-[42px] py-2 rounded-xl bg-white dark:bg-slate-900 border ${
                hasError
                  ? 'border-rose-500 ring-1 ring-rose-500/40'
                  : open
                  ? 'border-teal-500 ring-1 ring-teal-500/40'
                  : 'border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-600'
              }`
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <MapPin
            className={`w-3.5 h-3.5 shrink-0 ${
              value ? 'text-teal-600 dark:text-teal-400' : 'text-slate-400 dark:text-slate-500'
            }`}
            strokeWidth={2}
          />
          <span
            className={`truncate ${
              value
                ? 'font-semibold text-slate-900 dark:text-white'
                : compact
                ? 'font-semibold text-slate-700 dark:text-slate-200'
                : 'text-slate-400'
            }`}
          >
            {value || placeholder}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          strokeWidth={2}
        />
      </button>

      {open && (
        <div
          className={`absolute left-0 z-40 mt-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden ${
            compact ? 'min-w-[270px] sm:w-80' : 'right-0'
          }`}
        >
          <div className="p-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" strokeWidth={2} />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search barangay, sitio, or municipality..."
                className="w-full min-h-[38px] pl-8 pr-3 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
            {allowClear && !query.trim() && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
                className={`w-full min-h-[38px] px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  !value
                    ? 'bg-teal-500/15 text-teal-800 dark:text-teal-200 font-semibold'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300 font-medium'
                }`}
              >
                <span>{clearLabel}</span>
                {!value && <Check className="w-3.5 h-3.5 text-teal-600 shrink-0" strokeWidth={2} />}
              </button>
            )}
            {targetOptions.length > 0 && (
              <div>
                <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400 bg-teal-50/70 dark:bg-teal-950/30">
                  Memo Target Barangays
                </div>
                {targetOptions.map((opt) => renderOptionButton(opt, 'target', false))}
              </div>
            )}

            {prioritizeUnvisited && unvisitedOptions.length > 0 && (
              <div>
                <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 bg-amber-50/70 dark:bg-amber-950/30 flex items-center justify-between">
                  <span>Unvisited Sites</span>
                  <span className="font-mono">{unvisitedOptions.length}</span>
                </div>
                {unvisitedOptions.map((opt) => renderOptionButton(opt, 'unvisited', true))}
              </div>
            )}

            {prioritizeUnvisited && visitedOptions.length > 0 && (
              <div>
                <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/25 flex items-center justify-between">
                  <span>Already Visited</span>
                  <span className="font-mono">{visitedOptions.length}</span>
                </div>
                {visitedOptions.map((opt) => renderOptionButton(opt, 'visited', true))}
              </div>
            )}

            {!prioritizeUnvisited && otherOptions.length > 0 && (
              <div>
                <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 bg-slate-50 dark:bg-slate-950/40">
                  {allOptionsLabel}
                </div>
                {otherOptions.map((opt) => renderOptionButton(opt, 'other', false))}
              </div>
            )}

            {!hasAnyOptions && (
              <div className="p-4 text-center text-xs text-slate-400">
                No matching barangay found.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
