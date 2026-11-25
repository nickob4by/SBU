import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  CheckCircle2,
  AlertTriangle,
  X,
  ShieldCheck,
  TrendingUp,
  BookOpen,
  GitCompare,
  Search,
} from 'lucide-react';
import {
  AccountDrilldownSpec,
  MonthlyReport,
  ReconciliationHealthSummary,
  formatPhp,
  formatShortMonth,
} from '../../types/monthlyReport';
import { IconBox } from '../common/IconBox';
import {
  RoundedSelect,
  type RoundedSelectOption,
} from '../common/RoundedSelect';
import {
  TableContainer,
  TableThead,
  TABLE_BODY_CLASS,
  TABLE_FOOT_CLASS,
  STICKY_LEFT_SHADOW_CLASS,
  useHorizontalScrollShadow,
} from '../common/TableContainer';
import { DarkChartTooltip } from './DarkChartTooltip';
import {
  MULTI_MONTH_SECTIONS,
  MultiMonthStatementSection,
  buildMultiMonthComparisonDataset,
  sortReportsChronologically,
} from './multiMonthComparison';

interface BaseModalHookOpts {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Coordinates native HTML `<dialog>` showModal()/close() lifecycle with Safari light-dismiss fallback.
 */
function useNativeModalDialog(
  dialogRef: React.RefObject<HTMLDialogElement | null>,
  { isOpen, onClose }: BaseModalHookOpts
) {
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [dialogRef, isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);

    // Progressive enhancement fallback where <dialog closedby="any"> is not yet supported
    let cleanupOutside: (() => void) | undefined;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e) && dialog.open) {
          dialog.close();
        }
      };
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
      cleanupOutside = () => {
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      cleanupOutside?.();
    };
  }, [dialogRef, onClose]);
}

interface ReconciliationHealthModalProps {
  isOpen: boolean;
  onClose: () => void;
  reportLabel: string;
  health: ReconciliationHealthSummary;
}

export const ReconciliationHealthModal: React.FC<ReconciliationHealthModalProps> = ({
  isOpen,
  onClose,
  reportLabel,
  health,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  useNativeModalDialog(dialogRef, { isOpen, onClose });

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="reconciliation-modal-title"
      className="m-auto w-[min(94vw,42rem)] max-h-[min(90vh,calc(90dvh/var(--app-zoom)))] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-0 text-slate-900 dark:text-slate-100 backdrop:bg-slate-950/60 backdrop:backdrop-blur-xs overflow-hidden"
    >
      <div className="flex flex-col max-h-[min(90vh,calc(90dvh/var(--app-zoom)))]">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-950/40 shrink-0">
          <div className="flex items-center gap-3">
            <IconBox variant={health.allPassed ? 'emerald' : 'amber'}>
              <ShieldCheck className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
            <div>
              <h3
                id="reconciliation-modal-title"
                className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white"
              >
                Reconciliation &amp; Data Health ({reportLabel})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Automated cross-statement tie-out across General &amp; Subsidiary Ledgers
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close reconciliation modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {/* GL Coverage KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Total GL Accounts
              </div>
              <div className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                {health.glCount}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Control &amp; P&amp;L
              </div>
              <div className="font-mono text-lg font-bold tabular-nums text-[#006784] dark:text-teal-300 mt-0.5">
                {health.controlCount}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Barangay AR
              </div>
              <div className="font-mono text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-300 mt-0.5">
                {health.barangayArCount}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Coordinator Adv.
              </div>
              <div className="font-mono text-lg font-bold tabular-nums text-amber-700 dark:text-amber-300 mt-0.5">
                {health.coordinatorCount}
              </div>
            </div>
          </div>

          {/* Individual Accounting Tie-Out Checks */}
          <div className="space-y-2.5">
            {health.checks.map((chk) => (
              <div
                key={chk.key}
                className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  chk.passed
                    ? 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/50'
                    : 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-300 dark:border-amber-800/60'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {chk.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      {chk.label}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                      {chk.message}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-4 text-right font-mono tabular-nums text-[11px] shrink-0 pl-6 sm:pl-0">
                  <div>
                    <div className="text-[10px] text-slate-400">Reported</div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {formatPhp(chk.actual)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Expected</div>
                    <div className="font-semibold text-slate-700 dark:text-slate-200">
                      {formatPhp(chk.expected)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Diff</div>
                    <div
                      className={`font-bold ${
                        chk.passed
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {formatPhp(chk.difference)}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </dialog>
  );
};

interface AccountDrilldownModalProps {
  drilldown: AccountDrilldownSpec | null;
  reportLabel: string;
  onClose: () => void;
}

const formatCompactAxis = (val: number) => {
  const prefix = val < 0 ? '-₱' : '₱';
  const abs = Math.abs(val);
  if (abs >= 1_000_000) return `${prefix}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${prefix}${(abs / 1_000).toFixed(0)}k`;
  return `${prefix}${abs}`;
};

export const AccountDrilldownModal: React.FC<AccountDrilldownModalProps> = ({
  drilldown,
  reportLabel,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  useNativeModalDialog(dialogRef, { isOpen: Boolean(drilldown), onClose });

  const totals = (drilldown?.matchedAccounts || []).reduce(
    (acc, item) => ({
      prev: acc.prev + item.previous_balance,
      curr: acc.curr + item.current_balance,
      delta: acc.delta + item.delta,
    }),
    { prev: 0, curr: 0, delta: 0 }
  );

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="drilldown-modal-title"
      className="m-auto w-[min(95vw,56rem)] max-h-[min(92vh,calc(92dvh/var(--app-zoom)))] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-0 text-slate-900 dark:text-slate-100 backdrop:bg-slate-950/60 backdrop:backdrop-blur-xs overflow-hidden"
    >
      {drilldown && (
        <div className="flex flex-col max-h-[min(92vh,calc(92dvh/var(--app-zoom)))]">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-950/40 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <IconBox variant="teal">
                <BookOpen className="w-[18px] h-[18px]" strokeWidth={1.85} />
              </IconBox>
              <div className="min-w-0">
                <h3
                  id="drilldown-modal-title"
                  className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate"
                >
                  {drilldown.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {drilldown.subtitle} · {reportLabel}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close account drill-down modal"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 overflow-y-auto space-y-5">
            {/* Summary Pill Strip */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="px-3.5 py-2 rounded-xl bg-teal-50/80 dark:bg-teal-950/30 border border-teal-200/80 dark:border-teal-800/50">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-teal-700 dark:text-teal-300">
                  {drilldown.mode === 'position' ? 'Current Balance' : 'Monthly Actual'}
                </div>
                <div className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                  {formatPhp(drilldown.currentValue)}
                </div>
              </div>

              {drilldown.secondaryValue !== undefined && (
                <div className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    To Date (YTD)
                  </div>
                  <div className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatPhp(drilldown.secondaryValue)}
                  </div>
                </div>
              )}

              <div className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Linked Ledger Accounts
                </div>
                <div className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                  {drilldown.matchedAccounts.length}
                </div>
              </div>
            </div>

            {/* 4-Month Trend Chart */}
            <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/30 border border-slate-200/80 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
                  <TrendingUp className="w-3.5 h-3.5 text-[#006784] dark:text-teal-400" />
                  Multi-Month Trend ({drilldown.trendSeries.length} Periods)
                </div>
              </div>
              <div className="relative h-44 w-full min-w-0 overflow-hidden [contain:layout_paint]">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={50}>
                  <BarChart
                    data={drilldown.trendSeries}
                    margin={{ top: 12, right: 16, left: 4, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.25)" vertical={false} />
                    <XAxis
                      dataKey="shortMonth"
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={{ stroke: 'rgba(148, 163, 184, 0.3)' }}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={formatCompactAxis}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                      width={58}
                    />
                    <Tooltip
                      content={<DarkChartTooltip />}
                      allowEscapeViewBox={{ x: false, y: false }}
                      isAnimationActive={false}
                      cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar
                      dataKey="primary"
                      name={drilldown.mode === 'position' ? 'Ending Balance' : 'Monthly Actual'}
                      fill="#006784"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={36}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Subsidiary Ledger Breakdown Table */}
            <div className="space-y-2">
              <h4 id="drilldown-ledger-caption" className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Subsidiary &amp; General Ledger Breakdown ({drilldown.matchedAccounts.length})
              </h4>

              <TableContainer
                maxHeight="max-h-72"
                tabIndex={0}
                role="region"
                aria-labelledby="drilldown-ledger-caption"
              >
                <table className="w-full text-left text-xs">
                  <TableThead>
                    <tr>
                      <th className="py-2.5 px-3">Code</th>
                      <th className="py-2.5 px-3">
                        Account Title
                      </th>
                      <th className="py-2.5 px-3 text-right">
                        Previous (₱)
                      </th>
                      <th className="py-2.5 px-3 text-right">
                        Current (₱)
                      </th>
                      <th className="py-2.5 px-3 text-right">
                        Delta (₱)
                      </th>
                    </tr>
                  </TableThead>
                  <tbody className={TABLE_BODY_CLASS}>
                    {drilldown.matchedAccounts.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400">
                          No subsidiary or GL sub-accounts recorded for this item in {reportLabel}.
                        </td>
                      </tr>
                    ) : (
                      drilldown.matchedAccounts.map((acct, idx) => (
                        <tr
                          key={`${acct.code}-${idx}`}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                        >
                          <td className="py-2 px-3 font-mono font-semibold text-[#006784] dark:text-teal-400 border-b border-slate-100 dark:border-slate-800/60 whitespace-nowrap">
                            {acct.code}
                          </td>
                          <td className="py-2 px-3 font-medium text-slate-800 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800/60">
                            {acct.title}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800/60">
                            {formatPhp(acct.previous_balance)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800/60">
                            {formatPhp(acct.current_balance)}
                          </td>
                          <td
                            className={`py-2 px-3 text-right font-mono tabular-nums font-semibold border-b border-slate-100 dark:border-slate-800/60 ${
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
                  {drilldown.matchedAccounts.length > 1 && (
                    <tfoot className={TABLE_FOOT_CLASS}>
                      <tr>
                        <td colSpan={2} className="py-2.5 px-3">
                          Total ({drilldown.matchedAccounts.length} accounts)
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatPhp(totals.prev)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                          {formatPhp(totals.curr)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                          {totals.delta > 0 ? '+' : ''}
                          {formatPhp(totals.delta)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </TableContainer>
            </div>
          </div>

          <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex justify-end shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
};

interface MultiMonthComparisonModalProps {
  isOpen: boolean;
  onClose: () => void;
  reports: MonthlyReport[];
  excludeNea: boolean;
  initialSection?: MultiMonthStatementSection;
}

const getInitialRangeBounds = (
  sortedReports: MonthlyReport[]
): { year: string; startId: string; endId: string } => {
  const fallback = sortedReports.slice(-Math.min(3, sortedReports.length));
  if (fallback.length === 0) {
    return { year: 'ALL', startId: '', endId: '' };
  }
  const startYr = fallback[0].period.slice(0, 4);
  const endYr = fallback[fallback.length - 1].period.slice(0, 4);
  return {
    year: startYr === endYr ? startYr : 'ALL',
    startId: fallback[0].id,
    endId: fallback[fallback.length - 1].id,
  };
};

const getVarianceToneClass = (
  delta: number,
  positiveIsGood: boolean | null
): string => {
  if (Math.abs(delta) <= 0.01 || positiveIsGood === null) {
    return 'text-slate-600 dark:text-slate-300';
  }
  const favorable = positiveIsGood ? delta > 0 : delta < 0;
  return favorable
    ? 'text-emerald-700 dark:text-emerald-400'
    : 'text-rose-600 dark:text-rose-400';
};

export const MultiMonthComparisonModal: React.FC<MultiMonthComparisonModalProps> = ({
  isOpen,
  onClose,
  reports,
  excludeNea,
  initialSection = 'All Statements Overview',
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const matrixScrollRef = useRef<HTMLDivElement | null>(null);
  useNativeModalDialog(dialogRef, { isOpen, onClose });

  const sortedReports = useMemo(() => sortReportsChronologically(reports), [reports]);

  const initialBounds = useMemo(
    () => getInitialRangeBounds(sortedReports),
    [sortedReports]
  );

  const [selectedYear, setSelectedYear] = useState<string>(() => initialBounds.year);
  const [rangeStartId, setRangeStartId] = useState<string>(() => initialBounds.startId);
  const [rangeEndId, setRangeEndId] = useState<string>(() => initialBounds.endId);
  const [section, setSection] = useState<MultiMonthStatementSection>(initialSection);
  const [hideZeroRows, setHideZeroRows] = useState(true);
  const [rowSearch, setRowSearch] = useState('');

  // Re-seed defaults cleanly whenever the modal transitions from closed to open
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      const next = getInitialRangeBounds(sortedReports);
      setSelectedYear(next.year);
      setRangeStartId(next.startId);
      setRangeEndId(next.endId);
      setSection(initialSection);
      setRowSearch('');
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, sortedReports, initialSection]);

  const availableYears = useMemo(() => {
    const yrs = new Set<string>();
    for (const r of sortedReports) {
      if (r.period.length >= 4) yrs.add(r.period.slice(0, 4));
    }
    return Array.from(yrs).sort((a, b) => b.localeCompare(a));
  }, [sortedReports]);

  const yearOptions: RoundedSelectOption[] = useMemo(
    () => [
      {
        value: 'ALL',
        label: 'All Years',
        badge: `${sortedReports.length} ${sortedReports.length === 1 ? 'mo' : 'mos'}`,
      },
      ...availableYears.map((yr) => {
        const count = sortedReports.filter((r) => r.period.startsWith(`${yr}-`)).length;
        return {
          value: yr,
          label: yr,
          badge: `${count} ${count === 1 ? 'mo' : 'mos'}`,
        };
      }),
    ],
    [availableYears, sortedReports]
  );

  const scopedReports = useMemo(() => {
    if (selectedYear === 'ALL') return sortedReports;
    return sortedReports.filter((r) => r.period.startsWith(`${selectedYear}-`));
  }, [sortedReports, selectedYear]);

  const monthOptions: RoundedSelectOption[] = useMemo(
    () =>
      scopedReports.map((rep) => ({
        value: rep.id,
        label: formatShortMonth(rep.period, rep.label),
        group: selectedYear === 'ALL' && availableYears.length > 1 ? rep.period.slice(0, 4) : undefined,
      })),
    [scopedReports, selectedYear, availableYears.length]
  );

  const selectedReports = useMemo(() => {
    if (!rangeStartId || !rangeEndId) return [];
    const startIdx = scopedReports.findIndex((r) => r.id === rangeStartId);
    const endIdx = scopedReports.findIndex((r) => r.id === rangeEndId);
    if (startIdx === -1 || endIdx === -1) return [];
    const lo = Math.min(startIdx, endIdx);
    const hi = Math.max(startIdx, endIdx);
    return scopedReports.slice(lo, hi + 1);
  }, [scopedReports, rangeStartId, rangeEndId]);

  const hasEnoughMonths = selectedReports.length >= 2;

  const dataset = useMemo(
    () => buildMultiMonthComparisonDataset(selectedReports, section, excludeNea),
    [selectedReports, section, excludeNea]
  );

  const visibleRows = useMemo(() => {
    const q = rowSearch.trim().toLowerCase();
    return dataset.rows.filter((row) => {
      if (hideZeroRows && row.kind === 'normal') {
        const allZero = dataset.reports.every(
          (r) => Math.abs(row.values[r.id] ?? 0) <= 0.005
        );
        if (allZero) return false;
      }
      if (!q) return true;
      return (
        row.label.toLowerCase().includes(q) ||
        (row.sublabel && row.sublabel.toLowerCase().includes(q))
      );
    });
  }, [dataset.rows, dataset.reports, hideZeroRows, rowSearch]);

  const { canScrollLeft } = useHorizontalScrollShadow(
    matrixScrollRef,
    `${selectedReports.length}-${section}-${visibleRows.length}-${isOpen}`
  );

  const handleYearChange = (nextYear: string) => {
    setSelectedYear(nextYear);
    const nextScoped =
      nextYear === 'ALL'
        ? sortedReports
        : sortedReports.filter((r) => r.period.startsWith(`${nextYear}-`));
    if (nextScoped.length === 0) {
      setRangeStartId('');
      setRangeEndId('');
      return;
    }
    // Keep existing bounds if both exist in the newly selected year scope
    if (
      rangeStartId &&
      rangeEndId &&
      nextScoped.some((r) => r.id === rangeStartId) &&
      nextScoped.some((r) => r.id === rangeEndId)
    ) {
      return;
    }
    if (nextYear === 'ALL') {
      const tail = nextScoped.slice(-Math.min(3, nextScoped.length));
      setRangeStartId(tail[0].id);
      setRangeEndId(tail[tail.length - 1].id);
    } else {
      setRangeStartId(nextScoped[0].id);
      setRangeEndId(nextScoped[nextScoped.length - 1].id);
    }
  };

  const handleFromChange = (newStartId: string) => {
    const newStartIdx = scopedReports.findIndex((r) => r.id === newStartId);
    if (newStartIdx === -1) return;
    if (!rangeEndId) {
      setRangeStartId(newStartId);
      setRangeEndId(scopedReports[scopedReports.length - 1].id);
      return;
    }
    const endIdx = scopedReports.findIndex((r) => r.id === rangeEndId);
    if (endIdx !== -1 && newStartIdx > endIdx) {
      // Automatically normalize chronological order when From is moved after To
      setRangeStartId(rangeEndId);
      setRangeEndId(newStartId);
      return;
    }
    setRangeStartId(newStartId);
  };

  const handleToChange = (newEndId: string) => {
    const newEndIdx = scopedReports.findIndex((r) => r.id === newEndId);
    if (newEndIdx === -1) return;
    if (!rangeStartId) {
      setRangeStartId(scopedReports[0].id);
      setRangeEndId(newEndId);
      return;
    }
    const startIdx = scopedReports.findIndex((r) => r.id === rangeStartId);
    if (startIdx !== -1 && newEndIdx < startIdx) {
      // Automatically normalize chronological order when To is moved before From
      setRangeStartId(newEndId);
      setRangeEndId(rangeStartId);
      return;
    }
    setRangeEndId(newEndId);
  };

  const applyPreset = (preset: 'last3' | 'last6' | 'fullYear' | 'clear') => {
    if (preset === 'clear') {
      setRangeStartId('');
      setRangeEndId('');
      return;
    }
    if (preset === 'last3' || preset === 'last6') {
      const count = preset === 'last3' ? 3 : 6;
      const pool = scopedReports.length >= count ? scopedReports : sortedReports;
      if (pool !== scopedReports) setSelectedYear('ALL');
      const slice = pool.slice(-Math.min(count, pool.length));
      if (slice.length === 0) return;
      setRangeStartId(slice[0].id);
      setRangeEndId(slice[slice.length - 1].id);
      return;
    }
    // Full Year: scope to active year, or year of latest selected/available report
    const anchorReport =
      selectedReports[selectedReports.length - 1] ?? sortedReports[sortedReports.length - 1];
    const targetYear =
      selectedYear !== 'ALL'
        ? selectedYear
        : anchorReport?.period.slice(0, 4) ?? availableYears[0];
    if (!targetYear) return;
    const yearReports = sortedReports.filter((r) => r.period.startsWith(`${targetYear}-`));
    if (yearReports.length === 0) return;
    setSelectedYear(targetYear);
    setRangeStartId(yearReports[0].id);
    setRangeEndId(yearReports[yearReports.length - 1].id);
  };

  const sectionOptions = useMemo(
    () => MULTI_MONTH_SECTIONS.map((s) => ({ value: s, label: s })),
    []
  );

  const spanText =
    selectedReports.length >= 2
      ? `${formatShortMonth(selectedReports[0].period, selectedReports[0].label)} – ${formatShortMonth(
          selectedReports[selectedReports.length - 1].period,
          selectedReports[selectedReports.length - 1].label
        )}`
      : selectedReports.length === 1
      ? `${formatShortMonth(selectedReports[0].period, selectedReports[0].label)} (1 mo)`
      : 'No range selected';

  const varianceTone = getVarianceToneClass(
    dataset.netVariance,
    dataset.headlinePositiveIsGood
  );

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="multi-month-modal-title"
      className="m-auto w-[min(96vw,72rem)] max-w-6xl max-h-[min(90vh,calc(90dvh/var(--app-zoom)))] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-0 text-slate-900 dark:text-slate-100 backdrop:bg-slate-950/60 backdrop:backdrop-blur-xs overflow-hidden"
    >
      <div className="flex flex-col max-h-[min(90vh,calc(90dvh/var(--app-zoom)))]">
        {/* Sticky Header & Single-Row Period Selection Bar */}
        <div className="relative z-20 px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 shrink-0 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <IconBox variant="teal">
                <GitCompare className="w-[18px] h-[18px]" strokeWidth={1.85} />
              </IconBox>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3
                    id="multi-month-modal-title"
                    className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white"
                  >
                    Multi-Month Financial Comparison
                  </h3>
                  {excludeNea && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-teal-50 dark:bg-teal-950/50 text-[#006784] dark:text-teal-300 border border-[#006784]/25">
                      Excluding NEA Grants
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Compare 2 or more uploaded monthly periods across any financial statement section.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <div className="inline-flex items-center gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Statement:
                </span>
                <RoundedSelect
                  ariaLabel="Select financial statement or section"
                  value={section}
                  options={sectionOptions}
                  onChange={(val) => setSection(val as MultiMonthStatementSection)}
                  size="sm"
                  align="right"
                  menuWidthClass="min-w-[230px] w-max"
                />
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close multi-month financial comparison modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Single-Row Period Selection Bar: Year + From -> To Range + Presets */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Year:
                </span>
                <RoundedSelect
                  ariaLabel="Filter comparison range by year"
                  value={selectedYear}
                  options={yearOptions}
                  onChange={handleYearChange}
                  size="sm"
                  menuWidthClass="min-w-[165px] w-max"
                />
              </div>

              <div className="inline-flex items-center gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  From:
                </span>
                <RoundedSelect
                  ariaLabel="Select start month"
                  value={rangeStartId}
                  options={monthOptions}
                  onChange={handleFromChange}
                  size="sm"
                  placeholder="Start..."
                  menuWidthClass="min-w-[165px] w-max"
                />
                <span className="text-xs font-semibold text-slate-400 px-0.5" aria-hidden="true">
                  →
                </span>
                <RoundedSelect
                  ariaLabel="Select end month"
                  value={rangeEndId}
                  options={monthOptions}
                  onChange={handleToChange}
                  size="sm"
                  placeholder="End..."
                  menuWidthClass="min-w-[165px] w-max"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {(
                [
                  { id: 'last3', label: 'Last 3 Months' },
                  { id: 'last6', label: 'Last 6 Months' },
                  { id: 'fullYear', label: 'Full Year' },
                  { id: 'clear', label: 'Clear' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                    preset.id === 'clear'
                      ? 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 dark:hover:bg-rose-950/40 dark:hover:text-rose-300'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-teal-50 hover:text-[#006784] hover:border-[#006784]/40 dark:hover:bg-teal-950/40 dark:hover:text-teal-300'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Scrollable Modal Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5">
          {!hasEnoughMonths ? (
            <div className="p-10 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Select at least 2 monthly periods to compare
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Pick a Year and From → To month range above, or choose a quick preset such as Last 3 Months, Last 6 Months, or Full Year.
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => applyPreset('last3')}
                  disabled={sortedReports.length < 2}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#006784] hover:bg-[#004E64] text-white disabled:opacity-50 cursor-pointer"
                >
                  Select Last 3 Months
                </button>
                {sortedReports.length >= 6 && (
                  <button
                    type="button"
                    onClick={() => applyPreset('last6')}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
                  >
                    Select Last 6 Months
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* 4 Summary KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Selected Period Span
                  </div>
                  <div className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white mt-0.5 truncate">
                    {spanText}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {selectedReports.length} months · {section}
                  </div>
                </div>

                <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    {dataset.headlineLabel}
                  </div>
                  <div className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white mt-0.5 truncate">
                    {formatPhp(dataset.cumulativeOrLatestTotal)}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums truncate">
                    {dataset.isFlowSection
                      ? `Latest month: ${formatPhp(dataset.latestHeadlineValue)}`
                      : `Earliest: ${formatPhp(dataset.earliestHeadlineValue)}`}
                  </div>
                </div>

                <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Net Variance (Earliest → Latest)
                  </div>
                  <div
                    className={`font-mono text-base font-bold tabular-nums mt-0.5 truncate ${varianceTone}`}
                  >
                    {dataset.netVariance > 0 ? '+' : ''}
                    {formatPhp(dataset.netVariance)}
                  </div>
                  <div className={`text-[11px] font-mono tabular-nums mt-0.5 ${varianceTone}`}>
                    {dataset.pctVariance !== null
                      ? `${dataset.pctVariance > 0 ? '+' : ''}${dataset.pctVariance.toFixed(1)}% vs. ${formatShortMonth(
                          selectedReports[0].period,
                          selectedReports[0].label
                        )}`
                      : 'No prior baseline'}
                  </div>
                </div>

                <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Peak vs. Lowest Month
                  </div>
                  <div className="mt-0.5 space-y-0.5 text-[11px] font-mono tabular-nums">
                    <div className="flex items-center justify-between gap-2 text-emerald-700 dark:text-emerald-400 font-semibold">
                      <span className="truncate">Peak ({dataset.peakMonth?.label})</span>
                      <span className="shrink-0">
                        {formatPhp(dataset.peakMonth?.value ?? 0)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300 font-medium">
                      <span className="truncate">Low ({dataset.lowestMonth?.label})</span>
                      <span className="shrink-0">
                        {formatPhp(dataset.lowestMonth?.value ?? 0)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Multi-Month Comparison Chart */}
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 min-w-0 overflow-hidden">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h4 className="font-display text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                      {section} — Multi-Month Trend
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Monthly comparison across {selectedReports.length} selected periods ({spanText})
                    </p>
                  </div>
                </div>

                <div className="h-[196px] w-full min-w-0 overflow-hidden [contain:layout_paint]">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={50}>
                    {(() => {
                      const singleSeriesColor =
                        dataset.headlinePositiveIsGood === false ? '#f59e0b' : '#006784';
                      const legendItems =
                        dataset.chartMode === 'overview'
                          ? [
                              {
                                key: 'tertiary',
                                label: dataset.chartSeriesLabels.tertiary || 'Net Margin',
                                color: '#00A878',
                                isLine: true,
                              },
                              {
                                key: 'primary',
                                label: dataset.chartSeriesLabels.primary,
                                color: '#006784',
                                isLine: false,
                              },
                              {
                                key: 'secondary',
                                label: dataset.chartSeriesLabels.secondary || 'Total Expenses',
                                color: '#f59e0b',
                                isLine: false,
                              },
                            ]
                          : dataset.chartMode === 'cashflow'
                          ? [
                              {
                                key: 'tertiary',
                                label: dataset.chartSeriesLabels.tertiary || 'Net Cash Flow',
                                color: '#00A878',
                                isLine: true,
                              },
                              {
                                key: 'primary',
                                label: dataset.chartSeriesLabels.primary,
                                color: '#006784',
                                isLine: false,
                              },
                              {
                                key: 'secondary',
                                label: dataset.chartSeriesLabels.secondary || 'Cash Outflows',
                                color: '#f59e0b',
                                isLine: false,
                              },
                            ]
                          : [
                              {
                                key: 'primary',
                                label: dataset.chartSeriesLabels.primary,
                                color: singleSeriesColor,
                                isLine: false,
                              },
                            ];

                      const sharedChrome = (
                        <>
                          <CartesianGrid
                            strokeDasharray="3 3"
                            vertical={false}
                            stroke="rgba(148,163,184,0.25)"
                          />
                          <XAxis
                            dataKey="shortLabel"
                            tick={{ fontSize: 11, fill: '#64748b' }}
                            axisLine={{ stroke: 'rgba(148, 163, 184, 0.35)' }}
                            tickLine={false}
                          />
                          <YAxis
                            tickFormatter={formatCompactAxis}
                            tick={{ fontSize: 11, fill: '#64748b' }}
                            axisLine={false}
                            tickLine={false}
                            width={64}
                          />
                          <Tooltip
                            cursor={{ fill: 'rgba(15, 23, 42, 0.04)', radius: 8 }}
                            offset={14}
                            allowEscapeViewBox={{ x: false, y: false }}
                            isAnimationActive={false}
                            wrapperStyle={{ pointerEvents: 'none', zIndex: 20 }}
                            content={<DarkChartTooltip />}
                          />
                          <Legend
                            content={() => (
                              <div className="flex flex-wrap items-center justify-center gap-4 pt-1.5">
                                {legendItems.map((item) => (
                                  <span
                                    key={item.key}
                                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300"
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
                                  </span>
                                ))}
                              </div>
                            )}
                          />
                        </>
                      );

                      if (dataset.chartMode === 'single') {
                        return (
                          <BarChart
                            data={dataset.chartData}
                            margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
                          >
                            {sharedChrome}
                            <Bar
                              dataKey="primary"
                              name={dataset.chartSeriesLabels.primary}
                              fill={singleSeriesColor}
                              radius={[4, 4, 0, 0]}
                              maxBarSize={36}
                              isAnimationActive={false}
                            />
                          </BarChart>
                        );
                      }

                      return (
                        <ComposedChart
                          data={dataset.chartData}
                          margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
                        >
                          {sharedChrome}
                          <Bar
                            dataKey="primary"
                            name={dataset.chartSeriesLabels.primary}
                            fill="#006784"
                            radius={[4, 4, 0, 0]}
                            maxBarSize={32}
                            isAnimationActive={false}
                          />
                          <Bar
                            dataKey="secondary"
                            name={dataset.chartSeriesLabels.secondary}
                            fill="#f59e0b"
                            radius={[4, 4, 0, 0]}
                            maxBarSize={32}
                            isAnimationActive={false}
                          />
                          <Line
                            type="monotone"
                            dataKey="tertiary"
                            name={dataset.chartSeriesLabels.tertiary}
                            stroke="#00A878"
                            strokeWidth={2.5}
                            dot={{ r: 4, fill: '#00A878', strokeWidth: 2, stroke: '#ffffff' }}
                            activeDot={{ r: 6 }}
                            isAnimationActive={false}
                          />
                        </ComposedChart>
                      );
                    })()}
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Multi-Month Breakdown Matrix Table */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-display text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                      Multi-Month Breakdown Matrix
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {section} line items across selected periods with Average, Net Change (₱), and % Change
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative w-48">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={rowSearch}
                        onChange={(e) => setRowSearch(e.target.value)}
                        placeholder="Filter line item..."
                        aria-label="Filter matrix line items"
                        className="h-8 w-full pl-8 pr-2.5 rounded-lg text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[#006784]"
                      />
                    </div>

                    <button
                      type="button"
                      aria-pressed={hideZeroRows}
                      onClick={() => setHideZeroRows((v) => !v)}
                      className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold border whitespace-nowrap transition-colors cursor-pointer ${
                        hideZeroRows
                          ? 'bg-teal-50 dark:bg-teal-950/50 text-[#006784] dark:text-teal-300 border-[#006784]/40'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      Hide ₱0.00 Rows
                    </button>
                  </div>
                </div>

                <TableContainer
                  scrollRef={matrixScrollRef}
                  maxHeight="max-h-[420px]"
                  tabIndex={0}
                  role="region"
                  aria-label="Multi-month breakdown matrix"
                >
                  <table className="w-full text-left text-xs border-separate border-spacing-0">
                    <TableThead>
                      <tr>
                        <th
                          className={`sticky left-0 z-20 min-w-[230px] max-w-[280px] py-2 px-3 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200/80 dark:border-slate-800 ${
                            canScrollLeft ? STICKY_LEFT_SHADOW_CLASS : ''
                          }`}
                        >
                          Account Line Item
                        </th>
                        {dataset.reports.map((rep) => (
                          <th
                            key={rep.id}
                            className="py-2 px-3 text-right whitespace-nowrap border-b border-slate-200/80 dark:border-slate-800"
                          >
                            {formatShortMonth(rep.period, rep.label)}
                          </th>
                        ))}
                        <th className="py-2 px-3 text-right whitespace-nowrap border-b border-slate-200/80 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-800/50">
                          Average
                        </th>
                        <th className="py-2 px-3 text-right whitespace-nowrap border-b border-slate-200/80 dark:border-slate-800">
                          Net Change (₱)
                        </th>
                        <th className="py-2 px-3 text-right whitespace-nowrap border-b border-slate-200/80 dark:border-slate-800">
                          % Change
                        </th>
                      </tr>
                    </TableThead>
                    <tbody className={TABLE_BODY_CLASS}>
                      {visibleRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={dataset.reports.length + 4}
                            className="py-10 text-center text-slate-400"
                          >
                            No line items match the current filters.
                          </td>
                        </tr>
                      ) : (
                        visibleRows.map((row) => {
                          const isSummary = row.kind === 'subtotal' || row.kind === 'total';
                          const rowBgClass =
                            row.kind === 'total'
                              ? 'bg-teal-50/70 dark:bg-teal-950/35 font-semibold text-slate-900 dark:text-white'
                              : row.kind === 'subtotal'
                              ? 'bg-slate-50/90 dark:bg-slate-800/60 font-semibold text-slate-900 dark:text-white'
                              : 'bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/30';

                          const stickyBgClass =
                            row.kind === 'total'
                              ? 'bg-teal-50 dark:bg-teal-950'
                              : row.kind === 'subtotal'
                              ? 'bg-slate-50 dark:bg-slate-800'
                              : 'bg-white dark:bg-slate-900';

                          const changeTone = getVarianceToneClass(
                            row.netChange,
                            row.positiveIsGood
                          );

                          return (
                            <tr key={row.key} className={rowBgClass}>
                              <td
                                className={`sticky left-0 z-10 min-w-[230px] max-w-[280px] py-2 px-3 border-b border-slate-100 dark:border-slate-800/60 ${stickyBgClass} ${
                                  canScrollLeft ? STICKY_LEFT_SHADOW_CLASS : ''
                                }`}
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className={`truncate ${
                                      isSummary
                                        ? 'text-slate-900 dark:text-white'
                                        : 'text-slate-800 dark:text-slate-200'
                                    }`}
                                    title={row.label}
                                  >
                                    {row.label}
                                  </span>
                                  {row.kind === 'nea' && (
                                    <span className="inline-flex px-1.5 py-0.5 rounded text-[9px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 shrink-0">
                                      NEA
                                    </span>
                                  )}
                                </div>
                                {row.sublabel && (
                                  <div className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                                    {row.sublabel}
                                  </div>
                                )}
                              </td>

                              {dataset.reports.map((rep) => (
                                <td
                                  key={rep.id}
                                  className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap border-b border-slate-100 dark:border-slate-800/60"
                                >
                                  {formatPhp(row.values[rep.id] ?? 0)}
                                </td>
                              ))}

                              <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap border-b border-slate-100 dark:border-slate-800/60 bg-slate-50/70 dark:bg-slate-800/40 text-slate-700 dark:text-slate-200">
                                {formatPhp(row.average)}
                              </td>

                              <td
                                className={`py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap border-b border-slate-100 dark:border-slate-800/60 ${changeTone}`}
                              >
                                {row.netChange > 0 ? '+' : ''}
                                {formatPhp(row.netChange)}
                              </td>

                              <td
                                className={`py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap border-b border-slate-100 dark:border-slate-800/60 ${changeTone}`}
                              >
                                {row.pctChange !== null
                                  ? `${row.pctChange > 0 ? '+' : ''}${row.pctChange.toFixed(1)}%`
                                  : '—'}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </TableContainer>
              </div>
            </>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {hasEnoughMonths
              ? `Comparing ${selectedReports.length} months · ${visibleRows.length} line item${
                  visibleRows.length === 1 ? '' : 's'
                } shown`
              : 'Select at least 2 months above to view comparison data'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </dialog>
  );
};
