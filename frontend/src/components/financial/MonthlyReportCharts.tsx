import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  Rectangle,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
  Sector,
  type PieSectorShapeProps,
} from 'recharts';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Receipt,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  GitCompare,
  Sparkles,
  Search,
  ArrowUpDown,
  Banknote,
  Layers,
} from 'lucide-react';
import {
  MonthlyReport,
  NormalizedCashFlowCategory,
  computeAdjustedTotals,
  formatPhp,
  formatShortMonth,
  isCashFlowSummaryRow,
  isEndingCashRow,
  isRevenueCobItem,
  normalizeCashFlowItems,
} from '../../types/monthlyReport';
import { IconBox } from '../common/IconBox';
import { RoundedSelect } from '../common/RoundedSelect';
import {
  TableContainer,
  TableThead,
  TABLE_BODY_CLASS,
} from '../common/TableContainer';
import { DarkChartTooltip } from './DarkChartTooltip';

interface MonthlyReportChartsProps {
  reports: MonthlyReport[];
  selectedReport: MonthlyReport | null; // null => All Months Trend
  compareMode: boolean;
  compareReport: MonthlyReport | null;
  excludeNea: boolean;
  onSelectReportId?: (reportId: string) => void;
  onFocusPerformanceStatement?: () => void;
  onOpenDrilldown?: (key: string) => void;
}

type PerfChartMode = 'monthly' | 'ytd';
type CobFilter = 'All' | 'Over Budget' | NormalizedCashFlowCategory;
type CobSort = 'default' | 'utilization_desc' | 'variance_desc';

interface VarianceBadge {
  text: string;
  positiveIsGood?: boolean;
  isPositive: boolean;
  isNeutral: boolean;
}

function buildVariance(current: number, baseline: number, positiveIsGood = true): VarianceBadge {
  const diff = current - baseline;
  if (Math.abs(diff) < 0.01) {
    return { text: '0.0% (₱0.00)', positiveIsGood, isPositive: true, isNeutral: true };
  }
  const pct = Math.abs(baseline) > 0.01 ? (diff / Math.abs(baseline)) * 100 : 0;
  const sign = diff > 0 ? '+' : '';
  return {
    text: `${sign}${pct.toFixed(1)}% (${sign}${formatPhp(diff, false)})`,
    positiveIsGood,
    isPositive: diff > 0,
    isNeutral: false,
  };
}

function VariancePill({ badge, vsLabel }: { badge: VarianceBadge | null; vsLabel: string }) {
  if (!badge) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
        Baseline period
      </span>
    );
  }
  const good = badge.positiveIsGood ? badge.isPositive : !badge.isPositive;
  const colorClass = badge.isNeutral
    ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
    : good
    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
    : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25';

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold tabular-nums border ${colorClass}`}
      title={`Comparison ${vsLabel}`}
    >
      {!badge.isNeutral &&
        (badge.isPositive ? (
          <ArrowUpRight className="w-3 h-3 shrink-0" />
        ) : (
          <ArrowDownRight className="w-3 h-3 shrink-0" />
        ))}
      {badge.text} {vsLabel}
    </span>
  );
}

const formatAxisPhp = (val: number) => {
  if (Math.abs(val) >= 1_000_000) return `₱${(val / 1_000_000).toFixed(1)}M`;
  if (Math.abs(val) >= 1_000) return `₱${(val / 1_000).toFixed(0)}k`;
  return `₱${val}`;
};

const formatCompactDonutPhp = (val: number) => {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}₱${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}₱${(abs / 1_000).toFixed(2)}k`;
  return formatPhp(val);
};

export const MonthlyReportCharts: React.FC<MonthlyReportChartsProps> = ({
  reports,
  selectedReport,
  compareMode,
  compareReport,
  excludeNea,
  onSelectReportId,
  onFocusPerformanceStatement,
  onOpenDrilldown,
}) => {
  const [perfChartMode, setPerfChartMode] = useState<PerfChartMode>('monthly');
  const [hiddenSeries, setHiddenSeries] = useState<Record<string, boolean>>({});
  const [activeSliceName, setActiveSliceName] = useState<string | null>(null);
  const [cobFilter, setCobFilter] = useState<CobFilter>('All');
  const [cobSearch, setCobSearch] = useState('');
  const [cobSort, setCobSort] = useState<CobSort>('default');

  const toggleSeriesVisibility = (key: string) => {
    setHiddenSeries((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const latestReport = reports[reports.length - 1];
  const focusReport = selectedReport ?? latestReport;
  const focusIndex = focusReport ? reports.findIndex((r) => r.id === focusReport.id) : -1;
  const previousReport = focusIndex > 0 ? reports[focusIndex - 1] : null;
  const baselineReport = compareMode && compareReport ? compareReport : previousReport;
  const vsLabel = baselineReport
    ? `vs ${formatShortMonth(baselineReport.period, baselineReport.label)}`
    : '';

  const isAllMonths = selectedReport === null;

  // Normalize COB cash flows cleanly (exclude summary/balance rows, fix OUTFLOWS category tags)
  const normalizedCashFlows = useMemo(
    () => (focusReport ? normalizeCashFlowItems(focusReport.cash_flow_items) : []),
    [focusReport]
  );

  const endingCashItem = useMemo(
    () => normalizedCashFlows.find((c) => isEndingCashRow(c.label)) || null,
    [normalizedCashFlows]
  );

  const cobBaseItems = useMemo(
    () =>
      normalizedCashFlows.filter(
        (c) => !isCashFlowSummaryRow(c.label) && (c.cob_budget > 0 || c.to_date > 0 || c.actual > 0)
      ),
    [normalizedCashFlows]
  );

  const cobOverBudgetItems = useMemo(
    () =>
      cobBaseItems.filter(
        (c) => !isRevenueCobItem(c) && c.cob_budget > 0 && c.utilization_rate > 100
      ),
    [cobBaseItems]
  );

  const hasCapExItems = useMemo(
    () => cobBaseItems.some((c) => c.normalizedCategory === 'CapEx'),
    [cobBaseItems]
  );

  const visibleCobItems = useMemo(() => {
    const q = cobSearch.trim().toLowerCase();
    const filtered = cobBaseItems.filter((item) => {
      if (cobFilter === 'Over Budget') {
        if (!(!isRevenueCobItem(item) && item.utilization_rate > 100)) return false;
      } else if (cobFilter !== 'All' && item.normalizedCategory !== cobFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.normalizedCategory.toLowerCase().includes(q)
      );
    });

    if (cobSort === 'utilization_desc') {
      return [...filtered].sort((a, b) => b.utilization_rate - a.utilization_rate);
    }
    if (cobSort === 'variance_desc') {
      return [...filtered].sort(
        (a, b) => Math.abs(b.to_date - b.cob_budget) - Math.abs(a.to_date - a.cob_budget)
      );
    }
    return filtered;
  }, [cobBaseItems, cobFilter, cobSearch, cobSort]);

  if (reports.length === 0 || !focusReport) return null;

  const focusAdjusted = computeAdjustedTotals(focusReport, excludeNea);
  const baseAdjusted = baselineReport ? computeAdjustedTotals(baselineReport, excludeNea) : null;

  const kpiTotals = isAllMonths
    ? reports.reduce(
        (acc, rep) => {
          const adj = computeAdjustedTotals(rep, excludeNea);
          return {
            revenues: acc.revenues + adj.revenuesActual,
            expenses: acc.expenses + adj.totalExpensesActual,
            netMargin: acc.netMargin + adj.netMarginActual,
          };
        },
        { revenues: 0, expenses: 0, netMargin: 0 }
      )
    : {
        revenues: focusAdjusted.revenuesActual,
        expenses: focusAdjusted.totalExpensesActual,
        netMargin: focusAdjusted.netMarginActual,
      };

  const kpiCash = focusReport.position.cash_and_equivalents;
  const kpiTotalAssets = focusReport.position.total_assets;

  const revVariance =
    !isAllMonths && baseAdjusted
      ? buildVariance(focusAdjusted.revenuesActual, baseAdjusted.revenuesActual, true)
      : null;
  const expVariance =
    !isAllMonths && baseAdjusted
      ? buildVariance(focusAdjusted.totalExpensesActual, baseAdjusted.totalExpensesActual, false)
      : null;
  const netVariance =
    !isAllMonths && baseAdjusted
      ? buildVariance(focusAdjusted.netMarginActual, baseAdjusted.netMarginActual, true)
      : null;
  const cashVariance =
    !isAllMonths && baselineReport
      ? buildVariance(kpiCash, baselineReport.position.cash_and_equivalents, true)
      : null;
  const assetsVariance =
    !isAllMonths && baselineReport
      ? buildVariance(kpiTotalAssets, baselineReport.position.total_assets, true)
      : null;

  // Automated Executive Highlights (Monthly Key Insights)
  const keyInsights = (() => {
    const insights: {
      id: string;
      tone: 'teal' | 'amber' | 'emerald' | 'rose';
      badge: string;
      headline: string;
      detail: string;
      actionLabel: string;
      onClick: () => void;
    }[] = [];

    // 1. Net Margin & Top Expense Drivers
    const perfSource = isAllMonths
      ? reports.map((r) => ({ r, adj: computeAdjustedTotals(r, excludeNea) }))
      : [{ r: focusReport, adj: focusAdjusted }];

    const expenseBuckets: { label: string; amount: number }[] = [
      {
        label: 'Depreciation',
        amount: perfSource.reduce((s, { r }) => s + r.performance.depreciation.actual, 0),
      },
      {
        label: 'Maintenance & Repairs',
        amount: perfSource.reduce((s, { r }) => s + r.performance.maintenance.actual, 0),
      },
      {
        label: 'Salaries & Wages',
        amount: perfSource.reduce((s, { r }) => s + r.performance.salaries.actual, 0),
      },
      {
        label: 'Field Travel',
        amount: perfSource.reduce((s, { r }) => s + r.performance.travel.actual, 0),
      },
      ...(!excludeNea
        ? [
            {
              label: 'NEA Batch 1 Expense',
              amount: perfSource.reduce(
                (s, { r }) => s + r.performance.nea_batch1_expense.actual,
                0
              ),
            },
            {
              label: 'NEA Batch 2 Expense',
              amount: perfSource.reduce(
                (s, { r }) => s + r.performance.nea_batch2_expense.actual,
                0
              ),
            },
          ]
        : []),
      {
        label: 'Miscellaneous Expense',
        amount: perfSource.reduce((s, { r }) => s + r.performance.misc_expense.actual, 0),
      },
      {
        label: 'Committee Honorarium',
        amount: perfSource.reduce(
          (s, { r }) => s + r.performance.committee_honorarium.actual,
          0
        ),
      },
      {
        label: 'Bonuses & Other Incentives',
        amount: perfSource.reduce((s, { r }) => s + r.performance.bonuses_incentives.actual, 0),
      },
      {
        label: 'Office Supplies',
        amount: perfSource.reduce((s, { r }) => s + r.performance.office_supplies.actual, 0),
      },
    ];

    const topDrivers = [...expenseBuckets]
      .filter((e) => e.amount > 0.01)
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 2);
    const combinedDriversImpact = topDrivers.reduce((sum, item) => sum + item.amount, 0);

    const driversSubtext =
      topDrivers.length >= 2
        ? `Top drivers: ${topDrivers[0].label} (${formatPhp(topDrivers[0].amount, false)}) & ${topDrivers[1].label} (${formatPhp(topDrivers[1].amount, false)}) — ${formatPhp(combinedDriversImpact, false)} combined.`
        : topDrivers.length === 1
        ? `Top expense driver: ${topDrivers[0].label} (${formatPhp(topDrivers[0].amount, false)}).`
        : `No operating or admin expense lines recorded for ${focusReport.label}.`;

    const marginTone: 'emerald' | 'amber' | 'rose' = isAllMonths
      ? kpiTotals.netMargin >= 0
        ? 'emerald'
        : 'rose'
      : focusAdjusted.netMarginActual >= 0
      ? 'emerald'
      : focusAdjusted.netMarginToDate > 0
      ? 'amber'
      : 'rose';

    insights.push({
      id: 'margin-drivers',
      tone: marginTone,
      badge:
        !isAllMonths && focusAdjusted.netMarginActual < 0 && focusAdjusted.netMarginToDate > 0
          ? 'Monthly Deficit • YTD Surplus'
          : 'Net Margin & Expense Drivers',
      headline: isAllMonths
        ? `${formatPhp(kpiTotals.netMargin, false)} Combined Net Margin`
        : `${formatPhp(focusAdjusted.netMarginActual, false)} vs. ${formatPhp(
            focusAdjusted.netMarginToDate,
            false
          )} YTD`,
      detail: driversSubtext,
      actionLabel: 'View',
      onClick: () => {
        onFocusPerformanceStatement?.();
      },
    });

    // 2. COB Overrun Watch (ALL OUTFLOW lines exceeding 100% COB utilization)
    const outflowCobLines = cobBaseItems.filter(
      (c) =>
        c.normalizedCategory !== 'Receipts' &&
        !isRevenueCobItem(c) &&
        c.section !== 'INFLOWS'
    );
    const overBudgetOutflows = [...outflowCobLines]
      .filter((c) => c.cob_budget > 0 && c.utilization_rate > 100)
      .sort((a, b) => b.to_date - b.cob_budget - (a.to_date - a.cob_budget));

    const totalCobExcess = overBudgetOutflows.reduce(
      (sum, item) => sum + Math.max(0, item.to_date - item.cob_budget),
      0
    );

    insights.push({
      id: 'cob-overrun',
      tone: overBudgetOutflows.length > 0 ? 'amber' : 'emerald',
      badge:
        overBudgetOutflows.length > 0
          ? `${overBudgetOutflows.length} Outflow ${
              overBudgetOutflows.length === 1 ? 'Line' : 'Lines'
            } Over COB`
          : 'All Outflows Within COB',
      headline:
        overBudgetOutflows.length > 0
          ? `+${formatPhp(totalCobExcess, false)} over COB`
          : '₱0.00 COB Overrun',
      detail:
        overBudgetOutflows.length > 0
          ? `${overBudgetOutflows
              .slice(0, 2)
              .map(
                (item) =>
                  `${item.label} • ${item.utilization_rate.toFixed(1)}% (+${formatPhp(
                    item.to_date - item.cob_budget,
                    false
                  )} over COB)`
              )
              .join('; ')}${
              overBudgetOutflows.length > 2 ? `; +${overBudgetOutflows.length - 2} more` : ''
            }`
          : `All ${outflowCobLines.length} operating, admin, and CapEx COB lines remain within 100% budget.`,
      actionLabel: 'View',
      onClick: () => {
        setCobFilter('Over Budget');
        setCobSearch('');
        requestAnimationFrame(() => {
          document
            .getElementById('cob-budget-grid')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      },
    });

    // 3. Cash Movement & Working Capital Tied Up
    const pos = focusReport.position;
    const workingCapitalTiedUp =
      pos.trade_receivables + pos.advances_to_officers + pos.other_receivables;
    const cashCompareTarget = !isAllMonths ? baselineReport : previousReport;

    if (cashCompareTarget) {
      const cashDelta = pos.cash_and_equivalents - cashCompareTarget.position.cash_and_equivalents;
      const compareName = formatShortMonth(cashCompareTarget.period, cashCompareTarget.label);
      insights.push({
        id: 'cash-working-capital',
        tone: cashDelta >= 0 ? 'emerald' : 'amber',
        badge: 'Cash Delta & Working Capital',
        headline: `${cashDelta >= 0 ? '+' : ''}${formatPhp(cashDelta, false)} vs. ${compareName}`,
        detail: `AR & Advances tied up: ${formatPhp(workingCapitalTiedUp, false)} (Trade AR ${formatPhp(
          pos.trade_receivables,
          false
        )} + Officer Advances ${formatPhp(pos.advances_to_officers, false)} + Other AR ${formatPhp(
          pos.other_receivables,
          false
        )}).`,
        actionLabel: 'View',
        onClick: () => {
          onOpenDrilldown?.('advances_to_officers');
        },
      });
    } else {
      insights.push({
        id: 'cash-working-capital',
        tone: 'teal',
        badge: 'Working Capital Tied Up',
        headline: `${formatPhp(workingCapitalTiedUp, false)} AR & Advances`,
        detail: `Trade AR ${formatPhp(pos.trade_receivables, false)} + Officer Advances ${formatPhp(
          pos.advances_to_officers,
          false
        )} + Other AR ${formatPhp(pos.other_receivables, false)} as of ${focusReport.label}.`,
        actionLabel: 'View',
        onClick: () => {
          onOpenDrilldown?.('advances_to_officers');
        },
      });
    }

    return insights;
  })();

  // Chart 1: Monthly Financial Performance (ComposedChart with Monthly vs YTD mode + Bar Click)
  const performanceChartData = reports.map((rep) => {
    const adj = computeAdjustedTotals(rep, excludeNea);
    const isYtd = perfChartMode === 'ytd';
    return {
      reportId: rep.id,
      period: formatShortMonth(rep.period, rep.label),
      Revenues: Math.round((isYtd ? adj.revenuesToDate : adj.revenuesActual) * 100) / 100,
      'Total Expenses': Math.round((isYtd ? adj.totalExpensesToDate : adj.totalExpensesActual) * 100) / 100,
      'Net Margin': Math.round((isYtd ? adj.netMarginToDate : adj.netMarginActual) * 100) / 100,
    };
  });

  // Chart 2: Revenue Composition Donut
  const compositionSource = isAllMonths
    ? reports.reduce(
        (acc, rep) => ({
          load: acc.load + rep.performance.load_income.actual,
          fees: acc.fees + rep.performance.processing_fees.actual,
        }),
        { load: 0, fees: 0 }
      )
    : {
        load: focusReport.performance.load_income.actual,
        fees: focusReport.performance.processing_fees.actual,
      };

  const revenueBreakdownItems = [
    { name: 'Load Income', value: compositionSource.load, color: '#006784' },
    { name: 'Processing Fees', value: compositionSource.fees, color: '#00A878' },
  ];
  const donutData = revenueBreakdownItems.filter((d) => d.value > 0);
  const totalDonutRev = revenueBreakdownItems.reduce((s, d) => s + Math.max(0, d.value), 0);
  const cobOverBudgetCount = cobOverBudgetItems.length;

  const handleChartClick = (state: unknown) => {
    if (!onSelectReportId || !state || typeof state !== 'object') return;
    const s = state as { activeLabel?: string; activePayload?: Array<{ payload?: { reportId?: string } }> };
    const fromPayload = s.activePayload?.[0]?.payload?.reportId;
    if (fromPayload) {
      onSelectReportId(fromPayload);
      return;
    }
    if (s.activeLabel) {
      const match = performanceChartData.find((d) => d.period === s.activeLabel);
      if (match) onSelectReportId(match.reportId);
    }
  };

  // Comparison Table rows when compareMode is active
  const comparisonRows =
    compareMode && compareReport
      ? (() => {
          const a = computeAdjustedTotals(focusReport, excludeNea);
          const b = computeAdjustedTotals(compareReport, excludeNea);
          const rows = [
            {
              label: 'Load Income (Actual)',
              valA: focusReport.performance.load_income.actual,
              valB: compareReport.performance.load_income.actual,
            },
            {
              label: 'Processing Fees (Actual)',
              valA: focusReport.performance.processing_fees.actual,
              valB: compareReport.performance.processing_fees.actual,
            },
            ...(!excludeNea
              ? [
                  {
                    label: 'NEA Batch 1 & 2 Grants',
                    valA: a.neaGrantsActual,
                    valB: b.neaGrantsActual,
                  },
                ]
              : []),
            {
              label: excludeNea ? 'Core Revenues (Excl. NEA)' : 'Total Revenues',
              valA: a.revenuesActual,
              valB: b.revenuesActual,
              bold: true,
            },
            {
              label: excludeNea ? 'Operating Expenses (Excl. NEA)' : 'Total Operating Expenses',
              valA: a.operatingExpensesActual,
              valB: b.operatingExpensesActual,
            },
            {
              label: 'General & Admin Expenses',
              valA: a.genAdminActual,
              valB: b.genAdminActual,
            },
            {
              label: 'Gross Margin',
              valA: a.grossMarginActual,
              valB: b.grossMarginActual,
            },
            {
              label: 'Net Margin (Monthly)',
              valA: a.netMarginActual,
              valB: b.netMarginActual,
              bold: true,
            },
            {
              label: 'Net Margin (To Date)',
              valA: a.netMarginToDate,
              valB: b.netMarginToDate,
            },
            {
              label: 'Cash & Cash Equivalents',
              valA: focusReport.position.cash_and_equivalents,
              valB: compareReport.position.cash_and_equivalents,
            },
            {
              label: 'Trade Receivables',
              valA: focusReport.position.trade_receivables,
              valB: compareReport.position.trade_receivables,
            },
            {
              label: 'Total Assets',
              valA: focusReport.position.total_assets,
              valB: compareReport.position.total_assets,
              bold: true,
            },
          ];
          return rows;
        })()
      : [];

  return (
    <div className="space-y-6">
      {/* 5 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Card 1: Total Revenues */}
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {excludeNea ? 'Core Revenues (Excl. NEA)' : 'Total Revenues'}
              </span>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                {isAllMonths
                  ? `Sum across ${reports.length} periods`
                  : `${focusReport.label} · YTD ${formatPhp(focusAdjusted.revenuesToDate, false)}`}
              </p>
            </div>
            <IconBox variant="teal">
              <TrendingUp className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
          </div>
          <div className="space-y-2">
            <div className="font-mono text-2xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
              {formatPhp(kpiTotals.revenues)}
            </div>
            {isAllMonths ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/20">
                {reports.length}-month cumulative
              </span>
            ) : (
              <VariancePill badge={revVariance} vsLabel={vsLabel} />
            )}
          </div>
        </div>

        {/* Card 2: Total Expenses */}
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {excludeNea ? 'Operating & Admin (Excl. NEA)' : 'Total Expenses'}
              </span>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                {isAllMonths
                  ? `OpEx + Gen/Admin (${reports.length} periods)`
                  : `OpEx + Gen/Admin · YTD ${formatPhp(focusAdjusted.totalExpensesToDate, false)}`}
              </p>
            </div>
            <IconBox variant="amber">
              <Receipt className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
          </div>
          <div className="space-y-2">
            <div className="font-mono text-2xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
              {formatPhp(kpiTotals.expenses)}
            </div>
            {isAllMonths ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                OpEx + G&amp;A combined
              </span>
            ) : (
              <VariancePill badge={expVariance} vsLabel={vsLabel} />
            )}
          </div>
        </div>

        {/* Card 3: Net Margin */}
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Net Margin
              </span>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                {isAllMonths
                  ? `Combined net surplus (${reports.length} periods)`
                  : `YTD ${formatPhp(focusAdjusted.netMarginToDate, false)}`}
              </p>
            </div>
            <IconBox variant={kpiTotals.netMargin >= 0 ? 'emerald' : 'rose'}>
              {kpiTotals.netMargin >= 0 ? (
                <TrendingUp className="w-[18px] h-[18px]" strokeWidth={1.85} />
              ) : (
                <TrendingDown className="w-[18px] h-[18px]" strokeWidth={1.85} />
              )}
            </IconBox>
          </div>
          <div className="space-y-2">
            <div className="font-mono text-2xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
              {formatPhp(kpiTotals.netMargin)}
            </div>
            {isAllMonths ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold tabular-nums bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                {kpiTotals.revenues > 0
                  ? `${((kpiTotals.netMargin / kpiTotals.revenues) * 100).toFixed(1)}% margin`
                  : '0.0% margin'}
              </span>
            ) : (
              <VariancePill badge={netVariance} vsLabel={vsLabel} />
            )}
          </div>
        </div>

        {/* Card 4: Cash & Cash Equivalents */}
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Cash &amp; Cash Equivalents
              </span>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                {isAllMonths ? `As of ${latestReport.label}` : `Position as of ${focusReport.label}`}
              </p>
            </div>
            <IconBox variant="teal">
              <Wallet className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
          </div>
          <div className="space-y-2">
            <div className="font-mono text-2xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
              {formatPhp(kpiCash)}
            </div>
            {isAllMonths ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                Latest closing cash balance
              </span>
            ) : (
              <VariancePill badge={cashVariance} vsLabel={vsLabel} />
            )}
          </div>
        </div>

        {/* Card 5: Total Assets */}
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Total Assets
              </span>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                {isAllMonths ? `As of ${latestReport.label}` : `Position as of ${focusReport.label}`}
              </p>
            </div>
            <IconBox variant="emerald">
              <Layers className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
          </div>
          <div className="space-y-2">
            <div className="font-mono text-2xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
              {formatPhp(kpiTotalAssets)}
            </div>
            {isAllMonths ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                Latest total asset base
              </span>
            ) : (
              <VariancePill badge={assetsVariance} vsLabel={vsLabel} />
            )}
          </div>
        </div>
      </div>

      {/* Automated Executive Highlights Strip */}
      <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
          <Sparkles className="w-3.5 h-3.5 text-[#006784] dark:text-teal-400" />
          Monthly Key Insights — {isAllMonths ? 'Multi-Period Overview' : focusReport.label}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {keyInsights.map((insight) => {
            const badgeColors =
              insight.tone === 'emerald'
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
                : insight.tone === 'amber'
                ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25'
                : insight.tone === 'rose'
                ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20'
                : 'bg-teal-500/10 text-[#006784] dark:text-teal-300 border-teal-500/20';

            return (
              <button
                key={insight.id}
                type="button"
                onClick={insight.onClick}
                className="group text-left p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 hover:-translate-y-0.5 hover:shadow-md hover:border-[#006784]/40 dark:hover:border-teal-500/40 hover:bg-white dark:hover:bg-slate-800/70 transition-[transform,opacity,background-color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer flex flex-col justify-between gap-2 focus-visible:outline-2 focus-visible:outline-[#006784]"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${badgeColors}`}
                    >
                      {insight.badge}
                    </span>
                    <span className="text-[11px] font-semibold text-[#006784] dark:text-teal-400 opacity-75 group-hover:opacity-100 group-hover:translate-x-0.5 transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] whitespace-nowrap shrink-0">
                      {insight.actionLabel} →
                    </span>
                  </div>
                  <div className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-white tracking-tight">
                    {insight.headline}
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {insight.detail}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 min-w-0">
        {/* Chart 1: Monthly Financial Performance (ComposedChart) */}
        <div className="lg:col-span-7 p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 min-w-0 overflow-hidden">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Monthly Financial Performance
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {perfChartMode === 'ytd' ? 'Cumulative YTD' : 'Monthly Actual'} Revenue vs. Expenses
                {excludeNea ? ' (NEA excluded)' : ''} · Click a bar to switch period
              </p>
            </div>

            <div
              role="group"
              aria-label="Chart value mode"
              className="relative inline-grid grid-cols-2 rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700"
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-md bg-white dark:bg-slate-900 shadow-xs transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  perfChartMode === 'ytd' ? 'translate-x-full' : 'translate-x-0'
                }`}
              />
              <button
                type="button"
                onClick={() => setPerfChartMode('monthly')}
                className={`relative z-10 px-3 py-1 rounded-md text-[11px] font-semibold transition-colors duration-200 cursor-pointer text-center whitespace-nowrap ${
                  perfChartMode === 'monthly'
                    ? 'text-[#006784] dark:text-teal-300'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setPerfChartMode('ytd')}
                className={`relative z-10 px-3 py-1 rounded-md text-[11px] font-semibold transition-colors duration-200 cursor-pointer text-center whitespace-nowrap ${
                  perfChartMode === 'ytd'
                    ? 'text-[#006784] dark:text-teal-300'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Cumulative YTD
              </button>
            </div>
          </div>

          <div className="relative h-72 w-full min-w-0 overflow-hidden [contain:layout_paint]">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={50}>
              <ComposedChart
                data={performanceChartData}
                onClick={handleChartClick}
                className={onSelectReportId ? 'cursor-pointer' : ''}
                margin={{ top: 12, right: 16, left: 4, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.25)" vertical={false} />
                <XAxis
                  dataKey="period"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={{ stroke: 'rgba(148, 163, 184, 0.35)' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={formatAxisPhp}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  width={60}
                />
                <Tooltip
                  content={<DarkChartTooltip />}
                  offset={14}
                  allowEscapeViewBox={{ x: false, y: false }}
                  isAnimationActive={false}
                  cursor={{ fill: 'rgba(15, 23, 42, 0.04)', radius: 8 }}
                  wrapperStyle={{
                    pointerEvents: 'none',
                    zIndex: 20,
                  }}
                />
                <Legend
                  content={() => {
                    const legendItems = [
                      { key: 'Net Margin', label: 'Net Margin', color: '#00A878', isLine: true },
                      { key: 'Revenues', label: 'Revenues', color: '#006784', isLine: false },
                      { key: 'Total Expenses', label: 'Total Expenses', color: '#f59e0b', isLine: false },
                    ];
                    return (
                      <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
                        {legendItems.map((item) => {
                          const isHidden = Boolean(hiddenSeries[item.key]);
                          return (
                            <button
                              key={item.key}
                              type="button"
                              aria-pressed={!isHidden}
                              onClick={() => toggleSeriesVisibility(item.key)}
                              title={isHidden ? `Show ${item.label}` : `Hide ${item.label}`}
                              className={`inline-flex items-center gap-1.5 text-[11px] font-medium transition-[opacity,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                                isHidden
                                  ? 'opacity-40 line-through text-slate-400 dark:text-slate-500'
                                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                              }`}
                            >
                              {item.isLine ? (
                                <span
                                  className="w-3 h-0.5 rounded-full shrink-0"
                                  style={{ backgroundColor: item.color }}
                                />
                              ) : (
                                <span
                                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                                  style={{ backgroundColor: item.color }}
                                />
                              )}
                              <span>{item.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="Revenues"
                  fill="#006784"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={32}
                  hide={Boolean(hiddenSeries.Revenues)}
                  isAnimationActive={false}
                  activeBar={(barProps: unknown) => {
                    const p = barProps as React.ComponentProps<typeof Rectangle>;
                    return (
                      <Rectangle
                        {...p}
                        style={{
                          filter: 'brightness(1.14) drop-shadow(0 4px 10px rgba(0, 103, 132, 0.25))',
                          transition: 'filter 180ms ease-out',
                        }}
                      />
                    );
                  }}
                  onClick={(barData) => {
                    const id = (barData as { reportId?: string; payload?: { reportId?: string } })?.reportId ||
                      (barData as { payload?: { reportId?: string } })?.payload?.reportId;
                    if (id && onSelectReportId) onSelectReportId(id);
                  }}
                />
                <Bar
                  dataKey="Total Expenses"
                  fill="#f59e0b"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={32}
                  hide={Boolean(hiddenSeries['Total Expenses'])}
                  isAnimationActive={false}
                  activeBar={(barProps: unknown) => {
                    const p = barProps as React.ComponentProps<typeof Rectangle>;
                    return (
                      <Rectangle
                        {...p}
                        style={{
                          filter: 'brightness(1.1) drop-shadow(0 4px 10px rgba(245, 158, 11, 0.25))',
                          transition: 'filter 180ms ease-out',
                        }}
                      />
                    );
                  }}
                  onClick={(barData) => {
                    const id = (barData as { reportId?: string; payload?: { reportId?: string } })?.reportId ||
                      (barData as { payload?: { reportId?: string } })?.payload?.reportId;
                    if (id && onSelectReportId) onSelectReportId(id);
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="Net Margin"
                  stroke="#00A878"
                  strokeWidth={2.5}
                  hide={Boolean(hiddenSeries['Net Margin'])}
                  isAnimationActive={false}
                  dot={{ r: 4, fill: '#00A878', strokeWidth: 2, stroke: '#ffffff' }}
                  activeDot={{ r: 6 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Revenue Composition (Donut) */}
        <div className="lg:col-span-5 p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs min-w-0 overflow-hidden flex flex-col">
          <div className="space-y-0.5">
            <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Revenue Composition
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isAllMonths ? 'All stored periods' : focusReport.label} · Load Income vs. Processing Fees
            </p>
          </div>

          <div className="flex-1 flex items-center pt-5">
            <div className="w-full grid grid-cols-1 sm:grid-cols-[minmax(192px,1fr)_minmax(0,1.15fr)] items-center gap-6 lg:gap-8 min-w-0">
              <div className="relative h-56 sm:h-60 w-full max-w-[236px] mx-auto flex items-center justify-center p-2 min-w-0 overflow-hidden [contain:layout_paint]">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={50}>
                  <PieChart margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
                    <Pie
                      data={donutData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={74}
                      paddingAngle={3}
                      isAnimationActive={false}
                      onMouseEnter={(_, idx) =>
                        setActiveSliceName(donutData[idx]?.name ?? null)
                      }
                      onMouseLeave={() => setActiveSliceName(null)}
                      shape={(props: PieSectorShapeProps) => {
                        const sliceName = donutData[props.index]?.name;
                        const isSliceActive =
                          Boolean(sliceName) && activeSliceName === sliceName;
                        const hasAnyHover = activeSliceName !== null;
                        const baseOuter = Number(props.outerRadius) || 74;
                        const expandedRadius = isSliceActive ? baseOuter + 5 : baseOuter;
                        return (
                          <Sector
                            cx={props.cx}
                            cy={props.cy}
                            innerRadius={props.innerRadius}
                            outerRadius={expandedRadius}
                            startAngle={props.startAngle}
                            endAngle={props.endAngle}
                            fill={props.fill}
                            cornerRadius={props.cornerRadius}
                            className={`transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                              hasAnyHover && !isSliceActive ? 'opacity-40' : 'opacity-100'
                            }`}
                          />
                        );
                      }}
                    >
                      {donutData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={entry.color}
                          stroke="transparent"
                          className={`transition-opacity duration-200 ${
                            activeSliceName !== null && activeSliceName !== entry.name
                              ? 'opacity-40'
                              : 'opacity-100'
                          }`}
                        />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>

                {/* Dynamic Center Donut Readout */}
                {(() => {
                  const hoveredSlice =
                    activeSliceName !== null
                      ? revenueBreakdownItems.find((item) => item.name === activeSliceName) ??
                        null
                      : null;
                  const hoveredShare =
                    hoveredSlice && totalDonutRev > 0
                      ? (hoveredSlice.value / totalDonutRev) * 100
                      : 0;
                  return (
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
                      {hoveredSlice ? (
                        <div
                          key={hoveredSlice.name}
                          className="space-y-0.5 transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                        >
                          <div className="flex items-center justify-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400 max-w-[98px] mx-auto">
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: hoveredSlice.color }}
                            />
                            <span className="truncate">{hoveredSlice.name}</span>
                          </div>
                          <div className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white leading-tight">
                            {hoveredShare.toFixed(1)}%
                          </div>
                          <div className="font-mono text-[10px] font-semibold tabular-nums text-[#006784] dark:text-teal-300">
                            {formatCompactDonutPhp(hoveredSlice.value)}
                          </div>
                        </div>
                      ) : (
                        <div
                          key="total"
                          className="space-y-0.5 transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                        >
                          <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                            Total Revenue
                          </div>
                          <div className="font-mono text-sm sm:text-base font-bold tabular-nums text-slate-900 dark:text-white leading-tight">
                            {formatCompactDonutPhp(totalDonutRev)}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="space-y-2.5 min-w-0">
                {revenueBreakdownItems.map((item) => {
                  const share = totalDonutRev > 0 ? (item.value / totalDonutRev) * 100 : 0;
                  const isActive = activeSliceName === item.name;
                  const isDimmed = activeSliceName !== null && !isActive;
                  return (
                    <div
                      key={item.name}
                      tabIndex={0}
                      onMouseEnter={() => setActiveSliceName(item.name)}
                      onMouseLeave={() => setActiveSliceName(null)}
                      onFocus={() => setActiveSliceName(item.name)}
                      onBlur={() => setActiveSliceName(null)}
                      className={`p-3 rounded-xl border space-y-1 transition-[transform,opacity,background-color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[#006784] ${
                        isActive
                          ? 'border-teal-500/40 bg-teal-50/45 dark:bg-teal-950/35 shadow-xs'
                          : isDimmed
                          ? 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200/60 dark:border-slate-700/50 opacity-65'
                          : 'bg-slate-50/90 dark:bg-slate-800/60 border-slate-200/70 dark:border-slate-700/60 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs min-w-0">
                        <span className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="truncate">{item.name}</span>
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded-md font-mono text-[11px] font-semibold tabular-nums shrink-0 transition-colors ${
                            isActive
                              ? 'bg-teal-100/80 dark:bg-teal-900/60 text-teal-800 dark:text-teal-200'
                              : 'bg-white dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 border border-slate-200/70 dark:border-slate-700/60'
                          }`}
                        >
                          {share.toFixed(1)}%
                        </span>
                      </div>
                      <div className="font-mono text-xs sm:text-[13px] font-semibold tabular-nums text-slate-900 dark:text-white pl-4.5">
                        {formatPhp(item.value)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Chart 3: COB Budget Utilization */}
      <div
        id="cob-budget-grid"
        className="p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 scroll-mt-4 min-w-0"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              COB Budget Utilization — {focusReport.label}
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Cumulative To-Date execution against Approved Corporate Operating Budget (COB) · Hover a card for full details
            </p>
          </div>
          {cobOverBudgetCount > 0 && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 self-start">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              {cobOverBudgetCount} {cobOverBudgetCount === 1 ? 'line exceeds' : 'lines exceed'} 100% COB
            </span>
          )}
        </div>

        {/* Filter, Search & Sort Controls */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="COB category filter">
            {(
              [
                'All',
                'Over Budget',
                'Receipts',
                'Operating',
                'Admin',
                ...(hasCapExItems ? (['CapEx'] as CobFilter[]) : []),
              ] as CobFilter[]
            ).map((pill) => {
              const active = cobFilter === pill;
              return (
                <button
                  key={pill}
                  type="button"
                  onClick={() => setCobFilter(pill)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? pill === 'Over Budget'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-[#006784] text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {pill}
                  {pill === 'Over Budget' && cobOverBudgetCount > 0 ? ` (${cobOverBudgetCount})` : ''}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-52">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={cobSearch}
                onChange={(e) => setCobSearch(e.target.value)}
                placeholder="Search COB line item..."
                aria-label="Search COB line items"
                className="w-full pl-8 pr-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[#006784]"
              />
            </div>

            <RoundedSelect
              ariaLabel="Sort COB items"
              value={cobSort}
              onChange={(val) => setCobSort(val as CobSort)}
              size="sm"
              align="right"
              menuWidthClass="min-w-[210px] w-max"
              prefixIcon={<ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
              options={[
                { value: 'default', label: 'Default Order' },
                { value: 'utilization_desc', label: 'Highest Utilization %' },
                { value: 'variance_desc', label: 'Highest Peso Variance' },
              ]}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {visibleCobItems.length === 0 ? (
            <div className="md:col-span-2 py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
              No COB line items match the active filter or search query.
            </div>
          ) : (
            visibleCobItems.map((item, idx) => {
              const isRevenue = isRevenueCobItem(item);
              const isExpense = !isRevenue;
              const isOver = isExpense && item.cob_budget > 0 && item.utilization_rate > 100;
              const isNear = isExpense && item.cob_budget > 0 && item.utilization_rate >= 90 && item.utilization_rate <= 100;
              const isTargetExceeded = isRevenue && item.cob_budget > 0 && item.utilization_rate > 100;
              const barWidth = Math.min(Math.max(item.utilization_rate, 0), 100);
              const remainingBalance = item.cob_budget - item.to_date;

              return (
                <div
                  key={`${item.label}-${idx}`}
                  tabIndex={0}
                  className={`group/card relative p-3.5 rounded-xl border transition-colors space-y-2 focus:outline-none focus:ring-2 focus:ring-[#006784]/40 ${
                    isOver
                      ? 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-300 dark:border-rose-800/60'
                      : isTargetExceeded
                      ? 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/50'
                      : isNear
                      ? 'bg-amber-50/50 dark:bg-amber-950/15 border-amber-200 dark:border-amber-800/40'
                      : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span
                        className={`inline-block text-[10px] font-semibold uppercase tracking-wide ${
                          isRevenue
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : item.normalizedCategory === 'CapEx'
                            ? 'text-indigo-700 dark:text-indigo-400'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {item.normalizedCategory}
                      </span>
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {item.label}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isOver && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-600 text-white">
                          <AlertTriangle className="w-3 h-3" /> Overrun
                        </span>
                      )}
                      {isTargetExceeded ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold tabular-nums bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                          {item.utilization_rate.toFixed(1)}% of Target
                        </span>
                      ) : (
                        <span
                          className={`font-mono text-xs font-bold tabular-nums ${
                            isOver
                              ? 'text-rose-700 dark:text-rose-400'
                              : isNear
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {item.utilization_rate.toFixed(1)}%
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-700/80 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        isOver
                          ? 'bg-rose-500'
                          : isNear
                          ? 'bg-amber-500'
                          : isRevenue
                          ? 'bg-emerald-500'
                          : item.category === 'CapEx'
                          ? 'bg-indigo-500'
                          : 'bg-[#006784] dark:bg-teal-400'
                      }`}
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    <span>To Date: {formatPhp(item.to_date, false)}</span>
                    <span>COB: {formatPhp(item.cob_budget, false)}</span>
                  </div>

                  {/* Compact Key-Value Hover / Focus Tooltip */}
                  <div
                    role="tooltip"
                    style={{
                      backgroundColor: '#0F172A',
                      border: '1px solid #1E293B',
                      borderRadius: '10px',
                      boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.35)',
                      padding: '12px 16px',
                      maxWidth: '280px',
                    }}
                    className="pointer-events-none opacity-0 group-hover/card:opacity-100 group-focus/card:opacity-100 transition-opacity duration-150 absolute z-20 left-3 bottom-full mb-2 w-full text-xs space-y-2"
                  >
                    <div className="font-semibold text-white pb-1 border-b border-slate-800 truncate">
                      {item.label}
                    </div>
                    <div className="space-y-1.5 text-[11px]">
                      <div className="flex items-center justify-between gap-4">
                        <span className="flex items-center gap-2 text-[#94A3B8]">
                          <span className="w-2 h-2 rounded-full bg-[#38bdf8] shrink-0" />
                          Monthly Actual
                        </span>
                        <span className="font-mono tabular-nums font-medium text-white">
                          {formatPhp(item.actual)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-4">
                        <span className="flex items-center gap-2 text-[#94A3B8]">
                          <span className="w-2 h-2 rounded-full bg-[#00A878] shrink-0" />
                          To Date (YTD)
                        </span>
                        <span className="font-mono tabular-nums font-medium text-white">
                          {formatPhp(item.to_date)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-4">
                        <span className="flex items-center gap-2 text-[#94A3B8]">
                          <span className="w-2 h-2 rounded-full bg-[#64748B] shrink-0" />
                          COB Budget
                        </span>
                        <span className="font-mono tabular-nums font-medium text-white">
                          {formatPhp(item.cob_budget)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-800">
                        <span className="flex items-center gap-2 text-[#94A3B8]">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              isExpense && remainingBalance < 0 ? 'bg-rose-500' : 'bg-emerald-500'
                            }`}
                          />
                          {isRevenue ? 'Target Variance' : 'Remaining Balance'}
                        </span>
                        <span className="font-mono tabular-nums font-bold text-white">
                          {formatPhp(remainingBalance)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Summary Ending Cash Balance Footer Strip */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-800/40 -mx-5 sm:-mx-6 -mb-5 sm:-mb-6 px-5 sm:px-6 py-3.5 rounded-b-xl">
          <div className="flex items-center gap-2.5">
            <span className="p-1.5 rounded-lg bg-teal-500/10 text-[#006784] dark:text-teal-300 border border-teal-500/20">
              <Banknote className="w-4 h-4" />
            </span>
            <div>
              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                Ending Cash Balance ({focusReport.label})
              </span>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {endingCashItem ? 'Per Statement of Cash Flows (CASH BALANCE, END)' : 'Per Statement of Financial Position'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 font-mono tabular-nums text-xs">
            {endingCashItem && endingCashItem.cob_budget > 0 && (
              <div>
                <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                  Projected COB Cash
                </span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {formatPhp(endingCashItem.cob_budget)}
                </span>
              </div>
            )}
            {endingCashItem && endingCashItem.actual > 0 && (
              <div>
                <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                  Monthly Net Cash
                </span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {formatPhp(endingCashItem.actual)}
                </span>
              </div>
            )}
            <div>
              <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                Ending Cash Balance
              </span>
              <span className="text-sm font-bold text-[#006784] dark:text-teal-300">
                {formatPhp(
                  endingCashItem
                    ? endingCashItem.to_date || endingCashItem.actual || focusReport.position.cash_and_equivalents
                    : focusReport.position.cash_and_equivalents
                )}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Side-by-Side Comparison Table (Compare Mode) */}
      {compareMode && compareReport && (
        <div className="p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 min-w-0 overflow-hidden">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5">
              <IconBox variant="teal">
                <GitCompare className="w-[18px] h-[18px]" strokeWidth={1.85} />
              </IconBox>
              <div>
                <h4 id="compare-table-caption" className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Side-by-Side Comparison: {focusReport.label} vs. {compareReport.label}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Variance computed as ({focusReport.label} − {compareReport.label})
                  {excludeNea ? ' · Excluding NEA Pass-Through Grants' : ''}
                </p>
              </div>
            </div>
          </div>

          <TableContainer
            noVerticalScroll
            tabIndex={0}
            role="region"
            aria-labelledby="compare-table-caption"
          >
            <table className="w-full text-left text-xs">
              <TableThead>
                <tr>
                  <th className="py-2.5 px-3">Metric</th>
                  <th className="py-2.5 px-3 text-right">
                    {focusReport.label}
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    {compareReport.label}
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    ₱ Variance
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    % Change
                  </th>
                </tr>
              </TableThead>
              <tbody className={TABLE_BODY_CLASS}>
                {comparisonRows.map((row) => {
                  const diff = row.valA - row.valB;
                  const pct = Math.abs(row.valB) > 0.01 ? (diff / Math.abs(row.valB)) * 100 : 0;
                  const isPos = diff > 0.01;
                  const isNeg = diff < -0.01;
                  return (
                    <tr
                      key={row.label}
                      className={`${
                        row.bold
                          ? 'bg-slate-50/80 dark:bg-slate-800/40 font-semibold'
                          : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/20'
                      }`}
                    >
                      <td className="py-2.5 px-3 border-b border-slate-100 dark:border-slate-800/60 text-slate-800 dark:text-slate-200">
                        {row.label}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums border-b border-slate-100 dark:border-slate-800/60 text-slate-900 dark:text-white">
                        {formatPhp(row.valA)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums border-b border-slate-100 dark:border-slate-800/60 text-slate-600 dark:text-slate-300">
                        {formatPhp(row.valB)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums border-b border-slate-100 dark:border-slate-800/60 ${
                          isPos
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : isNeg
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {diff > 0 ? '+' : ''}
                        {formatPhp(diff)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums border-b border-slate-100 dark:border-slate-800/60 ${
                          isPos
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : isNeg
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {diff > 0 ? '+' : ''}
                        {pct.toFixed(1)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableContainer>
        </div>
      )}
    </div>
  );
};
