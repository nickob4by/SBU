import React, { useMemo, useState } from 'react';
import { MapPin, Filter, ChevronDown } from 'lucide-react';
import { BarangaySummary } from '../../types/serviceMemo';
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

interface BarangaySummaryTableProps {
  summaries: BarangaySummary[];
  selectedBarangay: string | null;
  onSelectBarangay: (barangay: string | null) => void;
}

export const BarangaySummaryTable: React.FC<BarangaySummaryTableProps> = ({
  summaries,
  selectedBarangay,
  onSelectBarangay,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);

  const totals = useMemo(() => {
    return summaries.reduce(
      (acc, s) => ({
        total_units_inspected: acc.total_units_inspected + s.total_units_inspected,
        operational: acc.operational + s.operational,
        tampered: acc.tampered + s.tampered,
        battery_replacement: acc.battery_replacement + s.battery_replacement,
        unit_replacement: acc.unit_replacement + s.unit_replacement,
        fire_damaged: acc.fire_damaged + s.fire_damaged,
        other_findings: acc.other_findings + s.other_findings,
      }),
      {
        total_units_inspected: 0,
        operational: 0,
        tampered: 0,
        battery_replacement: 0,
        unit_replacement: 0,
        fire_damaged: 0,
        other_findings: 0,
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
                {summaries.length} {summaries.length === 1 ? 'Barangay' : 'Barangays'} · {totals.total_units_inspected} Units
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
                Location-accurate unit breakdown across memos (including live in-progress findings). Tap any row to filter records below.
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
                    {totals.total_units_inspected} Units
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono">
                  <span className="px-2 py-1 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 tabular-nums">
                    Op: {totals.operational}
                  </span>
                  <span className="px-2 py-1 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 tabular-nums">
                    Tam: {totals.tampered}
                  </span>
                  <span className="px-2 py-1 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 tabular-nums">
                    Bat: {totals.battery_replacement}
                  </span>
                  <span className="px-2 py-1 rounded bg-purple-500/15 text-purple-700 dark:text-purple-300 tabular-nums">
                    Unit: {totals.unit_replacement}
                  </span>
                  <span className="px-2 py-1 rounded bg-orange-500/15 text-orange-700 dark:text-orange-300 tabular-nums">
                    Fire: {totals.fire_damaged}
                  </span>
                  <span className="px-2 py-1 rounded bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 tabular-nums">
                    Oth: {totals.other_findings}
                  </span>
                </div>
              </div>
            )}

            {summaries.length === 0 ? (
              <div className="py-8 text-center text-slate-400">
                <MapPin className="w-5 h-5 mx-auto mb-1.5 opacity-60" strokeWidth={1.85} />
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  No barangay inspection data yet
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
                          <p className="text-[11px] text-slate-400 pl-5">
                            {s.municipality} · {s.memo_count} {s.memo_count === 1 ? 'memo' : 'memos'}
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-mono text-xs font-bold text-slate-800 dark:text-slate-200 shrink-0 tabular-nums">
                          {s.total_units_inspected} Units
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono">
                        <span className="px-2 py-1 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 tabular-nums">
                          Op: {s.operational}
                        </span>
                        <span className="px-2 py-1 rounded bg-rose-500/10 text-rose-700 dark:text-rose-300 tabular-nums">
                          Tam: {s.tampered}
                        </span>
                        <span className="px-2 py-1 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 tabular-nums">
                          Bat: {s.battery_replacement}
                        </span>
                        <span className="px-2 py-1 rounded bg-purple-500/10 text-purple-700 dark:text-purple-300 tabular-nums">
                          Unit: {s.unit_replacement}
                        </span>
                        <span className="px-2 py-1 rounded bg-orange-500/10 text-orange-700 dark:text-orange-300 tabular-nums">
                          Fire: {s.fire_damaged}
                        </span>
                        <span className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
                          Oth: {s.other_findings}
                        </span>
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
            maxHeight="max-h-[460px]"
            tabIndex={0}
            role="region"
            aria-label="Service memo summary monitoring per barangay"
          >
            <table className="w-full text-left text-xs">
              <TableThead>
                <tr>
                  <th scope="col" className="py-3 px-4 text-center whitespace-nowrap">Name of Barangay</th>
                  <th scope="col" className="py-3 px-4 text-center whitespace-nowrap">Units Inspected</th>
                  <th scope="col" className="py-3 px-4 text-center whitespace-nowrap text-emerald-600 dark:text-emerald-400">
                    Operational
                  </th>
                  <th scope="col" className="py-3 px-4 text-center whitespace-nowrap text-rose-600 dark:text-rose-400">
                    Tampered
                  </th>
                  <th scope="col" className="py-3 px-4 text-center whitespace-nowrap text-amber-600 dark:text-amber-400">
                    Battery Rep.
                  </th>
                  <th scope="col" className="py-3 px-4 text-center whitespace-nowrap text-purple-600 dark:text-purple-400">
                    Unit Rep.
                  </th>
                  <th scope="col" className="py-3 px-4 text-center whitespace-nowrap text-orange-600 dark:text-orange-400">
                    Fire-Damaged
                  </th>
                  <th scope="col" className="py-3 px-4 text-center whitespace-nowrap text-slate-500 dark:text-slate-400">Other</th>
                </tr>
              </TableThead>
              <tbody className={TABLE_BODY_CLASS}>
                {summaries.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      <div className="flex flex-col items-center justify-center gap-1.5 py-3">
                        <MapPin className="w-5 h-5 text-slate-300 dark:text-slate-600" strokeWidth={1.85} />
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          No barangay inspection data yet
                        </span>
                        <span className="text-[11px] text-slate-400">
                          Create a service memo below to begin aggregating monitoring findings per barangay.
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
                              <span>{s.barangay}</span>
                            </div>
                            <div className="text-[10px] text-slate-400 font-medium pl-5">
                              {s.municipality} ·{' '}
                              <span className="font-mono">
                                {s.memo_count} {s.memo_count === 1 ? 'memo' : 'memos'}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className={`py-3 px-4 text-center font-mono font-medium tabular-nums text-slate-800 dark:text-slate-200 ${cellClass}`}>
                          {s.total_units_inspected > 0 ? (
                            s.total_units_inspected
                          ) : (
                            <span className="text-slate-300 dark:text-slate-700 font-normal">0</span>
                          )}
                        </td>
                        <td className={`py-3 px-4 text-center font-mono font-medium tabular-nums text-emerald-600 dark:text-emerald-400 ${cellClass}`}>
                          {s.operational > 0 ? (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-500/15">
                              {s.operational}
                            </span>
                          ) : (
                            <span className="text-slate-300 dark:text-slate-700 font-normal">0</span>
                          )}
                        </td>
                        <td className={`py-3 px-4 text-center font-mono font-medium tabular-nums text-rose-600 dark:text-rose-400 ${cellClass}`}>
                          {s.tampered > 0 ? (
                            <span className="px-2 py-0.5 rounded-md bg-rose-500/15">
                              {s.tampered}
                            </span>
                          ) : (
                            <span className="text-slate-300 dark:text-slate-700 font-normal">0</span>
                          )}
                        </td>
                        <td className={`py-3 px-4 text-center font-mono font-medium tabular-nums text-amber-600 dark:text-amber-400 ${cellClass}`}>
                          {s.battery_replacement > 0 ? (
                            <span className="px-2 py-0.5 rounded-md bg-amber-500/15">
                              {s.battery_replacement}
                            </span>
                          ) : (
                            <span className="text-slate-300 dark:text-slate-700 font-normal">0</span>
                          )}
                        </td>
                        <td className={`py-3 px-4 text-center font-mono font-medium tabular-nums text-purple-600 dark:text-purple-400 ${cellClass}`}>
                          {s.unit_replacement > 0 ? (
                            <span className="px-2 py-0.5 rounded-md bg-purple-500/15">
                              {s.unit_replacement}
                            </span>
                          ) : (
                            <span className="text-slate-300 dark:text-slate-700 font-normal">0</span>
                          )}
                        </td>
                        <td className={`py-3 px-4 text-center font-mono font-medium tabular-nums text-orange-600 dark:text-orange-400 ${cellClass}`}>
                          {s.fire_damaged > 0 ? (
                            <span className="px-2 py-0.5 rounded-md bg-orange-500/15">
                              {s.fire_damaged}
                            </span>
                          ) : (
                            <span className="text-slate-300 dark:text-slate-700 font-normal">0</span>
                          )}
                        </td>
                        <td className={`py-3 px-4 text-center font-mono text-slate-600 dark:text-slate-400 tabular-nums ${cellClass}`}>
                          {s.other_findings > 0 ? (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-medium">
                              {s.other_findings}
                            </span>
                          ) : (
                            <span className="text-slate-300 dark:text-slate-700 font-normal">0</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {summaries.length > 0 && (
                <tfoot className={TABLE_FOOT_CLASS}>
                  <tr>
                    <td className="py-3 px-4">
                      Grand Total ({summaries.length} {summaries.length === 1 ? 'Barangay' : 'Barangays'})
                    </td>
                    <td className="py-3 px-4 text-center font-mono tabular-nums">
                      {totals.total_units_inspected}
                    </td>
                    <td className="py-3 px-4 text-center font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                      {totals.operational}
                    </td>
                    <td className="py-3 px-4 text-center font-mono tabular-nums text-rose-700 dark:text-rose-300">
                      {totals.tampered}
                    </td>
                    <td className="py-3 px-4 text-center font-mono tabular-nums text-amber-700 dark:text-amber-300">
                      {totals.battery_replacement}
                    </td>
                    <td className="py-3 px-4 text-center font-mono tabular-nums text-purple-700 dark:text-purple-300">
                      {totals.unit_replacement}
                    </td>
                    <td className="py-3 px-4 text-center font-mono tabular-nums text-orange-700 dark:text-orange-300">
                      {totals.fire_damaged}
                    </td>
                    <td className="py-3 px-4 text-center font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {totals.other_findings}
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
