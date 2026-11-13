import React, { useState } from 'react';
import {
  FileSpreadsheet,
  TrendingUp,
  BarChart3,
  Layers,
  MapPin,
} from 'lucide-react';
import { BlankState } from '../components/BlankState';
import { SubTab } from '../components/Sidebar';

interface FinancialViewProps {
  currentSubTab: SubTab;
  onSubTabChange: (sub: SubTab) => void;
}

export const FinancialView: React.FC<FinancialViewProps> = ({
  currentSubTab,
}) => {
  const [statementType, setStatementType] = useState<'income' | 'balance' | 'cashflow'>('income');
  const [comparePeriod, setComparePeriod] = useState<'3years' | '12months'>('3years');

  return (
    <BlankState
      title="Financial Reports & Collection Efficiency"
      subtitle="Foundational interface for multi-year comparative financial statements, batch analytics, and area collection efficiency graphs."
      blueprintRef="Financial Module (Section C)"
      icon={<TrendingUp size={24} />}
    >
      {/* ========================================================
          SUB-TAB 1: MONTHLY FINANCIAL REPORTS (Past 12M & 3Y)
         ======================================================== */}
      {currentSubTab === 'fin-reports' && (
        <div className="space-y-6">
          <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <FileSpreadsheet size={16} className="text-teal-600 dark:text-teal-400" />
                  Monthly Financial Reports
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Comparative balance sheets, income statements, and cash flows across historical periods.
                </p>
              </div>

              {/* Toggles */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {/* Statement Selector */}
                <div className="flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 font-medium text-xs">
                  <button
                    onClick={() => setStatementType('income')}
                    className={`px-3 py-1 rounded-md transition-colors ${
                      statementType === 'income'
                        ? 'bg-white dark:bg-slate-700 text-teal-800 dark:text-teal-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    Income Statement
                  </button>
                  <button
                    onClick={() => setStatementType('balance')}
                    className={`px-3 py-1 rounded-md transition-colors ${
                      statementType === 'balance'
                        ? 'bg-white dark:bg-slate-700 text-teal-800 dark:text-teal-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    Balance Sheet
                  </button>
                  <button
                    onClick={() => setStatementType('cashflow')}
                    className={`px-3 py-1 rounded-md transition-colors ${
                      statementType === 'cashflow'
                        ? 'bg-white dark:bg-slate-700 text-teal-800 dark:text-teal-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    Cash Flows
                  </button>
                </div>

                {/* Period Selector */}
                <div className="flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 font-medium text-xs">
                  <button
                    onClick={() => setComparePeriod('3years')}
                    className={`px-3 py-1 rounded-md transition-colors ${
                      comparePeriod === '3years'
                        ? 'bg-white dark:bg-slate-700 text-amber-800 dark:text-amber-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    Past 3 Years
                  </button>
                  <button
                    onClick={() => setComparePeriod('12months')}
                    className={`px-3 py-1 rounded-md transition-colors ${
                      comparePeriod === '12months'
                        ? 'bg-white dark:bg-slate-700 text-amber-800 dark:text-amber-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    Past 12 Months
                  </button>
                </div>
              </div>
            </div>

            {/* Financial Graph Placeholder */}
            <div className="h-56 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center gap-2 text-slate-400 dark:text-slate-500 p-6 bg-slate-50/50 dark:bg-slate-950/30">
              <BarChart3 size={24} className="text-teal-600/70 dark:text-teal-400/70" />
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Financial Comparison Graph ({comparePeriod === '3years' ? '3-Year Trend' : '12-Month Trend'})
              </span>
              <span className="text-[11px] text-slate-400">Ledger visualization ready for data binding</span>
            </div>

            {/* Financial Table */}
            <div className="max-h-[520px] overflow-y-auto overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 scrollbar-thin">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-xs z-10 shadow-xs border-b border-slate-200 dark:border-slate-800">
                  <tr className="text-slate-500 dark:text-slate-400 font-medium text-xs">
                    <th className="py-2.5 px-3">Account Line Item</th>
                    <th className="py-2.5 px-3 text-right">FY 2024</th>
                    <th className="py-2.5 px-3 text-right">FY 2025</th>
                    <th className="py-2.5 px-3 text-right">FY 2026 (YTD)</th>
                    <th className="py-2.5 px-3 text-right">Variance (%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-400 dark:text-slate-500">
                      <span>
                        {statementType === 'income'
                          ? 'Income statement ledger lines will be configured here'
                          : statementType === 'balance'
                          ? 'Balance sheet ledger lines will be configured here'
                          : 'Cash flows statement ledger lines will be configured here'}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          SUB-TAB 2: COLLECTION EFFICIENCY ANALYTICS
         ======================================================== */}
      {currentSubTab === 'fin-efficiency' && (
        <div className="space-y-6">
          {/* Top 3 Efficiency Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                System Collection Efficiency
              </span>
              <div className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">--.-%</div>
              <p className="text-[11px] text-slate-400">Overall collection performance benchmark</p>
            </div>

            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Billed Dues
              </span>
              <div className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">₱ --</div>
              <p className="text-[11px] text-slate-400">Combined billing across all active batches</p>
            </div>

            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Collected Dues
              </span>
              <div className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">₱ --</div>
              <p className="text-[11px] text-slate-400">Total remitted revenue collection</p>
            </div>
          </div>

          {/* Per Project Batch */}
          <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers size={16} className="text-amber-500" />
              Collection Efficiency: Per Project Batch
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {['Batch 1 (Solar Grid Phase 1)', 'Batch 2 (SHS Rollout Matanao)', 'Batch 3 (Agri-Solar Kiblawan)'].map(
                (batch, i) => (
                  <div
                    key={i}
                    className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 space-y-2 bg-slate-50/50 dark:bg-slate-950/20"
                  >
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">{batch}</span>
                    <div className="text-lg font-mono font-semibold tabular-nums text-slate-900 dark:text-white">--.-%</div>
                    <div className="h-1 rounded-full bg-slate-200 dark:bg-slate-800" />
                  </div>
                )
              )}
            </div>
          </div>

          {/* Per Area Shown by Project Batch */}
          <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <MapPin size={16} className="text-teal-600 dark:text-teal-400" />
              Collection Efficiency: Per Area (Shown by Project Batch)
            </h3>
            <div className="max-h-[520px] overflow-y-auto overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 scrollbar-thin">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-xs z-10 shadow-xs border-b border-slate-200 dark:border-slate-800">
                  <tr className="text-slate-500 dark:text-slate-400 font-medium text-xs">
                    <th className="py-2.5 px-3">Area / Barangay / District</th>
                    <th className="py-2.5 px-3">Project Batch</th>
                    <th className="py-2.5 px-3 text-right">Billed (₱)</th>
                    <th className="py-2.5 px-3 text-right">Collected (₱)</th>
                    <th className="py-2.5 px-3 text-right">Efficiency Rate (%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-400 dark:text-slate-500">
                      <span>Area collection efficiency rows will be configured here</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Dual Comparative Graphs */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
              <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                Past 12 Months Comparative Trend
              </h4>
              <div className="h-48 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center text-xs text-slate-400 bg-slate-50/50 dark:bg-slate-950/20">
                12-Month Graph Canvas Slot
              </div>
            </div>

            <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
              <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                Past 3 Years Comparative Trend
              </h4>
              <div className="h-48 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center text-xs text-slate-400 bg-slate-50/50 dark:bg-slate-950/20">
                3-Year Graph Canvas Slot
              </div>
            </div>
          </div>
        </div>
      )}
    </BlankState>
  );
};
