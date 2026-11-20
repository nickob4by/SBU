export interface Signatories {
  prepared_by: string;
  noted_by: string;
  approved_by: string;
}

export interface PerformanceFigure {
  actual: number;
  to_date: number;
}

export interface FinancialPerformance {
  load_income: PerformanceFigure;
  processing_fees: PerformanceFigure;
  nea_batch1_grant: PerformanceFigure;
  nea_batch2_grant: PerformanceFigure;
  total_revenues: PerformanceFigure;
  depreciation: PerformanceFigure;
  maintenance: PerformanceFigure;
  salaries: PerformanceFigure;
  travel: PerformanceFigure;
  nea_batch1_expense: PerformanceFigure;
  nea_batch2_expense: PerformanceFigure;
  total_operating_expenses: PerformanceFigure;
  gross_margin: PerformanceFigure;
  misc_expense: PerformanceFigure;
  committee_honorarium: PerformanceFigure;
  bonuses_incentives: PerformanceFigure;
  office_supplies: PerformanceFigure;
  total_gen_admin_expenses: PerformanceFigure;
  net_margin: PerformanceFigure;
}

export interface FinancialPosition {
  cash_and_equivalents: number;
  trade_receivables: number;
  advances_to_officers: number;
  other_receivables: number;
  inventory: number;
  net_ppe: number;
  other_current_assets?: number;
  total_assets: number;
  accounts_payable: number;
  sbu_capital: number;
  membership_equities?: number;
  donated_capital?: number;
  total_equity_and_liabilities: number;
}

export interface CashFlowLine {
  category: string;
  section?: 'INFLOWS' | 'OUTFLOWS' | 'SUMMARY' | string | null;
  label: string;
  cob_budget: number;
  actual: number;
  to_date: number;
  excess: number;
  utilization_rate: number;
  prior_to_date?: number | null;
}

export type SubsidiaryGroup = 'Barangay AR' | 'Coordinator Advances' | 'Other' | string;

export interface SubsidiaryAccount {
  code: string;
  title: string;
  group: SubsidiaryGroup;
  parent_code?: string | null;
  current_balance: number;
  previous_balance: number;
  delta: number;
}

export interface MeetingRecord {
  date: string;
  venue: string;
  attendees: string[];
  highlights: string[];
  action_items: string[];
}

export interface MonthlyReport {
  id: string;
  period: string;
  label: string;
  uploaded_at: string;
  version: number;
  signatories: Signatories;
  performance: FinancialPerformance;
  position: FinancialPosition;
  cash_flow_items: CashFlowLine[];
  subsidiary_ledgers: SubsidiaryAccount[];
  meeting_minutes: MeetingRecord | null;
}

export interface AccountingCheckItem {
  key: string;
  label: string;
  passed: boolean;
  expected: number;
  actual: number;
  difference: number;
  message: string;
}

export interface AccountingValidation {
  all_passed: boolean;
  assets_balanced: boolean;
  performance_balanced: boolean;
  checks: AccountingCheckItem[];
}

export interface SheetExtractionBadge {
  sheet: string;
  found: boolean;
  rows_parsed: number;
}

export interface ExtractMonthlyReportResponse {
  report: MonthlyReport;
  validation: AccountingValidation;
  extraction_mode: 'excel_calamine' | string;
  sheets_parsed: string[];
  sheet_badges: SheetExtractionBadge[];
  warnings: string[];
}

export interface AdjustedPerformanceTotals {
  revenuesActual: number;
  revenuesToDate: number;
  operatingExpensesActual: number;
  operatingExpensesToDate: number;
  genAdminActual: number;
  genAdminToDate: number;
  totalExpensesActual: number;
  totalExpensesToDate: number;
  grossMarginActual: number;
  grossMarginToDate: number;
  netMarginActual: number;
  netMarginToDate: number;
  neaGrantsActual: number;
  neaGrantsToDate: number;
}

export function formatPhp(value: number, showDecimals = true): string {
  const safe = Number.isFinite(value) ? value : 0;
  const absFormatted = Math.abs(safe).toLocaleString('en-PH', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  });
  return safe < 0 ? `-₱${absFormatted}` : `₱${absFormatted}`;
}

export function formatShortMonth(period: string, fallbackLabel: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(period.trim());
  if (!match) return fallbackLabel;
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const idx = parseInt(match[2], 10) - 1;
  if (idx < 0 || idx > 11) return fallbackLabel;
  return `${monthNames[idx]} ${match[1]}`;
}

export function computeAdjustedTotals(
  report: MonthlyReport,
  excludeNea: boolean
): AdjustedPerformanceTotals {
  const p = report.performance;
  const neaGrantActual = excludeNea ? p.nea_batch1_grant.actual + p.nea_batch2_grant.actual : 0;
  const neaGrantToDate = excludeNea ? p.nea_batch1_grant.to_date + p.nea_batch2_grant.to_date : 0;
  const neaExpActual = excludeNea ? p.nea_batch1_expense.actual + p.nea_batch2_expense.actual : 0;
  const neaExpToDate = excludeNea ? p.nea_batch1_expense.to_date + p.nea_batch2_expense.to_date : 0;

  const revenuesActual = p.total_revenues.actual - neaGrantActual;
  const revenuesToDate = p.total_revenues.to_date - neaGrantToDate;
  const operatingExpensesActual = p.total_operating_expenses.actual - neaExpActual;
  const operatingExpensesToDate = p.total_operating_expenses.to_date - neaExpToDate;
  const genAdminActual = p.total_gen_admin_expenses.actual;
  const genAdminToDate = p.total_gen_admin_expenses.to_date;

  const totalExpensesActual = operatingExpensesActual + genAdminActual;
  const totalExpensesToDate = operatingExpensesToDate + genAdminToDate;
  const grossMarginActual = revenuesActual - operatingExpensesActual;
  const grossMarginToDate = revenuesToDate - operatingExpensesToDate;
  const netMarginActual = grossMarginActual - genAdminActual;
  const netMarginToDate = grossMarginToDate - genAdminToDate;

  return {
    revenuesActual,
    revenuesToDate,
    operatingExpensesActual,
    operatingExpensesToDate,
    genAdminActual,
    genAdminToDate,
    totalExpensesActual,
    totalExpensesToDate,
    grossMarginActual,
    grossMarginToDate,
    netMarginActual,
    netMarginToDate,
    neaGrantsActual: p.nea_batch1_grant.actual + p.nea_batch2_grant.actual,
    neaGrantsToDate: p.nea_batch1_grant.to_date + p.nea_batch2_grant.to_date,
  };
}

export function computeClientValidation(report: MonthlyReport): AccountingValidation {
  const tol = 0.01;
  const p = report.performance;
  const pos = report.position;

  const eqLiabSum =
    pos.accounts_payable +
    pos.sbu_capital +
    (pos.membership_equities ?? 0) +
    (pos.donated_capital ?? 0);
  const assetsEqLiabOk =
    Math.abs(pos.total_assets - eqLiabSum) <= tol &&
    Math.abs(pos.total_assets - pos.total_equity_and_liabilities) <= tol;

  const assetLinesSum =
    pos.cash_and_equivalents +
    pos.trade_receivables +
    pos.advances_to_officers +
    pos.other_receivables +
    pos.inventory +
    pos.net_ppe +
    (pos.other_current_assets ?? 0);
  const assetsSumOk = Math.abs(pos.total_assets - assetLinesSum) <= tol;

  const revSumActual =
    p.load_income.actual +
    p.processing_fees.actual +
    p.nea_batch1_grant.actual +
    p.nea_batch2_grant.actual;
  const opexSumActual =
    p.depreciation.actual +
    p.maintenance.actual +
    p.salaries.actual +
    p.travel.actual +
    p.nea_batch1_expense.actual +
    p.nea_batch2_expense.actual;
  const gaSumActual =
    p.misc_expense.actual +
    p.committee_honorarium.actual +
    p.bonuses_incentives.actual +
    p.office_supplies.actual;

  const expectedGrossActual = p.total_revenues.actual - p.total_operating_expenses.actual;
  const expectedNetActual = expectedGrossActual - p.total_gen_admin_expenses.actual;
  const expectedNetToDate =
    p.total_revenues.to_date -
    p.total_operating_expenses.to_date -
    p.total_gen_admin_expenses.to_date;

  const revOk = Math.abs(p.total_revenues.actual - revSumActual) <= tol;
  const opexOk = Math.abs(p.total_operating_expenses.actual - opexSumActual) <= tol;
  const gaOk = Math.abs(p.total_gen_admin_expenses.actual - gaSumActual) <= tol;
  const grossOk = Math.abs(p.gross_margin.actual - expectedGrossActual) <= tol;
  const netActualOk = Math.abs(p.net_margin.actual - expectedNetActual) <= tol;
  const netToDateOk = Math.abs(p.net_margin.to_date - expectedNetToDate) <= tol;

  const perfActualOk = revOk && opexOk && gaOk && grossOk && netActualOk;

  const checks: AccountingCheckItem[] = [
    {
      key: 'balance_sheet_eq',
      label: 'Assets = Liabilities + Equity',
      passed: assetsEqLiabOk,
      expected: eqLiabSum,
      actual: pos.total_assets,
      difference: pos.total_assets - eqLiabSum,
      message: assetsEqLiabOk
        ? 'Statement of Financial Position balances cleanly.'
        : `Variance of ${formatPhp(pos.total_assets - eqLiabSum)} between Total Assets and Liabilities + Capital.`,
    },
    {
      key: 'assets_sum',
      label: 'Asset Line Sum = Total Assets',
      passed: assetsSumOk,
      expected: assetLinesSum,
      actual: pos.total_assets,
      difference: pos.total_assets - assetLinesSum,
      message: assetsSumOk
        ? 'Asset components sum to Total Assets.'
        : `Asset components differ from Total Assets by ${formatPhp(pos.total_assets - assetLinesSum)}.`,
    },
    {
      key: 'net_margin_actual',
      label: 'Revenues − Expenses = Net Margin (Actual)',
      passed: perfActualOk,
      expected: expectedNetActual,
      actual: p.net_margin.actual,
      difference: p.net_margin.actual - expectedNetActual,
      message: perfActualOk
        ? 'Monthly revenues, expenses, and net margin reconcile.'
        : `Monthly Net Margin / subtotal variance of ${formatPhp(p.net_margin.actual - expectedNetActual)}.`,
    },
    {
      key: 'net_margin_todate',
      label: 'Revenues − Expenses = Net Margin (To Date)',
      passed: netToDateOk,
      expected: expectedNetToDate,
      actual: p.net_margin.to_date,
      difference: p.net_margin.to_date - expectedNetToDate,
      message: netToDateOk
        ? 'Cumulative To-Date revenues, expenses, and net margin reconcile.'
        : `To-Date Net Margin variance of ${formatPhp(p.net_margin.to_date - expectedNetToDate)}.`,
    },
  ];

  const endingCashCf = report.cash_flow_items.find((c) => isEndingCashRow(c.label));
  const glCash = report.subsidiary_ledgers.find((a) => a.code.trim() === '100-200');
  if (endingCashCf && glCash) {
    const cfEnd = Math.abs(endingCashCf.to_date) > 0.001 ? endingCashCf.to_date : endingCashCf.actual;
    const glDiff = cfEnd - glCash.current_balance;
    const bsDiff = cfEnd - pos.cash_and_equivalents;
    const cashOk = Math.abs(glDiff) <= tol && Math.abs(bsDiff) <= tol;
    checks.push({
      key: 'ending_cash_gl',
      label: 'Ending Cash == GL 100-200',
      passed: cashOk,
      expected: glCash.current_balance,
      actual: cfEnd,
      difference: glDiff,
      message: cashOk
        ? 'CF Ending Cash, BS Cash & Equivalents, and GL 100-200 reconcile within ₱0.01.'
        : `Ending Cash differs from GL 100-200 by ${formatPhp(glDiff)}.`,
    });
  } else if (glCash) {
    const diff = pos.cash_and_equivalents - glCash.current_balance;
    const cashOk = Math.abs(diff) <= tol;
    checks.push({
      key: 'ending_cash_gl',
      label: 'Ending Cash == GL 100-200',
      passed: cashOk,
      expected: glCash.current_balance,
      actual: pos.cash_and_equivalents,
      difference: diff,
      message: cashOk
        ? 'BS Cash & Equivalents matches GL 100-200 within ₱0.01.'
        : `Cash differs from GL 100-200 by ${formatPhp(diff)}.`,
    });
  }

  return {
    all_passed: checks.every((c) => c.passed),
    assets_balanced: assetsEqLiabOk && assetsSumOk,
    performance_balanced: perfActualOk && netToDateOk,
    checks,
  };
}

export function recalculateReportTotals(report: MonthlyReport): MonthlyReport {
  const p = report.performance;
  const totalRevActual =
    p.load_income.actual + p.processing_fees.actual + p.nea_batch1_grant.actual + p.nea_batch2_grant.actual;
  const totalRevToDate =
    p.load_income.to_date + p.processing_fees.to_date + p.nea_batch1_grant.to_date + p.nea_batch2_grant.to_date;

  const totalOpexActual =
    p.depreciation.actual +
    p.maintenance.actual +
    p.salaries.actual +
    p.travel.actual +
    p.nea_batch1_expense.actual +
    p.nea_batch2_expense.actual;
  const totalOpexToDate =
    p.depreciation.to_date +
    p.maintenance.to_date +
    p.salaries.to_date +
    p.travel.to_date +
    p.nea_batch1_expense.to_date +
    p.nea_batch2_expense.to_date;

  const grossActual = totalRevActual - totalOpexActual;
  const grossToDate = totalRevToDate - totalOpexToDate;

  const totalGaActual =
    p.misc_expense.actual +
    p.committee_honorarium.actual +
    p.bonuses_incentives.actual +
    p.office_supplies.actual;
  const totalGaToDate =
    p.misc_expense.to_date +
    p.committee_honorarium.to_date +
    p.bonuses_incentives.to_date +
    p.office_supplies.to_date;

  const netActual = grossActual - totalGaActual;
  const netToDate = grossToDate - totalGaToDate;

  const pos = report.position;
  const totalAssets =
    pos.cash_and_equivalents +
    pos.trade_receivables +
    pos.advances_to_officers +
    pos.other_receivables +
    pos.inventory +
    pos.net_ppe +
    (pos.other_current_assets ?? 0);
  const totalEqLiab =
    pos.accounts_payable +
    pos.sbu_capital +
    (pos.membership_equities ?? 0) +
    (pos.donated_capital ?? 0);

  return {
    ...report,
    performance: {
      ...p,
      total_revenues: { actual: totalRevActual, to_date: totalRevToDate },
      total_operating_expenses: { actual: totalOpexActual, to_date: totalOpexToDate },
      gross_margin: { actual: grossActual, to_date: grossToDate },
      total_gen_admin_expenses: { actual: totalGaActual, to_date: totalGaToDate },
      net_margin: { actual: netActual, to_date: netToDate },
    },
    position: {
      ...pos,
      total_assets: totalAssets,
      total_equity_and_liabilities: totalEqLiab,
    },
    cash_flow_items: report.cash_flow_items.map((line) => ({
      ...line,
      excess: line.cob_budget - line.to_date,
      utilization_rate:
        Math.abs(line.cob_budget) > 0.01
          ? Math.round((line.to_date / line.cob_budget) * 1000) / 10
          : 0,
    })),
    subsidiary_ledgers: report.subsidiary_ledgers.map((acct) => ({
      ...acct,
      delta: acct.current_balance - acct.previous_balance,
    })),
  };
}

export type NormalizedCashFlowCategory = 'Receipts' | 'Operating' | 'Admin' | 'CapEx';

/**
 * Identifies summary/subtotal/balance lines in Statement of Cash Flows that should not
 * clutter individual COB budget utilization progress cards.
 */
export function isCashFlowSummaryRow(labelOrItem: string | Pick<CashFlowLine, 'label' | 'section'>): boolean {
  if (typeof labelOrItem !== 'string') {
    if (labelOrItem.section === 'SUMMARY') return true;
    return isCashFlowSummaryRow(labelOrItem.label);
  }
  return /^(?:cash\s+for\s+operations|cash\s+for\s+capital\s+expenditures|cash\s+for\s+sinking\s+funds(?:\s*&\s*others)?|add:?\s*cash\s+balance\s+beginning|cash\s+balance,?\s*end|sub-?total|total\b|net\s+cash\s+flow)/i.test(
    labelOrItem.trim()
  );
}

export function isEndingCashRow(label: string): boolean {
  return /cash\s+balance,?\s*end/i.test(label.trim());
}

/**
 * Classifies Cash Flow items cleanly so OUTFLOWS (including SSS/PHIC/Pag-IBIG, Benefits,
 * Seminars/Trainings, Community Development, R&D, and Capital Expenditures) never stay tagged as Receipts.
 */
export function classifyCashFlowCategory(
  label: string,
  existingCategory?: string,
  inOutflowsSection = false
): NormalizedCashFlowCategory {
  const lower = label.toLowerCase();

  if (
    /\bcapex\b|capital\s+expenditure|solar\s+facility|transportation\s+equipment|office\s+equipment|equipment\s+(?:acquisition|purchase)|purchase\s+of\s+/i.test(
      lower
    )
  ) {
    return 'CapEx';
  }

  // Explicitly recognize revenue lines (including Non-Operating Revenue) BEFORE checking "operating"
  if (
    /non-?operating\s+revenue|other\s+revenue|interest\s+income|^(?:load\s+income|projected\s+sales|solar\s+load|collection\s+fee|processing\s+fee|connection\s+fee|nea\s+(?:batch|grant|subsidy)|tariff|cash\s+receipt|cash\s+sales|inflow)/i.test(
      lower
    )
  ) {
    return 'Receipts';
  }

  if (
    /salar|wages|sss|phic|philhealth|pag-?ibig|employees?\s*(?:(?:\/|&|and)\s*committee)?\s*benefits|maint|repairs|travel|field|depreciation|nea\s+batch|operating/i.test(
      lower
    )
  ) {
    return 'Operating';
  }

  if (
    /committee\s+(?:honorarium|benefits)|honorarium|bonus|incentive|seminar|training|community\s+development|research\s*(?:&|and)\s*development|\br\s*&\s*d\b|office\s+suppl|misc|institutional|sundr|utilities|representation|admin/i.test(
      lower
    )
  ) {
    return 'Admin';
  }

  if (/\bbenefits\b/i.test(lower)) {
    return 'Operating';
  }

  if (
    !inOutflowsSection &&
    existingCategory === 'Receipts' &&
    !/outflow|disbursement|expense/i.test(lower)
  ) {
    return 'Receipts';
  }

  if (existingCategory === 'Admin') return 'Admin';
  if (existingCategory === 'CapEx') return 'CapEx';
  if (existingCategory === 'Operating') return 'Operating';
  return inOutflowsSection ? 'Operating' : 'Receipts';
}

export function isRevenueCobItem(item: { category?: string; label: string }): boolean {
  if (item.category === 'Receipts') return true;
  return /\brevenue\b|interest\s+income|load\s+income|processing\s+fee|grant\s+revenue|projected\s+sales/i.test(
    item.label
  );
}

export function normalizeCashFlowItems(items: CashFlowLine[]): (CashFlowLine & { normalizedCategory: NormalizedCashFlowCategory })[] {
  let inOutflows = false;
  return items.map((item) => {
    const lower = item.label.toLowerCase();
    if (item.section === 'OUTFLOWS') {
      inOutflows = true;
    } else if (item.section === 'INFLOWS') {
      return {
        ...item,
        category: 'Receipts',
        normalizedCategory: 'Receipts',
      };
    } else if (
      /cash\s+for\s+operations|outflow|disbursement|salar|maint|travel|sss|phic|pag-?ibig|benefits|honorarium|bonus|seminar|training|community\s+dev|research|capital\s+expend/i.test(
        lower
      ) ||
      item.category === 'Operating' ||
      item.category === 'Admin' ||
      item.category === 'CapEx'
    ) {
      inOutflows = true;
    }
    const normalizedCategory = classifyCashFlowCategory(item.label, item.category, inOutflows);
    return {
      ...item,
      category: normalizedCategory,
      normalizedCategory,
    };
  });
}

export interface ReconciliationHealthSummary {
  allPassed: boolean;
  glCount: number;
  controlCount: number;
  barangayArCount: number;
  coordinatorCount: number;
  checks: AccountingCheckItem[];
}

export function computeReconciliationHealth(report: MonthlyReport): ReconciliationHealthSummary {
  const base = computeClientValidation(report);
  const pos = report.position;
  const ledgers = report.subsidiary_ledgers;

  const gl100_200 =
    ledgers.find((a) => a.code === '100-200') ||
    ledgers.find((a) => /^100-2\d{2}$/.test(a.code) && /cash\s*(?:&|and)\s*cash\s*equiv/i.test(a.title));

  const endingCashCf = report.cash_flow_items.find((c) => isEndingCashRow(c.label));
  const cfCash = endingCashCf ? Math.abs(endingCashCf.to_date || endingCashCf.actual) : pos.cash_and_equivalents;
  const expectedCash = gl100_200 ? Math.abs(gl100_200.current_balance) : cfCash;
  const actualCash = endingCashCf ? cfCash : pos.cash_and_equivalents;

  const cashDiff = actualCash - expectedCash;
  const cashCheckPassed =
    Math.abs(cashDiff) <= 0.01 &&
    (!endingCashCf || Math.abs(cfCash - pos.cash_and_equivalents) <= 0.01);

  const cashCheck: AccountingCheckItem = {
    key: 'ending_cash_gl',
    label: gl100_200 ? 'Ending Cash == GL 100-200' : 'Ending Cash = Cash Flow Ending Balance',
    passed: cashCheckPassed,
    expected: expectedCash,
    actual: actualCash,
    difference: cashDiff,
    message: gl100_200
      ? cashCheckPassed
        ? 'CF Ending Cash, BS Cash & Equivalents, and GL 100-200 reconcile within ₱0.01.'
        : `Cash differs from GL 100-200 by ${formatPhp(cashDiff)}.`
      : endingCashCf
      ? cashCheckPassed
        ? 'Position Cash matches Statement of Cash Flows ending balance within ₱0.01.'
        : `Position Cash differs from Cash Flow ending balance by ${formatPhp(cashDiff)}.`
      : 'Cash & Cash Equivalents verified against Position balance.',
  };

  const barangayArCount = ledgers.filter(
    (a) => a.group === 'Barangay AR' || (/^100-3\d{2}$/.test(a.code) && a.code !== '100-300')
  ).length;
  const coordinatorCount = ledgers.filter(
    (a) => a.group === 'Coordinator Advances' || (/^100-4\d{2}$/.test(a.code) && a.code !== '100-400')
  ).length;
  const controlCount = Math.max(0, ledgers.length - barangayArCount - coordinatorCount);

  const otherChecks = base.checks.slice(1).filter((c) => c.key !== 'ending_cash_gl');
  const checks = [base.checks[0], cashCheck, ...otherChecks];
  return {
    allPassed: checks.every((c) => c.passed),
    glCount: ledgers.length,
    controlCount,
    barangayArCount,
    coordinatorCount,
    checks,
  };
}

export interface DrilldownTrendPoint {
  period: string;
  shortMonth: string;
  reportId: string;
  primary: number;
  secondary?: number;
}

export interface AccountDrilldownSpec {
  key: string;
  title: string;
  subtitle: string;
  mode: 'position' | 'performance';
  currentValue: number;
  secondaryValue?: number;
  matchedAccounts: SubsidiaryAccount[];
  trendSeries: DrilldownTrendPoint[];
}

export function resolveAccountDrilldown(
  key: string,
  focusReport: MonthlyReport,
  allReports: MonthlyReport[],
  excludeNea: boolean
): AccountDrilldownSpec | null {
  const sortedReports = [...allReports].sort((a, b) => a.period.localeCompare(b.period));
  const ledgers = focusReport.subsidiary_ledgers;

  const filterPositionLedgers = (matcher: (a: SubsidiaryAccount) => boolean, excludeCodes: string[] = []) => {
    const subs = ledgers.filter((a) => !excludeCodes.includes(a.code) && matcher(a));
    if (subs.length > 0) return subs;
    return ledgers.filter(matcher);
  };

  const positionDefs: Record<
    string,
    {
      title: string;
      subtitle: string;
      getVal: (r: MonthlyReport) => number;
      match: (a: SubsidiaryAccount) => boolean;
      excludeControl?: string[];
    }
  > = {
    cash_and_equivalents: {
      title: 'Cash & Cash Equivalents',
      subtitle: 'GL 100-2xx Cash on Hand & Bank Depository Accounts',
      getVal: (r) => r.position.cash_and_equivalents,
      match: (a) => /^100-2\d{2}$/.test(a.code) || /cash\s+(?:in\s+bank|on\s+hand|&|and)/i.test(a.title),
    },
    trade_receivables: {
      title: 'Trade and Other Receivables (Barangay AR)',
      subtitle: 'Barangay Member-Consumer Receivable Accounts (100-3xx / 112-xx)',
      getVal: (r) => r.position.trade_receivables,
      match: (a) => a.group === 'Barangay AR' || /^100-3\d{2}$/.test(a.code) || /^112-/.test(a.code),
      excludeControl: ['100-300'],
    },
    advances_to_officers: {
      title: 'Advances to Officers & Coordinators',
      subtitle: 'Per-Coordinator Liquidatable Cash Advances (100-4xx / 115-xx)',
      getVal: (r) => r.position.advances_to_officers,
      match: (a) => a.group === 'Coordinator Advances' || /^100-4\d{2}$/.test(a.code) || /^115-/.test(a.code),
      excludeControl: ['100-400'],
    },
    other_receivables: {
      title: 'Other Accounts Receivable',
      subtitle: 'DASURECO, NEA, MENBA & Clearing Receivables (100-6xx / 118-xx)',
      getVal: (r) => r.position.other_receivables,
      match: (a) =>
        /^100-6\d{2}$/.test(a.code) ||
        /^118-/.test(a.code) ||
        (/receivable|due\s+from|menba|dasureco|nea/i.test(a.title) &&
          !a.code.startsWith('100-3') &&
          !a.code.startsWith('100-4')),
      excludeControl: ['100-600'],
    },
    inventory: {
      title: 'Solar Spare Parts Inventory',
      subtitle: 'GL Inventory & Warehouse Materials (100-7xx)',
      getVal: (r) => r.position.inventory,
      match: (a) => /^100-7\d{2}$/.test(a.code) || /inventor|spare\s+parts|materials/i.test(a.title),
    },
    net_ppe: {
      title: 'Property, Plant and Equipment (Net PPE)',
      subtitle: 'Solar Storage Facilities, Transport, Office Equipment & Accum. Depreciation (100-5xx / 500-102)',
      getVal: (r) => r.position.net_ppe,
      match: (a) =>
        /^100-5\d{2}$/.test(a.code) ||
        a.code === '500-102' ||
        /equipment|facility|depreciation|property,\s*plant/i.test(a.title),
    },
    other_current_assets: {
      title: 'Other Current Assets',
      subtitle: 'GL 100-900 Other Current Assets & Adjustments',
      getVal: (r) => r.position.other_current_assets ?? 0,
      match: (a) => a.code === '100-900' || /other\s+current\s+asset/i.test(a.title),
    },
    accounts_payable: {
      title: 'Accounts Payable & Accrued Liabilities',
      subtitle: 'GL 200-100 Trade Payables & Remittances',
      getVal: (r) => r.position.accounts_payable,
      match: (a) =>
        (a.code.startsWith('200-') && a.code !== '200-200' && a.code !== '200-300') ||
        /payable|remittance|sss|phic|pag-?ibig/i.test(a.title),
    },
    sbu_capital: {
      title: 'SBU Capital & Retained Surplus',
      subtitle: 'GL 300-100 Cooperative Equity & Net Surplus Carry-Forward',
      getVal: (r) => r.position.sbu_capital,
      match: (a) =>
        (a.code.startsWith('300-') && a.code !== '300-300') ||
        /sbu\s+capital|cooperative\s+equity|retained\s+margin|surplus/i.test(a.title),
    },
    membership_equities: {
      title: 'Membership Equities',
      subtitle: 'GL 200-300 / 300-300 Solar Member Share Capital & Equities',
      getVal: (r) => r.position.membership_equities ?? 0,
      match: (a) =>
        a.code === '200-300' ||
        a.code === '300-300' ||
        /membership\s+equit/i.test(a.title),
    },
    donated_capital: {
      title: 'Donated Capital',
      subtitle: 'GL 200-200 Donated & Grant Equity Capital',
      getVal: (r) => r.position.donated_capital ?? 0,
      match: (a) => a.code === '200-200' || /donated\s+capital/i.test(a.title),
    },
    total_assets: {
      title: 'Total Assets',
      subtitle: 'Combined Current & Non-Current SBU Asset Accounts (100-xxx)',
      getVal: (r) => r.position.total_assets,
      match: (a) => a.code.startsWith('100-') || a.code.startsWith('11'),
    },
    total_equity_and_liabilities: {
      title: 'Total Liabilities & Equity',
      subtitle: 'Combined Liabilities & Cooperative Equity Capital (200-xxx / 300-xxx)',
      getVal: (r) => r.position.total_equity_and_liabilities,
      match: (a) => a.code.startsWith('200-') || a.code.startsWith('300-'),
    },
  };

  if (key in positionDefs) {
    const def = positionDefs[key];
    return {
      key,
      title: def.title,
      subtitle: def.subtitle,
      mode: 'position',
      currentValue: def.getVal(focusReport),
      matchedAccounts: filterPositionLedgers(def.match, def.excludeControl || []),
      trendSeries: sortedReports.map((r) => ({
        period: r.period,
        shortMonth: formatShortMonth(r.period, r.label),
        reportId: r.id,
        primary: Math.round(def.getVal(r) * 100) / 100,
      })),
    };
  }

  const perfDefs: Record<
    string,
    {
      title: string;
      subtitle: string;
      getPair: (r: MonthlyReport) => PerformanceFigure;
      codes: string[];
      titleHint?: RegExp;
    }
  > = {
    load_income: {
      title: 'Load Income',
      subtitle: 'GL 400-102 Solar Tariff & Load Sales Revenue',
      getPair: (r) => r.performance.load_income,
      codes: ['400-102'],
    },
    processing_fees: {
      title: 'Processing Fees',
      subtitle: 'GL 400-104 Connection & Service Processing Fees',
      getPair: (r) => r.performance.processing_fees,
      codes: ['400-104'],
    },
    nea_batch1_grant: {
      title: 'NEA Grant — Batch 1',
      subtitle: 'NEA Batch 1 Grant Revenue Recognition',
      getPair: (r) => r.performance.nea_batch1_grant,
      codes: ['400-201', '400-202'],
      titleHint: /batch\s*1.*(?:grant|revenue)/i,
    },
    nea_batch2_grant: {
      title: 'NEA Grant — Batch 2',
      subtitle: 'NEA Batch 2 Grant Revenue Recognition',
      getPair: (r) => r.performance.nea_batch2_grant,
      codes: ['400-202', '400-203'],
      titleHint: /batch\s*2.*(?:grant|revenue)/i,
    },
    total_revenues: {
      title: excludeNea ? 'Total Core Revenues (Excl. NEA)' : 'Total Revenues',
      subtitle: 'All 400-xxx Revenue General Ledger Accounts',
      getPair: (r) => {
        const adj = computeAdjustedTotals(r, excludeNea);
        return { actual: adj.revenuesActual, to_date: adj.revenuesToDate };
      },
      codes: ['400-102', '400-104'],
      titleHint: /^400-/,
    },
    depreciation: {
      title: 'Depreciation Expense',
      subtitle: 'GL 500-102 Solar Equipment & Facility Depreciation',
      getPair: (r) => r.performance.depreciation,
      codes: ['500-102'],
    },
    maintenance: {
      title: 'System Maintenance & Repairs',
      subtitle: 'GL 500-103 Field Maintenance & Replacement Parts',
      getPair: (r) => r.performance.maintenance,
      codes: ['500-103'],
    },
    salaries: {
      title: 'Salaries & Wages',
      subtitle: 'GL 500-105 Personnel Payroll & Benefits',
      getPair: (r) => r.performance.salaries,
      codes: ['500-105'],
    },
    travel: {
      title: 'Field Travel & Transportation',
      subtitle: 'GL 500-106 Field Inspection & Coordinator Travel',
      getPair: (r) => r.performance.travel,
      codes: ['500-106'],
    },
    nea_batch1_expense: {
      title: 'NEA Batch 1 Project Expense',
      subtitle: 'Pass-Through NEA Batch 1 Project Disbursements',
      getPair: (r) => r.performance.nea_batch1_expense,
      codes: [],
      titleHint: /batch\s*1.*expense/i,
    },
    nea_batch2_expense: {
      title: 'NEA Batch 2 Project Expense',
      subtitle: 'Pass-Through NEA Batch 2 Project Disbursements',
      getPair: (r) => r.performance.nea_batch2_expense,
      codes: [],
      titleHint: /batch\s*2.*expense/i,
    },
    total_operating_expenses: {
      title: excludeNea ? 'Total Operating Expenses (Excl. NEA)' : 'Total Operating Expenses',
      subtitle: 'GL 500-1xx Direct Solar Operations Expenses',
      getPair: (r) => {
        const adj = computeAdjustedTotals(r, excludeNea);
        return { actual: adj.operatingExpensesActual, to_date: adj.operatingExpensesToDate };
      },
      codes: ['500-102', '500-103', '500-105', '500-106'],
    },
    gross_margin: {
      title: 'Gross Operating Margin',
      subtitle: 'Total Revenues less Direct Operating Expenses',
      getPair: (r) => {
        const adj = computeAdjustedTotals(r, excludeNea);
        return { actual: adj.grossMarginActual, to_date: adj.grossMarginToDate };
      },
      codes: ['400-102', '400-104', '500-102', '500-103', '500-105', '500-106'],
    },
    misc_expense: {
      title: 'Miscellaneous / Sundries Expense',
      subtitle: 'GL 500-203 Miscellaneous & Institutional Expense',
      getPair: (r) => r.performance.misc_expense,
      codes: ['500-203'],
    },
    committee_honorarium: {
      title: 'Committee Honorarium',
      subtitle: 'GL 500-204 SBU Committee Meeting Honoraria',
      getPair: (r) => r.performance.committee_honorarium,
      codes: ['500-204'],
    },
    bonuses_incentives: {
      title: 'Bonuses & Collection Incentives',
      subtitle: 'GL 500-205 Staff & Collector Performance Incentives',
      getPair: (r) => r.performance.bonuses_incentives,
      codes: ['500-205'],
    },
    office_supplies: {
      title: 'Office Supplies',
      subtitle: 'GL 500-206 Printing, Forms & Office Consumables',
      getPair: (r) => r.performance.office_supplies,
      codes: ['500-206'],
    },
    total_gen_admin_expenses: {
      title: 'Total General & Administrative Expenses',
      subtitle: 'GL 500-2xx Administrative & Governance Expenses',
      getPair: (r) => {
        const adj = computeAdjustedTotals(r, excludeNea);
        return { actual: adj.genAdminActual, to_date: adj.genAdminToDate };
      },
      codes: ['500-203', '500-204', '500-205', '500-206'],
    },
    net_margin: {
      title: 'Net Margin / Surplus',
      subtitle: 'Bottom-Line Operating & Administrative Surplus',
      getPair: (r) => {
        const adj = computeAdjustedTotals(r, excludeNea);
        return { actual: adj.netMarginActual, to_date: adj.netMarginToDate };
      },
      codes: ['400-102', '400-104', '500-102', '500-103', '500-105', '500-106', '500-203', '500-204', '500-205', '500-206'],
    },
  };

  if (key in perfDefs) {
    const def = perfDefs[key];
    const focusFig = def.getPair(focusReport);
    const matchedAccounts = ledgers.filter(
      (a) =>
        def.codes.includes(a.code) ||
        (def.titleHint ? def.titleHint.test(a.code) || def.titleHint.test(a.title) : false)
    );
    return {
      key,
      title: def.title,
      subtitle: def.subtitle,
      mode: 'performance',
      currentValue: focusFig.actual,
      secondaryValue: focusFig.to_date,
      matchedAccounts,
      trendSeries: sortedReports.map((r) => {
        const fig = def.getPair(r);
        return {
          period: r.period,
          shortMonth: formatShortMonth(r.period, r.label),
          reportId: r.id,
          primary: Math.round(fig.actual * 100) / 100,
          secondary: Math.round(fig.to_date * 100) / 100,
        };
      }),
    };
  }

  return null;
}
