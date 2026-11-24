import React, { useMemo, useState } from 'react';
import {
  MapPin,
  Filter,
  ChevronDown,
  Search,
  X,
  RotateCcw,
  ArrowUpDown,
  Building2,
} from 'lucide-react';
import { IconBox } from '../common/IconBox';
import { RoundedSelect, RoundedSelectOption } from '../common/RoundedSelect';
import {
  TableContainer,
  TableThead,
  TABLE_BODY_CLASS,
  TABLE_FOOT_CLASS,
  getClickableRowProps,
  getTableRowClass,
} from '../common/TableContainer';
import {
  LoadCollectionBarangaySummary,
  LoadCollectionParticulars,
  PARTICULARS_LIST,
  SelectedBarangayFilter,
  formatPhpCurrency,
  getBarangaySelectionKey,
} from '../../types/loadCollection';

interface LoadCollectionSummaryTableProps {
  summaries: LoadCollectionBarangaySummary[];
  selectedBarangay: SelectedBarangayFilter | null;
  onSelectBarangay: (barangay: SelectedBarangayFilter | null) => void;
}

type SummarySortKey =
  | 'barangay'
  | 'collectionCount'
  | 'totalAmount'
  | 'loadAmount'
  | 'userCardsAmount'
  | 'loanPaymentAmount'
  | 'othersAmount';

type SortDirection = 'asc' | 'desc';

interface SortState {
  key: SummarySortKey;
  dir: SortDirection;
}

const DEFAULT_SORT: SortState = { key: 'totalAmount', dir: 'desc' };

const SORT_PRESETS: Array<{ value: string; label: string; key: SummarySortKey; dir: SortDirection }> = [
  { value: 'totalAmount:desc', label: 'Total Amount (High → Low)', key: 'totalAmount', dir: 'desc' },
  { value: 'totalAmount:asc', label: 'Total Amount (Low → High)', key: 'totalAmount', dir: 'asc' },
  { value: 'collectionCount:desc', label: 'Collections (High → Low)', key: 'collectionCount', dir: 'desc' },
  { value: 'barangay:asc', label: 'Barangay (A → Z)', key: 'barangay', dir: 'asc' },
  { value: 'loadAmount:desc', label: 'Load (High → Low)', key: 'loadAmount', dir: 'desc' },
  { value: 'userCardsAmount:desc', label: 'User Cards (High → Low)', key: 'userCardsAmount', dir: 'desc' },
  { value: 'loanPaymentAmount:desc', label: 'Loan Payment (High → Low)', key: 'loanPaymentAmount', dir: 'desc' },
];

const PARTICULAR_COLUMNS: Array<{
  key: keyof Pick<
    LoadCollectionBarangaySummary,
    'loadAmount' | 'userCardsAmount' | 'loanPaymentAmount' | 'othersAmount'
  >;
  particularIndex: number;
}> = [
  { key: 'loadAmount', particularIndex: 0 },
  { key: 'userCardsAmount', particularIndex: 1 },
  { key: 'loanPaymentAmount', particularIndex: 2 },
  { key: 'othersAmount', particularIndex: 3 },
];

export const LoadCollectionSummaryTable: React.FC<LoadCollectionSummaryTableProps> = ({
  summaries,
  selectedBarangay,
  onSelectBarangay,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [municipalityFilter, setMunicipalityFilter] = useState('ALL');
  const [collectionTypeFilter, setCollectionTypeFilter] = useState<'ALL' | LoadCollectionParticulars>('ALL');
  const [sortState, setSortState] = useState<SortState>(DEFAULT_SORT);

  const municipalityOptions: RoundedSelectOption[] = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of summaries) {
      const m = s.municipality || 'Unspecified';
      counts.set(m, (counts.get(m) || 0) + 1);
    }
    const sorted = Array.from(counts.entries()).sort(([a], [b]) => a.localeCompare(b));
    return [
      { value: 'ALL', label: 'All Municipalities', badge: `${summaries.length}` },
      ...sorted.map(([muni, count]) => ({
        value: muni,
        label: muni,
        badge: `${count}`,
      })),
    ];
  }, [summaries]);

  const sortValue = `${sortState.key}:${sortState.dir}`;

  const sortOptions: RoundedSelectOption[] = useMemo(() => {
    const opts: RoundedSelectOption[] = SORT_PRESETS.map((p) => ({
      value: p.value,
      label: p.label,
    }));
    if (!SORT_PRESETS.some((p) => p.value === sortValue)) {
      const customLabels: Record<SummarySortKey, string> = {
        barangay: 'Barangay',
        collectionCount: 'Collections',
        totalAmount: 'Total Amount',
        loadAmount: 'Load',
        userCardsAmount: 'User Cards',
        loanPaymentAmount: 'Loan Payment',
        othersAmount: 'Others',
      };
      const dirLabel =
        sortState.key === 'barangay'
          ? sortState.dir === 'asc'
            ? 'A → Z'
            : 'Z → A'
          : sortState.dir === 'desc'
          ? 'High → Low'
          : 'Low → High';
      opts.unshift({
        value: sortValue,
        label: `${customLabels[sortState.key]} (${dirLabel})`,
      });
    }
    return opts;
  }, [sortValue, sortState]);

  const isSummaryFiltered =
    searchQuery.trim() !== '' ||
    municipalityFilter !== 'ALL' ||
    collectionTypeFilter !== 'ALL';

  const hasAnyActiveResettable =
    isSummaryFiltered ||
    Boolean(selectedBarangay) ||
    sortState.key !== DEFAULT_SORT.key ||
    sortState.dir !== DEFAULT_SORT.dir;

  const filteredSummaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = summaries.filter((s) => {
      if (municipalityFilter !== 'ALL' && s.municipality !== municipalityFilter) {
        return false;
      }
      if (collectionTypeFilter !== 'ALL') {
        if (collectionTypeFilter === 'Load' && s.loadAmount <= 0) return false;
        if (collectionTypeFilter === 'User Cards' && s.userCardsAmount <= 0) return false;
        if (collectionTypeFilter === 'Loan Payment' && s.loanPaymentAmount <= 0) return false;
        if (collectionTypeFilter === 'Others' && s.othersAmount <= 0) return false;
      }
      if (q) {
        const hay = `${s.barangay} ${s.municipality}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortState.key === 'barangay') {
        cmp = a.barangay.localeCompare(b.barangay);
      } else {
        cmp = a[sortState.key] - b[sortState.key];
      }
      if (cmp === 0) {
        cmp = b.totalAmount - a.totalAmount || a.barangay.localeCompare(b.barangay);
        return cmp;
      }
      return sortState.dir === 'asc' ? cmp : -cmp;
    });

    return sorted;
  }, [summaries, municipalityFilter, collectionTypeFilter, searchQuery, sortState]);

  const totals = useMemo(() => {
    return filteredSummaries.reduce(
      (acc, s) => ({
        collectionCount: acc.collectionCount + s.collectionCount,
        totalAmount: acc.totalAmount + s.totalAmount,
        loadAmount: acc.loadAmount + s.loadAmount,
        userCardsAmount: acc.userCardsAmount + s.userCardsAmount,
        loanPaymentAmount: acc.loanPaymentAmount + s.loanPaymentAmount,
        othersAmount: acc.othersAmount + s.othersAmount,
      }),
      {
        collectionCount: 0,
        totalAmount: 0,
        loadAmount: 0,
        userCardsAmount: 0,
        loanPaymentAmount: 0,
        othersAmount: 0,
      }
    );
  }, [filteredSummaries]);

  const handleHeaderSort = (key: SummarySortKey) => {
    setSortState((prev) => {
      if (prev.key === key) {
        return { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' };
      }
      return { key, dir: key === 'barangay' ? 'asc' : 'desc' };
    });
  };

  const handleSortDropdownChange = (val: string) => {
    const [key, dir] = val.split(':') as [SummarySortKey, SortDirection];
    if (key && (dir === 'asc' || dir === 'desc')) {
      setSortState({ key, dir });
    }
  };

  const handleReset = () => {
    setSearchQuery('');
    setMunicipalityFilter('ALL');
    setCollectionTypeFilter('ALL');
    setSortState(DEFAULT_SORT);
    if (selectedBarangay) {
      onSelectBarangay(null);
    }
  };

  const renderSortIndicator = (key: SummarySortKey) => {
    const isActive = sortState.key === key;
    if (!isActive) {
      return (
        <span
          aria-hidden="true"
          className="text-[10px] opacity-0 group-hover/th:opacity-60 transition-opacity ml-0.5"
        >
          ▲
        </span>
      );
    }
    return (
      <span
        aria-hidden="true"
        className="text-[10px] text-teal-600 dark:text-teal-400 ml-0.5"
      >
        {sortState.dir === 'asc' ? '▲' : '▼'}
      </span>
    );
  };

  const totalLabel = isSummaryFiltered
    ? `Filtered Total (${filteredSummaries.length} ${
        filteredSummaries.length === 1 ? 'Barangay' : 'Barangays'
      })`
    : `Grand Total (${filteredSummaries.length} ${
        filteredSummaries.length === 1 ? 'Barangay' : 'Barangays'
      })`;

  return (
    <div className="p-4 sm:p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3.5 min-w-0">
      <div
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-[padding,border-color] duration-200 ${
          isCollapsed
            ? 'border-b border-transparent pb-0'
            : 'border-b border-slate-100 dark:border-slate-800/80 pb-3'
        }`}
      >
        <div className="flex items-start gap-3 min-w-0">
          <IconBox variant="teal">
            <MapPin className="w-[18px] h-[18px]" strokeWidth={1.85} />
          </IconBox>
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-[15px] sm:text-base font-semibold tracking-[-0.01em] text-slate-800 dark:text-slate-100">
                Summary Monitoring per Barangay
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
                {isSummaryFiltered
                  ? `${filteredSummaries.length} of ${summaries.length}`
                  : summaries.length}{' '}
                {(isSummaryFiltered ? filteredSummaries.length : summaries.length) === 1
                  ? 'Barangay'
                  : 'Barangays'}{' '}
                • {formatPhpCurrency(totals.totalAmount)} Collected
              </span>
              {selectedBarangay && (
                <button
                  type="button"
                  onClick={() => onSelectBarangay(null)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-teal-50/70 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-500/30 hover:bg-teal-100/80 dark:hover:bg-teal-900/60 active:scale-[0.98] transition-[transform,opacity,background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
                  title={`Clear filter for ${selectedBarangay.barangay}`}
                >
                  Clear filter ×
                </button>
              )}
            </div>
            {!isCollapsed && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Daily load, user cards, loan payment, and fee collections aggregated per barangay. Click any row to filter the ledger below.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {selectedBarangay && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30">
              <Filter className="w-3 h-3" strokeWidth={2} />
              {selectedBarangay.barangay}
            </span>
          )}

          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            aria-expanded={!isCollapsed}
            className="min-h-[32px] px-3 py-1 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1.5 active:scale-[0.98] transition-[transform,opacity,background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
          >
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-[250ms] ease-emphasized ${
                isCollapsed ? 'rotate-0' : 'rotate-180'
              }`}
              strokeWidth={2}
            />
            <span>{isCollapsed ? 'Expand Summary' : 'Collapse Summary'}</span>
          </button>
        </div>
      </div>

      <div
        className={`!mt-0 grid transition-[grid-template-rows,opacity] ease-emphasized ${
          isCollapsed
            ? 'grid-rows-[0fr] opacity-0 duration-200 pointer-events-none'
            : 'grid-rows-[1fr] opacity-100 duration-[280ms]'
        }`}
        aria-hidden={isCollapsed}
      >
        <div className={`${isCollapsed ? 'overflow-hidden' : 'overflow-visible'} min-h-0`}>
          <div className="pt-3.5 space-y-3">
            {/* Compact Search, Filter & Sort Toolbar */}
            <div className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
              <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
                {/* Search Input */}
                <div className="relative flex-1 min-w-0">
                  <Search
                    className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    strokeWidth={2}
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search barangay or municipality..."
                    aria-label="Search barangay or municipality"
                    className="w-full h-9 pl-9 pr-8 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear barangay search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <X className="w-3 h-3" strokeWidth={2} />
                    </button>
                  )}
                </div>

                {/* Municipality + Sort Dropdowns */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <RoundedSelect
                    ariaLabel="Filter summary by Municipality"
                    value={municipalityFilter}
                    options={municipalityOptions}
                    onChange={setMunicipalityFilter}
                    prefixIcon={<Building2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />}
                    menuWidthClass="min-w-[210px] w-max"
                    triggerClassName="h-9 text-xs bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                  />

                  <RoundedSelect
                    ariaLabel="Sort barangay summary"
                    value={sortValue}
                    options={sortOptions}
                    onChange={handleSortDropdownChange}
                    align="right"
                    prefixIcon={<ArrowUpDown className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />}
                    menuWidthClass="min-w-[230px] w-max"
                    triggerClassName="h-9 text-xs bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                  />

                  {hasAnyActiveResettable && (
                    <button
                      type="button"
                      onClick={handleReset}
                      title="Reset summary filters, sort, and barangay selection"
                      className="h-9 px-2.5 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" strokeWidth={2} />
                      <span>Reset</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Collection Type Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
                  Collection Type:
                </span>
                <button
                  type="button"
                  onClick={() => setCollectionTypeFilter('ALL')}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-[transform,opacity,background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                    collectionTypeFilter === 'ALL'
                      ? 'bg-dasureco-teal dark:bg-teal-600 text-white border-dasureco-teal dark:border-teal-500 shadow-2xs'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  All
                </button>
                {PARTICULARS_LIST.map((part) => {
                  const active = collectionTypeFilter === part.value;
                  return (
                    <button
                      key={part.value}
                      type="button"
                      onClick={() =>
                        setCollectionTypeFilter((prev) =>
                          prev === part.value ? 'ALL' : part.value
                        )
                      }
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-[transform,opacity,background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                        active
                          ? part.pillClass
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {part.value}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Mobile Card Stack (< md) */}
            <div className="md:hidden space-y-2.5">
              {filteredSummaries.length > 0 && (
                <div className="p-3 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      {totalLabel}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 font-mono text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                      {formatPhpCurrency(totals.totalAmount)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono">
                    {PARTICULAR_COLUMNS.map(({ key, particularIndex }) => {
                      const meta = PARTICULARS_LIST[particularIndex];
                      return (
                        <span
                          key={key}
                          className={`px-2 py-1 rounded tabular-nums ${meta.summaryPillClass} ${meta.cellTextClass}`}
                        >
                          {meta.mobileAbbr}: {formatPhpCurrency(totals[key])}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}

              {filteredSummaries.length === 0 ? (
                <div className="py-8 text-center text-slate-400">
                  <MapPin className="w-5 h-5 mx-auto mb-1.5 opacity-60" strokeWidth={1.85} />
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {summaries.length === 0
                      ? 'No barangay load collection data yet'
                      : 'No barangays match the summary filters'}
                  </p>
                </div>
              ) : (
                filteredSummaries.map((s) => {
                  const rowKey = getBarangaySelectionKey(s.barangay, s.municipality);
                  const isSelected = selectedBarangay?.key === rowKey;
                  return (
                    <button
                      key={rowKey}
                      type="button"
                      onClick={() =>
                        onSelectBarangay(
                          isSelected
                            ? null
                            : { key: rowKey, barangay: s.barangay, municipality: s.municipality }
                        )
                      }
                      className={`w-full text-left rounded-xl border transition-colors overflow-hidden cursor-pointer ${
                        isSelected
                          ? 'border-teal-500/60 bg-teal-50/80 dark:bg-teal-950/40 shadow-[inset_3px_0_0_#0d9488]'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="p-3.5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5 font-bold text-sm text-slate-900 dark:text-white">
                              <MapPin
                                className="w-3.5 h-3.5 text-dasureco-teal dark:text-teal-400 shrink-0"
                                strokeWidth={2}
                              />
                              <span>{s.barangay}</span>
                            </div>
                            <p className="text-[11px] text-slate-400 pl-5">
                              {s.municipality} · {s.collectionCount}{' '}
                              {s.collectionCount === 1 ? 'record' : 'records'}
                            </p>
                          </div>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-mono text-xs font-bold text-slate-800 dark:text-slate-200 shrink-0 tabular-nums">
                            {formatPhpCurrency(s.totalAmount)}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono">
                          {PARTICULAR_COLUMNS.map(({ key, particularIndex }) => {
                            const meta = PARTICULARS_LIST[particularIndex];
                            return (
                              <span
                                key={key}
                                className={`px-2 py-1 rounded tabular-nums ${meta.summaryPillClass} ${meta.cellTextClass}`}
                              >
                                {meta.mobileAbbr}: {formatPhpCurrency(s[key])}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Desktop Table (md+) */}
            <TableContainer
              wrapperClassName="hidden md:block"
              maxHeight="max-h-[420px]"
              tabIndex={0}
              role="region"
              aria-label="Daily load collection summary monitoring per barangay"
            >
              <table className="w-full text-left text-xs">
                <TableThead>
                  <tr>
                    <th
                      scope="col"
                      aria-sort={
                        sortState.key === 'barangay'
                          ? sortState.dir === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                      }
                      className="py-3 px-4 text-left whitespace-nowrap"
                    >
                      <button
                        type="button"
                        onClick={() => handleHeaderSort('barangay')}
                        className="group/th inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                      >
                        <span>Name of Barangay</span>
                        {renderSortIndicator('barangay')}
                      </button>
                    </th>
                    <th
                      scope="col"
                      aria-sort={
                        sortState.key === 'collectionCount'
                          ? sortState.dir === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                      }
                      className="py-3 px-4 text-center whitespace-nowrap"
                    >
                      <button
                        type="button"
                        onClick={() => handleHeaderSort('collectionCount')}
                        className="group/th inline-flex items-center justify-center gap-1 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                      >
                        <span>Collections</span>
                        {renderSortIndicator('collectionCount')}
                      </button>
                    </th>
                    <th
                      scope="col"
                      aria-sort={
                        sortState.key === 'totalAmount'
                          ? sortState.dir === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                      }
                      className="py-3 px-4 text-right whitespace-nowrap"
                    >
                      <button
                        type="button"
                        onClick={() => handleHeaderSort('totalAmount')}
                        className="group/th inline-flex items-center justify-end gap-1 ml-auto hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                      >
                        <span>Total Amount (₱)</span>
                        {renderSortIndicator('totalAmount')}
                      </button>
                    </th>
                    {PARTICULAR_COLUMNS.map(({ key, particularIndex }) => {
                      const meta = PARTICULARS_LIST[particularIndex];
                      return (
                        <th
                          key={key}
                          scope="col"
                          aria-sort={
                            sortState.key === key
                              ? sortState.dir === 'asc'
                                ? 'ascending'
                                : 'descending'
                              : 'none'
                          }
                          className={`py-3 px-4 text-right whitespace-nowrap ${meta.headerTextClass}`}
                          title={meta.description}
                        >
                          <button
                            type="button"
                            onClick={() => handleHeaderSort(key)}
                            className="group/th inline-flex items-center justify-end gap-1 ml-auto hover:opacity-80 transition-opacity cursor-pointer"
                          >
                            <span>{meta.shortLabel}</span>
                            {renderSortIndicator(key)}
                          </button>
                        </th>
                      );
                    })}
                  </tr>
                </TableThead>
                <tbody className={TABLE_BODY_CLASS}>
                  {filteredSummaries.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-1.5 py-3">
                          <MapPin
                            className="w-5 h-5 text-slate-300 dark:text-slate-600"
                            strokeWidth={1.85}
                          />
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {summaries.length === 0
                              ? 'No barangay collection records yet'
                              : 'No barangays match the summary filters'}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {summaries.length === 0
                              ? 'Record a daily load collection below to populate per-barangay totals.'
                              : 'Adjust or reset your barangay search, municipality, or collection type filters.'}
                          </span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredSummaries.map((s) => {
                      const rowKey = getBarangaySelectionKey(s.barangay, s.municipality);
                      const isSelected = selectedBarangay?.key === rowKey;
                      const selectedCellBorderClass = isSelected
                        ? 'border-y border-teal-200 dark:border-teal-800'
                        : '';
                      return (
                        <tr
                          key={rowKey}
                          aria-selected={isSelected}
                          onClick={() =>
                            onSelectBarangay(
                              isSelected
                                ? null
                                : { key: rowKey, barangay: s.barangay, municipality: s.municipality }
                            )
                          }
                          {...getClickableRowProps(() =>
                            onSelectBarangay(
                              isSelected
                                ? null
                                : { key: rowKey, barangay: s.barangay, municipality: s.municipality }
                            )
                          )}
                          className={
                            isSelected
                              ? 'group cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400 bg-teal-50/80 dark:bg-teal-950/40 hover:bg-teal-50 dark:hover:bg-teal-950/55 font-semibold transition-colors'
                              : getTableRowClass(true, false)
                          }
                          title={`Click to filter records for ${s.barangay}`}
                        >
                          <td
                            className={`py-3 px-4 ${selectedCellBorderClass} ${
                              isSelected ? 'shadow-[inset_3px_0_0_#0d9488]' : ''
                            }`}
                          >
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                                <MapPin
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    isSelected
                                      ? 'text-dasureco-teal dark:text-teal-400'
                                      : 'text-slate-400 group-hover:text-dasureco-teal dark:group-hover:text-teal-400 transition-colors'
                                  }`}
                                  strokeWidth={2}
                                />
                                <span className="whitespace-nowrap">{s.barangay}</span>
                              </div>
                              <div className="text-[10px] text-slate-400 font-medium pl-5">
                                {s.municipality} ·{' '}
                                <span className="font-mono">
                                  {s.collectionCount}{' '}
                                  {s.collectionCount === 1 ? 'record' : 'records'}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td
                            className={`py-3 px-4 text-center font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200 ${selectedCellBorderClass}`}
                          >
                            {s.collectionCount}
                          </td>
                          <td
                            className={`py-3 px-4 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap ${selectedCellBorderClass}`}
                          >
                            {formatPhpCurrency(s.totalAmount)}
                          </td>
                          {PARTICULAR_COLUMNS.map(({ key, particularIndex }) => {
                            const meta = PARTICULARS_LIST[particularIndex];
                            const val = s[key];
                            return (
                              <td
                                key={key}
                                className={`py-3 px-4 text-right font-mono font-medium tabular-nums whitespace-nowrap ${meta.cellTextClass} ${selectedCellBorderClass}`}
                              >
                                {val > 0 ? (
                                  <span className={`px-2 py-0.5 rounded-md ${meta.summaryPillClass}`}>
                                    {formatPhpCurrency(val)}
                                  </span>
                                ) : (
                                  <span className="text-slate-300 dark:text-slate-700 font-normal">
                                    ₱0.00
                                  </span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {filteredSummaries.length > 0 && (
                  <tfoot className={TABLE_FOOT_CLASS}>
                    <tr>
                      <td className="py-3 px-4 whitespace-nowrap">{totalLabel}</td>
                      <td className="py-3 px-4 text-center font-mono tabular-nums">
                        {totals.collectionCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                        {formatPhpCurrency(totals.totalAmount)}
                      </td>
                      {PARTICULAR_COLUMNS.map(({ key, particularIndex }) => {
                        const meta = PARTICULARS_LIST[particularIndex];
                        return (
                          <td
                            key={key}
                            className={`py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap ${meta.cellTextClass}`}
                          >
                            {formatPhpCurrency(totals[key])}
                          </td>
                        );
                      })}
                    </tr>
                  </tfoot>
                )}
              </table>
            </TableContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
