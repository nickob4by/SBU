import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Users, ChevronDown, Search, Check } from 'lucide-react';

export type CoordinatorFilterMode = 'all' | 'mine' | 'custom';

export interface CoordinatorOption {
  username: string;
  name: string;
  role?: string;
}

interface CoordinatorMultiSelectProps {
  options: CoordinatorOption[];
  mode: CoordinatorFilterMode;
  selectedUsernames: string[];
  currentUsername: string;
  onChange: (mode: CoordinatorFilterMode, selectedUsernames: string[]) => void;
}

export const CoordinatorMultiSelect: React.FC<CoordinatorMultiSelectProps> = ({
  options,
  mode,
  selectedUsernames,
  currentUsername,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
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

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.name.toLowerCase().includes(q) ||
        opt.username.toLowerCase().includes(q) ||
        (opt.role || '').toLowerCase().includes(q)
    );
  }, [options, query]);

  const activeSet = useMemo(
    () => new Set(selectedUsernames.map((u) => u.toLowerCase())),
    [selectedUsernames]
  );

  const buttonLabel = useMemo(() => {
    if (mode === 'all') return 'All Coordinators';
    if (mode === 'mine') return 'My Schedules';
    if (selectedUsernames.length === 0) return 'All Coordinators';
    if (selectedUsernames.length === 1) {
      const match = options.find(
        (o) => o.username.toLowerCase() === selectedUsernames[0].toLowerCase()
      );
      return match ? match.name : selectedUsernames[0];
    }
    return `Coordinators (${selectedUsernames.length})`;
  }, [mode, selectedUsernames, options]);

  const handleToggleOption = (username: string) => {
    const lower = username.toLowerCase();
    const base =
      mode === 'all'
        ? options.map((o) => o.username)
        : mode === 'mine'
        ? [currentUsername]
        : selectedUsernames;

    const exists = base.some((u) => u.toLowerCase() === lower);
    const next = exists
      ? base.filter((u) => u.toLowerCase() !== lower)
      : [...base, username];

    if (next.length === 0 || (options.length > 0 && next.length === options.length)) {
      onChange('all', []);
    } else if (next.length === 1 && next[0].toLowerCase() === currentUsername.toLowerCase()) {
      onChange('mine', [currentUsername]);
    } else {
      onChange('custom', next);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
          mode !== 'all'
            ? 'bg-teal-600 border-teal-600 text-white shadow-2xs hover:bg-teal-700'
            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
        }`}
      >
        <Users className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
        <span className="truncate max-w-[170px]">{buttonLabel}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          strokeWidth={2}
        />
      </button>

      {open && (
        <div className="absolute right-0 mt-1.5 w-72 z-50 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden sbu-popover-enter">
          {/* Search Input */}
          <div className="p-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                strokeWidth={2}
              />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search coordinator or personnel..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
          </div>

          {/* Quick Scope Presets */}
          <div className="grid grid-cols-2 gap-1.5 p-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => {
                onChange('all', []);
                setOpen(false);
              }}
              className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                mode === 'all'
                  ? 'bg-teal-600 text-white border-teal-600'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              All Coordinators
            </button>
            <button
              type="button"
              onClick={() => {
                onChange('mine', [currentUsername]);
                setOpen(false);
              }}
              className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                mode === 'mine'
                  ? 'bg-teal-600 text-white border-teal-600'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              My Schedules Only
            </button>
          </div>

          {/* Multi-Select Personnel Checkboxes */}
          <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
            {filteredOptions.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">
                No matching coordinators found.
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isChecked =
                  mode === 'all' ||
                  (mode === 'mine' && opt.username.toLowerCase() === currentUsername.toLowerCase()) ||
                  (mode === 'custom' && activeSet.has(opt.username.toLowerCase()));

                return (
                  <button
                    key={opt.username}
                    type="button"
                    role="option"
                    aria-selected={isChecked}
                    onClick={() => handleToggleOption(opt.username)}
                    className="w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-slate-800 dark:text-slate-100 truncate">
                        {opt.name}
                      </div>
                      {opt.role && (
                        <div className="text-[10.5px] text-slate-400 truncate">{opt.role}</div>
                      )}
                    </div>
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center border transition-colors shrink-0 ${
                        isChecked
                          ? 'bg-teal-600 border-teal-600 text-white'
                          : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                      }`}
                    >
                      {isChecked && <Check className="w-3 h-3" strokeWidth={2.5} />}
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
