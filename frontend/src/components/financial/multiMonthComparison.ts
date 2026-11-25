import {
  MonthlyReport,
  computeAdjustedTotals,
  formatShortMonth,
  isCashFlowSummaryRow,
  isEndingCashRow,
  isRevenueCobItem,
  normalizeCashFlowItems,
} from '../../types/monthlyReport';

export type MultiMonthStatementSection =
  | 'All Statements Overview'
  | 'Revenues'
  | 'Operating Expenses'
  | 'Gen & Admin'
  | 'Assets'
  | 'Equity & Liabilities'
  | 'Cash Flows'
  | 'Trial Balance';

export const MULTI_MONTH_SECTIONS: MultiMonthStatementSection[] = [
  'All Statements Overview',
  'Revenues',
  'Operating Expenses',
  'Gen & Admin',
  'Assets',
  'Equity & Liabilities',
  'Cash Flows',
  'Trial Balance',
];

export type MultiMonthChartMode = 'overview' | 'cashflow' | 'single';

export interface MultiMonthMatrixRow {
  key: string;
  label: string;
  sublabel?: string;
  kind: 'normal' | 'subtotal' | 'total' | 'nea';
  positiveIsGood: boolean | null;
  values: Record<string, number>;
  average: number;
  netChange: number;
  pctChange: number | null;
}

export interface MultiMonthChartPoint {
  reportId: string;
  period: string;
  shortLabel: string;
  primary: number;
  secondary?: number;
  tertiary?: number;
}

export interface MultiMonthComparisonDataset {
  section: MultiMonthStatementSection;
  reports: MonthlyReport[];
  isFlowSection: boolean;
  headlineLabel: string;
  headlinePositiveIsGood: boolean | null;
  cumulativeOrLatestTotal: number;
  earliestHeadlineValue: number;
  latestHeadlineValue: number;
  netVariance: number;
  pctVariance: number | null;
  peakMonth: { label: string; value: number } | null;
  lowestMonth: { label: string; value: number } | null;
  chartMode: MultiMonthChartMode;
  chartSeriesLabels: {
    primary: string;
    secondary?: string;
    tertiary?: string;
  };
  chartData: MultiMonthChartPoint[];
  rows: MultiMonthMatrixRow[];
}

export function sortReportsChronologically(reports: MonthlyReport[]): MonthlyReport[] {
  return [...reports].sort((a, b) => a.period.localeCompare(b.period));
}

export function mapStatementFilterToMultiMonthSection(
  filter?: string | null
): MultiMonthStatementSection {
  if (!filter || filter === 'All') return 'All Statements Overview';
  if (MULTI_MONTH_SECTIONS.includes(filter as MultiMonthStatementSection)) {
    return filter as MultiMonthStatementSection;
  }
  return 'All Statements Overview';
}

function summarizeCashFlowForReport(report: MonthlyReport) {
  const normalized = normalizeCashFlowItems(report.cash_flow_items);
  let totalInflows = 0;
  let totalOutflows = 0;
  let endingCash = report.position.cash_and_equivalents;

  for (const item of normalized) {
    if (isEndingCashRow(item.label)) {
      endingCash = Math.abs(item.to_date) > 0.001 ? item.to_date : item.actual;
      continue;
    }
    if (isCashFlowSummaryRow(item.label)) continue;
    const isInflow = item.section === 'INFLOWS' || isRevenueCobItem(item);
    if (isInflow) {
      totalInflows += item.actual;
    } else {
      totalOutflows += item.actual;
    }
  }

  return {
    normalized,
    totalInflows,
    totalOutflows,
    netCashFlow: totalInflows - totalOutflows,
    endingCash,
  };
}

function buildRow(
  reports: MonthlyReport[],
  spec: {
    key: string;
    label: string;
    sublabel?: string;
    kind: MultiMonthMatrixRow['kind'];
    positiveIsGood: boolean | null;
    getValue: (report: MonthlyReport) => number;
  }
): MultiMonthMatrixRow {
  const values: Record<string, number> = {};
  let sum = 0;

  for (const r of reports) {
    const val = spec.getValue(r);
    values[r.id] = val;
    sum += val;
  }

  const count = reports.length;
  const earliest = count > 0 ? values[reports[0].id] ?? 0 : 0;
  const latest = count > 0 ? values[reports[count - 1].id] ?? 0 : 0;
  const netChange = latest - earliest;
  const pctChange = Math.abs(earliest) > 0.01 ? (netChange / Math.abs(earliest)) * 100 : null;

  return {
    key: spec.key,
    label: spec.label,
    sublabel: spec.sublabel,
    kind: spec.kind,
    positiveIsGood: spec.positiveIsGood,
    values,
    average: count > 0 ? sum / count : 0,
    netChange,
    pctChange,
  };
}

export function buildMultiMonthComparisonDataset(
  selectedReports: MonthlyReport[],
  section: MultiMonthStatementSection,
  excludeNea: boolean
): MultiMonthComparisonDataset {
  const reports = sortReportsChronologically(selectedReports);
  const adjustedByReportId = new Map(
    reports.map((r) => [r.id, computeAdjustedTotals(r, excludeNea)])
  );
  const cashFlowByReportId = new Map(
    reports.map((r) => [r.id, summarizeCashFlowForReport(r)])
  );

  const getAdj = (r: MonthlyReport) => adjustedByReportId.get(r.id)!;
  const getCf = (r: MonthlyReport) => cashFlowByReportId.get(r.id)!;

  const revenueSpecs = [
    {
      key: 'load_income',
      label: 'Load Income',
      kind: 'normal' as const,
      positiveIsGood: true,
      getValue: (r: MonthlyReport) => r.performance.load_income.actual,
    },
    {
      key: 'processing_fees',
      label: 'Processing Fees',
      kind: 'normal' as const,
      positiveIsGood: true,
      getValue: (r: MonthlyReport) => r.performance.processing_fees.actual,
    },
    ...(!excludeNea
      ? [
          {
            key: 'nea_batch1_grant',
            label: 'NEA Grant: Batch 1 (Pass-Through)',
            kind: 'nea' as const,
            positiveIsGood: true,
            getValue: (r: MonthlyReport) => r.performance.nea_batch1_grant.actual,
          },
          {
            key: 'nea_batch2_grant',
            label: 'NEA Grant: Batch 2 (Pass-Through)',
            kind: 'nea' as const,
            positiveIsGood: true,
            getValue: (r: MonthlyReport) => r.performance.nea_batch2_grant.actual,
          },
        ]
      : []),
    {
      key: 'total_revenues',
      label: excludeNea ? 'Total Core Revenues (Excl. NEA)' : 'Total Revenues',
      kind: 'subtotal' as const,
      positiveIsGood: true,
      getValue: (r: MonthlyReport) => getAdj(r).revenuesActual,
    },
  ];

  const opexSpecs = [
    {
      key: 'depreciation',
      label: 'Depreciation',
      kind: 'normal' as const,
      positiveIsGood: false,
      getValue: (r: MonthlyReport) => r.performance.depreciation.actual,
    },
    {
      key: 'maintenance',
      label: 'System Maintenance & Repairs',
      kind: 'normal' as const,
      positiveIsGood: false,
      getValue: (r: MonthlyReport) => r.performance.maintenance.actual,
    },
    {
      key: 'salaries',
      label: 'Salaries & Wages',
      kind: 'normal' as const,
      positiveIsGood: false,
      getValue: (r: MonthlyReport) => r.performance.salaries.actual,
    },
    {
      key: 'travel',
      label: 'Field Travel & Transportation',
      kind: 'normal' as const,
      positiveIsGood: false,
      getValue: (r: MonthlyReport) => r.performance.travel.actual,
    },
    ...(!excludeNea
      ? [
          {
            key: 'nea_batch1_expense',
            label: 'NEA Batch 1 Project Expense',
            kind: 'nea' as const,
            positiveIsGood: false,
            getValue: (r: MonthlyReport) => r.performance.nea_batch1_expense.actual,
          },
          {
            key: 'nea_batch2_expense',
            label: 'NEA Batch 2 Project Expense',
            kind: 'nea' as const,
            positiveIsGood: false,
            getValue: (r: MonthlyReport) => r.performance.nea_batch2_expense.actual,
          },
        ]
      : []),
    {
      key: 'total_operating_expenses',
      label: excludeNea ? 'Total Operating Expenses (Excl. NEA)' : 'Total Operating Expenses',
      kind: 'subtotal' as const,
      positiveIsGood: false,
      getValue: (r: MonthlyReport) => getAdj(r).operatingExpensesActual,
    },
  ];

  const genAdminSpecs = [
    {
      key: 'misc_expense',
      label: 'Miscellaneous / Sundries Expense',
      kind: 'normal' as const,
      positiveIsGood: false,
      getValue: (r: MonthlyReport) => r.performance.misc_expense.actual,
    },
    {
      key: 'committee_honorarium',
      label: 'Committee Honorarium',
      kind: 'normal' as const,
      positiveIsGood: false,
      getValue: (r: MonthlyReport) => r.performance.committee_honorarium.actual,
    },
    {
      key: 'bonuses_incentives',
      label: 'Bonuses & Collection Incentives',
      kind: 'normal' as const,
      positiveIsGood: false,
      getValue: (r: MonthlyReport) => r.performance.bonuses_incentives.actual,
    },
    {
      key: 'office_supplies',
      label: 'Office Supplies',
      kind: 'normal' as const,
      positiveIsGood: false,
      getValue: (r: MonthlyReport) => r.performance.office_supplies.actual,
    },
    {
      key: 'total_gen_admin_expenses',
      label: 'Total General & Administrative Expenses',
      kind: 'subtotal' as const,
      positiveIsGood: false,
      getValue: (r: MonthlyReport) => getAdj(r).genAdminActual,
    },
  ];

  const assetSpecs = [
    {
      key: 'cash_and_equivalents',
      label: 'Cash & Cash Equivalents',
      kind: 'normal' as const,
      positiveIsGood: true,
      getValue: (r: MonthlyReport) => r.position.cash_and_equivalents,
    },
    {
      key: 'trade_receivables',
      label: 'Trade and other Receivables (Barangay AR)',
      kind: 'normal' as const,
      positiveIsGood: false,
      getValue: (r: MonthlyReport) => r.position.trade_receivables,
    },
    {
      key: 'advances_to_officers',
      label: 'Advances to Officers & Coordinators',
      kind: 'normal' as const,
      positiveIsGood: false,
      getValue: (r: MonthlyReport) => r.position.advances_to_officers,
    },
    {
      key: 'other_receivables',
      label: 'Other Accounts Receivable',
      kind: 'normal' as const,
      positiveIsGood: false,
      getValue: (r: MonthlyReport) => r.position.other_receivables,
    },
    {
      key: 'inventory',
      label: 'Solar Spare Parts Inventory',
      kind: 'normal' as const,
      positiveIsGood: true,
      getValue: (r: MonthlyReport) => r.position.inventory,
    },
    {
      key: 'net_ppe',
      label: 'Property, Plant and Equipment (Net PPE)',
      kind: 'normal' as const,
      positiveIsGood: true,
      getValue: (r: MonthlyReport) => r.position.net_ppe,
    },
    {
      key: 'other_current_assets',
      label: 'Other Current Assets (100-900)',
      kind: 'normal' as const,
      positiveIsGood: true,
      getValue: (r: MonthlyReport) => r.position.other_current_assets ?? 0,
    },
    {
      key: 'total_assets',
      label: 'Total Assets',
      kind: 'total' as const,
      positiveIsGood: true,
      getValue: (r: MonthlyReport) => r.position.total_assets,
    },
  ];

  const equityLiabSpecs = [
    {
      key: 'accounts_payable',
      label: 'Accounts Payable & Accrued Liabilities',
      kind: 'normal' as const,
      positiveIsGood: false,
      getValue: (r: MonthlyReport) => r.position.accounts_payable,
    },
    {
      key: 'sbu_capital',
      label: 'SBU Capital & Retained Surplus',
      kind: 'normal' as const,
      positiveIsGood: true,
      getValue: (r: MonthlyReport) => r.position.sbu_capital,
    },
    {
      key: 'membership_equities',
      label: 'Membership Equities (200-300)',
      kind: 'normal' as const,
      positiveIsGood: true,
      getValue: (r: MonthlyReport) => r.position.membership_equities ?? 0,
    },
    {
      key: 'donated_capital',
      label: 'Donated Capital (200-200)',
      kind: 'normal' as const,
      positiveIsGood: true,
      getValue: (r: MonthlyReport) => r.position.donated_capital ?? 0,
    },
    {
      key: 'total_equity_and_liabilities',
      label: 'Total Liabilities & Equity',
      kind: 'total' as const,
      positiveIsGood: null,
      getValue: (r: MonthlyReport) => r.position.total_equity_and_liabilities,
    },
  ];

  let rows: MultiMonthMatrixRow[] = [];
  let isFlowSection = true;
  let headlineLabel = 'Net Margin / Surplus';
  let headlinePositiveIsGood: boolean | null = true;
  let getHeadlineValue: (r: MonthlyReport) => number = (r) => getAdj(r).netMarginActual;
  let chartMode: MultiMonthChartMode = 'single';
  let chartSeriesLabels: MultiMonthComparisonDataset['chartSeriesLabels'] = {
    primary: headlineLabel,
  };

  if (section === 'All Statements Overview') {
    isFlowSection = true;
    headlineLabel = 'Cumulative Net Margin';
    headlinePositiveIsGood = true;
    getHeadlineValue = (r) => getAdj(r).netMarginActual;
    chartMode = 'overview';
    chartSeriesLabels = {
      primary: excludeNea ? 'Core Revenues' : 'Revenues',
      secondary: 'Total Expenses',
      tertiary: 'Net Margin',
    };
    rows = [
      buildRow(reports, revenueSpecs[0]),
      buildRow(reports, revenueSpecs[1]),
      buildRow(reports, revenueSpecs[revenueSpecs.length - 1]),
      buildRow(reports, opexSpecs[opexSpecs.length - 1]),
      buildRow(reports, {
        key: 'gross_margin',
        label: 'Gross Operating Margin',
        kind: 'subtotal',
        positiveIsGood: true,
        getValue: (r) => getAdj(r).grossMarginActual,
      }),
      buildRow(reports, genAdminSpecs[genAdminSpecs.length - 1]),
      buildRow(reports, {
        key: 'net_margin',
        label: 'Net Margin / Surplus',
        kind: 'total',
        positiveIsGood: true,
        getValue: (r) => getAdj(r).netMarginActual,
      }),
      buildRow(reports, assetSpecs[0]),
      buildRow(reports, assetSpecs[1]),
      buildRow(reports, assetSpecs[assetSpecs.length - 1]),
      buildRow(reports, equityLiabSpecs[equityLiabSpecs.length - 1]),
      buildRow(reports, {
        key: 'cf_inflows_total',
        label: 'Total Cash Inflows (Actual)',
        kind: 'normal',
        positiveIsGood: true,
        getValue: (r) => getCf(r).totalInflows,
      }),
      buildRow(reports, {
        key: 'cf_outflows_total',
        label: 'Total Cash Outflows (Actual)',
        kind: 'normal',
        positiveIsGood: false,
        getValue: (r) => getCf(r).totalOutflows,
      }),
      buildRow(reports, {
        key: 'cf_net_flow',
        label: 'Net Cash Flow (Actual)',
        kind: 'total',
        positiveIsGood: true,
        getValue: (r) => getCf(r).netCashFlow,
      }),
    ];
  } else if (section === 'Revenues') {
    isFlowSection = true;
    headlineLabel = excludeNea ? 'Core Revenues (Excl. NEA)' : 'Total Revenues';
    headlinePositiveIsGood = true;
    getHeadlineValue = (r) => getAdj(r).revenuesActual;
    chartMode = 'single';
    chartSeriesLabels = { primary: headlineLabel };
    rows = revenueSpecs.map((spec) => buildRow(reports, spec));
  } else if (section === 'Operating Expenses') {
    isFlowSection = true;
    headlineLabel = excludeNea ? 'Operating Expenses (Excl. NEA)' : 'Operating Expenses';
    headlinePositiveIsGood = false;
    getHeadlineValue = (r) => getAdj(r).operatingExpensesActual;
    chartMode = 'single';
    chartSeriesLabels = { primary: headlineLabel };
    rows = opexSpecs.map((spec) => buildRow(reports, spec));
  } else if (section === 'Gen & Admin') {
    isFlowSection = true;
    headlineLabel = 'Gen & Admin Expenses';
    headlinePositiveIsGood = false;
    getHeadlineValue = (r) => getAdj(r).genAdminActual;
    chartMode = 'single';
    chartSeriesLabels = { primary: headlineLabel };
    rows = genAdminSpecs.map((spec) => buildRow(reports, spec));
  } else if (section === 'Assets') {
    isFlowSection = false;
    headlineLabel = 'Total Assets (Latest Balance)';
    headlinePositiveIsGood = true;
    getHeadlineValue = (r) => r.position.total_assets;
    chartMode = 'single';
    chartSeriesLabels = { primary: 'Total Assets' };
    rows = assetSpecs.map((spec) => buildRow(reports, spec));
  } else if (section === 'Equity & Liabilities') {
    isFlowSection = false;
    headlineLabel = 'Liabilities & Equity (Latest)';
    headlinePositiveIsGood = null;
    getHeadlineValue = (r) => r.position.total_equity_and_liabilities;
    chartMode = 'single';
    chartSeriesLabels = { primary: 'Total Liabilities & Equity' };
    rows = equityLiabSpecs.map((spec) => buildRow(reports, spec));
  } else if (section === 'Cash Flows') {
    isFlowSection = true;
    headlineLabel = 'Net Cash Flow (Actual)';
    headlinePositiveIsGood = true;
    getHeadlineValue = (r) => getCf(r).netCashFlow;
    chartMode = 'cashflow';
    chartSeriesLabels = {
      primary: 'Cash Inflows',
      secondary: 'Cash Outflows',
      tertiary: 'Net Cash Flow',
    };

    const inflowKeys = new Map<string, string>();
    const outflowKeys = new Map<string, string>();
    for (const r of reports) {
      for (const item of getCf(r).normalized) {
        if (isEndingCashRow(item.label) || isCashFlowSummaryRow(item.label)) continue;
        const k = item.label.trim().toLowerCase();
        const isInflow = item.section === 'INFLOWS' || isRevenueCobItem(item);
        if (isInflow) {
          if (!inflowKeys.has(k)) inflowKeys.set(k, item.label.trim());
        } else if (!outflowKeys.has(k)) {
          outflowKeys.set(k, item.label.trim());
        }
      }
    }

    const inflowRows = Array.from(inflowKeys.entries()).map(([normKey, label]) =>
      buildRow(reports, {
        key: `cf-in:${normKey}`,
        label,
        sublabel: 'Cash Inflow',
        kind: 'normal',
        positiveIsGood: true,
        getValue: (r) =>
          getCf(r).normalized
            .filter(
              (item) =>
                !isCashFlowSummaryRow(item.label) &&
                !isEndingCashRow(item.label) &&
                (item.section === 'INFLOWS' || isRevenueCobItem(item)) &&
                item.label.trim().toLowerCase() === normKey
            )
            .reduce((sum, item) => sum + item.actual, 0),
      })
    );

    const outflowRows = Array.from(outflowKeys.entries()).map(([normKey, label]) =>
      buildRow(reports, {
        key: `cf-out:${normKey}`,
        label,
        sublabel: 'Cash Outflow',
        kind: 'normal',
        positiveIsGood: false,
        getValue: (r) =>
          getCf(r).normalized
            .filter(
              (item) =>
                !isCashFlowSummaryRow(item.label) &&
                !isEndingCashRow(item.label) &&
                !(item.section === 'INFLOWS' || isRevenueCobItem(item)) &&
                item.label.trim().toLowerCase() === normKey
            )
            .reduce((sum, item) => sum + item.actual, 0),
      })
    );

    rows = [
      ...inflowRows,
      buildRow(reports, {
        key: 'cf_total_inflows',
        label: 'Total Cash Inflows (Actual)',
        kind: 'subtotal',
        positiveIsGood: true,
        getValue: (r) => getCf(r).totalInflows,
      }),
      ...outflowRows,
      buildRow(reports, {
        key: 'cf_total_outflows',
        label: 'Total Cash Outflows (Actual)',
        kind: 'subtotal',
        positiveIsGood: false,
        getValue: (r) => getCf(r).totalOutflows,
      }),
      buildRow(reports, {
        key: 'cf_net_cash_flow',
        label: 'Net Cash Flow (Inflows − Outflows)',
        kind: 'total',
        positiveIsGood: true,
        getValue: (r) => getCf(r).netCashFlow,
      }),
      buildRow(reports, {
        key: 'cf_ending_cash',
        label: 'Ending Cash Balance',
        kind: 'subtotal',
        positiveIsGood: true,
        getValue: (r) => getCf(r).endingCash,
      }),
    ];
  } else {
    // Trial Balance
    isFlowSection = false;
    headlineLabel = 'Total Ledger Balances (Latest)';
    headlinePositiveIsGood = null;
    getHeadlineValue = (r) =>
      r.subsidiary_ledgers.reduce((sum, acct) => sum + acct.current_balance, 0);
    chartMode = 'single';
    chartSeriesLabels = { primary: 'Total Ledger Balances' };

    const accountMap = new Map<string, { code: string; title: string; group: string }>();
    for (const r of reports) {
      for (const acct of r.subsidiary_ledgers) {
        const key = `${acct.code.trim()}::${acct.title.trim().toLowerCase()}`;
        if (!accountMap.has(key)) {
          accountMap.set(key, {
            code: acct.code.trim(),
            title: acct.title.trim(),
            group: acct.group,
          });
        }
      }
    }

    const sortedAccounts = Array.from(accountMap.entries()).sort(([, a], [, b]) => {
      const codeCmp = a.code.localeCompare(b.code);
      return codeCmp !== 0 ? codeCmp : a.title.localeCompare(b.title);
    });

    rows = [
      ...sortedAccounts.map(([acctKey, meta]) =>
        buildRow(reports, {
          key: `tb:${acctKey}`,
          label: `${meta.code} · ${meta.title}`,
          sublabel: meta.group,
          kind: 'normal',
          positiveIsGood: null,
          getValue: (r) =>
            r.subsidiary_ledgers
              .filter(
                (a) =>
                  `${a.code.trim()}::${a.title.trim().toLowerCase()}` === acctKey
              )
              .reduce((sum, a) => sum + a.current_balance, 0),
        })
      ),
      buildRow(reports, {
        key: 'tb_total',
        label: 'Total Subsidiary Ledger Balances',
        kind: 'total',
        positiveIsGood: null,
        getValue: getHeadlineValue,
      }),
    ];
  }

  // Headline KPI & Chart Points
  const chartData: MultiMonthChartPoint[] = reports.map((r) => {
    const shortLabel = formatShortMonth(r.period, r.label);
    if (chartMode === 'overview') {
      const adj = getAdj(r);
      return {
        reportId: r.id,
        period: r.period,
        shortLabel,
        primary: Math.round(adj.revenuesActual * 100) / 100,
        secondary:
          Math.round((adj.operatingExpensesActual + adj.genAdminActual) * 100) / 100,
        tertiary: Math.round(adj.netMarginActual * 100) / 100,
      };
    }
    if (chartMode === 'cashflow') {
      const cf = getCf(r);
      return {
        reportId: r.id,
        period: r.period,
        shortLabel,
        primary: Math.round(cf.totalInflows * 100) / 100,
        secondary: Math.round(cf.totalOutflows * 100) / 100,
        tertiary: Math.round(cf.netCashFlow * 100) / 100,
      };
    }
    return {
      reportId: r.id,
      period: r.period,
      shortLabel,
      primary: Math.round(getHeadlineValue(r) * 100) / 100,
    };
  });

  const headlineSeries = reports.map((r) => ({
    label: formatShortMonth(r.period, r.label),
    value: getHeadlineValue(r),
  }));

  const cumulativeSum = headlineSeries.reduce((sum, item) => sum + item.value, 0);
  const earliestHeadlineValue = headlineSeries[0]?.value ?? 0;
  const latestHeadlineValue = headlineSeries[headlineSeries.length - 1]?.value ?? 0;
  const netVariance = latestHeadlineValue - earliestHeadlineValue;
  const pctVariance =
    Math.abs(earliestHeadlineValue) > 0.01
      ? (netVariance / Math.abs(earliestHeadlineValue)) * 100
      : null;

  let peakMonth: { label: string; value: number } | null = null;
  let lowestMonth: { label: string; value: number } | null = null;
  for (const pt of headlineSeries) {
    if (!peakMonth || pt.value > peakMonth.value) peakMonth = pt;
    if (!lowestMonth || pt.value < lowestMonth.value) lowestMonth = pt;
  }

  return {
    section,
    reports,
    isFlowSection,
    headlineLabel,
    headlinePositiveIsGood,
    cumulativeOrLatestTotal: isFlowSection ? cumulativeSum : latestHeadlineValue,
    earliestHeadlineValue,
    latestHeadlineValue,
    netVariance,
    pctVariance,
    peakMonth,
    lowestMonth,
    chartMode,
    chartSeriesLabels,
    chartData,
    rows,
  };
}
