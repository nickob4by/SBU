import React, { useState, useMemo } from 'react';
import {
  FileSpreadsheet,
  BookOpen,
  Users,
  Search,
  CheckCircle2,
  AlertTriangle,
  MapPin,
  Calendar,
  ListChecks,
  Sparkles,
  PenTool,
  ChevronRight,
  GitCompare,
  Check,
} from 'lucide-react';
import {
  AccountDrilldownSpec,
  MonthlyReport,
  computeAdjustedTotals,
  computeClientValidation,
  formatPhp,
  formatShortMonth,
  isRevenueCobItem,
  normalizeCashFlowItems,
  resolveAccountDrilldown,
} from '../../types/monthlyReport';
import { IconBox } from '../common/IconBox';
import {
  TableContainer,
  TableThead,
  TABLE_BODY_CLASS,
  TABLE_FOOT_CLASS,
  getClickableRowProps,
} from '../common/TableContainer';
import { AccountDrilldownModal } from './MonthlyReportModals';
import {
  MultiMonthStatementSection,
  mapStatementFilterToMultiMonthSection,
} from './multiMonthComparison';

interface MonthlyReportSubTabsProps {
  report: MonthlyReport;
  allReports: MonthlyReport[];
  baselineReport: MonthlyReport | null;
  excludeNea: boolean;
  activeTab?: DetailTab;
  onTabChange?: (tab: DetailTab) => void;
  drilldownKey?: string | null;
  onDrilldownKeyChange?: (key: string | null) => void;
  onOpenMultiMonthCompare?: (defaultSection?: MultiMonthStatementSection) => void;
}

type DetailTab = 'statements' | 'ledgers' | 'minutes';
type LedgerFilter = 'All' | 'Control Accounts' | 'Barangay AR' | 'Coordinator Advances';
type VarianceDisplayMode = 'amount' | 'percent' | 'prior';
type StatementSectionFilter =
  | 'All'
  | 'Revenues'
  | 'Operating Expenses'
  | 'Gen & Admin'
  | 'Assets'
  | 'Equity & Liabilities'
  | 'Cash Flows';

function getTrialBalanceFilterGroup(acct: { code: string; group: string }): Exclude<LedgerFilter, 'All'> {
  if (
    acct.code !== '100-300' &&
    (acct.group === 'Barangay AR' || /^100-3\d{2}$/.test(acct.code) || /^112-/.test(acct.code))
  ) {
    return 'Barangay AR';
  }
  if (
    acct.code !== '100-400' &&
    (acct.group === 'Coordinator Advances' || /^100-4\d{2}$/.test(acct.code) || /^115-/.test(acct.code))
  ) {
    return 'Coordinator Advances';
  }
  return 'Control Accounts';
}

const TOOLBAR_MOTION_CLASS =
  'transition-[color,background-color,border-color,opacity,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006784] dark:focus-visible:outline-teal-400';

export const MonthlyReportSubTabs: React.FC<MonthlyReportSubTabsProps> = ({
  report,
  allReports,
  baselineReport,
  excludeNea,
  activeTab: controlledTab,
  onTabChange,
  drilldownKey: controlledDrilldownKey,
  onDrilldownKeyChange,
  onOpenMultiMonthCompare,
}) => {
  const [internalTab, setInternalTab] = useState<DetailTab>('statements');
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>('All');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [varianceMode, setVarianceMode] = useState<VarianceDisplayMode>('amount');
  const [stmtSectionFilter, setStmtSectionFilter] = useState<StatementSectionFilter>('All');
  const [stmtSearch, setStmtSearch] = useState('');
  const [hideZeroLines, setHideZeroLines] = useState(false);
  const [compactCols, setCompactCols] = useState(false);
  const [internalDrilldownKey, setInternalDrilldownKey] = useState<string | null>(null);

  const selectedTab = controlledTab ?? internalTab;
  const setSelectedTab = onTabChange ?? setInternalTab;
  const drilldownKey =
    controlledDrilldownKey !== undefined ? controlledDrilldownKey : internalDrilldownKey;
  const setDrilldownKey = onDrilldownKeyChange ?? setInternalDrilldownKey;

  // Checkable action items state persisted per report in localStorage
  const actionStorageKey = `sbu-action-items:${report.id}`;
  const [checkedByReport, setCheckedByReport] = useState<Record<string, Record<number, boolean>>>({});

  const checkedActions = useMemo(() => {
    if (checkedByReport[report.id]) return checkedByReport[report.id];
    try {
      const saved = localStorage.getItem(actionStorageKey);
      return saved ? (JSON.parse(saved) as Record<number, boolean>) : {};
    } catch {
      return {};
    }
  }, [checkedByReport, report.id, actionStorageKey]);

  const toggleActionItem = (idx: number) => {
    const next = { ...checkedActions, [idx]: !checkedActions[idx] };
    setCheckedByReport((prev) => ({ ...prev, [report.id]: next }));
    try {
      localStorage.setItem(actionStorageKey, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const hasMinutes = Boolean(report.meeting_minutes);
  const activeTab: DetailTab = selectedTab === 'minutes' && !hasMinutes ? 'statements' : selectedTab;
  const setActiveTab = setSelectedTab;

  const adjusted = computeAdjustedTotals(report, excludeNea);
  const baseAdjusted = baselineReport ? computeAdjustedTotals(baselineReport, excludeNea) : null;
  const validation = useMemo(() => computeClientValidation(report), [report]);
  const normalizedCashFlows = useMemo(
    () => normalizeCashFlowItems(report.cash_flow_items),
    [report.cash_flow_items]
  );

  const activeDrilldown: AccountDrilldownSpec | null = useMemo(() => {
    if (!drilldownKey) return null;
    return resolveAccountDrilldown(drilldownKey, report, allReports, excludeNea);
  }, [drilldownKey, report, allReports, excludeNea]);

  const filteredLedgers = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return report.subsidiary_ledgers.filter((acct) => {
      const grp = getTrialBalanceFilterGroup(acct);
      if (ledgerFilter !== 'All' && grp !== ledgerFilter) return false;
      if (!q) return true;
      return (
        acct.code.toLowerCase().includes(q) ||
        acct.title.toLowerCase().includes(q) ||
        acct.group.toLowerCase().includes(q) ||
        grp.toLowerCase().includes(q)
      );
    });
  }, [report.subsidiary_ledgers, ledgerFilter, ledgerSearch]);

  const ledgerTotals = useMemo(() => {
    return filteredLedgers.reduce(
      (acc, item) => ({
        previous: acc.previous + item.previous_balance,
        current: acc.current + item.current_balance,
        delta: acc.delta + item.delta,
      }),
      { previous: 0, current: 0, delta: 0 }
    );
  }, [filteredLedgers]);

  const p = report.performance;
  const bp = baselineReport?.performance;
  const pos = report.position;
  const bpos = baselineReport?.position;
  const priorLabel = baselineReport
    ? formatShortMonth(baselineReport.period, baselineReport.label)
    : 'Prior';

  const performanceRows: {
    key: string;
    label: string;
    actual: number;
    priorActual: number | null;
    toDate: number;
    kind: 'normal' | 'subtotal' | 'total' | 'nea';
    section: 'Revenues' | 'Operating Expenses' | 'Gen & Admin' | 'Summary';
    positiveIsGood: boolean;
  }[] = [
    {
      key: 'load_income',
      label: 'Load Income',
      actual: p.load_income.actual,
      priorActual: bp ? bp.load_income.actual : null,
      toDate: p.load_income.to_date,
      kind: 'normal',
      section: 'Revenues',
      positiveIsGood: true,
    },
    {
      key: 'processing_fees',
      label: 'Processing Fees',
      actual: p.processing_fees.actual,
      priorActual: bp ? bp.processing_fees.actual : null,
      toDate: p.processing_fees.to_date,
      kind: 'normal',
      section: 'Revenues',
      positiveIsGood: true,
    },
    ...(!excludeNea
      ? [
          {
            key: 'nea_batch1_grant',
            label: 'NEA Grant: Batch 1 (Pass-Through)',
            actual: p.nea_batch1_grant.actual,
            priorActual: bp ? bp.nea_batch1_grant.actual : null,
            toDate: p.nea_batch1_grant.to_date,
            kind: 'nea' as const,
            section: 'Revenues' as const,
            positiveIsGood: true,
          },
          {
            key: 'nea_batch2_grant',
            label: 'NEA Grant: Batch 2 (Pass-Through)',
            actual: p.nea_batch2_grant.actual,
            priorActual: bp ? bp.nea_batch2_grant.actual : null,
            toDate: p.nea_batch2_grant.to_date,
            kind: 'nea' as const,
            section: 'Revenues' as const,
            positiveIsGood: true,
          },
        ]
      : []),
    {
      key: 'total_revenues',
      label: excludeNea ? 'Total Core Revenues (Excl. NEA)' : 'Total Revenues',
      actual: adjusted.revenuesActual,
      priorActual: baseAdjusted ? baseAdjusted.revenuesActual : null,
      toDate: adjusted.revenuesToDate,
      kind: 'subtotal',
      section: 'Revenues',
      positiveIsGood: true,
    },
    {
      key: 'depreciation',
      label: 'Depreciation',
      actual: p.depreciation.actual,
      priorActual: bp ? bp.depreciation.actual : null,
      toDate: p.depreciation.to_date,
      kind: 'normal',
      section: 'Operating Expenses',
      positiveIsGood: false,
    },
    {
      key: 'maintenance',
      label: 'System Maintenance & Repairs',
      actual: p.maintenance.actual,
      priorActual: bp ? bp.maintenance.actual : null,
      toDate: p.maintenance.to_date,
      kind: 'normal',
      section: 'Operating Expenses',
      positiveIsGood: false,
    },
    {
      key: 'salaries',
      label: 'Salaries & Wages',
      actual: p.salaries.actual,
      priorActual: bp ? bp.salaries.actual : null,
      toDate: p.salaries.to_date,
      kind: 'normal',
      section: 'Operating Expenses',
      positiveIsGood: false,
    },
    {
      key: 'travel',
      label: 'Field Travel & Transportation',
      actual: p.travel.actual,
      priorActual: bp ? bp.travel.actual : null,
      toDate: p.travel.to_date,
      kind: 'normal',
      section: 'Operating Expenses',
      positiveIsGood: false,
    },
    ...(!excludeNea
      ? [
          {
            key: 'nea_batch1_expense',
            label: 'NEA Batch 1 Project Expense',
            actual: p.nea_batch1_expense.actual,
            priorActual: bp ? bp.nea_batch1_expense.actual : null,
            toDate: p.nea_batch1_expense.to_date,
            kind: 'nea' as const,
            section: 'Operating Expenses' as const,
            positiveIsGood: false,
          },
          {
            key: 'nea_batch2_expense',
            label: 'NEA Batch 2 Project Expense',
            actual: p.nea_batch2_expense.actual,
            priorActual: bp ? bp.nea_batch2_expense.actual : null,
            toDate: p.nea_batch2_expense.to_date,
            kind: 'nea' as const,
            section: 'Operating Expenses' as const,
            positiveIsGood: false,
          },
        ]
      : []),
    {
      key: 'total_operating_expenses',
      label: excludeNea ? 'Total Operating Expenses (Excl. NEA)' : 'Total Operating Expenses',
      actual: adjusted.operatingExpensesActual,
      priorActual: baseAdjusted ? baseAdjusted.operatingExpensesActual : null,
      toDate: adjusted.operatingExpensesToDate,
      kind: 'subtotal',
      section: 'Operating Expenses',
      positiveIsGood: false,
    },
    {
      key: 'gross_margin',
      label: 'Gross Operating Margin',
      actual: adjusted.grossMarginActual,
      priorActual: baseAdjusted ? baseAdjusted.grossMarginActual : null,
      toDate: adjusted.grossMarginToDate,
      kind: 'subtotal',
      section: 'Summary',
      positiveIsGood: true,
    },
    {
      key: 'misc_expense',
      label: 'Miscellaneous / Sundries Expense',
      actual: p.misc_expense.actual,
      priorActual: bp ? bp.misc_expense.actual : null,
      toDate: p.misc_expense.to_date,
      kind: 'normal',
      section: 'Gen & Admin',
      positiveIsGood: false,
    },
    {
      key: 'committee_honorarium',
      label: 'Committee Honorarium',
      actual: p.committee_honorarium.actual,
      priorActual: bp ? bp.committee_honorarium.actual : null,
      toDate: p.committee_honorarium.to_date,
      kind: 'normal',
      section: 'Gen & Admin',
      positiveIsGood: false,
    },
    {
      key: 'bonuses_incentives',
      label: 'Bonuses & Collection Incentives',
      actual: p.bonuses_incentives.actual,
      priorActual: bp ? bp.bonuses_incentives.actual : null,
      toDate: p.bonuses_incentives.to_date,
      kind: 'normal',
      section: 'Gen & Admin',
      positiveIsGood: false,
    },
    {
      key: 'office_supplies',
      label: 'Office Supplies',
      actual: p.office_supplies.actual,
      priorActual: bp ? bp.office_supplies.actual : null,
      toDate: p.office_supplies.to_date,
      kind: 'normal',
      section: 'Gen & Admin',
      positiveIsGood: false,
    },
    {
      key: 'total_gen_admin_expenses',
      label: 'Total General & Administrative Expenses',
      actual: adjusted.genAdminActual,
      priorActual: baseAdjusted ? baseAdjusted.genAdminActual : null,
      toDate: adjusted.genAdminToDate,
      kind: 'subtotal',
      section: 'Gen & Admin',
      positiveIsGood: false,
    },
    {
      key: 'net_margin',
      label: 'Net Margin / Surplus',
      actual: adjusted.netMarginActual,
      priorActual: baseAdjusted ? baseAdjusted.netMarginActual : null,
      toDate: adjusted.netMarginToDate,
      kind: 'total',
      section: 'Summary',
      positiveIsGood: true,
    },
  ];

  const positionRows: {
    key: string;
    label: string;
    val: number;
    prior: number | null;
    kind: 'normal' | 'total';
    section: 'Assets' | 'Equity & Liabilities';
    positiveIsGood: boolean;
  }[] = [
    {
      key: 'cash_and_equivalents',
      label: 'Cash & Cash Equivalents',
      val: pos.cash_and_equivalents,
      prior: bpos ? bpos.cash_and_equivalents : null,
      kind: 'normal',
      section: 'Assets',
      positiveIsGood: true,
    },
    {
      key: 'trade_receivables',
      label: 'Trade and other Receivables (Barangay AR)',
      val: pos.trade_receivables,
      prior: bpos ? bpos.trade_receivables : null,
      kind: 'normal',
      section: 'Assets',
      positiveIsGood: false,
    },
    {
      key: 'advances_to_officers',
      label: 'Advances to Officers & Coordinators',
      val: pos.advances_to_officers,
      prior: bpos ? bpos.advances_to_officers : null,
      kind: 'normal',
      section: 'Assets',
      positiveIsGood: false,
    },
    {
      key: 'other_receivables',
      label: 'Other Accounts Receivable',
      val: pos.other_receivables,
      prior: bpos ? bpos.other_receivables : null,
      kind: 'normal',
      section: 'Assets',
      positiveIsGood: false,
    },
    {
      key: 'inventory',
      label: 'Solar Spare Parts Inventory',
      val: pos.inventory,
      prior: bpos ? bpos.inventory : null,
      kind: 'normal',
      section: 'Assets',
      positiveIsGood: true,
    },
    {
      key: 'net_ppe',
      label: 'Property, Plant and Equipment (Net PPE)',
      val: pos.net_ppe,
      prior: bpos ? bpos.net_ppe : null,
      kind: 'normal',
      section: 'Assets',
      positiveIsGood: true,
    },
    {
      key: 'other_current_assets',
      label: 'Other Current Assets (100-900)',
      val: pos.other_current_assets ?? 0,
      prior: bpos ? (bpos.other_current_assets ?? 0) : null,
      kind: 'normal',
      section: 'Assets',
      positiveIsGood: true,
    },
    {
      key: 'total_assets',
      label: 'Total Assets',
      val: pos.total_assets,
      prior: bpos ? bpos.total_assets : null,
      kind: 'total',
      section: 'Assets',
      positiveIsGood: true,
    },
    {
      key: 'accounts_payable',
      label: 'Accounts Payable & Accrued Liabilities',
      val: pos.accounts_payable,
      prior: bpos ? bpos.accounts_payable : null,
      kind: 'normal',
      section: 'Equity & Liabilities',
      positiveIsGood: false,
    },
    {
      key: 'sbu_capital',
      label: 'SBU Capital & Retained Surplus',
      val: pos.sbu_capital,
      prior: bpos ? bpos.sbu_capital : null,
      kind: 'normal',
      section: 'Equity & Liabilities',
      positiveIsGood: true,
    },
    {
      key: 'membership_equities',
      label: 'Membership Equities (200-300)',
      val: pos.membership_equities ?? 0,
      prior: bpos ? (bpos.membership_equities ?? 0) : null,
      kind: 'normal',
      section: 'Equity & Liabilities',
      positiveIsGood: true,
    },
    {
      key: 'donated_capital',
      label: 'Donated Capital (200-200)',
      val: pos.donated_capital ?? 0,
      prior: bpos ? (bpos.donated_capital ?? 0) : null,
      kind: 'normal',
      section: 'Equity & Liabilities',
      positiveIsGood: true,
    },
    {
      key: 'total_equity_and_liabilities',
      label: 'Total Liabilities & Equity',
      val: pos.total_equity_and_liabilities,
      prior: bpos ? bpos.total_equity_and_liabilities : null,
      kind: 'total',
      section: 'Equity & Liabilities',
      positiveIsGood: true,
    },
  ];

  const stmtQuery = stmtSearch.trim().toLowerCase();
  const showPerformanceCard =
    stmtSectionFilter === 'All' ||
    stmtSectionFilter === 'Revenues' ||
    stmtSectionFilter === 'Operating Expenses' ||
    stmtSectionFilter === 'Gen & Admin';
  const showPositionCard =
    stmtSectionFilter === 'All' ||
    stmtSectionFilter === 'Assets' ||
    stmtSectionFilter === 'Equity & Liabilities';
  const showCashFlowCard =
    stmtSectionFilter === 'All' || stmtSectionFilter === 'Cash Flows';

  const visiblePerformanceRows = performanceRows.filter((row) => {
    if (stmtSectionFilter !== 'All' && row.section !== stmtSectionFilter) return false;
    if (stmtQuery && !row.label.toLowerCase().includes(stmtQuery)) return false;
    if (
      hideZeroLines &&
      row.kind !== 'subtotal' &&
      row.kind !== 'total' &&
      Math.abs(row.actual) < 0.005 &&
      Math.abs(row.priorActual ?? 0) < 0.005
    ) {
      return false;
    }
    return true;
  });

  const visiblePositionRows = positionRows.filter((row) => {
    if (stmtSectionFilter !== 'All' && row.section !== stmtSectionFilter) return false;
    if (stmtQuery && !row.label.toLowerCase().includes(stmtQuery)) return false;
    if (
      hideZeroLines &&
      row.kind !== 'total' &&
      Math.abs(row.val) < 0.005 &&
      Math.abs(row.prior ?? 0) < 0.005
    ) {
      return false;
    }
    return true;
  });

  const visibleCashFlowRows = normalizedCashFlows.filter((line) => {
    if (stmtQuery) {
      const hay = `${line.label} ${line.normalizedCategory}`.toLowerCase();
      if (!hay.includes(stmtQuery)) return false;
    }
    if (
      hideZeroLines &&
      Math.abs(line.cob_budget) < 0.005 &&
      Math.abs(line.actual) < 0.005 &&
      Math.abs(line.to_date) < 0.005
    ) {
      return false;
    }
    return true;
  });

  const getDeltaColorClass = (diff: number, positiveIsGood: boolean) => {
    if (Math.abs(diff) < 0.01) return 'text-slate-400';
    const isGood = positiveIsGood ? diff > 0 : diff < 0;
    return isGood
      ? 'text-emerald-700 dark:text-emerald-400'
      : 'text-rose-600 dark:text-rose-400';
  };

  const renderPesoDeltaCell = (current: number, prior: number | null, positiveIsGood: boolean) => {
    if (prior === null) return <span className="text-slate-400">—</span>;
    const diff = current - prior;
    return (
      <span className={getDeltaColorClass(diff, positiveIsGood)}>
        {diff > 0.01 ? '+' : ''}
        {formatPhp(diff)}
      </span>
    );
  };

  const renderPercentDeltaCell = (current: number, prior: number | null, positiveIsGood: boolean) => {
    if (prior === null) return <span className="text-slate-400">—</span>;
    const diff = current - prior;
    const pct = Math.abs(prior) > 0.01 ? (diff / Math.abs(prior)) * 100 : 0;
    return (
      <span className={getDeltaColorClass(diff, positiveIsGood)}>
        {diff > 0.01 ? '+' : ''}
        {pct.toFixed(1)}%
      </span>
    );
  };

  const renderVarianceCell = (current: number, prior: number | null, positiveIsGood: boolean) => {
    if (prior === null) {
      return <span className="text-slate-400">—</span>;
    }
    if (varianceMode === 'prior') {
      return <span className="text-slate-600 dark:text-slate-300">{formatPhp(prior)}</span>;
    }
    if (varianceMode === 'percent') {
      return renderPercentDeltaCell(current, prior, positiveIsGood);
    }
    return renderPesoDeltaCell(current, prior, positiveIsGood);
  };

  const currentShortLabel = formatShortMonth(report.period, report.label);
  const compHeaderLabel = baselineReport ? priorLabel : 'N/A';

  const varianceColHeader =
    varianceMode === 'prior'
      ? `Prior (${priorLabel})`
      : varianceMode === 'percent'
      ? `% vs ${priorLabel}`
      : `₱ vs ${priorLabel}`;

  return (
    <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
      {/* Sub-Tab Bar */}
      <div className="px-5 pt-3 rounded-t-xl border-b border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/30 flex items-center justify-between gap-4 flex-wrap">
        <div
          role="tablist"
          aria-label="Monthly report details"
          className="flex items-center gap-1 overflow-x-auto"
        >
          <button
            type="button"
            role="tab"
            id="tab-statements"
            aria-selected={activeTab === 'statements'}
            onClick={() => setActiveTab('statements')}
            className={`relative flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-t-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006784] dark:focus-visible:outline-teal-400 ${
              activeTab === 'statements'
                ? 'text-[#006784] dark:text-teal-300 border-b-2 border-[#006784] dark:border-teal-400 bg-white/80 dark:bg-slate-900/60'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 border-b-2 border-transparent'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            Financial Statements
          </button>

          <button
            type="button"
            role="tab"
            id="tab-ledgers"
            aria-selected={activeTab === 'ledgers'}
            onClick={() => setActiveTab('ledgers')}
            className={`relative flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-t-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006784] dark:focus-visible:outline-teal-400 ${
              activeTab === 'ledgers'
                ? 'text-[#006784] dark:text-teal-300 border-b-2 border-[#006784] dark:border-teal-400 bg-white/80 dark:bg-slate-900/60'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 border-b-2 border-transparent'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            Trial Balance
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {report.subsidiary_ledgers.length}
            </span>
          </button>

          {hasMinutes && (
            <button
              type="button"
              role="tab"
              id="tab-minutes"
              aria-selected={activeTab === 'minutes'}
              onClick={() => setActiveTab('minutes')}
              className={`relative flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-t-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006784] dark:focus-visible:outline-teal-400 ${
                activeTab === 'minutes'
                  ? 'text-[#006784] dark:text-teal-300 border-b-2 border-[#006784] dark:border-teal-400 bg-white/80 dark:bg-slate-900/60'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 border-b-2 border-transparent'
              }`}
            >
              <Users className="w-4 h-4" />
              Minutes &amp; Action Items
            </button>
          )}
        </div>

        {/* Live Accounting Balance Indicator */}
        <div className="pb-2 flex items-center gap-2">
          {validation.all_passed ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Books Balanced
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
              <AlertTriangle className="w-3.5 h-3.5" />
              Balance Variance Detected
            </span>
          )}
        </div>
      </div>

      {/* PANEL 1: FINANCIAL STATEMENTS */}
      {activeTab === 'statements' && (
        <div role="tabpanel" aria-labelledby="tab-statements" className="p-5 space-y-5">
          {/* Interactive Financial Statements Filters & Comparables Toolbar */}
          <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-2.5 min-w-0">
            {/* Top Toolbar Row: Search + Filter Toggles (left) & Compare Periods (right) */}
            <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                <div className="relative flex-1 min-w-44 sm:min-w-52 max-w-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={stmtSearch}
                    onChange={(e) => setStmtSearch(e.target.value)}
                    placeholder="Filter account name..."
                    aria-label="Filter financial statement line items"
                    className={`min-h-11 sm:min-h-0 sm:h-8 w-full pl-8 pr-2.5 rounded-lg text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus-visible:border-[#006784] focus-visible:ring-2 focus-visible:ring-[#006784]/25 ${TOOLBAR_MOTION_CLASS}`}
                  />
                </div>

                <button
                  type="button"
                  aria-pressed={hideZeroLines}
                  onClick={() => setHideZeroLines((v) => !v)}
                  className={`inline-flex items-center gap-1.5 min-h-11 sm:min-h-0 sm:h-8 px-2.5 rounded-lg text-xs font-semibold border whitespace-nowrap cursor-pointer ${TOOLBAR_MOTION_CLASS} ${
                    hideZeroLines
                      ? 'bg-teal-50 dark:bg-teal-950/60 text-[#00556E] dark:text-teal-200 border-[#006784]/55 dark:border-teal-400/50 shadow-xs'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {hideZeroLines && (
                    <Check className="w-3.5 h-3.5 text-[#006784] dark:text-teal-300 shrink-0" strokeWidth={2.5} />
                  )}
                  <span>Hide ₱0.00 Rows</span>
                </button>

                <button
                  type="button"
                  aria-pressed={!compactCols}
                  onClick={() => setCompactCols((v) => !v)}
                  title="Toggle Side-by-Side comparison columns vs. compact single-variance view"
                  className={`inline-flex items-center gap-1.5 min-h-11 sm:min-h-0 sm:h-8 px-2.5 rounded-lg text-xs font-semibold border whitespace-nowrap cursor-pointer ${TOOLBAR_MOTION_CLASS} ${
                    !compactCols
                      ? 'bg-teal-50 dark:bg-teal-950/60 text-[#00556E] dark:text-teal-200 border-[#006784]/55 dark:border-teal-400/50 shadow-xs'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {!compactCols && (
                    <Check className="w-3.5 h-3.5 text-[#006784] dark:text-teal-300 shrink-0" strokeWidth={2.5} />
                  )}
                  <span>Side-by-Side</span>
                </button>
              </div>

              {onOpenMultiMonthCompare && allReports.length >= 2 && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenMultiMonthCompare(
                      mapStatementFilterToMultiMonthSection(stmtSectionFilter)
                    )
                  }
                  className={`ml-auto shrink-0 inline-flex items-center gap-1.5 min-h-11 sm:min-h-0 sm:h-8 px-3.5 rounded-lg text-xs font-semibold bg-[#006784] hover:bg-[#004E64] text-white shadow-xs whitespace-nowrap cursor-pointer ${TOOLBAR_MOTION_CLASS}`}
                >
                  <GitCompare className="w-3.5 h-3.5" />
                  <span>Compare Periods</span>
                </button>
              )}
            </div>

            {/* Bottom Row: Statement Filter Pills (left) & Compact Variance Toggles (right) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/60 min-w-0">
              <div
                className="flex flex-wrap items-center gap-1.5 min-w-0"
                role="tablist"
                aria-label="Statement section filter"
              >
                {(
                  [
                    'All',
                    'Revenues',
                    'Operating Expenses',
                    'Gen & Admin',
                    'Assets',
                    'Equity & Liabilities',
                    'Cash Flows',
                  ] as StatementSectionFilter[]
                ).map((pill) => {
                  const active = stmtSectionFilter === pill;
                  return (
                    <button
                      key={pill}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setStmtSectionFilter(pill)}
                      className={`min-h-11 sm:min-h-0 sm:h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${TOOLBAR_MOTION_CLASS} ${
                        active
                          ? 'bg-[#006784] text-white shadow-xs ring-1 ring-[#006784]'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {pill}
                    </button>
                  );
                })}
              </div>

              {compactCols && (
                <div
                  role="group"
                  aria-label="Compact variance display mode"
                  className="ml-auto inline-flex flex-wrap rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700 shrink-0"
                >
                  {(
                    [
                      ['amount', '₱ Variance'],
                      ['percent', '% Variance'],
                      ['prior', 'Show Prior'],
                    ] as [VarianceDisplayMode, string][]
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={varianceMode === mode}
                      onClick={() => setVarianceMode(mode)}
                      className={`min-h-9 sm:min-h-0 px-2.5 py-1 sm:py-0.5 rounded-md text-[11px] font-semibold cursor-pointer ${TOOLBAR_MOTION_CLASS} ${
                        varianceMode === mode
                          ? 'bg-white dark:bg-slate-900 text-[#006784] dark:text-teal-300 shadow-xs'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {(showPerformanceCard || showPositionCard) && (
          <div
            className={
              compactCols && showPerformanceCard && showPositionCard
                ? 'grid grid-cols-1 xl:grid-cols-12 gap-6'
                : 'space-y-6'
            }
          >
            {/* Statement of Financial Performance */}
            {showPerformanceCard && (
              <div
                id="sbu-performance-statement"
                className={`${compactCols && showPositionCard ? 'xl:col-span-7' : ''} space-y-3 scroll-mt-4`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h4
                    id="perf-stmt-caption"
                    className="font-display text-sm font-semibold text-slate-900 dark:text-white"
                  >
                    Statement of Financial Performance ({report.label})
                  </h4>
                  {excludeNea && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/20">
                      NEA Grants Excluded
                    </span>
                  )}
                </div>

                <TableContainer
                  noVerticalScroll
                  tabIndex={0}
                  role="region"
                  aria-labelledby="perf-stmt-caption"
                >
                  <table className="w-full text-left text-xs">
                    <TableThead>
                      <tr>
                        <th className="py-2.5 px-3">Account Line Item</th>
                        {compactCols ? (
                          <>
                            <th className="py-2.5 px-3 text-right">Monthly Actual</th>
                            <th className="py-2.5 px-3 text-right whitespace-nowrap">
                              {varianceColHeader}
                            </th>
                          </>
                        ) : (
                          <>
                            <th className="py-2.5 px-3 text-right whitespace-nowrap">
                              Current ({currentShortLabel})
                            </th>
                            <th className="py-2.5 px-3 text-right whitespace-nowrap">
                              Comparable ({compHeaderLabel})
                            </th>
                            <th className="py-2.5 px-3 text-right whitespace-nowrap">
                              ₱ Variance
                            </th>
                            <th className="py-2.5 px-3 text-right whitespace-nowrap">
                              % Variance
                            </th>
                          </>
                        )}
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">To Date (YTD)</th>
                      </tr>
                    </TableThead>
                    <tbody className={TABLE_BODY_CLASS}>
                      {visiblePerformanceRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={compactCols ? 4 : 6}
                            className="py-6 px-3 text-center text-xs text-slate-400"
                          >
                            No performance accounts match the current filter criteria.
                          </td>
                        </tr>
                      ) : (
                        visiblePerformanceRows.map((row) => (
                          <tr
                            key={row.key}
                            onClick={() => setDrilldownKey(row.key)}
                            {...getClickableRowProps(() => setDrilldownKey(row.key))}
                            className={`group cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400 transition-colors ${
                              row.kind === 'total'
                                ? 'bg-teal-50/70 dark:bg-teal-950/30 font-bold hover:bg-teal-100/70 dark:hover:bg-teal-950/50'
                                : row.kind === 'subtotal'
                                ? 'bg-slate-50/90 dark:bg-slate-800/50 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800/80'
                                : row.kind === 'nea'
                                ? 'bg-amber-50/30 dark:bg-amber-950/10 text-slate-600 dark:text-slate-300 hover:bg-amber-50/60 dark:hover:bg-amber-950/20'
                                : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/50'
                            }`}
                          >
                            <td className="py-2 px-3 text-slate-800 dark:text-slate-200">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDrilldownKey(row.key);
                                }}
                                className="inline-flex items-center gap-1.5 text-left group-hover:text-[#006784] dark:group-hover:text-teal-300 cursor-pointer"
                              >
                                <span>{row.label}</span>
                                <ChevronRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                              </button>
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                              {formatPhp(row.actual)}
                            </td>
                            {compactCols ? (
                              <td className="py-2 px-3 text-right font-mono tabular-nums">
                                {renderVarianceCell(row.actual, row.priorActual, row.positiveIsGood)}
                              </td>
                            ) : (
                              <>
                                <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                  {row.priorActual !== null ? formatPhp(row.priorActual) : '—'}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums">
                                  {renderPesoDeltaCell(row.actual, row.priorActual, row.positiveIsGood)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums">
                                  {renderPercentDeltaCell(row.actual, row.priorActual, row.positiveIsGood)}
                                </td>
                              </>
                            )}
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                              {formatPhp(row.toDate)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </TableContainer>
              </div>
            )}

            {/* Statement of Financial Position + Signatories */}
            <div
              className={`${
                compactCols && showPerformanceCard && showPositionCard ? 'xl:col-span-5' : ''
              } space-y-5`}
            >
              {showPositionCard && (
                <div className="space-y-3">
                  <h4
                    id="pos-stmt-caption"
                    className="font-display text-sm font-semibold text-slate-900 dark:text-white"
                  >
                    Statement of Financial Position
                  </h4>
                  <TableContainer
                    noVerticalScroll
                    tabIndex={0}
                    role="region"
                    aria-labelledby="pos-stmt-caption"
                  >
                    <table className="w-full text-left text-xs">
                      <TableThead>
                        <tr>
                          <th className="py-2.5 px-3">Balance Sheet Account</th>
                          {compactCols ? (
                            <>
                              <th className="py-2.5 px-3 text-right">Balance (₱)</th>
                              <th className="py-2.5 px-3 text-right whitespace-nowrap">
                                {varianceColHeader}
                              </th>
                            </>
                          ) : (
                            <>
                              <th className="py-2.5 px-3 text-right whitespace-nowrap">
                                Current ({currentShortLabel})
                              </th>
                              <th className="py-2.5 px-3 text-right whitespace-nowrap">
                                Comparable ({compHeaderLabel})
                              </th>
                              <th className="py-2.5 px-3 text-right whitespace-nowrap">
                                ₱ Variance
                              </th>
                              <th className="py-2.5 px-3 text-right whitespace-nowrap">
                                % Variance
                              </th>
                            </>
                          )}
                        </tr>
                      </TableThead>
                      <tbody className={TABLE_BODY_CLASS}>
                        {visiblePositionRows.length === 0 ? (
                          <tr>
                            <td
                              colSpan={compactCols ? 3 : 5}
                              className="py-6 px-3 text-center text-xs text-slate-400"
                            >
                              No balance sheet accounts match the current filter criteria.
                            </td>
                          </tr>
                        ) : (
                          visiblePositionRows.map((item) => (
                            <tr
                              key={item.key}
                              onClick={() => setDrilldownKey(item.key)}
                              {...getClickableRowProps(() => setDrilldownKey(item.key))}
                              className={`group cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400 transition-colors ${
                                item.kind === 'total'
                                  ? 'bg-teal-50/70 dark:bg-teal-950/30 font-bold hover:bg-teal-100/70 dark:hover:bg-teal-950/50'
                                  : 'hover:bg-teal-50/40 dark:hover:bg-slate-800/40'
                              }`}
                            >
                              <td className="py-2 px-3 text-slate-700 dark:text-slate-300">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDrilldownKey(item.key);
                                  }}
                                  className="inline-flex items-center gap-1.5 text-left group-hover:text-[#006784] dark:group-hover:text-teal-300 cursor-pointer"
                                >
                                  <span>{item.label}</span>
                                  <ChevronRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                                </button>
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                                {formatPhp(item.val)}
                              </td>
                              {compactCols ? (
                                <td className="py-2 px-3 text-right font-mono tabular-nums">
                                  {renderVarianceCell(item.val, item.prior, item.positiveIsGood)}
                                </td>
                              ) : (
                                <>
                                  <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                    {item.prior !== null ? formatPhp(item.prior) : '—'}
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono tabular-nums">
                                    {renderPesoDeltaCell(item.val, item.prior, item.positiveIsGood)}
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono tabular-nums">
                                    {renderPercentDeltaCell(item.val, item.prior, item.positiveIsGood)}
                                  </td>
                                </>
                              )}
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </TableContainer>
                </div>
              )}
            </div>
          </div>
          )}

          {/* Cash Flows COB vs Actual Table */}
          {showCashFlowCard && (
          <div className="space-y-3">
            <h4 id="cashflow-stmt-caption" className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Statement of Cash Flows (COB Budget vs. Actual)
            </h4>
            <TableContainer
              noVerticalScroll
              tabIndex={0}
              role="region"
              aria-labelledby="cashflow-stmt-caption"
            >
              <table className="w-full text-left text-xs">
                <TableThead>
                  <tr>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Line Item</th>
                    <th className="py-2.5 px-3 text-right">
                      COB Budget
                    </th>
                    <th className="py-2.5 px-3 text-right">
                      Monthly Actual
                    </th>
                    <th className="py-2.5 px-3 text-right">
                      To Date
                    </th>
                    <th className="py-2.5 px-3 text-right">
                      Remaining / (Excess)
                    </th>
                    <th className="py-2.5 px-3 text-right">
                      Utilization
                    </th>
                  </tr>
                </TableThead>
                <tbody className={TABLE_BODY_CLASS}>
                  {visibleCashFlowRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-6 px-3 text-center text-xs text-slate-400"
                      >
                        No cash flow line items match the current filter criteria.
                      </td>
                    </tr>
                  ) : (
                  visibleCashFlowRows.map((line, i) => {
                    const isRev = isRevenueCobItem(line);
                    const isOver = !isRev && line.utilization_rate > 100;
                    const isTargetBeat = isRev && line.utilization_rate > 100;
                    return (
                      <tr
                        key={`${line.label}-${i}`}
                        className={
                          isOver
                            ? 'bg-rose-50/50 dark:bg-rose-950/15'
                            : isTargetBeat
                            ? 'bg-emerald-50/40 dark:bg-emerald-950/15'
                            : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/20'
                        }
                      >
                        <td className="py-2 px-3 border-b border-slate-100 dark:border-slate-800/60">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                              line.normalizedCategory === 'Receipts'
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : line.normalizedCategory === 'CapEx'
                                ? 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {line.normalizedCategory}
                          </span>
                        </td>
                        <td className="py-2 px-3 border-b border-slate-100 dark:border-slate-800/60 font-medium text-slate-800 dark:text-slate-200">
                          {line.label}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums border-b border-slate-100 dark:border-slate-800/60">
                          {formatPhp(line.cob_budget)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums border-b border-slate-100 dark:border-slate-800/60">
                          {formatPhp(line.actual)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums border-b border-slate-100 dark:border-slate-800/60 font-semibold text-slate-900 dark:text-white">
                          {formatPhp(line.to_date)}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-mono tabular-nums border-b border-slate-100 dark:border-slate-800/60 ${
                            isOver && line.excess < 0
                              ? 'text-rose-600 dark:text-rose-400 font-semibold'
                              : isTargetBeat
                              ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {formatPhp(line.excess)}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-mono tabular-nums border-b border-slate-100 dark:border-slate-800/60 font-semibold ${
                            isOver
                              ? 'text-rose-600 dark:text-rose-400'
                              : isTargetBeat
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {isTargetBeat ? `${line.utilization_rate.toFixed(1)}% of Target` : `${line.utilization_rate.toFixed(1)}%`}
                        </td>
                      </tr>
                    );
                  })
                  )}
                </tbody>
              </table>
            </TableContainer>
          </div>
          )}

          {/* Wet Signatories Card */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <PenTool className="w-3.5 h-3.5 text-[#006784] dark:text-teal-400" />
              Certified Signatories
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                  Prepared By
                </span>
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {report.signatories.prepared_by || '—'}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                  Noted By
                </span>
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {report.signatories.noted_by || '—'}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                  Approved By
                </span>
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {report.signatories.approved_by || '—'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PANEL 2: TRIAL BALANCE & SUBSIDIARY LEDGERS */}
      {activeTab === 'ledgers' && (
        <div role="tabpanel" aria-labelledby="tab-ledgers" className="p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div
              className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-thin"
              role="tablist"
              aria-label="Account type filter"
            >
              {(['All', 'Control Accounts', 'Barangay AR', 'Coordinator Advances'] as LedgerFilter[]).map((grp) => (
                <button
                  key={grp}
                  type="button"
                  role="tab"
                  aria-selected={ledgerFilter === grp}
                  onClick={() => setLedgerFilter(grp)}
                  className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006784] dark:focus-visible:outline-teal-400 ${
                    ledgerFilter === grp
                      ? 'bg-[#006784] text-white shadow-xs ring-1 ring-[#006784]'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {grp}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={ledgerSearch}
                  onChange={(e) => setLedgerSearch(e.target.value)}
                  placeholder="Search code or account title..."
                  aria-label="Filter subsidiary ledger accounts"
                  className="h-8 w-full pl-8 pr-3 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus-visible:border-[#006784] focus-visible:ring-2 focus-visible:ring-[#006784]/25"
                />
              </div>
              {onOpenMultiMonthCompare && allReports.length >= 2 && (
                <button
                  type="button"
                  onClick={() => onOpenMultiMonthCompare('Trial Balance')}
                  className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg text-xs font-semibold bg-[#006784] hover:bg-[#004E64] text-white shadow-xs whitespace-nowrap transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006784] dark:focus-visible:outline-teal-400"
                >
                  <GitCompare className="w-3.5 h-3.5" />
                  <span>Compare Periods</span>
                </button>
              )}
            </div>
          </div>

          <TableContainer
            maxHeight="max-h-[480px]"
            tabIndex={0}
            role="region"
            aria-label="Subsidiary ledger balances"
          >
            <table className="w-full text-left text-xs">
              <TableThead>
                <tr>
                  <th className="py-2.5 px-3">Acct Code</th>
                  <th className="py-2.5 px-3">Account Title</th>
                  <th className="py-2.5 px-3">Group</th>
                  <th className="py-2.5 px-3 text-right">
                    Previous Balance
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    Current Balance
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    Delta (₱)
                  </th>
                </tr>
              </TableThead>
              <tbody className={TABLE_BODY_CLASS}>
                {filteredLedgers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      No subsidiary accounts match the current filter.
                    </td>
                  </tr>
                ) : (
                  filteredLedgers.map((acct) => (
                    <tr
                      key={`${acct.code}-${acct.title}`}
                      className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30"
                    >
                      <td className="py-2.5 px-3 font-mono font-semibold text-teal-700 dark:text-teal-400 border-b border-slate-100 dark:border-slate-800/60">
                        {acct.code}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-800 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800/60">
                        {acct.title}
                      </td>
                      <td className="py-2.5 px-3 border-b border-slate-100 dark:border-slate-800/60">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                            acct.group === 'Barangay AR'
                              ? 'bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/20'
                              : acct.group === 'Coordinator Advances'
                              ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {acct.group}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800/60">
                        {formatPhp(acct.previous_balance)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800/60">
                        {formatPhp(acct.current_balance)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold border-b border-slate-100 dark:border-slate-800/60 ${
                          acct.delta < 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : acct.delta > 0
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {acct.delta > 0 ? '+' : ''}
                        {formatPhp(acct.delta)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {filteredLedgers.length > 0 && (
                <tfoot className={TABLE_FOOT_CLASS}>
                  <tr>
                    <td colSpan={3} className="py-2.5 px-3">
                      Filtered Subtotal ({filteredLedgers.length} accounts)
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {formatPhp(ledgerTotals.previous)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatPhp(ledgerTotals.current)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                      {ledgerTotals.delta > 0 ? '+' : ''}
                      {formatPhp(ledgerTotals.delta)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </TableContainer>
        </div>
      )}

      {/* PANEL 3: MINUTES & ATTENDANCE */}
      {activeTab === 'minutes' && report.meeting_minutes && (
        <div role="tabpanel" aria-labelledby="tab-minutes" className="p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-start gap-3">
              <IconBox variant="teal">
                <Users className="w-[18px] h-[18px]" strokeWidth={1.85} />
              </IconBox>
              <div>
                <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  SBU Committee Meeting Minutes ({report.label})
                </h4>
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400 mt-1">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    {report.meeting_minutes.date}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" />
                    {report.meeting_minutes.venue}
                  </span>
                </div>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/20">
              Synced to Institutional Archive
            </span>
          </div>

          <div className="space-y-2">
            <h5 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Attendees ({report.meeting_minutes.attendees.length})
            </h5>
            <div className="flex flex-wrap gap-2">
              {report.meeting_minutes.attendees.map((person, idx) => (
                <span
                  key={`${person}-${idx}`}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                >
                  {person}
                </span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
              <h5 className="text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                Key Highlights &amp; Financial Matters
              </h5>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                {report.meeting_minutes.highlights.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h5 className="text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <ListChecks className="w-3.5 h-3.5 text-[#006784] dark:text-teal-400" />
                  Action Items &amp; Directives
                </h5>
                {report.meeting_minutes.action_items.length > 0 && (
                  <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full bg-teal-500/10 text-[#006784] dark:text-teal-300 border border-teal-500/20">
                    {report.meeting_minutes.action_items.filter((_, idx) => Boolean(checkedActions[idx])).length}/
                    {report.meeting_minutes.action_items.length} done
                  </span>
                )}
              </div>
              {report.meeting_minutes.action_items.length === 0 ? (
                <p className="text-xs text-slate-400">No pending action items recorded.</p>
              ) : (
                <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  {report.meeting_minutes.action_items.map((item, idx) => {
                    const checked = Boolean(checkedActions[idx]);
                    return (
                      <li key={idx}>
                        <label className="flex items-start gap-2.5 cursor-pointer select-none p-1.5 -mx-1.5 rounded-lg hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition-colors">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleActionItem(idx)}
                            className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-[#006784] focus:ring-[#006784] cursor-pointer"
                          />
                          <span className={checked ? 'line-through text-slate-400 dark:text-slate-500' : ''}>
                            {item}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      <AccountDrilldownModal
        drilldown={activeDrilldown}
        reportLabel={report.label}
        onClose={() => setDrilldownKey(null)}
      />
    </div>
  );
};
