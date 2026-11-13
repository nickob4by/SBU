import React from 'react';
import {
  TrendingUp,
  Layers,
  Users,
  UserCheck,
  AlertTriangle,
  LayoutDashboard,
  Filter,
} from 'lucide-react';
import { BlankState } from '../components/BlankState';

export const ExecutiveDashboardView: React.FC = () => {
  return (
    <BlankState
      title="Executive Dashboard"
      subtitle="Foundational interface for consolidated operational KPIs, collection efficiency trendlines, and high-level health indicators."
      blueprintRef="Top Summary Cards (upon log-in)"
      icon={<LayoutDashboard size={24} />}
    >
      {/* Top 4 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Collection Efficiency */}
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs transition-colors space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Collection Efficiency
            </span>
            <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
              <TrendingUp size={16} />
            </div>
          </div>
          <div className="space-y-1">
            <div className="text-2xl font-semibold text-slate-900 dark:text-white font-mono tabular-nums">--.- %</div>
            <p className="text-[11px] text-slate-400">Past 12 months trend (per project)</p>
          </div>
          {/* Sparkline Canvas Placeholder */}
          <div className="h-10 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center text-[10px] text-slate-400 font-mono">
            [12-Month Sparkline Slot]
          </div>
        </div>

        {/* Card 2: Total Active Projects */}
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs transition-colors space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Active Projects
            </span>
            <div className="p-2 rounded-lg bg-teal-50 dark:bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20">
              <Layers size={16} />
            </div>
          </div>
          <div className="space-y-1">
            <div className="text-2xl font-semibold text-slate-900 dark:text-white font-mono tabular-nums">--</div>
            <p className="text-[11px] text-slate-400">Installed solar capacity (kWp)</p>
          </div>
          <div className="h-10 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center text-[10px] text-slate-400 font-mono">
            [Active Sites Slot]
          </div>
        </div>

        {/* Card 3: Total Active Agents */}
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs transition-colors space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Active Agents
            </span>
            <div className="p-2 rounded-lg bg-teal-50 dark:bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20">
              <UserCheck size={16} />
            </div>
          </div>
          <div className="space-y-1">
            <div className="text-2xl font-semibold text-slate-900 dark:text-white font-mono tabular-nums">--</div>
            <p className="text-[11px] text-slate-400">Field coordinators & collectors</p>
          </div>
          <div className="h-10 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center text-[10px] text-slate-400 font-mono">
            [Agent Roster Slot]
          </div>
        </div>

        {/* Card 4: Total Active MCO */}
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs transition-colors space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Active MCO
            </span>
            <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
              <Users size={16} />
            </div>
          </div>
          <div className="space-y-1">
            <div className="text-2xl font-semibold text-slate-900 dark:text-white font-mono tabular-nums">--</div>
            <p className="text-[11px] text-slate-400">Member-Consumer-Owners enrolled</p>
          </div>
          <div className="h-10 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center text-[10px] text-slate-400 font-mono">
            [MCO Accounts Slot]
          </div>
        </div>
      </div>

      {/* Technical Action Alert Banner Skeleton */}
      <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="text-amber-500" size={17} />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Technical Alert Banner
            </h3>
          </div>
          <span className="text-xs text-slate-400 font-mono">Awaiting Configuration</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-lg border border-rose-200 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/20 space-y-1">
            <span className="text-xs font-medium text-rose-700 dark:text-rose-300">
              Total Unattended Service Memos
            </span>
            <div className="text-xl font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300">--</div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Incident tickets requiring dispatch</p>
          </div>

          <div className="p-4 rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20 space-y-1">
            <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
              Total Unvisited Agents
            </span>
            <div className="text-xl font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300">--</div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Field supervision audit tracker</p>
          </div>

          <div className="p-4 rounded-lg border border-teal-200 dark:border-teal-900/50 bg-teal-50/40 dark:bg-teal-950/20 space-y-1">
            <span className="text-xs font-medium text-teal-700 dark:text-teal-300">
              Total Dormant Accounts
            </span>
            <div className="text-xl font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300">--</div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">MCO accounts tagged for follow-up</p>
          </div>
        </div>
      </div>

      {/* 12-Month Trend Chart Box Skeleton */}
      <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              12-Month Collection Efficiency Trend
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Comparative visualization slot (Past 12 months performance vs benchmark)
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Filter size={13} />
            <span>Filter per project</span>
          </div>
        </div>

        <div className="h-64 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center gap-2 text-slate-400 dark:text-slate-500 p-6">
          <TrendingUp size={24} className="text-amber-500/70" />
          <span className="text-xs font-medium">12-Month Trend Chart Canvas</span>
          <span className="text-[11px] text-slate-400">Will be connected and configured in the next phase</span>
        </div>
      </div>

      {/* Projects Overview Shell */}
      <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Active Projects Overview</h3>
        <div className="max-h-[380px] overflow-y-auto overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 scrollbar-thin">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-xs z-10 shadow-xs border-b border-slate-200 dark:border-slate-800">
              <tr className="text-slate-500 dark:text-slate-400 font-medium text-xs">
                <th className="py-2.5 px-3.5">Project Name</th>
                <th className="py-2.5 px-3.5">Location / Barangay</th>
                <th className="py-2.5 px-3.5">Capacity (kWp)</th>
                <th className="py-2.5 px-3.5">Batch</th>
                <th className="py-2.5 px-3.5">Status</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={5} className="py-8 text-center text-slate-400 dark:text-slate-500">
                  <span className="italic">Project summary rows will populate here</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </BlankState>
  );
};
