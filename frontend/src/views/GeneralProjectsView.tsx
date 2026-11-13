import React from 'react';
import { Layers, Plus } from 'lucide-react';
import { BlankState } from '../components/BlankState';

export const GeneralProjectsView: React.FC = () => {
  return (
    <BlankState
      title="History of Projects"
      subtitle="Master portfolio registry tracking the complete lifecycle, capacity in kWp, implementation dates, batches, and operational statuses of all solar installations."
      blueprintRef="General Module (Section E)"
      icon={<Layers size={24} />}
    >
      {/* Top 3 Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-1">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Installed Capacity
          </span>
          <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 font-mono tabular-nums">-- kWp</div>
          <p className="text-[11px] text-slate-400">Aggregated microgrid & SHS rating</p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-1">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Active Project Batches
          </span>
          <div className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">-- Batches</div>
          <p className="text-[11px] text-slate-400">Phase rollouts registered</p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-1">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Operational Reliability
          </span>
          <div className="text-2xl font-bold text-teal-600 dark:text-teal-400 font-mono tabular-nums">-- %</div>
          <p className="text-[11px] text-slate-400">Commissioned uptime performance</p>
        </div>
      </div>

      {/* Master History of Projects Table */}
      <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers size={16} className="text-amber-500" />
              History of Projects (Master Directory)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Project Name, Location / Barangay, Capacity (kWp), Date Implemented, Project Batch, and Status.
            </p>
          </div>

          <button
            disabled
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 text-xs font-medium cursor-not-allowed border border-slate-200 dark:border-slate-700"
          >
            <Plus size={14} /> Add Project Slot
          </button>
        </div>

        <div className="max-h-[520px] overflow-y-auto overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 scrollbar-thin">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-xs z-10 shadow-xs border-b border-slate-200 dark:border-slate-800">
              <tr className="text-slate-500 dark:text-slate-400 font-medium text-xs">
                <th className="py-2.5 px-3">Project Name</th>
                <th className="py-2.5 px-3">Location / Barangay</th>
                <th className="py-2.5 px-3">Capacity (kWp)</th>
                <th className="py-2.5 px-3">Date Implemented</th>
                <th className="py-2.5 px-3">Project Batch</th>
                <th className="py-2.5 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              <tr>
                <td colSpan={6} className="py-16 text-center text-slate-400 dark:text-slate-500">
                  <span>Project portfolio master entries will be configured here</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </BlankState>
  );
};
