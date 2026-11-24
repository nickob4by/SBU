import React, { useEffect, useRef } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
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
} from 'lucide-react';
import {
  AccountDrilldownSpec,
  ReconciliationHealthSummary,
  formatPhp,
} from '../../types/monthlyReport';
import { IconBox } from '../common/IconBox';
import {
  TableContainer,
  TableThead,
  TABLE_BODY_CLASS,
  TABLE_FOOT_CLASS,
} from '../common/TableContainer';
import { DarkChartTooltip } from './DarkChartTooltip';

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
  if (Math.abs(val) >= 1_000_000) return `₱${(val / 1_000_000).toFixed(1)}M`;
  if (Math.abs(val) >= 1_000) return `₱${(val / 1_000).toFixed(0)}k`;
  return `₱${val}`;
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
