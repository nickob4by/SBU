import React, { useEffect, useMemo, useState } from 'react';
import { MapPin, Filter, ChevronDown, CheckCircle2, AlertCircle, Plus } from 'lucide-react';
import { BarangayCoverageSummary } from '../../types/barangayVisit';
import { IconBox } from '../common/IconBox';
import {
  TableContainer,
  TableThead,
  TABLE_BODY_CLASS,
  getClickableRowProps,
  getTableCellClass,
  getTableRowClass,
} from '../common/TableContainer';

export type CoverageStatusFilter = 'ALL' | 'VISITED' | 'UNVISITED';

interface BarangayCoverageTableProps {
  summaries: BarangayCoverageSummary[];
  selectedBarangay: string | null;
  onSelectBarangay: (barangay: string | null) => void;
  periodLabel: string;
  canEncode?: boolean;
  onQuickLog?: (barangayName: string) => void;
  presetFilter?: { statusFilter: CoverageStatusFilter; nonce: number } | null;
}

export const BarangayCoverageTable: React.FC<BarangayCoverageTableProps> = ({
  summaries,
  selectedBarangay,
  onSelectBarangay,
  periodLabel,
  canEncode = false,
  onQuickLog,
  presetFilter,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [statusFilter, setStatusFilter] = useState<CoverageStatusFilter>('ALL');

  useEffect(() => {
    if (!presetFilter) return;
    setStatusFilter(presetFilter.statusFilter);
    setIsCollapsed(false);
  }, [presetFilter]);

  const stats = useMemo(() => {
    const visited = summaries.filter((s) => s.visit_count > 0).length;
    const unvisited = summaries.length - visited;
    const totalVisits = summaries.reduce((acc, s) => acc + s.visit_count, 0);
    const coveragePercent =
      summaries.length > 0 ? Math.round((visited / summaries.length) * 1000) / 10 : 0;
    return { total: summaries.length, visited, unvisited, totalVisits, coveragePercent };
  }, [summaries]);

  const displayedSummaries = useMemo(() => {
    if (statusFilter === 'VISITED') return summaries.filter((s) => s.visit_count > 0);
    if (statusFilter === 'UNVISITED') return summaries.filter((s) => s.visit_count === 0);
    return summaries;
  }, [summaries, statusFilter]);

  return (
    <div className="p-4 sm:p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3 min-w-0">
      {/* Header */}
      <div
        className={`flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition-[padding,border-color] duration-200 ${
          isCollapsed ? 'border-b border-transparent pb-0' : 'border-b border-slate-100 dark:border-slate-800/80 pb-3'
        }`}
      >
        <div className="flex items-start gap-3 min-w-0">
          <IconBox variant="teal">
            <MapPin className="w-[18px] h-[18px]" strokeWidth={1.85} />
          </IconBox>
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-[15px] sm:text-base font-semibold tracking-[-0.01em] text-slate-800 dark:text-slate-100">
                Barangay Visit Coverage ({periodLabel})
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 tabular-nums">
                {stats.visited} Visited
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 tabular-nums">
                {stats.unvisited} Unvisited
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
                {stats.totalVisits} {stats.totalVisits === 1 ? 'Visit' : 'Visits'}
              </span>

              {/* Visual Coverage Progress Bar */}
              <div
                className="inline-flex items-center gap-2 pl-1"
                title={`${stats.visited} of ${stats.total} barangays covered`}
              >
                <div className="w-32 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden border border-slate-200/70 dark:border-slate-700/70">
                  <div
                    className="h-full bg-[#006784] dark:bg-teal-500 rounded-full transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{ width: `${Math.min(100, stats.coveragePercent)}%` }}
                  />
                </div>
                <span className="text-[11px] font-mono font-semibold text-[#006784] dark:text-teal-300 tabular-nums whitespace-nowrap">
                  {stats.coveragePercent}% Covered
                </span>
              </div>

              {selectedBarangay && (
                <button
                  type="button"
                  onClick={() => onSelectBarangay(null)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-teal-50/70 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-500/30 hover:bg-teal-100/80 dark:hover:bg-teal-900/60 active:scale-[0.98] transition-[transform,opacity,background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
                  title={`Clear filter for ${selectedBarangay}`}
                >
                  Clear filter ×
                </button>
              )}
            </div>
            {!isCollapsed && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Synced with Admin Barangays ({stats.total} matching site{stats.total === 1 ? '' : 's'}). Click any row to filter the visit log below.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {selectedBarangay && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30">
              <Filter className="w-3 h-3" strokeWidth={2} />
              {selectedBarangay}
            </span>
          )}

          {!isCollapsed && (
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold">
              {(
                [
                  { id: 'ALL', label: `All (${stats.total})` },
                  { id: 'VISITED', label: `Visited (${stats.visited})` },
                  { id: 'UNVISITED', label: `Unvisited (${stats.unvisited})` },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatusFilter(opt.id)}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    statusFilter === opt.id
                      ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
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
            <span>{isCollapsed ? 'Expand Coverage' : 'Collapse Coverage'}</span>
          </button>
        </div>
      </div>

      {/* Collapsible Content */}
      <div
        className={`!mt-0 grid transition-[grid-template-rows,opacity] ease-emphasized ${
          isCollapsed
            ? 'grid-rows-[0fr] opacity-0 duration-200 pointer-events-none'
            : 'grid-rows-[1fr] opacity-100 duration-[280ms]'
        }`}
        aria-hidden={isCollapsed}
      >
        <div className="overflow-hidden min-h-0">
          <div className="pt-3 space-y-3">
            {/* Mobile Cards (< md) */}
            <div className="md:hidden space-y-2 max-h-[380px] overflow-y-auto scrollbar-thin pr-0.5">
              {displayedSummaries.length === 0 ? (
                <div className="py-8 text-center text-slate-400">
                  <MapPin className="w-5 h-5 mx-auto mb-1.5 opacity-60" strokeWidth={1.85} />
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    No barangays match the current filter
                  </p>
                </div>
              ) : (
                displayedSummaries.map((s) => {
                  const isSelected = selectedBarangay === s.barangay;
                  const isVisited = s.visit_count > 0;
                  return (
                    <div
                      key={s.id}
                      onClick={() => onSelectBarangay(isSelected ? null : s.barangay)}
                      className={`w-full text-left rounded-xl border p-3 transition-colors cursor-pointer space-y-1.5 ${
                        isSelected
                          ? 'border-teal-500/60 bg-teal-50/70 dark:bg-teal-950/35 ring-1 ring-teal-500/35'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-bold text-xs text-slate-900 dark:text-white">
                            <MapPin className="w-3.5 h-3.5 text-dasureco-teal dark:text-teal-400 shrink-0" strokeWidth={2} />
                            <span className="truncate">{s.barangay}</span>
                          </div>
                          <p className="text-[11px] text-slate-400 pl-5">{s.municipality}</p>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 tabular-nums ${
                            isVisited
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                          }`}
                        >
                          {isVisited ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" strokeWidth={2} />
                              {s.visit_count} {s.visit_count === 1 ? 'Visit' : 'Visits'}
                            </>
                          ) : (
                            <>
                              <AlertCircle className="w-3 h-3" strokeWidth={2} />
                              Unvisited
                            </>
                          )}
                        </span>
                      </div>

                      {isVisited && s.last_visited_date ? (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 pl-5">
                          Last visited: <span className="font-mono font-semibold tabular-nums">{s.last_visited_date}</span>
                          {s.latest_remarks ? ` · ${s.latest_remarks}` : ''}
                        </p>
                      ) : (
                        canEncode &&
                        onQuickLog && (
                          <div className="pl-5 pt-0.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onQuickLog(s.barangay);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/60 hover:bg-teal-100 dark:hover:bg-teal-900/50 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" strokeWidth={2.2} />
                              Log Visit
                            </button>
                          </div>
                        )
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop Table (md+) */}
            <TableContainer
              wrapperClassName="hidden md:block"
              maxHeight="max-h-[340px]"
              tabIndex={0}
              role="region"
              aria-label="Barangay visit coverage summary"
            >
              <table className="w-full text-left text-xs">
                <TableThead>
                  <tr>
                    <th scope="col" className="py-2.5 px-4 whitespace-nowrap">
                      Barangay / Site
                    </th>
                    <th scope="col" className="py-2.5 px-4 whitespace-nowrap">
                      Municipality
                    </th>
                    <th scope="col" className="py-2.5 px-4 text-center whitespace-nowrap">
                      Status
                    </th>
                    <th scope="col" className="py-2.5 px-4 text-center whitespace-nowrap">
                      Visits
                    </th>
                    <th scope="col" className="py-2.5 px-4 whitespace-nowrap">
                      Last Visited
                    </th>
                    <th scope="col" className="py-2.5 px-4 whitespace-nowrap">
                      Latest Remarks
                    </th>
                  </tr>
                </TableThead>
                <tbody className={TABLE_BODY_CLASS}>
                  {displayedSummaries.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        No barangays match the selected coverage filter.
                      </td>
                    </tr>
                  ) : (
                    displayedSummaries.map((s) => {
                      const isSelected = selectedBarangay === s.barangay;
                      const isVisited = s.visit_count > 0;
                      const firstCellClass = getTableCellClass({ selected: isSelected, edge: 'first' });
                      const midCellClass = getTableCellClass({ selected: isSelected, edge: 'none' });
                      const lastCellClass = getTableCellClass({ selected: isSelected, edge: 'last' });
                      return (
                        <tr
                          key={s.id}
                          onClick={() => onSelectBarangay(isSelected ? null : s.barangay)}
                          {...getClickableRowProps(() => onSelectBarangay(isSelected ? null : s.barangay))}
                          className={getTableRowClass(true, isSelected)}
                          title="Click to filter visit logs for this barangay"
                        >
                          <td className={`py-2.5 px-4 font-semibold text-slate-900 dark:text-slate-100 ${firstCellClass}`}>
                            <div className="flex items-center gap-2">
                              <MapPin className="w-3.5 h-3.5 text-dasureco-teal dark:text-teal-400 shrink-0" strokeWidth={2} />
                              <span>{s.barangay}</span>
                            </div>
                          </td>
                          <td className={`py-2.5 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap ${midCellClass}`}>
                            {s.municipality}
                          </td>
                          <td className={`py-2.5 px-4 text-center whitespace-nowrap ${midCellClass}`}>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                                isVisited
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                              }`}
                            >
                              {isVisited ? (
                                <>
                                  <CheckCircle2 className="w-3 h-3" strokeWidth={2} />
                                  Visited
                                </>
                              ) : (
                                <>
                                  <AlertCircle className="w-3 h-3" strokeWidth={2} />
                                  Unvisited
                                </>
                              )}
                            </span>
                          </td>
                          <td className={`py-2.5 px-4 text-center font-mono font-bold tabular-nums ${midCellClass}`}>
                            {s.visit_count}
                          </td>
                          <td className={`py-2.5 px-4 font-mono tabular-nums text-[11px] whitespace-nowrap ${midCellClass}`}>
                            {s.last_visited_date || <span className="text-slate-400">—</span>}
                          </td>
                          <td className={`py-2.5 px-4 max-w-xs ${lastCellClass}`}>
                            {isVisited ? (
                              s.latest_remarks ? (
                                <span className="line-clamp-1 text-slate-600 dark:text-slate-300" title={s.latest_remarks}>
                                  {s.latest_remarks}
                                </span>
                              ) : (
                                <span className="text-slate-400 italic">No remarks</span>
                              )
                            ) : (
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-slate-400 italic">No visit remarks yet</span>
                                {canEncode && onQuickLog && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onQuickLog(s.barangay);
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold text-[#006784] dark:text-teal-300 hover:bg-teal-500/15 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity cursor-pointer shrink-0"
                                  >
                                    <Plus className="w-3 h-3" strokeWidth={2.2} />
                                    Log Visit
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </TableContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
