import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  FileSpreadsheet,
  Plus,
  GitCompare,
  Trash2,
  Loader2,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  MoreVertical,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { BlankState } from '../components/BlankState';
import { IconBox } from '../components/common/IconBox';
import { RowActionMenu } from '../components/common/RowActionMenu';
import {
  RoundedSelect,
  type RoundedSelectOption,
} from '../components/common/RoundedSelect';
import { SubTab } from '../components/Sidebar';
import { api } from '../api';
import {
  MonthlyReport,
  computeReconciliationHealth,
  formatShortMonth,
} from '../types/monthlyReport';
import { MonthlyReportCharts } from '../components/financial/MonthlyReportCharts';
import { MonthlyReportSubTabs } from '../components/financial/MonthlyReportSubTabs';
import { MonthlyReportUploadModal } from '../components/financial/MonthlyReportUploadModal';
import { DeleteMonthlyReportModal } from '../components/financial/DeleteMonthlyReportModal';
import { ReconciliationHealthModal } from '../components/financial/MonthlyReportModals';
import { LoadCollectionSection } from '../components/financial/LoadCollectionSection';
import { useNotification } from '../context/NotificationContext';
import { PersonnelAccount } from '../types/auth';
import { canViewLoadCollection } from '../types/loadCollection';

interface FinancialViewProps {
  currentSubTab: SubTab;
  onSubTabChange: (sub: SubTab) => void;
  currentUser?: PersonnelAccount | null;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const DEFAULT_FALLBACK_YEAR = String(new Date().getFullYear());

export const FinancialView: React.FC<FinancialViewProps> = ({
  currentSubTab,
  currentUser,
}) => {
  const notify = useNotification();

  const [reports, setReports] = useState<MonthlyReport[]>([]);
  const [loadingReports, setLoadingReports] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // "ALL" => All Months Trend, otherwise MonthlyReport.id
  const [selectedReportId, setSelectedReportId] = useState<string>('');
  const [explicitYear, setExplicitYear] = useState<string>('');
  const [compareMode, setCompareMode] = useState(false);
  const [comparePreset, setComparePreset] = useState<'prev' | 'yoy' | 'jan' | 'custom'>('prev');
  const [compareReportId, setCompareReportId] = useState<string>('');
  const [excludeNea, setExcludeNea] = useState(false);

  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isHealthOpen, setIsHealthOpen] = useState(false);
  const [isActionsMenuOpen, setIsActionsMenuOpen] = useState(false);
  const [reportToDelete, setReportToDelete] = useState<MonthlyReport | null>(null);
  const [detailTab, setDetailTab] = useState<'statements' | 'ledgers' | 'minutes'>('statements');
  const [drilldownKey, setDrilldownKey] = useState<string | null>(null);
  const actionsMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isActionsMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (actionsMenuRef.current && !actionsMenuRef.current.contains(e.target as Node)) {
        setIsActionsMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsActionsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isActionsMenuOpen]);

  const fetchReports = useCallback(async (preferredSelectId?: string) => {
    setLoadingReports(true);
    setLoadError(null);
    try {
      const list = await api.getMonthlyReports();
      setReports(list);
      if (list.length > 0) {
        setSelectedReportId((prev) => {
          if (preferredSelectId && list.some((r) => r.id === preferredSelectId)) {
            return preferredSelectId;
          }
          if (prev === 'ALL') return 'ALL';
          if (prev && list.some((r) => r.id === prev)) return prev;
          return list[list.length - 1].id;
        });
        setCompareReportId((prev) => {
          if (prev && list.some((r) => r.id === prev)) return prev;
          return list[0].id;
        });
        if (list.length < 2) {
          setCompareMode(false);
        }
      } else {
        setSelectedReportId('');
        setCompareReportId('');
        setCompareMode(false);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load monthly reports.');
    } finally {
      setLoadingReports(false);
    }
  }, []);

  useEffect(() => {
    if (currentSubTab === 'fin-reports') {
      void fetchReports();
    }
  }, [currentSubTab, fetchReports]);

  const selectedReport = useMemo(() => {
    if (selectedReportId === 'ALL' || !selectedReportId) return null;
    return reports.find((r) => r.id === selectedReportId) || reports[reports.length - 1] || null;
  }, [reports, selectedReportId]);

  const availableYears = useMemo(() => {
    const years = Array.from(
      new Set(
        reports
          .map((r) => r.period.slice(0, 4))
          .filter((y) => /^\d{4}$/.test(y))
      )
    );
    return years.sort((a, b) => Number(b) - Number(a));
  }, [reports]);

  const activeYear = useMemo(() => {
    if (selectedReport) return selectedReport.period.slice(0, 4);
    if (explicitYear && availableYears.includes(explicitYear)) return explicitYear;
    return availableYears[0] || DEFAULT_FALLBACK_YEAR;
  }, [selectedReport, explicitYear, availableYears]);

  const monthReportMap = useMemo(() => {
    const map: Record<string, MonthlyReport | null> = {};
    for (let m = 1; m <= 12; m++) {
      const mm = String(m).padStart(2, '0');
      const targetPeriod = `${activeYear}-${mm}`;
      const matches = reports.filter((r) => r.period === targetPeriod);
      map[mm] = matches.length > 0 ? matches[matches.length - 1] : null;
    }
    return map;
  }, [reports, activeYear]);

  const activeReportIndex = useMemo(
    () => (selectedReport ? reports.findIndex((r) => r.id === selectedReport.id) : -1),
    [reports, selectedReport]
  );

  const canStepPrev =
    reports.length > 0 && (selectedReportId === 'ALL' ? true : activeReportIndex > 0);
  const canStepNext =
    reports.length > 0 &&
    (selectedReportId === 'ALL' ? true : activeReportIndex >= 0 && activeReportIndex < reports.length - 1);

  const handleStepReport = (dir: -1 | 1) => {
    if (reports.length === 0) return;
    if (selectedReportId === 'ALL' || activeReportIndex < 0) {
      const target = dir < 0 ? reports[reports.length - 1] : reports[0];
      setSelectedReportId(target.id);
      setExplicitYear(target.period.slice(0, 4));
      return;
    }
    const nextIdx = activeReportIndex + dir;
    if (nextIdx >= 0 && nextIdx < reports.length) {
      const target = reports[nextIdx];
      setSelectedReportId(target.id);
      setExplicitYear(target.period.slice(0, 4));
    }
  };

  const handleYearChange = (newYear: string) => {
    setExplicitYear(newYear);
    const inYear = reports.filter((r) => r.period.startsWith(`${newYear}-`));
    if (inYear.length > 0) {
      const currentMm = selectedReport?.period.slice(5, 7);
      const sameMonth = currentMm
        ? inYear.filter((r) => r.period.slice(5, 7) === currentMm).pop()
        : null;
      setSelectedReportId((sameMonth || inYear[inYear.length - 1]).id);
    }
  };

  const detailReport = selectedReport || reports[reports.length - 1] || null;

  const { prevMonthReport, priorYearReport, janBaselineReport } = useMemo(() => {
    if (!detailReport) {
      return { prevMonthReport: null, priorYearReport: null, janBaselineReport: null };
    }
    const idx = reports.findIndex((r) => r.id === detailReport.id);
    const prev = idx > 0 ? reports[idx - 1] : null;
    const yrStr = detailReport.period.slice(0, 4);
    const mmStr = detailReport.period.slice(5, 7);
    const yrNum = Number(yrStr);
    const yoyTarget = Number.isFinite(yrNum) ? `${yrNum - 1}-${mmStr}` : '';
    const yoyMatches = yoyTarget ? reports.filter((r) => r.period === yoyTarget) : [];
    const yoy = yoyMatches.length > 0 ? yoyMatches[yoyMatches.length - 1] : null;

    const janMatches = reports.filter(
      (r) => r.period === `${yrStr}-01` && r.id !== detailReport.id
    );
    const jan = janMatches.length > 0 ? janMatches[janMatches.length - 1] : null;
    return { prevMonthReport: prev, priorYearReport: yoy, janBaselineReport: jan };
  }, [detailReport, reports]);

  const resolvedCompareReport = useMemo(() => {
    if (!detailReport) return null;
    if (!compareMode) return prevMonthReport;
    if (comparePreset === 'yoy') return priorYearReport || prevMonthReport;
    if (comparePreset === 'jan') return janBaselineReport || prevMonthReport;
    if (comparePreset === 'prev') return prevMonthReport;
    return reports.find((r) => r.id === compareReportId) || prevMonthReport;
  }, [
    detailReport,
    compareMode,
    comparePreset,
    compareReportId,
    prevMonthReport,
    priorYearReport,
    janBaselineReport,
    reports,
  ]);

  const compareValue = useMemo(() => {
    if (!compareMode) return 'prev';
    if (comparePreset === 'yoy' && priorYearReport) return 'yoy';
    if (comparePreset === 'jan' && janBaselineReport) return 'jan';
    if (comparePreset === 'custom' && compareReportId) return compareReportId;
    return 'prev';
  }, [compareMode, comparePreset, compareReportId, priorYearReport, janBaselineReport]);

  const handleCompareChange = (val: string) => {
    if (selectedReportId === 'ALL' && reports.length > 0) {
      setSelectedReportId(reports[reports.length - 1].id);
    }
    if (val === 'prev') {
      setComparePreset('prev');
      setCompareMode(false);
      return;
    }
    if (val === 'yoy') {
      setComparePreset('yoy');
      if (priorYearReport) setCompareReportId(priorYearReport.id);
      setCompareMode(true);
      return;
    }
    if (val === 'jan') {
      setComparePreset('jan');
      if (janBaselineReport) setCompareReportId(janBaselineReport.id);
      setCompareMode(true);
      return;
    }
    setComparePreset('custom');
    setCompareReportId(val);
    setCompareMode(true);
  };

  const compareReport = compareMode ? resolvedCompareReport : null;
  const detailBaselineReport = resolvedCompareReport;

  const yearOptions: RoundedSelectOption[] = useMemo(
    () =>
      availableYears.map((yr) => {
        const count = reports.filter((r) => r.period.startsWith(`${yr}-`)).length;
        return {
          value: yr,
          label: yr,
          badge: `${count} ${count === 1 ? 'mo' : 'mos'}`,
        };
      }),
    [availableYears, reports]
  );

  const compareOptions: RoundedSelectOption[] = useMemo(() => {
    const opts: RoundedSelectOption[] = [{ value: 'prev', label: 'Previous Month' }];
    if (priorYearReport) {
      opts.push({
        value: 'yoy',
        label: 'Same Month Prior Year (YoY)',
        badge: formatShortMonth(priorYearReport.period, priorYearReport.label),
      });
    }
    if (janBaselineReport) {
      opts.push({
        value: 'jan',
        label: 'Jan Baseline',
        badge: formatShortMonth(janBaselineReport.period, janBaselineReport.label),
      });
    }
    for (const rep of reports) {
      opts.push({
        value: rep.id,
        label: `${rep.label}${rep.version > 1 ? ` (v${rep.version})` : ''}`,
        badge: formatShortMonth(rep.period, rep.label),
        group: 'Specific Month',
      });
    }
    return opts;
  }, [reports, priorYearReport, janBaselineReport]);

  const reconciliationHealth = useMemo(
    () => (detailReport ? computeReconciliationHealth(detailReport) : null),
    [detailReport]
  );

  const handleToggleCompare = () => {
    setCompareMode((prev) => {
      const next = !prev;
      if (next) {
        if (selectedReportId === 'ALL' && reports.length > 0) {
          setSelectedReportId(reports[reports.length - 1].id);
        }
        if (reports.length > 1) {
          const activeId =
            selectedReportId === 'ALL' ? reports[reports.length - 1].id : selectedReportId;
          if (!compareReportId || compareReportId === activeId) {
            const fallback =
              prevMonthReport || reports.find((r) => r.id !== activeId) || reports[0];
            setCompareReportId(fallback.id);
          }
          setComparePreset('custom');
        }
      } else {
        setComparePreset('prev');
      }
      return next;
    });
  };

  const handleDeleteReport = async (reportId: string, adminPassword: string) => {
    await api.deleteMonthlyReport(reportId, adminPassword);
    notify.success('Monthly financial report deleted.');
    await fetchReports();
  };

  return (
    <BlankState
      title="Financial Reports & Load Collections"
      subtitle="Monthly financial statements, comparative reports, and daily load collections."
      blueprintRef="Financial Module (Section C)"
    >
      {/* ========================================================
          SUB-TAB 1: MONTHLY FINANCIAL & INSTITUTIONAL REPORTS
         ======================================================== */}
      {currentSubTab === 'fin-reports' && (
        <div className="space-y-6">
          {/* Top Controls & Upload CTA Bar */}
          <div className="p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 min-w-0">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <IconBox variant="teal">
                  <FileSpreadsheet className="w-[18px] h-[18px]" strokeWidth={1.85} />
                </IconBox>
                <div className="min-w-0">
                  <h3 className="font-display text-[15px] sm:text-base font-semibold tracking-[-0.01em] text-slate-800 dark:text-slate-100">
                    Monthly Financial &amp; Institutional Reports
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    DASURECO SBU Statements of Financial Performance, Position, COB Cash Flows, Subsidiary Ledgers &amp; Minutes.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 shrink-0">
                {detailReport && reconciliationHealth && (
                  <button
                    type="button"
                    onClick={() => setIsHealthOpen(true)}
                    className={`h-9 inline-flex items-center gap-1.5 px-3.5 rounded-full text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      reconciliationHealth.allPassed
                        ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25 hover:bg-emerald-500/20'
                        : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/25'
                    }`}
                    title="Inspect automated Assets, Cash, and Ledger reconciliation checks"
                  >
                    {reconciliationHealth.allPassed ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>
                      {reconciliationHealth.allPassed ? 'Reconciled' : 'Variance Detected'} •{' '}
                      {reconciliationHealth.glCount} GL Accounts
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsUploadOpen(true)}
                  className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg text-xs font-semibold bg-[#006784] hover:bg-[#004E64] text-white shadow-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  Upload Workbook (.xlsx)
                </button>

                <div ref={actionsMenuRef} className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsActionsMenuOpen((open) => !open)}
                    aria-label="More report actions"
                    aria-haspopup="menu"
                    aria-expanded={isActionsMenuOpen}
                    className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>

                  <RowActionMenu
                    isOpen={isActionsMenuOpen}
                    onClose={() => setIsActionsMenuOpen(false)}
                    ariaLabel="Report actions menu"
                    code={
                      selectedReport
                        ? formatShortMonth(selectedReport.period, selectedReport.label)
                        : 'Reports'
                    }
                    status={selectedReport ? 'Monthly Report' : 'No selection'}
                    items={
                      selectedReport
                        ? [
                            {
                              key: 'delete-report',
                              label: `Delete ${formatShortMonth(selectedReport.period, selectedReport.label)} Report`,
                              icon: Trash2,
                              tone: 'danger',
                              onClick: () => setReportToDelete(selectedReport),
                            },
                          ]
                        : [
                            {
                              key: 'no-report',
                              label: 'Select a month to delete',
                              icon: Trash2,
                              tone: 'utility',
                              disabled: true,
                            },
                          ]
                    }
                  />
                </div>
              </div>
            </div>

            {/* Filter & Comparison Controls Row */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex min-w-0 flex-wrap items-center justify-between gap-3">
              {/* Scalable Multi-Year + 12-Month Navigation Bar */}
              <div
                className="flex min-w-0 flex-[1_1_36rem] flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Reporting period selector"
              >
                {reports.length > 0 && (
                  <div className="inline-flex items-center gap-1 shrink-0">
                    <RoundedSelect
                      ariaLabel="Reporting year"
                      value={activeYear}
                      options={yearOptions}
                      onChange={handleYearChange}
                      menuWidthClass="min-w-[180px] w-max"
                    />

                    <button
                      type="button"
                      onClick={() => handleStepReport(-1)}
                      disabled={!canStepPrev}
                      aria-label="Previous uploaded month"
                      title="Previous uploaded month"
                      className="h-9 w-8 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStepReport(1)}
                      disabled={!canStepNext}
                      aria-label="Next uploaded month"
                      title="Next uploaded month"
                      className="h-9 w-8 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {reports.length > 0 && (
                  <div className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-1 pb-0.5 lg:pb-0">
                    {SHORT_MONTHS.map((mLabel, idx) => {
                      const mm = String(idx + 1).padStart(2, '0');
                      const rep = monthReportMap[mm];
                      const isActive = Boolean(rep && selectedReportId === rep.id);
                      return (
                        <button
                          key={mm}
                          type="button"
                          disabled={!rep}
                          onClick={() => {
                            if (rep) {
                              setSelectedReportId(rep.id);
                            }
                          }}
                          title={
                            rep
                              ? `${rep.label}${rep.version > 1 ? ` (v${rep.version})` : ''}`
                              : `No report uploaded for ${mLabel} ${activeYear}`
                          }
                          className={`h-9 inline-flex items-center px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                            !rep
                              ? 'bg-slate-50 dark:bg-slate-800/40 text-slate-400 dark:text-slate-500 opacity-40 cursor-not-allowed'
                              : isActive
                              ? 'bg-[#006784] text-white shadow-xs cursor-pointer'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer'
                          }`}
                        >
                          {mLabel}
                          {rep && rep.version > 1 ? ` v${rep.version}` : ''}
                        </button>
                      );
                    })}
                  </div>
                )}

                {reports.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedReportId('ALL');
                      setCompareMode(false);
                      setComparePreset('prev');
                    }}
                    className={`h-9 inline-flex items-center px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      selectedReportId === 'ALL'
                        ? 'bg-amber-500 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    All Months Trend
                  </button>
                )}
              </div>

              {/* Compare With... + Exclude NEA Pass-Through Grants Switch */}
              <div className="ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-2.5">
                {/* Compare Toggle + Dropdown */}
                <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleToggleCompare}
                    disabled={reports.length < 2}
                    aria-pressed={compareMode}
                    className={`h-9 inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-semibold border whitespace-nowrap transition-colors cursor-pointer disabled:opacity-40 ${
                      compareMode
                        ? 'bg-teal-50 dark:bg-teal-950/50 text-[#006784] dark:text-teal-300 border-[#006784]/40'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    <GitCompare className="w-3.5 h-3.5 shrink-0" />
                    Compare With...
                  </button>

                  {compareMode && reports.length >= 2 && (
                    <RoundedSelect
                      ariaLabel="Comparison baseline month"
                      value={compareValue}
                      options={compareOptions}
                      onChange={handleCompareChange}
                      align="right"
                      menuWidthClass="min-w-[230px] w-max"
                      wrapperClassName="inline-block min-w-0 max-w-full"
                      triggerClassName="max-w-full text-xs font-medium"
                    />
                  )}
                </div>

                {/* Exclude NEA Pass-Through Grants Switch */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={excludeNea}
                  onClick={() => setExcludeNea((v) => !v)}
                  className="min-h-9 min-w-0 max-w-full inline-flex items-center gap-2.5 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer select-none hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <span
                    className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                      excludeNea ? 'bg-[#006784]' : 'bg-slate-300 dark:bg-slate-600'
                    }`}
                  >
                    <span
                      className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                        excludeNea ? 'translate-x-3.5' : 'translate-x-0.5'
                      }`}
                    />
                  </span>
                  <span className="min-w-0 text-left">Exclude NEA Pass-Through Grants</span>
                </button>
              </div>
            </div>
          </div>

          {/* Loading / Error / Empty / Data States */}
          {loadingReports ? (
            <div className="p-12 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-[#006784]" />
              <span className="text-xs font-medium">Loading monthly financial reports...</span>
            </div>
          ) : loadError ? (
            <div className="p-6 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{loadError}</span>
              </div>
              <button
                type="button"
                onClick={() => void fetchReports()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 border border-rose-200 dark:border-rose-700 text-rose-700 dark:text-rose-300 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Retry
              </button>
            </div>
          ) : reports.length === 0 ? (
            <div className="p-12 rounded-xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                No Monthly Financial Reports Stored
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Upload a DASURECO SBU Monthly Financial Report Excel workbook (.xlsx) to extract statements and analytics.
              </p>
              <button
                type="button"
                onClick={() => setIsUploadOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#006784] hover:bg-[#004E64] text-white cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Upload Workbook (.xlsx)
              </button>
            </div>
          ) : (
            <>
              <MonthlyReportCharts
                reports={reports}
                selectedReport={selectedReport}
                compareMode={compareMode}
                compareReport={compareReport}
                excludeNea={excludeNea}
                onSelectReportId={(id) => setSelectedReportId(id)}
                onFocusPerformanceStatement={() => {
                  setDetailTab('statements');
                  requestAnimationFrame(() => {
                    document
                      .getElementById('sbu-performance-statement')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  });
                }}
                onOpenDrilldown={(key) => setDrilldownKey(key)}
              />

              {detailReport && (
                <div className="space-y-2">
                  {selectedReportId === 'ALL' && (
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 px-1">
                      Detailed Statements &amp; Subsidiary Ledgers below reflect the latest stored period ({detailReport.label}).
                    </div>
                  )}
                  <MonthlyReportSubTabs
                    report={detailReport}
                    allReports={reports}
                    baselineReport={detailBaselineReport}
                    excludeNea={excludeNea}
                    compareValue={compareValue}
                    onCompareChange={handleCompareChange}
                    hasPriorYear={Boolean(priorYearReport)}
                    hasJanBaseline={Boolean(janBaselineReport)}
                    activeTab={detailTab}
                    onTabChange={setDetailTab}
                    drilldownKey={drilldownKey}
                    onDrilldownKeyChange={setDrilldownKey}
                  />
                </div>
              )}
            </>
          )}

          {/* Modals */}
          {detailReport && reconciliationHealth && (
            <ReconciliationHealthModal
              isOpen={isHealthOpen}
              onClose={() => setIsHealthOpen(false)}
              reportLabel={detailReport.label}
              health={reconciliationHealth}
            />
          )}
          <MonthlyReportUploadModal
            isOpen={isUploadOpen}
            onClose={() => setIsUploadOpen(false)}
            existingReports={reports}
            onSaveSuccess={(saved) => {
              notify.success(`Saved ${saved.label} financial report.`);
              void fetchReports(saved.id);
            }}
          />

          <DeleteMonthlyReportModal
            isOpen={Boolean(reportToDelete)}
            onClose={() => setReportToDelete(null)}
            report={reportToDelete}
            onConfirmDelete={handleDeleteReport}
          />
        </div>
      )}

      {/* ========================================================
          SUB-TAB 2: DAILY LOAD COLLECTION
         ======================================================== */}
      {currentSubTab === 'fin-load-collection' && (
        canViewLoadCollection(currentUser) ? (
          <LoadCollectionSection currentUser={currentUser} />
        ) : (
          <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Access Restricted
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Your account does not have permission to view Financial / Daily Load Collection.
            </p>
          </div>
        )
      )}
    </BlankState>
  );
};
