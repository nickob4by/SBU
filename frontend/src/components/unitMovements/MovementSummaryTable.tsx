import React, { useMemo, useState } from 'react';
import { MapPin, Filter, ChevronDown } from 'lucide-react';
import { IconBox } from '../common/IconBox';
import {
  TableContainer,
  TableThead,
  TABLE_BODY_CLASS,
  TABLE_FOOT_CLASS,
  getClickableRowProps,
  getTableCellClass,
  getTableRowClass,
} from '../common/TableContainer';
import { ACTIVITY_TYPES, MovementBarangaySummary } from '../../types/unitMovement';

interface MovementSummaryTableProps {
  summaries: MovementBarangaySummary[];
  selectedBarangay: string | null;
  onSelectBarangay: (barangay: string | null) => void;
}

const SUMMARY_KEYS: Array<{
  key: keyof Pick<
    MovementBarangaySummary,
    | 'installation'
    | 'pull_out'
    | 'replacement'
    | 'transfer_in'
    | 'transfer_out'
    | 'relocation'
    | 'repair_reinstallation'
  >;
  activityIndex: number;
}> = [
  { key: 'installation', activityIndex: 0 },
  { key: 'pull_out', activityIndex: 1 },
  { key: 'replacement', activityIndex: 2 },
  { key: 'transfer_in', activityIndex: 3 },
  { key: 'transfer_out', activityIndex: 4 },
  { key: 'relocation', activityIndex: 5 },
  { key: 'repair_reinstallation', activityIndex: 6 },
];

export const MovementSummaryTable: React.FC<MovementSummaryTableProps> = ({
  summaries,
  selectedBarangay,
  onSelectBarangay,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);

  const totals = useMemo(() => {
    return summaries.reduce(
      (acc, s) => ({
        movement_count: acc.movement_count + s.movement_count,
        installation: acc.installation + s.installation,
        pull_out: acc.pull_out + s.pull_out,
        replacement: acc.replacement + s.replacement,
        transfer_in: acc.transfer_in + s.transfer_in,
        transfer_out: acc.transfer_out + s.transfer_out,
        relocation: acc.relocation + s.relocation,
        repair_reinstallation: acc.repair_reinstallation + s.repair_reinstallation,
      }),
      {
        movement_count: 0,
        installation: 0,
        pull_out: 0,
        replacement: 0,
        transfer_in: 0,
        transfer_out: 0,
        relocation: 0,
        repair_reinstallation: 0,
      }
    );
  }, [summaries]);

  return (
    <div className="p-4 sm:p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3.5 min-w-0">
      <div
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-[padding,border-color] duration-200 ${
          isCollapsed ? 'border-b border-transparent pb-0' : 'border-b border-slate-100 dark:border-slate-800/80 pb-3'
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
                {summaries.length} {summaries.length === 1 ? 'Barangay' : 'Barangays'} · {totals.movement_count} {totals.movement_count === 1 ? 'Move' : 'Moves'}
              </span>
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
                Deployment and movement activity totals aggregated per barangay. Click any row to filter records below.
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
        <div className="overflow-hidden min-h-0">
          <div className="pt-3.5 space-y-3.5">
            {/* Mobile Card Stack (< md) */}
          <div className="md:hidden space-y-2.5">
            {summaries.length > 0 && (
              <div className="p-3 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    Grand Total ({summaries.length} {summaries.length === 1 ? 'Barangay' : 'Barangays'})
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 font-mono text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                    {totals.movement_count} {totals.movement_count === 1 ? 'Move' : 'Moves'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono">
                  {SUMMARY_KEYS.map(({ key, activityIndex }) => {
                    const meta = ACTIVITY_TYPES[activityIndex];
                    return (
                      <span
                        key={key}
                        className={`px-2 py-1 rounded tabular-nums ${meta.pillBgClass} ${meta.cellTextClass}`}
                      >
                        {meta.mobileAbbr}: {totals[key]}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {summaries.length === 0 ? (
              <div className="py-8 text-center text-slate-400">
                <MapPin className="w-5 h-5 mx-auto mb-1.5 opacity-60" strokeWidth={1.85} />
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  No barangay movement data yet
                </p>
              </div>
            ) : (
              summaries.map((s) => {
                const isSelected = selectedBarangay === s.barangay;
                return (
                  <button
                    key={s.barangay}
                    type="button"
                    onClick={() => onSelectBarangay(isSelected ? null : s.barangay)}
                    className={`w-full text-left rounded-xl border transition-colors overflow-hidden cursor-pointer ${
                      isSelected
                        ? 'border-teal-500/60 bg-teal-500/5 ring-1 ring-teal-500/35'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 font-bold text-sm text-slate-900 dark:text-white">
                            <MapPin className="w-3.5 h-3.5 text-dasureco-teal dark:text-teal-400 shrink-0" strokeWidth={2} />
                            <span>{s.barangay}</span>
                          </div>
                          <p className="text-[11px] text-slate-400 pl-5">{s.municipality}</p>
                        </div>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-mono text-xs font-bold text-slate-800 dark:text-slate-200 shrink-0 tabular-nums">
                          {s.movement_count} {s.movement_count === 1 ? 'Move' : 'Moves'}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono">
                        {SUMMARY_KEYS.map(({ key, activityIndex }) => {
                          const meta = ACTIVITY_TYPES[activityIndex];
                          return (
                            <span
                              key={key}
                              className={`px-2 py-1 rounded tabular-nums ${meta.pillBgClass} ${meta.cellTextClass}`}
                            >
                              {meta.mobileAbbr}: {s[key]}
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
            aria-label="Unit movement summary monitoring per barangay"
          >
            <table className="w-full text-left text-xs">
              <TableThead>
                <tr>
                  <th scope="col" className="py-3 px-4 text-center whitespace-nowrap">Name of Barangay</th>
                  <th scope="col" className="py-3 px-4 text-center whitespace-nowrap">Total Movements</th>
                  {SUMMARY_KEYS.map(({ key, activityIndex }) => {
                    const meta = ACTIVITY_TYPES[activityIndex];
                    return (
                      <th
                        key={key}
                        scope="col"
                        className={`py-3 px-4 text-center whitespace-nowrap ${meta.headerTextClass}`}
                        title={meta.description}
                      >
                        {meta.shortLabel}
                      </th>
                    );
                  })}
                </tr>
              </TableThead>
              <tbody className={TABLE_BODY_CLASS}>
                {summaries.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400">
                      <div className="flex flex-col items-center justify-center gap-1.5 py-3">
                        <MapPin className="w-5 h-5 text-slate-300 dark:text-slate-600" strokeWidth={1.85} />
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          No barangay movement records yet
                        </span>
                        <span className="text-[11px] text-slate-400">
                          Log a unit movement entry below to populate barangay deployment totals.
                        </span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  summaries.map((s) => {
                    const isSelected = selectedBarangay === s.barangay;
                    const cellClass = getTableCellClass({ selected: isSelected });
                    return (
                      <tr
                        key={s.barangay}
                        onClick={() => onSelectBarangay(isSelected ? null : s.barangay)}
                        {...getClickableRowProps(() => onSelectBarangay(isSelected ? null : s.barangay))}
                        className={`${getTableRowClass(true, isSelected)} ${isSelected ? 'font-semibold' : ''}`}
                        title={`Click to filter records for ${s.barangay}`}
                      >
                        <td className={`py-3 px-4 ${cellClass}`}>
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
                              {s.municipality}
                            </div>
                          </div>
                        </td>
                        <td className={`py-3 px-4 text-center font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200 ${cellClass}`}>
                          {s.movement_count > 0 ? (
                            s.movement_count
                          ) : (
                            <span className="text-slate-300 dark:text-slate-700 font-normal">0</span>
                          )}
                        </td>
                        {SUMMARY_KEYS.map(({ key, activityIndex }) => {
                          const meta = ACTIVITY_TYPES[activityIndex];
                          const val = s[key];
                          return (
                            <td
                              key={key}
                              className={`py-3 px-4 text-center font-mono font-medium tabular-nums ${meta.cellTextClass} ${cellClass}`}
                            >
                              {val > 0 ? (
                                <span className={`px-2 py-0.5 rounded-md ${meta.pillBgClass}`}>
                                  {val}
                                </span>
                              ) : (
                                <span className="text-slate-300 dark:text-slate-700 font-normal">0</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })
                )}
              </tbody>
              {summaries.length > 0 && (
                <tfoot className={TABLE_FOOT_CLASS}>
                  <tr>
                    <td className="py-3 px-4 whitespace-nowrap">
                      Grand Total ({summaries.length} {summaries.length === 1 ? 'Barangay' : 'Barangays'})
                    </td>
                    <td className="py-3 px-4 text-center font-mono tabular-nums">
                      {totals.movement_count}
                    </td>
                    {SUMMARY_KEYS.map(({ key, activityIndex }) => {
                      const meta = ACTIVITY_TYPES[activityIndex];
                      return (
                        <td
                          key={key}
                          className={`py-3 px-4 text-center font-mono tabular-nums ${meta.cellTextClass}`}
                        >
                          {totals[key]}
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
