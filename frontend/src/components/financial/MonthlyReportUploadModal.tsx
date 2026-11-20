import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  UploadCloud,
  FileSpreadsheet,
  X,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Calculator,
  Plus,
  Trash2,
  Save,
  Search,
} from 'lucide-react';
import {
  MonthlyReport,
  FinancialPerformance,
  CashFlowLine,
  SubsidiaryAccount,
  SheetExtractionBadge,
  computeClientValidation,
  recalculateReportTotals,
  isCashFlowSummaryRow,
  isRevenueCobItem,
  classifyCashFlowCategory,
  formatPhp,
} from '../../types/monthlyReport';
import { api } from '../../api';
import { IconBox } from '../common/IconBox';

interface MonthlyReportUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingReports: MonthlyReport[];
  onSaveSuccess: (saved: MonthlyReport) => void;
}

type VerifySection =
  | 'overview'
  | 'performance'
  | 'position'
  | 'cashflow'
  | 'ledgers'
  | 'minutes';

type LedgerSortMode = 'code_asc' | 'amount_desc' | 'amount_asc' | 'modified_first';
type CashFlowSortMode = 'default' | 'cob_desc' | 'todate_desc' | 'variance_first';

function formatCurrencyInputValue(val: number): string {
  const safe = Number.isFinite(val) ? val : 0;
  return safe.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

interface CurrencyInputProps {
  value: number;
  onChangeValue: (val: number) => void;
  className?: string;
  title?: string;
  ariaLabel?: string;
}

const CurrencyInput: React.FC<CurrencyInputProps> = ({
  value,
  onChangeValue,
  className = '',
  title,
  ariaLabel,
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const [rawText, setRawText] = useState('');

  const displayValue = isFocused ? rawText : formatCurrencyInputValue(value);

  return (
    <input
      type="text"
      inputMode="decimal"
      title={title}
      aria-label={ariaLabel}
      value={displayValue}
      onFocus={(e) => {
        setIsFocused(true);
        setRawText(value === 0 ? '' : String(value));
        const inputEl = e.currentTarget;
        requestAnimationFrame(() => inputEl.select());
      }}
      onChange={(e) => {
        const next = e.target.value;
        // Allow digits, commas, single leading minus, and decimal point
        if (/^-?[\d,]*\.?\d*$/.test(next)) {
          setRawText(next);
          if (next === '' || next === '-' || next === '.') {
            onChangeValue(0);
          } else {
            const parsed = Number(next.replace(/,/g, ''));
            if (Number.isFinite(parsed)) {
              onChangeValue(parsed);
            }
          }
        }
      }}
      onBlur={() => {
        setIsFocused(false);
        const rounded = Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
        if (rounded !== value) {
          onChangeValue(rounded);
        }
      }}
      className={`font-mono tabular-nums text-right ${className}`}
    />
  );
};

export const MonthlyReportUploadModal: React.FC<MonthlyReportUploadModalProps> = ({
  isOpen,
  onClose,
  existingReports,
  onSaveSuccess,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [step, setStep] = useState<'upload' | 'verify'>('upload');
  const [isDragging, setIsDragging] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [workbookFilename, setWorkbookFilename] = useState('');

  // Extracted draft & sheet extraction metadata
  const [draft, setDraft] = useState<MonthlyReport | null>(null);
  const [sheetBadges, setSheetBadges] = useState<SheetExtractionBadge[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [verifySection, setVerifySection] = useState<VerifySection>('overview');
  const [saveMode, setSaveMode] = useState<'overwrite' | 'version'>('overwrite');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerCategory, setLedgerCategory] = useState('All Categories');
  const [ledgerSort, setLedgerSort] = useState<LedgerSortMode>('code_asc');
  const [editedLedgerIndices, setEditedLedgerIndices] = useState<Set<number>>(new Set());
  const [cfSearch, setCfSearch] = useState('');
  const [cfCategory, setCfCategory] = useState('All');
  const [cfSort, setCfSort] = useState<CashFlowSortMode>('default');
  const [editedCashFlowIndices, setEditedCashFlowIndices] = useState<Set<number>>(new Set());

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      setStep('upload');
      setIsDragging(false);
      setIsExtracting(false);
      setExtractError(null);
      setWorkbookFilename('');
      setDraft(null);
      setSheetBadges([]);
      setWarnings([]);
      setVerifySection('overview');
      setSaveMode('overwrite');
      setIsSaving(false);
      setSaveError(null);
      setLedgerSearch('');
      setLedgerCategory('All Categories');
      setLedgerSort('code_asc');
      setEditedLedgerIndices(new Set());
      setCfSearch('');
      setCfCategory('All');
      setCfSort('default');
      setEditedCashFlowIndices(new Set());
      if (!dialog.open) {
        dialog.showModal();
      }
    } else {
      abortControllerRef.current?.abort();
      if (dialog.open) {
        dialog.close();
      }
    }
  }, [isOpen]);

  const validation = useMemo(
    () => (draft ? computeClientValidation(draft) : null),
    [draft]
  );

  const existingMatchForPeriod = useMemo(() => {
    if (!draft) return null;
    return existingReports.find((r) => r.period === draft.period) || null;
  }, [draft, existingReports]);

  const dynamicLedgerCategories = useMemo(() => {
    const base = new Set<string>(['Other']);
    if (draft) {
      for (const acct of draft.subsidiary_ledgers) {
        if (acct.group && acct.group.trim()) {
          base.add(acct.group.trim());
        }
      }
    }
    const ordered = Array.from(base).sort((a, b) => {
      if (a === 'Other') return -1;
      if (b === 'Other') return 1;
      return a.localeCompare(b);
    });
    return ['All Categories', ...ordered];
  }, [draft]);

  const visibleLedgers = useMemo(() => {
    if (!draft) return [];
    const q = ledgerSearch.trim().toLowerCase();
    const mapped = draft.subsidiary_ledgers
      .map((acct, origIdx) => ({
        acct,
        origIdx,
        isEdited: editedLedgerIndices.has(origIdx),
      }))
      .filter(({ acct }) => {
        if (ledgerCategory !== 'All Categories' && acct.group !== ledgerCategory) return false;
        if (!q) return true;
        return (
          acct.code.toLowerCase().includes(q) ||
          acct.title.toLowerCase().includes(q)
        );
      });

    return mapped.sort((a, b) => {
      if (ledgerSort === 'amount_desc') {
        return b.acct.current_balance - a.acct.current_balance;
      }
      if (ledgerSort === 'amount_asc') {
        return a.acct.current_balance - b.acct.current_balance;
      }
      if (ledgerSort === 'modified_first') {
        const aFlagged = a.isEdited || Math.abs(a.acct.delta) > 0.01 || a.acct.current_balance < 0;
        const bFlagged = b.isEdited || Math.abs(b.acct.delta) > 0.01 || b.acct.current_balance < 0;
        if (a.isEdited !== b.isEdited) return a.isEdited ? -1 : 1;
        if (aFlagged !== bFlagged) return aFlagged ? -1 : 1;
      }
      return a.acct.code.localeCompare(b.acct.code, undefined, { numeric: true });
    });
  }, [draft, ledgerSearch, ledgerCategory, ledgerSort, editedLedgerIndices]);

  const visibleLedgerSubtotal = useMemo(
    () => visibleLedgers.reduce((sum, item) => sum + item.acct.current_balance, 0),
    [visibleLedgers]
  );

  const visibleCashFlowItems = useMemo(() => {
    if (!draft) return [];
    const q = cfSearch.trim().toLowerCase();
    const mapped = draft.cash_flow_items
      .map((line, origIdx) => {
        const isSummary = line.section === 'SUMMARY' || isCashFlowSummaryRow(line);
        const normalizedCategory = isSummary
          ? 'Summary'
          : classifyCashFlowCategory(line.label, line.category, line.section === 'OUTFLOWS');
        const isOverBudget =
          !isSummary &&
          !isRevenueCobItem({ category: normalizedCategory, label: line.label }) &&
          line.cob_budget > 0.01 &&
          line.to_date > line.cob_budget;
        const overrunAmount = isSummary ? -Infinity : line.to_date - line.cob_budget;
        return {
          line,
          origIdx,
          isSummary,
          normalizedCategory,
          isOverBudget,
          overrunAmount,
          isEdited: editedCashFlowIndices.has(origIdx),
        };
      })
      .filter(({ line, isSummary, normalizedCategory }) => {
        if (cfCategory === 'Summary / Totals') {
          if (!isSummary) return false;
        } else if (cfCategory !== 'All') {
          if (isSummary) return false;
          const rawCat = line.category === 'Capital' ? 'CapEx' : line.category;
          if (normalizedCategory !== cfCategory && rawCat !== cfCategory) return false;
        }
        if (!q) return true;
        return line.label.toLowerCase().includes(q);
      });

    if (cfSort === 'default') return mapped;

    return [...mapped].sort((a, b) => {
      if (cfSort === 'cob_desc') {
        return b.line.cob_budget - a.line.cob_budget;
      }
      if (cfSort === 'todate_desc') {
        return b.line.to_date - a.line.to_date;
      }
      if (cfSort === 'variance_first') {
        if (a.isOverBudget !== b.isOverBudget) return a.isOverBudget ? -1 : 1;
        if (a.isSummary !== b.isSummary) return a.isSummary ? 1 : -1;
        if (a.isOverBudget && b.isOverBudget) {
          return b.overrunAmount - a.overrunAmount;
        }
        return (
          Math.abs(b.line.to_date - b.line.cob_budget) -
          Math.abs(a.line.to_date - a.line.cob_budget)
        );
      }
      return a.origIdx - b.origIdx;
    });
  }, [draft, cfSearch, cfCategory, cfSort, editedCashFlowIndices]);

  const processExcelFile = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setExtractError('Please select a valid Excel workbook (.xlsx).');
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setExtractError(null);
    setIsExtracting(true);
    setWorkbookFilename(file.name);

    try {
      const extracted = await api.extractMonthlyReport(file);
      if (controller.signal.aborted) return;

      setDraft(extracted.report);
      setSheetBadges(extracted.sheet_badges || []);
      setWarnings(extracted.warnings || []);
      setLedgerSearch('');
      setLedgerCategory('All Categories');
      setLedgerSort('code_asc');
      setEditedLedgerIndices(new Set());
      setCfSearch('');
      setCfCategory('All');
      setCfSort('default');
      setEditedCashFlowIndices(new Set());
      setSaveMode('overwrite');
      setStep('verify');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setExtractError(null);
      } else {
        setExtractError(
          err instanceof Error ? err.message : 'Failed to parse the uploaded .xlsx workbook.'
        );
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsExtracting(false);
    }
  };

  const handleCancelExtraction = (e: React.MouseEvent) => {
    e.stopPropagation();
    abortControllerRef.current?.abort();
    setIsExtracting(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processExcelFile(file);
  };

  const handleUpdatePerf = (
    field: keyof FinancialPerformance,
    col: 'actual' | 'to_date',
    num: number
  ) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        performance: {
          ...prev.performance,
          [field]: {
            ...prev.performance[field],
            [col]: Number.isFinite(num) ? num : 0,
          },
        },
      };
    });
  };

  const handleUpdatePos = (
    field: keyof MonthlyReport['position'],
    num: number
  ) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        position: {
          ...prev.position,
          [field]: Number.isFinite(num) ? num : 0,
        },
      };
    });
  };

  const handleRecalculate = () => {
    setDraft((prev) => (prev ? recalculateReportTotals(prev) : prev));
  };

  const handleSave = async () => {
    if (!draft || isSaving) return;
    setSaveError(null);
    setIsSaving(true);
    try {
      const res = await api.saveMonthlyReport(draft, saveMode);
      onSaveSuccess(res.report);
      onClose();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save monthly report.');
    } finally {
      setIsSaving(false);
    }
  };

  const perfFields: { key: keyof FinancialPerformance; label: string; isTotal?: boolean }[] = [
    { key: 'load_income', label: 'Load Income' },
    { key: 'processing_fees', label: 'Processing Fees' },
    { key: 'nea_batch1_grant', label: 'NEA Batch 1 Grant' },
    { key: 'nea_batch2_grant', label: 'NEA Batch 2 Grant' },
    { key: 'total_revenues', label: 'Total Revenues', isTotal: true },
    { key: 'depreciation', label: 'Depreciation' },
    { key: 'maintenance', label: 'Maintenance & Repairs' },
    { key: 'salaries', label: 'Salaries & Wages' },
    { key: 'travel', label: 'Field Travel' },
    { key: 'nea_batch1_expense', label: 'NEA Batch 1 Expense' },
    { key: 'nea_batch2_expense', label: 'NEA Batch 2 Expense' },
    { key: 'total_operating_expenses', label: 'Total Operating Expenses', isTotal: true },
    { key: 'gross_margin', label: 'Gross Margin', isTotal: true },
    { key: 'misc_expense', label: 'Misc / Sundries Expense' },
    { key: 'committee_honorarium', label: 'Committee Honorarium' },
    { key: 'bonuses_incentives', label: 'Bonuses & Incentives' },
    { key: 'office_supplies', label: 'Office Supplies' },
    { key: 'total_gen_admin_expenses', label: 'Total Gen & Admin Expenses', isTotal: true },
    { key: 'net_margin', label: 'Net Margin', isTotal: true },
  ];

  const posFields: { key: keyof MonthlyReport['position']; label: string; isTotal?: boolean }[] = [
    { key: 'cash_and_equivalents', label: 'Cash & Cash Equivalents' },
    { key: 'trade_receivables', label: 'Trade Receivables' },
    { key: 'advances_to_officers', label: 'Advances to Officers & Coordinators' },
    { key: 'other_receivables', label: 'Other Receivables' },
    { key: 'inventory', label: 'Inventory' },
    { key: 'net_ppe', label: 'Net PPE' },
    { key: 'other_current_assets', label: 'Other Current Assets (100-900)' },
    { key: 'total_assets', label: 'Total Assets', isTotal: true },
    { key: 'accounts_payable', label: 'Accounts Payable' },
    { key: 'sbu_capital', label: 'SBU Capital' },
    { key: 'membership_equities', label: 'Membership Equities (200-300)' },
    { key: 'donated_capital', label: 'Donated Capital (200-200)' },
    { key: 'total_equity_and_liabilities', label: 'Total Liabilities & Equity', isTotal: true },
  ];

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="upload-monthly-report-title"
      {...({ closedby: isExtracting || isSaving ? 'none' : 'closerequest' } as Record<string, string>)}
      onCancel={(e) => {
        if (isExtracting || isSaving) e.preventDefault();
      }}
      onClose={() => {
        if (!isExtracting && !isSaving) onClose();
      }}
      className={`m-auto w-full ${
        step === 'verify' ? 'max-w-5xl' : 'max-w-xl'
      } rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-0 text-slate-900 dark:text-slate-100 sbu-modal-enter overflow-hidden`}
    >
      <div className="flex flex-col max-h-[min(92vh,calc(92dvh/var(--app-zoom)))] overflow-hidden">
      {/* Sticky Modal Header */}
      <div className="shrink-0 px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <IconBox variant="teal">
            <FileSpreadsheet className="w-[18px] h-[18px]" strokeWidth={1.85} />
          </IconBox>
          <div className="min-w-0">
            <h3
              id="upload-monthly-report-title"
              className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate"
            >
              {step === 'upload'
                ? 'Upload Monthly Financial Report (.xlsx)'
                : `Verify Extracted Report — ${draft?.label || workbookFilename}`}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {step === 'upload'
                ? 'Parse Current TB, BS, IS, and CF worksheets directly with automatic GL reconciliation.'
                : 'Review extracted Excel statement figures, subsidiary ledgers, and add board meeting minutes.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={isExtracting || isSaving}
          aria-label="Close upload wizard"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* STEP 1: DRAG & DROP .XLSX UPLOAD */}
      {step === 'upload' && (
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-6 space-y-5">
          <div
            onDragOver={(e) => {
              if (isExtracting) return;
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              if (isExtracting) {
                e.preventDefault();
                return;
              }
              handleDrop(e);
            }}
            onClick={() => !isExtracting && fileInputRef.current?.click()}
            className={`relative rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
              isExtracting
                ? 'border-[#006784]/40 bg-teal-50/30 dark:bg-teal-950/15 cursor-default'
                : isDragging
                ? 'border-[#006784] bg-teal-50/70 dark:bg-teal-950/30 cursor-pointer'
                : 'border-slate-300 dark:border-slate-700 hover:border-[#006784] dark:hover:border-teal-500 bg-slate-50/60 dark:bg-slate-950/30 cursor-pointer'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void processExcelFile(file);
                e.target.value = '';
              }}
            />

            {isExtracting ? (
              <div className="flex flex-col items-center gap-3.5 py-3">
                <Loader2 className="w-8 h-8 text-[#006784] dark:text-teal-400 animate-spin" />
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    Parsing {workbookFilename}
                  </p>
                  <p className="text-xs font-medium text-[#006784] dark:text-teal-300">
                    Extracting Current TB, BS, IS, and CF worksheets...
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleCancelExtraction}
                  className="mt-1 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 dark:hover:bg-rose-950/30 dark:hover:text-rose-300 transition-colors cursor-pointer"
                >
                  Cancel Upload
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 py-2">
                <div className="w-12 h-12 rounded-2xl bg-teal-500/12 text-[#006784] dark:text-teal-400 flex items-center justify-center">
                  <UploadCloud className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Drag &amp; drop DASURECO SBU Monthly Report Excel Workbook
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    or click to browse · Reads Current TB, BS, IS, and CF sheets accurately
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full text-[11px] font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                  Excel Workbook · .xlsx only
                </span>
              </div>
            )}
          </div>

          {extractError && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-500/25 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{extractError}</span>
            </div>
          )}

          {/* Direct Spreadsheet Ingestion Info Card */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-4 py-3 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
            <FileSpreadsheet className="w-4 h-4 text-[#006784] dark:text-teal-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-semibold text-slate-800 dark:text-slate-100">
                Direct Workbook Ingestion
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Extracts exact cached figures from Current TB, BS, IS, and CF (ignoring Previous TB, Cash Tran, and Sheet6), cross-references GL codes, and validates ₱0.01 accounting balance checks before saving.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: FULL-WIDTH VERIFICATION SCREEN */}
      {step === 'verify' && draft && validation && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            {/* Accounting Validation Badges + Parsed Sheet Status */}
            <div className="shrink-0 p-4 border-b border-slate-200 dark:border-slate-800 space-y-2.5 bg-slate-50/60 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {validation.checks
                    .filter((c) => c.key !== 'assets_sum' && c.key !== 'net_margin_todate')
                    .map((chk) => {
                      const isBalanceSheetEq = chk.key === 'balance_sheet_eq';
                      const targetTab: VerifySection | null =
                        isBalanceSheetEq || chk.key === 'assets_sum' || chk.key === 'ending_cash_gl'
                          ? 'position'
                          : chk.key === 'net_margin_actual' || chk.key === 'net_margin_todate'
                          ? 'performance'
                          : null;

                      const pillText =
                        isBalanceSheetEq && !chk.passed
                          ? `Assets ≠ Liabilities + Equity (Off by ${formatPhp(Math.abs(chk.difference))})`
                          : chk.label;

                      if (targetTab && !chk.passed) {
                        return (
                          <button
                            key={chk.key}
                            type="button"
                            onClick={() => setVerifySection(targetTab)}
                            title={`${chk.message} Click to inspect ${targetTab === 'position' ? 'Position' : 'Performance'} tab.`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/25 transition-colors cursor-pointer font-mono tabular-nums"
                          >
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            {pillText}
                          </button>
                        );
                      }

                      return (
                        <span
                          key={chk.key}
                          title={chk.message}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                            chk.passed
                              ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                              : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30'
                          }`}
                        >
                          {chk.passed ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          )}
                          {pillText}
                        </span>
                      );
                    })}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {sheetBadges.map((badge) => (
                    <span
                      key={badge.sheet}
                      title={
                        badge.found
                          ? `${badge.sheet}: ${badge.rows_parsed} rows parsed`
                          : `${badge.sheet}: not found in workbook`
                      }
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border font-mono tabular-nums ${
                        badge.found
                          ? 'bg-teal-500/10 text-[#006784] dark:text-teal-300 border-teal-500/20'
                          : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25'
                      }`}
                    >
                      {badge.sheet} {badge.found ? '✓' : '—'}
                    </span>
                  ))}
                  <button
                    type="button"
                    onClick={handleRecalculate}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  >
                    <Calculator className="w-3.5 h-3.5 text-[#006784] dark:text-teal-400" />
                    Recalculate Totals
                  </button>
                </div>
              </div>

              {warnings.length > 0 && (
                <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300/70 dark:border-amber-700/50 text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold">Workbook Notice: </span>
                    {warnings.join(' ')}
                  </div>
                </div>
              )}

                {existingMatchForPeriod && (
                  <div className="p-2.5 rounded-lg bg-amber-50/90 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/60 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-medium">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        A report for <strong>{existingMatchForPeriod.label}</strong> ({draft.period}) already exists.
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] shrink-0">
                      <label className="inline-flex items-center gap-1 cursor-pointer">
                        <input
                          type="radio"
                          name="save_mode"
                          checked={saveMode === 'overwrite'}
                          onChange={() => setSaveMode('overwrite')}
                          className="accent-[#006784]"
                        />
                        <span>Overwrite</span>
                      </label>
                      <label className="inline-flex items-center gap-1 cursor-pointer">
                        <input
                          type="radio"
                          name="save_mode"
                          checked={saveMode === 'version'}
                          onChange={() => setSaveMode('version')}
                          className="accent-[#006784]"
                        />
                        <span>Save as New Revision</span>
                      </label>
                    </div>
                  </div>
                )}

                {/* Section Pills */}
                <div className="flex items-center gap-1 overflow-x-auto pt-1">
                  {(
                    [
                      ['overview', 'Period & Signatories'],
                      ['performance', 'Performance'],
                      ['position', 'Position'],
                      ['cashflow', 'Cash Flows'],
                      ['ledgers', 'Ledgers'],
                      ['minutes', 'Minutes'],
                    ] as [VerifySection, string][]
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setVerifySection(key)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                        verifySection === key
                          ? 'bg-[#006784] text-white'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Scrollable Form Fields */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-4">
                {verifySection === 'overview' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1 text-xs">
                        <span className="font-medium text-slate-600 dark:text-slate-300">
                          Reporting Period (YYYY-MM)
                        </span>
                        <input
                          type="text"
                          value={draft.period}
                          onChange={(e) => setDraft({ ...draft, period: e.target.value })}
                          placeholder="2026-01"
                          className="w-full px-3 py-2 rounded-lg font-mono text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                        />
                      </label>
                      <label className="space-y-1 text-xs">
                        <span className="font-medium text-slate-600 dark:text-slate-300">
                          Display Label
                        </span>
                        <input
                          type="text"
                          value={draft.label}
                          onChange={(e) => setDraft({ ...draft, label: e.target.value })}
                          placeholder="January 2026"
                          className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                        />
                      </label>
                    </div>

                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
                      <h5 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Wet Signatories
                      </h5>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <label className="space-y-1 text-xs">
                          <span className="text-slate-500">Prepared By</span>
                          <input
                            type="text"
                            value={draft.signatories.prepared_by}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                signatories: { ...draft.signatories, prepared_by: e.target.value },
                              })
                            }
                            className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                          />
                        </label>
                        <label className="space-y-1 text-xs">
                          <span className="text-slate-500">Noted By</span>
                          <input
                            type="text"
                            value={draft.signatories.noted_by}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                signatories: { ...draft.signatories, noted_by: e.target.value },
                              })
                            }
                            className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                          />
                        </label>
                        <label className="space-y-1 text-xs">
                          <span className="text-slate-500">Approved By</span>
                          <input
                            type="text"
                            value={draft.signatories.approved_by}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                signatories: { ...draft.signatories, approved_by: e.target.value },
                              })
                            }
                            className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                )}

                {verifySection === 'performance' && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-12 gap-2 text-[11px] font-semibold text-slate-500 px-2">
                      <div className="col-span-6">Line Item</div>
                      <div className="col-span-3 text-right">Monthly Actual (₱)</div>
                      <div className="col-span-3 text-right">To Date (₱)</div>
                    </div>
                    {perfFields.map((f) => (
                      <div
                        key={f.key}
                        className={`grid grid-cols-12 gap-2 items-center px-2 py-1 rounded-lg ${
                          f.isTotal ? 'bg-teal-50/60 dark:bg-teal-950/25 font-semibold' : ''
                        }`}
                      >
                        <span className="col-span-6 text-xs text-slate-700 dark:text-slate-200">
                          {f.label}
                        </span>
                        <CurrencyInput
                          ariaLabel={`${f.label} Monthly Actual`}
                          value={draft.performance[f.key].actual}
                          onChangeValue={(num) => handleUpdatePerf(f.key, 'actual', num)}
                          className="col-span-3 px-2 py-1 rounded text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                        />
                        <CurrencyInput
                          ariaLabel={`${f.label} To Date`}
                          value={draft.performance[f.key].to_date}
                          onChangeValue={(num) => handleUpdatePerf(f.key, 'to_date', num)}
                          className="col-span-3 px-2 py-1 rounded text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {verifySection === 'position' && (
                  <div className="space-y-2">
                    {posFields.map((f) => (
                      <div
                        key={f.key}
                        className={`grid grid-cols-12 gap-2 items-center px-2 py-1.5 rounded-lg ${
                          f.isTotal ? 'bg-teal-50/60 dark:bg-teal-950/25 font-semibold' : ''
                        }`}
                      >
                        <span className="col-span-7 text-xs text-slate-700 dark:text-slate-200">
                          {f.label}
                        </span>
                        <CurrencyInput
                          ariaLabel={f.label}
                          value={draft.position[f.key] ?? 0}
                          onChangeValue={(num) => handleUpdatePos(f.key, num)}
                          className="col-span-5 px-2.5 py-1.5 rounded text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                        />
                      </div>
                    ))}
                    <div className="text-[11px] text-slate-500 pt-1">
                      Difference (Assets − Liabilities &amp; Equity):{' '}
                      <span className="font-mono font-semibold">
                        {formatPhp(
                          draft.position.total_assets -
                            (draft.position.accounts_payable +
                              draft.position.sbu_capital +
                              (draft.position.membership_equities ?? 0) +
                              (draft.position.donated_capital ?? 0))
                        )}
                      </span>
                    </div>
                  </div>
                )}

                {verifySection === 'cashflow' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                          COB vs. Actual Cash Flow Items
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          Showing {visibleCashFlowItems.length} of {draft.cash_flow_items.length}{' '}
                          {draft.cash_flow_items.length === 1 ? 'line' : 'lines'}
                        </span>
                        {editedCashFlowIndices.size > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-teal-500/12 text-[#006784] dark:text-teal-300 border border-teal-500/20">
                            {editedCashFlowIndices.size} edited
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const newIdx = draft.cash_flow_items.length;
                          setDraft({
                            ...draft,
                            cash_flow_items: [
                              ...draft.cash_flow_items,
                              {
                                category: 'Admin',
                                label: 'New Line Item',
                                cob_budget: 0,
                                actual: 0,
                                to_date: 0,
                                excess: 0,
                                utilization_rate: 0,
                              },
                            ],
                          });
                          setEditedCashFlowIndices((prev) => new Set(prev).add(newIdx));
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-teal-50 dark:bg-teal-950/40 text-[#006784] dark:text-teal-300 border border-teal-500/20 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Line
                      </button>
                    </div>

                    {/* Single-Row Search, Category Filter & Sort Toolbar */}
                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                      <div className="relative flex-1 min-w-[160px]">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="search"
                          value={cfSearch}
                          onChange={(e) => setCfSearch(e.target.value)}
                          placeholder="Search cash flow line items..."
                          aria-label="Search cash flow line items"
                          className="w-full pl-8 pr-2.5 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[#006784]"
                        />
                      </div>

                      <select
                        aria-label="Filter cash flow category"
                        value={cfCategory}
                        onChange={(e) => setCfCategory(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#006784] cursor-pointer"
                      >
                        <option value="All">All</option>
                        <option value="Receipts">Receipts</option>
                        <option value="Operating">Operating</option>
                        <option value="Admin">Admin</option>
                        <option value="CapEx">CapEx</option>
                        <option value="Summary / Totals">Summary / Totals</option>
                      </select>

                      <select
                        aria-label="Sort cash flow line items"
                        value={cfSort}
                        onChange={(e) => setCfSort(e.target.value as CashFlowSortMode)}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#006784] cursor-pointer"
                      >
                        <option value="default">Default Sheet Order</option>
                        <option value="cob_desc">COB Budget (High to Low)</option>
                        <option value="todate_desc">Actual / To Date (High to Low)</option>
                        <option value="variance_first">Over-Budget / Variance First</option>
                      </select>
                    </div>

                    {/* Clean Column Header Row */}
                    {visibleCashFlowItems.length > 0 && (
                      <div className="grid grid-cols-12 gap-2 px-2.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <div className="col-span-3">Category</div>
                        <div className="col-span-4">Line Item</div>
                        <div className="col-span-2 text-right">COB Budget (₱)</div>
                        <div className="col-span-2 text-right">To Date Actual (₱)</div>
                        <div className="col-span-1" aria-hidden="true" />
                      </div>
                    )}

                    {visibleCashFlowItems.length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-400 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                        No cash flow line items match the current search or category filter.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {visibleCashFlowItems.map(({ line, origIdx, isEdited }) => {
                          const catValue = line.category === 'Capital' ? 'CapEx' : line.category;
                          return (
                            <div
                              key={origIdx}
                              className={`p-2.5 rounded-lg border grid grid-cols-12 gap-2 items-center transition-colors ${
                                isEdited
                                  ? 'border-slate-200 dark:border-slate-700 border-l-[3px] border-l-[#006784] dark:border-l-teal-400 bg-teal-50/35 dark:bg-teal-950/20'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30'
                              }`}
                            >
                              <select
                                value={catValue}
                                aria-label="Cash flow category"
                                onChange={(e) => {
                                  const next: CashFlowLine[] = [...draft.cash_flow_items];
                                  next[origIdx] = { ...line, category: e.target.value };
                                  setDraft({ ...draft, cash_flow_items: next });
                                  setEditedCashFlowIndices((prev) => new Set(prev).add(origIdx));
                                }}
                                className="col-span-3 px-2 py-1 rounded text-[11px] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                              >
                                <option value="Receipts">Receipts</option>
                                <option value="Operating">Operating</option>
                                <option value="Admin">Admin</option>
                                <option value="CapEx">CapEx</option>
                                <option value="Summary">Summary</option>
                                {catValue !== 'Receipts' &&
                                  catValue !== 'Operating' &&
                                  catValue !== 'Admin' &&
                                  catValue !== 'CapEx' &&
                                  catValue !== 'Summary' && (
                                    <option value={catValue}>{catValue}</option>
                                  )}
                              </select>
                              <input
                                type="text"
                                value={line.label}
                                aria-label="Cash flow line item"
                                onChange={(e) => {
                                  const next = [...draft.cash_flow_items];
                                  next[origIdx] = { ...line, label: e.target.value };
                                  setDraft({ ...draft, cash_flow_items: next });
                                  setEditedCashFlowIndices((prev) => new Set(prev).add(origIdx));
                                }}
                                className="col-span-4 px-2 py-1 rounded text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                              />
                              <CurrencyInput
                                value={line.cob_budget}
                                title="COB Budget"
                                ariaLabel={`${line.label} COB Budget`}
                                onChangeValue={(cob) => {
                                  const next = [...draft.cash_flow_items];
                                  next[origIdx] = {
                                    ...line,
                                    cob_budget: cob,
                                    excess: cob - line.to_date,
                                    utilization_rate:
                                      Math.abs(cob) > 0.01
                                        ? Math.round((line.to_date / cob) * 1000) / 10
                                        : 0,
                                  };
                                  setDraft({ ...draft, cash_flow_items: next });
                                  setEditedCashFlowIndices((prev) => new Set(prev).add(origIdx));
                                }}
                                className="col-span-2 px-2 py-1 rounded text-[11px] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                              />
                              <CurrencyInput
                                value={line.to_date}
                                title="To Date Actual"
                                ariaLabel={`${line.label} To Date`}
                                onChangeValue={(td) => {
                                  const next = [...draft.cash_flow_items];
                                  next[origIdx] = {
                                    ...line,
                                    to_date: td,
                                    excess: line.cob_budget - td,
                                    utilization_rate:
                                      Math.abs(line.cob_budget) > 0.01
                                        ? Math.round((td / line.cob_budget) * 1000) / 10
                                        : 0,
                                  };
                                  setDraft({ ...draft, cash_flow_items: next });
                                  setEditedCashFlowIndices((prev) => new Set(prev).add(origIdx));
                                }}
                                className="col-span-2 px-2 py-1 rounded text-[11px] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setDraft({
                                    ...draft,
                                    cash_flow_items: draft.cash_flow_items.filter(
                                      (_, i) => i !== origIdx
                                    ),
                                  });
                                  setEditedCashFlowIndices((prev) => {
                                    const next = new Set<number>();
                                    for (const idx of prev) {
                                      if (idx < origIdx) next.add(idx);
                                      else if (idx > origIdx) next.add(idx - 1);
                                    }
                                    return next;
                                  });
                                }}
                                className="col-span-1 p-1 text-slate-400 hover:text-rose-500 justify-self-center cursor-pointer"
                                aria-label="Remove cash flow line"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {verifySection === 'ledgers' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Subsidiary Ledger Accounts
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const newIdx = draft.subsidiary_ledgers.length;
                          setDraft({
                            ...draft,
                            subsidiary_ledgers: [
                              ...draft.subsidiary_ledgers,
                              {
                                code: '112-00',
                                title: 'New Account',
                                group: 'Barangay AR',
                                current_balance: 0,
                                previous_balance: 0,
                                delta: 0,
                              },
                            ],
                          });
                          setEditedLedgerIndices((prev) => new Set(prev).add(newIdx));
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-teal-50 dark:bg-teal-950/40 text-[#006784] dark:text-teal-300 border border-teal-500/20 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Account
                      </button>
                    </div>

                    {/* Single-Row Search, Category Filter & Sort Toolbar */}
                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                      <div className="relative flex-1 min-w-[160px]">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="search"
                          value={ledgerSearch}
                          onChange={(e) => setLedgerSearch(e.target.value)}
                          placeholder="Filter by code or account name..."
                          aria-label="Filter by code or account name"
                          className="w-full pl-8 pr-2.5 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[#006784]"
                        />
                      </div>

                      <select
                        aria-label="Filter by ledger category"
                        value={ledgerCategory}
                        onChange={(e) => setLedgerCategory(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#006784] cursor-pointer"
                      >
                        {dynamicLedgerCategories.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label="Sort ledger accounts"
                        value={ledgerSort}
                        onChange={(e) => setLedgerSort(e.target.value as LedgerSortMode)}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#006784] cursor-pointer"
                      >
                        <option value="code_asc">Account Code (Asc)</option>
                        <option value="amount_desc">Amount (High to Low)</option>
                        <option value="amount_asc">Amount (Low to High)</option>
                        <option value="modified_first">Modified / Flagged First</option>
                      </select>
                    </div>

                    {visibleLedgers.length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-400 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                        No ledger accounts match the current search or category filter.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {visibleLedgers.map(({ acct, origIdx, isEdited }) => (
                          <div
                            key={origIdx}
                            className={`p-2.5 rounded-lg border grid grid-cols-12 gap-2 items-center transition-colors ${
                              isEdited
                                ? 'border-slate-200 dark:border-slate-700 border-l-[3px] border-l-[#006784] dark:border-l-teal-400 bg-teal-50/35 dark:bg-teal-950/20'
                                : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30'
                            }`}
                          >
                            <input
                              type="text"
                              value={acct.code}
                              aria-label="Account Code"
                              onChange={(e) => {
                                const next: SubsidiaryAccount[] = [...draft.subsidiary_ledgers];
                                next[origIdx] = { ...acct, code: e.target.value };
                                setDraft({ ...draft, subsidiary_ledgers: next });
                                setEditedLedgerIndices((prev) => new Set(prev).add(origIdx));
                              }}
                              className="col-span-2 px-2 py-1 rounded font-mono text-[11px] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                            />
                            <input
                              type="text"
                              value={acct.title}
                              aria-label="Account Name"
                              onChange={(e) => {
                                const next = [...draft.subsidiary_ledgers];
                                next[origIdx] = { ...acct, title: e.target.value };
                                setDraft({ ...draft, subsidiary_ledgers: next });
                                setEditedLedgerIndices((prev) => new Set(prev).add(origIdx));
                              }}
                              className="col-span-4 px-2 py-1 rounded text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                            />
                            <select
                              value={acct.group}
                              aria-label="Account Category"
                              onChange={(e) => {
                                const next = [...draft.subsidiary_ledgers];
                                next[origIdx] = { ...acct, group: e.target.value };
                                setDraft({ ...draft, subsidiary_ledgers: next });
                                setEditedLedgerIndices((prev) => new Set(prev).add(origIdx));
                              }}
                              className="col-span-3 px-2 py-1 rounded text-[11px] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                            >
                              <option value="Barangay AR">Barangay AR</option>
                              <option value="Coordinator Advances">Coordinator Advances</option>
                              <option value="Other">Other</option>
                              {acct.group !== 'Barangay AR' &&
                                acct.group !== 'Coordinator Advances' &&
                                acct.group !== 'Other' && (
                                  <option value={acct.group}>{acct.group}</option>
                                )}
                            </select>
                            <CurrencyInput
                              value={acct.current_balance}
                              title="Current Balance"
                              ariaLabel={`${acct.code} Current Balance`}
                              onChangeValue={(curr) => {
                                const next = [...draft.subsidiary_ledgers];
                                next[origIdx] = {
                                  ...acct,
                                  current_balance: curr,
                                  delta: curr - acct.previous_balance,
                                };
                                setDraft({ ...draft, subsidiary_ledgers: next });
                                setEditedLedgerIndices((prev) => new Set(prev).add(origIdx));
                              }}
                              className="col-span-2 px-2 py-1 rounded text-[11px] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setDraft({
                                  ...draft,
                                  subsidiary_ledgers: draft.subsidiary_ledgers.filter(
                                    (_, i) => i !== origIdx
                                  ),
                                });
                                setEditedLedgerIndices((prev) => {
                                  const next = new Set<number>();
                                  for (const idx of prev) {
                                    if (idx < origIdx) next.add(idx);
                                    else if (idx > origIdx) next.add(idx - 1);
                                  }
                                  return next;
                                });
                              }}
                              className="col-span-1 p-1 text-slate-400 hover:text-rose-500 justify-self-center cursor-pointer"
                              aria-label="Remove subsidiary account"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Sticky Bottom Live Section Subtotal Strip */}
                    <div className="sticky -bottom-4 z-10 -mx-4 px-4 py-2.5 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                        <span className="font-semibold font-mono tabular-nums">
                          {visibleLedgers.length === draft.subsidiary_ledgers.length
                            ? `${visibleLedgers.length} ${visibleLedgers.length === 1 ? 'account' : 'accounts'}`
                            : `${visibleLedgers.length} of ${draft.subsidiary_ledgers.length} accounts`}
                        </span>
                        {editedLedgerIndices.size > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-teal-500/12 text-[#006784] dark:text-teal-300 border border-teal-500/20">
                            {editedLedgerIndices.size} edited
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Visible Subtotal
                        </span>
                        <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                          {formatPhp(visibleLedgerSubtotal)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {verifySection === 'minutes' && (
                  <div className="space-y-3">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(draft.meeting_minutes)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setDraft({
                              ...draft,
                              meeting_minutes: {
                                date: `${draft.period}-28`,
                                venue: 'DASURECO Main Boardroom, Digos City',
                                attendees: [],
                                highlights: [],
                                action_items: [],
                              },
                            });
                          } else {
                            setDraft({ ...draft, meeting_minutes: null });
                          }
                        }}
                        className="accent-[#006784]"
                      />
                      Include Meeting Minutes &amp; Attendance (syncs to Institutional Minutes)
                    </label>

                    {draft.meeting_minutes && (
                      <div className="space-y-3 pt-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <label className="space-y-1 text-xs">
                            <span className="text-slate-500">Meeting Date</span>
                            <input
                              type="date"
                              value={draft.meeting_minutes.date}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  meeting_minutes: {
                                    ...draft.meeting_minutes!,
                                    date: e.target.value,
                                  },
                                })
                              }
                              className="w-full px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                            />
                          </label>
                          <label className="space-y-1 text-xs">
                            <span className="text-slate-500">Venue</span>
                            <input
                              type="text"
                              value={draft.meeting_minutes.venue}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  meeting_minutes: {
                                    ...draft.meeting_minutes!,
                                    venue: e.target.value,
                                  },
                                })
                              }
                              className="w-full px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                            />
                          </label>
                        </div>

                        <label className="block space-y-1 text-xs">
                          <span className="text-slate-500">Attendees (comma-separated)</span>
                          <input
                            type="text"
                            value={draft.meeting_minutes.attendees.join(', ')}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                meeting_minutes: {
                                  ...draft.meeting_minutes!,
                                  attendees: e.target.value
                                    .split(',')
                                    .map((s) => s.trim())
                                    .filter(Boolean),
                                },
                              })
                            }
                            className="w-full px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                          />
                        </label>

                        <label className="block space-y-1 text-xs">
                          <span className="text-slate-500">Highlights (one per line)</span>
                          <textarea
                            rows={3}
                            value={draft.meeting_minutes.highlights.join('\n')}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                meeting_minutes: {
                                  ...draft.meeting_minutes!,
                                  highlights: e.target.value
                                    .split('\n')
                                    .map((s) => s.trim())
                                    .filter(Boolean),
                                },
                              })
                            }
                            className="w-full px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                          />
                        </label>

                        <label className="block space-y-1 text-xs">
                          <span className="text-slate-500">Action Items (one per line)</span>
                          <textarea
                            rows={3}
                            value={draft.meeting_minutes.action_items.join('\n')}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                meeting_minutes: {
                                  ...draft.meeting_minutes!,
                                  action_items: e.target.value
                                    .split('\n')
                                    .map((s) => s.trim())
                                    .filter(Boolean),
                                },
                              })
                            }
                            className="w-full px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                          />
                        </label>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

          {/* Sticky Verification Modal Footer */}
          <div className="shrink-0 px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setStep('upload')}
                disabled={isSaving}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Choose Another Workbook
              </button>
              {saveError && (
                <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                  {saveError}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#006784] hover:bg-[#004E64] disabled:opacity-50 text-white shadow-xs transition-colors cursor-pointer"
              >
                {isSaving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                {isSaving
                  ? 'Saving Report...'
                  : existingMatchForPeriod && saveMode === 'overwrite'
                  ? `Overwrite ${draft.label}`
                  : existingMatchForPeriod && saveMode === 'version'
                  ? 'Save as New Revision'
                  : 'Save Monthly Report'}
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </dialog>
  );
};
