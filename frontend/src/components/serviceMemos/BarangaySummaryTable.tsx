import React from 'react';
import { MapPin, Filter } from 'lucide-react';
import { BarangaySummary } from '../../types/serviceMemo';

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
  return (
    <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800/80 pb-3">
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <MapPin size={16} className="text-amber-500" />
            Summary Monitoring per Barangay
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Aggregated inspection status across all service memos. Click any barangay row to filter the memo records below.
          </p>
        </div>

        {selectedBarangay && (
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
              <Filter size={12} />
              Filtering: {selectedBarangay}
            </span>
            <button
              onClick={() => onSelectBarangay(null)}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:underline cursor-pointer"
            >
              Clear Filter
            </button>
          </div>
        )}
      </div>

      <div className="max-h-[420px] overflow-y-auto overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 scrollbar-thin">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-xs z-10 shadow-xs border-b border-slate-200 dark:border-slate-800">
            <tr className="text-slate-500 dark:text-slate-400 font-medium text-xs">
              <th className="py-2.5 px-3.5 text-left">Name of Barangay</th>
              <th className="py-2.5 px-3.5 text-left">Nature of Request</th>
              <th className="py-2.5 px-3.5 text-center">Units Inspected</th>
              <th className="py-2.5 px-3.5 text-center text-emerald-600 dark:text-emerald-400">Operational</th>
              <th className="py-2.5 px-3.5 text-center text-rose-600 dark:text-rose-400">Tampered</th>
              <th className="py-2.5 px-3.5 text-center text-amber-600 dark:text-amber-400">Battery Rep.</th>
              <th className="py-2.5 px-3.5 text-center text-purple-600 dark:text-purple-400">Unit Rep.</th>
              <th className="py-2.5 px-3.5 text-center text-orange-600 dark:text-orange-400">Fire-Damaged</th>
              <th className="py-2.5 px-3.5 text-center text-slate-500">Other Findings</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
            {summaries.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-8 text-center text-slate-400">
                  <div className="flex flex-col items-center justify-center gap-1.5 py-3">
                    <MapPin size={22} className="text-slate-300 dark:text-slate-600" />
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
              return (
                <tr
                  key={s.barangay}
                  onClick={() => onSelectBarangay(isSelected ? null : s.barangay)}
                  className={`cursor-pointer transition-colors group ${
                    isSelected
                      ? 'bg-amber-500/10 dark:bg-amber-500/20 font-semibold'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                  title={`Click to filter memos for ${s.barangay}`}
                >
                  <td className="py-2.5 px-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                        <MapPin
                          size={13}
                          className={
                            isSelected
                              ? 'text-amber-600 dark:text-amber-400 shrink-0'
                              : 'text-slate-400 group-hover:text-amber-500 transition-colors shrink-0'
                          }
                        />
                        <span>{s.barangay}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 font-medium pl-4">
                        {s.municipality} · <span className="font-mono">{s.memo_count} {s.memo_count === 1 ? 'memo' : 'memos'}</span>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex flex-wrap gap-1 max-w-xs">
                      {s.nature_summary.map((n, i) => (
                        <span
                          key={i}
                          className="px-1.5 py-0.5 rounded text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 truncate max-w-[140px]"
                        >
                          {n}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono font-medium tabular-nums text-slate-800 dark:text-slate-200">
                    {s.total_units_inspected}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                    {s.operational > 0 ? (
                      <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/15">
                        {s.operational}
                      </span>
                    ) : (
                      <span className="text-slate-400 font-normal">0</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono font-medium tabular-nums text-rose-600 dark:text-rose-400">
                    {s.tampered > 0 ? (
                      <span className="px-1.5 py-0.5 rounded-md bg-rose-500/15">
                        {s.tampered}
                      </span>
                    ) : (
                      <span className="text-slate-400 font-normal">0</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono font-medium tabular-nums text-amber-600 dark:text-amber-400">
                    {s.battery_replacement > 0 ? (
                      <span className="px-1.5 py-0.5 rounded-md bg-amber-500/15">
                        {s.battery_replacement}
                      </span>
                    ) : (
                      <span className="text-slate-400 font-normal">0</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono font-medium tabular-nums text-purple-600 dark:text-purple-400">
                    {s.unit_replacement > 0 ? (
                      <span className="px-1.5 py-0.5 rounded-md bg-purple-500/15">
                        {s.unit_replacement}
                      </span>
                    ) : (
                      <span className="text-slate-400 font-normal">0</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono font-medium tabular-nums text-orange-600 dark:text-orange-400">
                    {s.fire_damaged > 0 ? (
                      <span className="px-1.5 py-0.5 rounded-md bg-orange-500/15">
                        {s.fire_damaged}
                      </span>
                    ) : (
                      <span className="text-slate-400 font-normal">0</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                    {s.other_findings > 0 ? (
                      <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-medium">
                        {s.other_findings}
                      </span>
                    ) : (
                      <span className="text-slate-400 font-normal">0</span>
                    )}
                  </td>
                </tr>
              );
            })
          )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
