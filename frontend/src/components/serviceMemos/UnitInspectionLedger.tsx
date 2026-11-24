import React, { useState, useMemo, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  ZoomIn,
  X,
  ClipboardList,
  MapPin,
  Filter,
  Calendar,
  ChevronDown,
  Check,
} from 'lucide-react';
import {
  ServiceMemo,
  UnitFindingWithMemo,
  FindingCategory,
  ItemInspectedType,
  ProofPhoto,
  FINDING_CATEGORIES,
  ITEM_INSPECTED_OPTIONS,
  getFindingMeta,
  formatInspectedItem,
  resolveUnitInspectionDate,
} from '../../types/serviceMemo';
import {
  DatePresetFilter,
  formatDateRangeLabel,
  getDatePresetBounds,
  getTodayLocalDate,
} from '../../types/barangayVisit';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { IconBox } from '../common/IconBox';
import {
  TableContainer,
  TableThead,
  TABLE_BODY_CLASS,
  getClickableRowProps,
  getTableCellClass,
  getTableRowClass,
} from '../common/TableContainer';

type LedgerDatePreset = 'ALL' | DatePresetFilter;

const getCustomRangeLabel = (from: string, to: string): string => {
  if (from && to) return formatDateRangeLabel(from, to);
  if (from) return `From ${formatDateRangeLabel(from, from)}`;
  if (to) return `Until ${formatDateRangeLabel(to, to)}`;
  return 'Custom Range';
};

interface UnitInspectionLedgerProps {
  memos: ServiceMemo[];
  onSelectMemo: (memo: ServiceMemo) => void;
  selectedBarangay?: string | null;
  onClearBarangay?: () => void;
}

export const UnitInspectionLedger: React.FC<UnitInspectionLedgerProps> = ({
  memos,
  onSelectMemo,
  selectedBarangay,
  onClearBarangay,
}) => {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | FindingCategory>('all');
  const [itemFilter, setItemFilter] = useState<'all' | ItemInspectedType>('all');

  const [defaultToday] = useState<string>(() => getTodayLocalDate());
  const defaultMonthStart = `${defaultToday.slice(0, 7)}-01`;
  const [datePreset, setDatePreset] = useState<LedgerDatePreset>('ALL');
  const [customFrom, setCustomFrom] = useState<string>('');
  const [customTo, setCustomTo] = useState<string>('');
  const [draftFrom, setDraftFrom] = useState<string>(defaultMonthStart);
  const [draftTo, setDraftTo] = useState<string>(defaultToday);
  const [isDateMenuOpen, setIsDateMenuOpen] = useState(false);
  const [showCustomInputs, setShowCustomInputs] = useState(false);
  const dateMenuRef = useRef<HTMLDivElement>(null);

  const [lightbox, setLightbox] = useState<{ photo: ProofPhoto; caption: string } | null>(null);
  useBodyScrollLock(Boolean(lightbox));

  useEffect(() => {
    if (!lightbox) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightbox]);

  useEffect(() => {
    if (!isDateMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (dateMenuRef.current && !dateMenuRef.current.contains(e.target as Node)) {
        setIsDateMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsDateMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isDateMenuOpen]);

  const activeDateFilter = useMemo(() => {
    if (datePreset === 'ALL') return null;
    if (datePreset === 'CUSTOM') {
      return {
        start: customFrom,
        end: customTo,
        label: getCustomRangeLabel(customFrom, customTo),
      };
    }
    return getDatePresetBounds(datePreset);
  }, [datePreset, customFrom, customTo]);

  const isDateFilterActive = datePreset !== 'ALL';
  const hasActiveFilters =
    query.trim() !== '' ||
    categoryFilter !== 'all' ||
    itemFilter !== 'all' ||
    isDateFilterActive ||
    Boolean(selectedBarangay);

  const isCustomDraftValid =
    (Boolean(draftFrom) || Boolean(draftTo)) && !(draftFrom && draftTo && draftFrom > draftTo);

  const handleSelectDatePreset = (preset: Exclude<LedgerDatePreset, 'CUSTOM'>) => {
    setDatePreset(preset);
    setShowCustomInputs(false);
    setIsDateMenuOpen(false);
  };

  const handleToggleDateMenu = () => {
    if (!isDateMenuOpen) {
      setDraftFrom(customFrom || defaultMonthStart);
      setDraftTo(customTo || defaultToday);
      setShowCustomInputs(datePreset === 'CUSTOM');
    }
    setIsDateMenuOpen((prev) => !prev);
  };

  const handleApplyCustomRange = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCustomDraftValid) return;
    setCustomFrom(draftFrom);
    setCustomTo(draftTo);
    setDatePreset('CUSTOM');
    setIsDateMenuOpen(false);
  };

  const handleResetFilters = () => {
    setQuery('');
    setCategoryFilter('all');
    setItemFilter('all');
    setDatePreset('ALL');
    setCustomFrom('');
    setCustomTo('');
    setShowCustomInputs(false);
    setIsDateMenuOpen(false);
    onClearBarangay?.();
  };

  const allRecords = useMemo(() => {
    const mapMemo = new Map<string, ServiceMemo>();
    const list: UnitFindingWithMemo[] = [];

    for (const memo of memos) {
      mapMemo.set(memo.id, memo);
      for (const u of memo.unit_findings || []) {
        list.push({
          ...u,
          memo_id: memo.id,
          memo_number: memo.memo_number,
          memo_title: memo.title,
          memo_status: memo.status,
          date_created: memo.date_created,
          date_attended: memo.date_attended,
          inspection_date: resolveUnitInspectionDate(u, memo),
        });
      }
    }

    list.sort((a, b) => {
      const dateCmp = b.inspection_date.localeCompare(a.inspection_date);
      if (dateCmp !== 0) return dateCmp;
      const recCmp = (b.recorded_at || '').localeCompare(a.recorded_at || '');
      if (recCmp !== 0) return recCmp;
      return b.memo_number.localeCompare(a.memo_number);
    });

    return { list, mapMemo };
  }, [memos]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allRecords.list.filter((u) => {
      if (selectedBarangay) {
        const parentMemo = allRecords.mapMemo.get(u.memo_id);
        const matchesLocation = u.location === selectedBarangay;
        const matchesMemoBarangay = parentMemo?.barangays.includes(selectedBarangay) ?? false;
        if (!matchesLocation && !matchesMemoBarangay) return false;
      }
      if (activeDateFilter) {
        const { start, end } = activeDateFilter;
        if (start && (!u.inspection_date || u.inspection_date < start)) return false;
        if (end && (!u.inspection_date || u.inspection_date > end)) return false;
      }
      if (categoryFilter !== 'all' && u.finding_category !== categoryFilter) return false;
      if (itemFilter !== 'all' && u.item_inspected !== itemFilter) return false;
      if (!q) return true;
      return (
        u.serial_number.toLowerCase().includes(q) ||
        u.owner_name.toLowerCase().includes(q) ||
        u.location.toLowerCase().includes(q) ||
        u.memo_number.toLowerCase().includes(q) ||
        u.remarks.toLowerCase().includes(q) ||
        (u.item_other_specify && u.item_other_specify.toLowerCase().includes(q))
      );
    });
  }, [allRecords, selectedBarangay, activeDateFilter, query, categoryFilter, itemFilter]);

  return (
    <>
      <div className="p-4 sm:p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 min-w-0">
        {/* Header & Filters */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3.5">
          <div className="flex items-start gap-3">
            <IconBox variant="teal">
              <ClipboardList className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Unit Inspection Audit Ledger
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Search every inspected unit across all service memos by Serial #, Owner, Location, or
                Item.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {selectedBarangay && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                <Filter className="w-3 h-3" strokeWidth={2} />
                Barangay: {selectedBarangay}
                {onClearBarangay && (
                  <button
                    type="button"
                    onClick={onClearBarangay}
                    aria-label="Clear barangay filter"
                    className="ml-1 hover:text-amber-900 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3 h-3" strokeWidth={2} />
                  </button>
                )}
              </span>
            )}
            <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
              Showing {filtered.length} of {allRecords.list.length} logged units
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-xs font-medium text-[#006784] dark:text-teal-400 hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col md:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search
              className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              strokeWidth={2}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search serial number, owner name, location, memo #..."
              className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | FindingCategory)}
              className="min-h-[42px] px-3 py-2 rounded-xl text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-teal-500"
            >
              <option value="all">All Findings</option>
              {FINDING_CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>

            <select
              value={itemFilter}
              onChange={(e) => setItemFilter(e.target.value as 'all' | ItemInspectedType)}
              className="min-h-[42px] px-3 py-2 rounded-xl text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-teal-500"
            >
              <option value="all">All Items</option>
              {ITEM_INSPECTED_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>

            {/* Compact Date Filter Dropdown / Popover */}
            <div ref={dateMenuRef} className="relative col-span-2 sm:col-span-1">
              <button
                type="button"
                onClick={handleToggleDateMenu}
                aria-expanded={isDateMenuOpen}
                aria-haspopup="dialog"
                className={`w-full sm:w-auto min-h-[42px] px-3 py-2 rounded-xl border text-xs font-medium inline-flex items-center justify-between sm:justify-start gap-2 transition-colors cursor-pointer ${
                  isDateFilterActive
                    ? 'border-[#006784] bg-teal-50/50 text-[#006784] dark:border-teal-500 dark:bg-teal-950/40 dark:text-teal-300'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/80'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Calendar className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                  <span>{activeDateFilter ? activeDateFilter.label : 'All Dates'}</span>
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                    isDateMenuOpen ? 'rotate-180' : ''
                  }`}
                  strokeWidth={2}
                />
              </button>

              {isDateMenuOpen && (
                <div
                  role="dialog"
                  aria-label="Filter inspections by date"
                  className="absolute left-0 sm:left-auto sm:right-0 top-full mt-2 z-30 w-72 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-2 space-y-1 text-xs animate-in fade-in duration-100"
                >
                  {(
                    [
                      { key: 'ALL', label: 'All Dates' },
                      { key: 'TODAY', label: 'Today' },
                      { key: 'LAST_7_DAYS', label: 'Last 7 Days' },
                      { key: 'THIS_MONTH', label: 'This Month' },
                    ] as const
                  ).map((opt) => {
                    const selected = datePreset === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => handleSelectDatePreset(opt.key)}
                        className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between text-left font-medium transition-colors cursor-pointer ${
                          selected
                            ? 'bg-teal-50/80 dark:bg-teal-950/50 text-[#006784] dark:text-teal-300 font-semibold'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {selected && <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.25} />}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setShowCustomInputs((prev) => !prev)}
                    className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between text-left font-medium transition-colors cursor-pointer ${
                      datePreset === 'CUSTOM' || showCustomInputs
                        ? 'bg-teal-50/80 dark:bg-teal-950/50 text-[#006784] dark:text-teal-300 font-semibold'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>Custom Range</span>
                    {datePreset === 'CUSTOM' && <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.25} />}
                  </button>

                  {showCustomInputs && (
                    <form
                      onSubmit={handleApplyCustomRange}
                      className="mt-1 pt-2 px-1 pb-1 border-t border-slate-100 dark:border-slate-800 space-y-2.5"
                    >
                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-1 block">
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                            From
                          </span>
                          <input
                            type="date"
                            value={draftFrom}
                            onChange={(e) => setDraftFrom(e.target.value)}
                            className="w-full min-h-[34px] px-2 py-1 rounded-lg font-mono text-[11px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#006784]"
                          />
                        </label>
                        <label className="space-y-1 block">
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                            To
                          </span>
                          <input
                            type="date"
                            value={draftTo}
                            onChange={(e) => setDraftTo(e.target.value)}
                            className="w-full min-h-[34px] px-2 py-1 rounded-lg font-mono text-[11px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#006784]"
                          />
                        </label>
                      </div>

                      {draftFrom && draftTo && draftFrom > draftTo && (
                        <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                          From date must be on or before To date.
                        </p>
                      )}

                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setIsDateMenuOpen(false)}
                          className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={!isCustomDraftValid}
                          className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-[#006784] hover:bg-[#00556d] text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        >
                          Apply
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Cards (< md) */}
        <div className="md:hidden space-y-2.5">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              <Filter className="w-5 h-5 mx-auto mb-1.5 opacity-60" strokeWidth={1.85} />
              No unit inspection records match your filters.
            </div>
          ) : (
            filtered.map((u) => {
              const meta = getFindingMeta(u.finding_category);
              const parentMemo = allRecords.mapMemo.get(u.memo_id);
              return (
                <div
                  key={u.id}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => parentMemo && onSelectMemo(parentMemo)}
                          className="font-mono text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                        >
                          {u.memo_number}
                        </button>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                      </div>
                      {u.inspection_date && (
                        <div className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                          {u.inspection_date}
                        </div>
                      )}
                      <p className="text-sm font-semibold text-slate-900 dark:text-white mt-1">
                        {u.owner_name}
                      </p>
                    </div>
                    {u.proof_photos[0] && (
                      <button
                        type="button"
                        onClick={() =>
                          setLightbox({
                            photo: u.proof_photos[0],
                            caption: `${u.memo_number} • ${u.owner_name} • ${u.serial_number}`,
                          })
                        }
                        className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0 cursor-pointer"
                      >
                        <img
                          src={u.proof_photos[0].photo_url}
                          alt="Proof"
                          className="w-14 h-14 object-cover"
                        />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-lg">
                    <div>
                      <span className="text-slate-400 block">Item Inspected</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {formatInspectedItem(u.item_inspected, u.item_other_specify)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Serial #</span>
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {u.serial_number}
                      </span>
                    </div>
                    <div className="col-span-2 flex items-center gap-1 text-slate-600 dark:text-slate-300">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} />
                      <span>{u.location}</span>
                    </div>
                  </div>

                  <p className="text-xs italic text-slate-600 dark:text-slate-400">
                    &ldquo;{u.remarks}&rdquo;
                  </p>
                  <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                    <span>By: {u.recorded_by || 'Field Staff'}</span>
                    <span className="font-mono">{u.recorded_at}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table (md+) */}
        <TableContainer
          wrapperClassName="hidden md:block"
          maxHeight="max-h-[540px]"
          tabIndex={0}
          role="region"
          aria-label="Unit inspection audit ledger"
        >
          <table className="w-full text-left text-xs">
            <TableThead>
              <tr>
                <th className="py-3 px-4 text-center whitespace-nowrap">Memo #</th>
                <th className="py-3 px-4 text-center whitespace-nowrap">Finding</th>
                <th className="py-3 px-4 text-center whitespace-nowrap">Owner Name</th>
                <th className="py-3 px-4 text-center whitespace-nowrap">Item Inspected</th>
                <th className="py-3 px-4 text-center whitespace-nowrap">Serial Number</th>
                <th className="py-3 px-4 text-center whitespace-nowrap">Location</th>
                <th className="py-3 px-4 text-center whitespace-nowrap">Proof</th>
                <th className="py-3 px-4 text-center whitespace-nowrap">Remarks</th>
                <th className="py-3 px-4 text-center whitespace-nowrap">Logged By</th>
              </tr>
            </TableThead>
            <tbody className={TABLE_BODY_CLASS}>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    No unit inspection records match your search.
                  </td>
                </tr>
              ) : (
                filtered.map((u) => {
                  const meta = getFindingMeta(u.finding_category);
                  const parentMemo = allRecords.mapMemo.get(u.memo_id);
                  const cellClass = getTableCellClass({ selected: false });
                  return (
                    <tr
                      key={u.id}
                      onClick={() => parentMemo && onSelectMemo(parentMemo)}
                      {...(parentMemo ? getClickableRowProps(() => onSelectMemo(parentMemo)) : {})}
                      className={getTableRowClass(Boolean(parentMemo))}
                    >
                      <td className={`py-3 px-4 text-center font-mono whitespace-nowrap ${cellClass}`}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (parentMemo) onSelectMemo(parentMemo);
                          }}
                          className="font-bold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                        >
                          {u.memo_number}
                        </button>
                        {u.inspection_date && (
                          <div className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                            {u.inspection_date}
                          </div>
                        )}
                      </td>
                      <td className={`py-3 px-4 text-center whitespace-nowrap ${cellClass}`}>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className={`py-3 px-4 min-w-[140px] font-semibold text-slate-900 dark:text-white ${cellClass}`}>
                        {u.owner_name}
                      </td>
                      <td className={`py-3 px-4 whitespace-nowrap ${cellClass}`}>
                        {formatInspectedItem(u.item_inspected, u.item_other_specify)}
                      </td>
                      <td className={`py-3 px-4 text-center font-mono font-medium whitespace-nowrap ${cellClass}`}>
                        {u.serial_number}
                      </td>
                      <td className={`py-3 px-4 min-w-[140px] ${cellClass}`}>{u.location}</td>
                      <td className={`py-3 px-4 text-center ${cellClass}`} onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center gap-1.5">
                          {u.proof_photos.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() =>
                                setLightbox({
                                  photo: p,
                                  caption: `${u.memo_number} • ${u.owner_name} • ${formatInspectedItem(
                                    u.item_inspected,
                                    u.item_other_specify
                                  )} (${u.serial_number})`,
                                })
                              }
                              className="relative group rounded overflow-hidden border border-slate-200 dark:border-slate-700 cursor-pointer"
                              title="View full photo"
                            >
                              <img src={p.photo_url} alt={p.label} className="w-8 h-8 object-cover" />
                              <span className="absolute inset-0 bg-slate-950/35 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white">
                                <ZoomIn className="w-3 h-3" strokeWidth={2} />
                              </span>
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className={`py-3 px-4 min-w-[200px] max-w-xs text-slate-600 dark:text-slate-400 ${cellClass}`}>
                        {u.remarks}
                      </td>
                      <td className={`py-3 px-4 text-center whitespace-nowrap text-[11px] text-slate-500 ${cellClass}`}>
                        <div>{u.recorded_by || 'Field Staff'}</div>
                        <div className="font-mono text-[10px] text-slate-400">{u.recorded_at}</div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </TableContainer>
      </div>

      {/* Lightbox */}
      {lightbox &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Inspection photo proof lightbox"
            onClick={() => setLightbox(null)}
            className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6 bg-slate-900/50 dark:bg-slate-950/80 backdrop-blur-xs overscroll-contain sbu-backdrop-enter"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-3xl w-full bg-white dark:bg-slate-900 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-2xl sbu-modal-enter"
            >
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h5 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {lightbox.caption}
                  </h5>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                    {lightbox.photo.timestamp}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLightbox(null)}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  aria-label="Close photo lightbox"
                >
                  <X className="w-4 h-4" strokeWidth={1.85} />
                </button>
              </div>
              <div className="p-3 sm:p-5 flex items-center justify-center bg-slate-100 dark:bg-slate-950 max-h-[75vh]">
                <img
                  src={lightbox.photo.photo_url}
                  alt={lightbox.caption}
                  className="max-w-full max-h-[72vh] object-contain rounded-lg shadow-sm"
                />
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
