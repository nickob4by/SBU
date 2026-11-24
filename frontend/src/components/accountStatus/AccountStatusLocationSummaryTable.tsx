import React, { useMemo, useState } from 'react';
import {
  MapPin,
  ChevronDown,
  ArrowUpDown,
  UserX,
  CheckCircle2,
  AlertTriangle,
  Filter,
} from 'lucide-react';
import {
  AccountLocationSummary,
  ParsedAccountLocation,
} from '../../types/accountStatus';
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

interface AccountStatusLocationSummaryTableProps {
  summaries: AccountLocationSummary[];
  municipalityFilter: string;
  onMunicipalityFilterChange: (municipality: string) => void;
  selectedLocation: ParsedAccountLocation | null;
  onSelectLocation: (location: ParsedAccountLocation | null) => void;
}

type LocationSortKey = 'dormant' | 'active' | 'expired' | 'total' | 'alphabetical';

const SORT_OPTIONS: RoundedSelectOption[] = [
  { value: 'dormant', label: 'Sort by: Most Dormant' },
  { value: 'active', label: 'Sort by: Most Active' },
  { value: 'expired', label: 'Sort by: Most Expired' },
  { value: 'total', label: 'Sort by: Total Accounts' },
  { value: 'alphabetical', label: 'Sort by: Alphabetical' },
];

export const AccountStatusLocationSummaryTable: React.FC<
  AccountStatusLocationSummaryTableProps
> = ({
  summaries,
  municipalityFilter,
  onMunicipalityFilterChange,
  selectedLocation,
  onSelectLocation,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [sortBy, setSortBy] = useState<LocationSortKey>('dormant');

  // Hotspot locations (preferring assigned barangays; fallback to all summaries)
  const { topDormant, topActive, topExpired } = useMemo(() => {
    const assigned = summaries.filter((s) => s.barangay !== 'Unassigned');
    const pool = assigned.length > 0 ? assigned : summaries;
    if (pool.length === 0) {
      return { topDormant: null, topActive: null, topExpired: null };
    }

    let bestDormant = pool[0];
    let bestActive = pool[0];
    let bestExpired = pool[0];

    for (const s of pool) {
      if (s.dormant > bestDormant.dormant || (s.dormant === bestDormant.dormant && s.total > bestDormant.total)) {
        bestDormant = s;
      }
      if (s.active > bestActive.active || (s.active === bestActive.active && s.total > bestActive.total)) {
        bestActive = s;
      }
      if (s.expired > bestExpired.expired || (s.expired === bestExpired.expired && s.total > bestExpired.total)) {
        bestExpired = s;
      }
    }

    return {
      topDormant: bestDormant.dormant > 0 ? bestDormant : null,
      topActive: bestActive.active > 0 ? bestActive : null,
      topExpired: bestExpired.expired > 0 ? bestExpired : null,
    };
  }, [summaries]);

  // Municipalities sorted descending by total accounts
  const municipalityPills = useMemo(() => {
    const totalsByMuni = new Map<string, number>();
    let grandTotal = 0;
    for (const s of summaries) {
      grandTotal += s.total;
      totalsByMuni.set(s.municipality, (totalsByMuni.get(s.municipality) ?? 0) + s.total);
    }
    const sorted = Array.from(totalsByMuni.entries()).sort((a, b) => {
      if (a[0] === 'Unassigned') return 1;
      if (b[0] === 'Unassigned') return -1;
      return b[1] - a[1] || a[0].localeCompare(b[0]);
    });
    return {
      grandTotal,
      municipalities: sorted.map(([name, count]) => ({ name, count })),
    };
  }, [summaries]);

  const filteredAndSorted = useMemo(() => {
    const list =
      municipalityFilter === 'ALL'
        ? summaries
        : summaries.filter((s) => s.municipality === municipalityFilter);

    return [...list].sort((a, b) => {
      if (sortBy === 'alphabetical') {
        return a.barangay.localeCompare(b.barangay) || a.municipality.localeCompare(b.municipality);
      }
      const diff = b[sortBy] - a[sortBy];
      if (diff !== 0) return diff;
      return b.total - a.total || a.barangay.localeCompare(b.barangay);
    });
  }, [summaries, municipalityFilter, sortBy]);

  const totals = useMemo(() => {
    const acc = filteredAndSorted.reduce(
      (sum, s) => ({
        total: sum.total + s.total,
        active: sum.active + s.active,
        expired: sum.expired + s.expired,
        dormant: sum.dormant + s.dormant,
        neverLoaded: sum.neverLoaded + s.neverLoaded,
      }),
      { total: 0, active: 0, expired: 0, dormant: 0, neverLoaded: 0 }
    );
    const activeSharePct = acc.total > 0 ? (acc.active / acc.total) * 100 : 0;
    return { ...acc, activeSharePct };
  }, [filteredAndSorted]);

  const toggleLocation = (loc: AccountLocationSummary) => {
    const isSelected = selectedLocation?.key === loc.key;
    onSelectLocation(
      isSelected
        ? null
        : {
            key: loc.key,
            barangay: loc.barangay,
            municipality: loc.municipality,
            label: loc.label,
          }
    );
  };

  const totalLabel =
    municipalityFilter === 'ALL'
      ? `Grand Total (${filteredAndSorted.length.toLocaleString()} ${
          filteredAndSorted.length === 1 ? 'Location' : 'Locations'
        })`
      : `${municipalityFilter} Total (${filteredAndSorted.length.toLocaleString()} ${
          filteredAndSorted.length === 1 ? 'Location' : 'Locations'
        })`;

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-3.5 min-w-0">
      {/* Header Row */}
      <div
        className={`flex flex-col lg:flex-row lg:items-start justify-between gap-3 transition-[padding,border-color] duration-200 ${
          isCollapsed
            ? 'border-b border-transparent pb-0'
            : 'border-b border-slate-100 dark:border-slate-800/80 pb-3.5'
        }`}
      >
        <div className="flex items-start gap-3 min-w-0">
          <IconBox variant="teal">
            <MapPin className="w-[18px] h-[18px]" strokeWidth={1.85} />
          </IconBox>
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-[15px] sm:text-base font-semibold tracking-[-0.01em] text-slate-800 dark:text-slate-100">
                Summary Monitoring per Location
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
                {municipalityFilter === 'ALL'
                  ? `${summaries.length.toLocaleString()} Locations`
                  : `${filteredAndSorted.length.toLocaleString()} of ${summaries.length.toLocaleString()} Locations`}
              </span>
              {selectedLocation && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/70">
                  <Filter className="w-3 h-3" strokeWidth={2} />
                  {selectedLocation.label}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click any location row to filter the account ledger below
            </p>

            {/* 3 Hotspot Badges */}
            {summaries.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {topDormant && (
                  <button
                    type="button"
                    onClick={() => toggleLocation(topDormant)}
                    title={`Filter ledger to ${topDormant.label}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200/90 dark:border-rose-800/70 hover:bg-rose-100/80 dark:hover:bg-rose-900/50 transition-colors cursor-pointer tabular-nums"
                  >
                    <UserX className="w-3 h-3 shrink-0" strokeWidth={2} />
                    <span>
                      Top Dormant: {topDormant.barangay} ({topDormant.dormant.toLocaleString()})
                    </span>
                  </button>
                )}
                {topActive && (
                  <button
                    type="button"
                    onClick={() => toggleLocation(topActive)}
                    title={`Filter ledger to ${topActive.label}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200/90 dark:border-teal-800/70 hover:bg-teal-100/80 dark:hover:bg-teal-900/50 transition-colors cursor-pointer tabular-nums"
                  >
                    <CheckCircle2 className="w-3 h-3 shrink-0" strokeWidth={2} />
                    <span>
                      Top Active: {topActive.barangay} ({topActive.active.toLocaleString()})
                    </span>
                  </button>
                )}
                {topExpired && (
                  <button
                    type="button"
                    onClick={() => toggleLocation(topExpired)}
                    title={`Filter ledger to ${topExpired.label}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/90 dark:border-amber-800/70 hover:bg-amber-100/80 dark:hover:bg-amber-900/50 transition-colors cursor-pointer tabular-nums"
                  >
                    <AlertTriangle className="w-3 h-3 shrink-0" strokeWidth={2} />
                    <span>
                      Highest Expired: {topExpired.barangay} ({topExpired.expired.toLocaleString()})
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-start">
          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            aria-expanded={!isCollapsed}
            className="min-h-[32px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                isCollapsed ? 'rotate-0' : 'rotate-180'
              }`}
              strokeWidth={2}
            />
            <span>{isCollapsed ? 'Expand Summary' : 'Collapse Summary'}</span>
          </button>
        </div>
      </div>

      {/* Collapsible Body */}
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
            {/* Municipality Filter Strip & Sort Control */}
            <div className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
              <div
                role="group"
                aria-label="Filter locations by municipality"
                className="flex flex-wrap items-center gap-1.5 flex-1 min-w-[240px]"
              >
                <button
                  type="button"
                  onClick={() => onMunicipalityFilterChange('ALL')}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-[transform,opacity,background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer tabular-nums ${
                    municipalityFilter === 'ALL'
                      ? 'bg-teal-600 text-white border-teal-600 shadow-2xs'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  All ({municipalityPills.grandTotal.toLocaleString()})
                </button>
                {municipalityPills.municipalities.map((muni) => {
                  const active = municipalityFilter === muni.name;
                  return (
                    <button
                      key={muni.name}
                      type="button"
                      onClick={() =>
                        onMunicipalityFilterChange(active ? 'ALL' : muni.name)
                      }
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-[transform,opacity,background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer tabular-nums ${
                        active
                          ? 'bg-teal-600 text-white border-teal-600 shadow-2xs'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {muni.name} ({muni.count.toLocaleString()})
                    </button>
                  );
                })}
              </div>

              <RoundedSelect
                value={sortBy}
                options={SORT_OPTIONS}
                onChange={(val) => setSortBy(val as LocationSortKey)}
                ariaLabel="Sort location summary"
                size="md"
                align="right"
                prefixIcon={
                  <ArrowUpDown className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                }
                menuWidthClass="min-w-[220px]"
                triggerClassName="text-xs bg-white dark:bg-slate-900"
              />
            </div>

            {/* Location Breakdown Table */}
            <TableContainer
              maxHeight="max-h-[380px]"
              tabIndex={0}
              role="region"
              aria-label="Account status breakdown per location"
            >
              <table className="w-full text-left text-xs border-collapse">
                <TableThead>
                  <tr>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Barangay</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Municipality</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Total Accounts</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap text-teal-700 dark:text-teal-300">
                      Active
                    </th>
                    <th className="py-3 px-4 text-right whitespace-nowrap text-amber-700 dark:text-amber-300">
                      Expired
                    </th>
                    <th className="py-3 px-4 text-right whitespace-nowrap text-rose-700 dark:text-rose-300">
                      Dormant
                    </th>
                    <th className="py-3 px-4 text-right whitespace-nowrap text-slate-600 dark:text-slate-300">
                      Never Loaded
                    </th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Active Share %</th>
                  </tr>
                </TableThead>
                <tbody className={TABLE_BODY_CLASS}>
                  {filteredAndSorted.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400 dark:text-slate-500">
                        {summaries.length === 0
                          ? 'Upload an account status workbook to view location monitoring.'
                          : 'No locations match the selected municipality.'}
                      </td>
                    </tr>
                  ) : (
                    filteredAndSorted.map((loc) => {
                      const isSelected = selectedLocation?.key === loc.key;
                      return (
                        <tr
                          key={loc.key}
                          aria-selected={isSelected}
                          onClick={() => toggleLocation(loc)}
                          {...getClickableRowProps(() => toggleLocation(loc))}
                          title={`Click to filter accounts in ${loc.label}`}
                          className={
                            isSelected
                              ? 'group cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400 bg-teal-50/80 dark:bg-teal-950/40 hover:bg-teal-50 dark:hover:bg-teal-950/55 font-semibold transition-colors'
                              : getTableRowClass(true, false)
                          }
                        >
                          <td
                            className={`py-2.5 px-4 whitespace-nowrap ${
                              isSelected ? 'shadow-[inset_3px_0_0_#0d9488]' : ''
                            }`}
                          >
                            <div className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                              <MapPin
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  isSelected
                                    ? 'text-teal-600 dark:text-teal-400'
                                    : 'text-slate-400 group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors'
                                }`}
                                strokeWidth={2}
                              />
                              <span>{loc.barangay}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap text-slate-600 dark:text-slate-300">
                            {loc.municipality}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                            {loc.total.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md font-semibold bg-teal-50/90 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300">
                              {loc.active.toLocaleString()}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md font-semibold bg-amber-50/90 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300">
                              {loc.expired.toLocaleString()}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md font-semibold bg-rose-50/90 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300">
                              {loc.dormant.toLocaleString()}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              {loc.neverLoaded.toLocaleString()}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                            {loc.activeSharePct.toFixed(1)}%
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {filteredAndSorted.length > 0 && (
                  <tfoot className={TABLE_FOOT_CLASS}>
                    <tr>
                      <td colSpan={2} className="py-3 px-4 whitespace-nowrap">
                        {totalLabel}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                        {totals.total.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-teal-700 dark:text-teal-300">
                        {totals.active.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700 dark:text-amber-300">
                        {totals.expired.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-rose-700 dark:text-rose-300">
                        {totals.dormant.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {totals.neverLoaded.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                        {totals.activeSharePct.toFixed(1)}%
                      </td>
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
