import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  Landmark,
  MapPin,
  Radio,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import { api } from '../api';
import { BlankState } from '../components/BlankState';
import { IconBox } from '../components/common/IconBox';
import { MainTab, SubTab } from '../components/Sidebar';
import { useTheme } from '../context/ThemeContext';
import type {
  ExecutiveFinancialSeriesPoint,
  ExecutiveLoadTrendPoint,
  ExecutiveSummary,
} from '../types';
import { formatPhp } from '../types/monthlyReport';
import { formatPhpCurrency } from '../types/loadCollection';
import type { ServiceMemoStatus } from '../types/serviceMemo';
import { formatTime12h, getEventColorClasses } from '../utils/calendarRecurrence';

interface ExecutiveDashboardViewProps {
  onNavigate?: (
    tab: MainTab,
    subTab: SubTab,
    presetStatus?: 'all' | ServiceMemoStatus | string
  ) => void;
  canAccessSubtab?: (subTab: SubTab) => boolean;
}

const COMPACT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const formatCompactMonthTick = (rawPeriodOrLabel: string): string => {
  const trimmed = rawPeriodOrLabel.trim();
  const isoMatch = /^(\d{4})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    const monthIdx = parseInt(isoMatch[2], 10) - 1;
    if (monthIdx >= 0 && monthIdx < 12) {
      return `${COMPACT_MONTH_NAMES[monthIdx]} '${isoMatch[1].slice(-2)}`;
    }
  }
  const textMatch = /^([A-Za-z]{3,})\s+(\d{4})$/.exec(trimmed);
  if (textMatch) {
    return `${textMatch[1].slice(0, 3)} '${textMatch[2].slice(-2)}`;
  }
  return trimmed;
};

const LOAD_CATEGORY_STYLES: Record<
  string,
  { barClass: string; dotClass: string; badgeClass: string }
> = {
  Load: {
    barClass: 'bg-teal-600 dark:bg-teal-400',
    dotClass: 'bg-teal-500',
    badgeClass: 'text-teal-700 dark:text-teal-300',
  },
  'User Cards': {
    barClass: 'bg-indigo-500 dark:bg-indigo-400',
    dotClass: 'bg-indigo-500',
    badgeClass: 'text-indigo-700 dark:text-indigo-300',
  },
  'Loan Payment': {
    barClass: 'bg-amber-500 dark:bg-amber-400',
    dotClass: 'bg-amber-500',
    badgeClass: 'text-amber-700 dark:text-amber-300',
  },
  Others: {
    barClass: 'bg-slate-400 dark:bg-slate-500',
    dotClass: 'bg-slate-400',
    badgeClass: 'text-slate-600 dark:text-slate-300',
  },
};

const KPI_SUBCARD_BASE_CLASS =
  'rounded-lg bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 px-3 py-2';

const KPI_SUBCARD_BUTTON_CLASS = `${KPI_SUBCARD_BASE_CLASS} group w-full text-left hover:bg-slate-100/90 dark:hover:bg-slate-800/80 hover:border-teal-300/80 dark:hover:border-teal-700/70 transition-[background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40`;

const WATCHLIST_ARROW_CLASS =
  'w-3.5 h-3.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 motion-reduce:transform-none';

interface FinancialTooltipPayloadEntry {
  name?: string;
  dataKey?: string | number;
  value?: number | string | null;
  color?: string;
  payload?: ExecutiveFinancialSeriesPoint;
}

interface ExecutiveFinancialTooltipProps {
  active?: boolean;
  payload?: FinancialTooltipPayloadEntry[];
  label?: string;
}

const ExecutiveFinancialTooltip: React.FC<ExecutiveFinancialTooltipProps> = ({
  active,
  payload,
  label,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  const displayLabel = point?.label || label || '';

  return (
    <div
      style={{
        backgroundColor: '#0F172A',
        border: '1px solid #1E293B',
        borderRadius: '10px',
        boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.35)',
        padding: '10px 14px',
        maxWidth: '300px',
      }}
      className="min-w-[225px] text-xs space-y-2 pointer-events-none"
    >
      <div className="pb-1.5 border-b border-slate-800 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-white truncate">{displayLabel}</span>
          {point?.period && (
            <span className="font-mono text-[11px] text-slate-400 shrink-0">{point.period}</span>
          )}
        </div>
        <span className="inline-block px-1.5 py-0.5 rounded text-[11px] font-medium border bg-teal-500/15 text-teal-300 border-teal-500/30">
          Monthly Financial Report
        </span>
      </div>

      <div className="space-y-1">
        {payload.map((entry, idx) => {
          if (entry.value === null || entry.value === undefined) return null;
          const numericVal = Number(entry.value);
          if (!Number.isFinite(numericVal)) return null;
          const itemLabel = String(entry.name ?? entry.dataKey ?? 'Value');
          const dotColor = entry.color || '#38bdf8';

          return (
            <div key={`${itemLabel}-${idx}`} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-2 min-w-0 text-[#94A3B8]">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: dotColor }}
                />
                <span className="truncate">{itemLabel}</span>
              </span>
              <span className="font-mono font-semibold text-white tabular-nums shrink-0">
                {formatPhp(numericVal, false)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface LoadTooltipPayloadEntry {
  value?: number | string | null;
  payload?: ExecutiveLoadTrendPoint;
}

interface LoadRemittanceTooltipProps {
  active?: boolean;
  payload?: LoadTooltipPayloadEntry[];
  label?: string;
}

const LoadRemittanceTooltip: React.FC<LoadRemittanceTooltipProps> = ({
  active,
  payload,
  label,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  const amount = Number(point?.amount ?? payload[0]?.value ?? 0);
  const count = point?.count ?? 0;

  return (
    <div
      style={{
        backgroundColor: '#0F172A',
        border: '1px solid #1E293B',
        borderRadius: '10px',
        boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.35)',
        padding: '10px 14px',
        maxWidth: '280px',
      }}
      className="min-w-[205px] text-xs space-y-2 pointer-events-none"
    >
      <div className="pb-1.5 border-b border-slate-800 flex items-center justify-between gap-2">
        <span className="font-semibold text-white truncate">{point?.label || label}</span>
        {point?.key && (
          <span className="font-mono text-[11px] text-slate-400 shrink-0">{point.key}</span>
        )}
      </div>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-2 text-[#94A3B8]">
            <span className="w-2 h-2 rounded-full bg-sky-400 shrink-0" />
            <span>Remitted</span>
          </span>
          <span className="font-mono font-semibold text-white tabular-nums">
            {formatPhpCurrency(amount)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#94A3B8]">Entries</span>
          <span className="font-mono font-medium text-slate-200 tabular-nums">{count}</span>
        </div>
      </div>
    </div>
  );
};

const formatCompactAxisPhp = (val: number): string => {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}₱${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}₱${Math.round(abs / 1_000)}k`;
  return `${sign}₱${Math.round(abs)}`;
};

const formatDisplayDate = (ymd: string): string => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd || '—';
  const [y, m, d] = ymd.split('-').map((n) => parseInt(n, 10));
  const dt = new Date(y, m - 1, d, 12, 0, 0, 0);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

export const ExecutiveDashboardView: React.FC<ExecutiveDashboardViewProps> = ({
  onNavigate,
  canAccessSubtab = () => true,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [summary, setSummary] = useState<ExecutiveSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedLabel, setLastSyncedLabel] = useState<string | null>(null);

  const loadSummary = useCallback(async (signal?: AbortSignal) => {
    try {
      const data = await api.getDashboardStats(signal);
      if (!signal?.aborted) {
        const clientTime = new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        setSummary(data);
        setLastSyncedLabel(data.synced_at || clientTime);
        setError(null);
        setLoading(false);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (!signal?.aborted) {
        setError(err instanceof Error ? err.message : 'Failed to load executive telemetry.');
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadSummary(controller.signal);
    const onFocus = () => {
      void loadSummary();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      controller.abort();
      window.removeEventListener('focus', onFocus);
    };
  }, [loadSummary]);

  const navigateIfPermitted = (
    tab: MainTab,
    subTab: SubTab,
    presetStatus?: 'all' | ServiceMemoStatus | string
  ) => {
    if (!onNavigate || !canAccessSubtab(subTab)) return;
    onNavigate(tab, subTab, presetStatus);
  };

  // Module & Subtab Permission Flags (Client-side mirror of server-side RBAC boundaries)
  const canFinReports = canAccessSubtab('fin-reports');
  const canFinLoad = canAccessSubtab('fin-load-collection');
  const canFinancial = (canFinReports || canFinLoad) && Boolean(summary?.financial);

  const canTechAlerts = canAccessSubtab('tech-alerts');
  const canTechMemos = canAccessSubtab('tech-memos');
  const canTechMovements = canAccessSubtab('tech-movements');
  const canTechTagging = canAccessSubtab('tech-tagging');
  const canTechBarangay = canAccessSubtab('tech-barangay');

  const canMemoOps = (canTechAlerts || canTechMemos) && Boolean(summary?.technical?.memos);
  const canMovementOps =
    (canTechAlerts || canTechMovements) && Boolean(summary?.technical?.movements);
  const canMcoOps = (canTechAlerts || canTechTagging) && Boolean(summary?.technical?.mco_snapshot);
  const canBarangayOps =
    (canTechAlerts || canTechBarangay) && Boolean(summary?.technical?.barangay_coverage);

  const canTravelApprovals =
    canAccessSubtab('req-travel-allowance') && Boolean(summary?.approvals);
  const canCalendar = canAccessSubtab('general-calendar');

  const permittedInstCategories = useMemo(
    () =>
      (summary?.institutional?.category_counts || []).filter((c) =>
        canAccessSubtab(c.subtab as SubTab)
      ),
    [summary, canAccessSubtab]
  );
  const permittedRecentPdfs = useMemo(
    () =>
      (summary?.institutional?.recent_pdfs || []).filter((doc) =>
        canAccessSubtab(doc.subtab as SubTab)
      ),
    [summary, canAccessSubtab]
  );
  const canInstitutional = Boolean(summary?.institutional) && permittedInstCategories.length > 0;

  const showTechnicalCard = canMemoOps || canMovementOps;
  const showMcoCoverageCard = canMcoOps || canBarangayOps;

  // Interactive Target Permission Guards (strictly read-only drill-downs)
  const canOpenFinSubCard = Boolean(onNavigate && (canFinLoad || canFinReports));
  const canOpenTechSubCard = Boolean(onNavigate && (canTechAlerts || canTechMemos));
  const canOpenMovementSubCard = Boolean(onNavigate && canTechMovements);
  const canOpenTaggingSubCard = Boolean(onNavigate && canTechTagging);
  const canOpenRosterSubCard = Boolean(onNavigate && (canTravelApprovals || canCalendar));
  const canOpenWatchlistMemos = Boolean(onNavigate && canTechMemos);
  const canOpenWatchlistMovements = Boolean(onNavigate && canTechMovements);
  const canOpenWatchlistTravel = Boolean(onNavigate && canAccessSubtab('req-travel-allowance'));

  const memos = summary?.technical?.memos ?? null;
  const movements = summary?.technical?.movements ?? null;
  const mco = summary?.technical?.mco_snapshot ?? null;
  const coverage = summary?.technical?.barangay_coverage ?? null;
  const financial = summary?.financial ?? null;
  const loadRemittance = financial?.load_remittance ?? null;
  const showReportsChartCard = canFinReports && Boolean(financial);
  const showLoadRemittanceCard = canFinLoad && Boolean(loadRemittance);
  const sortedMonthlySeries = useMemo(
    () =>
      [...(financial?.monthly_series || [])].sort((a, b) =>
        a.period.localeCompare(b.period)
      ),
    [financial]
  );
  const approvals = summary?.approvals ?? null;
  const schedule = summary?.schedule;
  const personnel = summary?.personnel;

  // Watchlist visibility items
  const watchlistCount =
    (canMemoOps ? 1 : 0) +
    (canMovementOps ? 1 : 0) +
    (canMcoOps || canBarangayOps ? 1 : 0) +
    (canTravelApprovals ? 1 : 0);

  const visibleKpiCardsCount =
    (canFinancial ? 1 : 0) +
    (showTechnicalCard ? 1 : 0) +
    (showMcoCoverageCard ? 1 : 0) +
    1; // Card 4 (Approvals/Schedule/Roster) is always available via Calendar + Personnel

  const kpiGridColsClass =
    visibleKpiCardsCount >= 4
      ? 'lg:grid-cols-4'
      : visibleKpiCardsCount === 3
        ? 'lg:grid-cols-3'
        : visibleKpiCardsCount === 2
          ? 'lg:grid-cols-2'
          : 'lg:grid-cols-1';

  const watchlistGridColsClass =
    watchlistCount >= 4
      ? 'md:grid-cols-2 xl:grid-cols-4'
      : watchlistCount === 3
        ? 'md:grid-cols-3'
        : watchlistCount === 2
          ? 'md:grid-cols-2'
          : 'md:grid-cols-1';

  const showDistributionCard = canMcoOps || canMemoOps;

  return (
    <BlankState
      title="Executive Dashboard"
      subtitle="Read-only consolidated leadership overview across SBU financials, technical dispatch health, MCO network activity, approvals, calendar horizon, and institutional archives."
      blueprintRef={lastSyncedLabel ? `Synced ${lastSyncedLabel}` : 'Syncing telemetry...'}
    >
      {/* Sync Error Banner */}
      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-rose-700 dark:text-rose-300">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void loadSummary();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-100/60 dark:hover:bg-rose-900/40 transition-colors cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* ========================================================
          TOP KPI CARDS (Role & Module Permission Gated)
         ======================================================== */}
      <div className={`grid grid-cols-1 sm:grid-cols-2 ${kpiGridColsClass} gap-4 sm:gap-5 min-w-0`}>
        {/* KPI Card 1: Financial Surplus / Revenue + Reconciliation + MTD Load Collection */}
        {canFinancial && financial && (
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
                  {canFinReports && financial.latest_period
                    ? 'Latest Monthly Net Surplus'
                    : 'MTD Daily Load Collection'}
                </span>
                {canFinReports && financial.latest_label && (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {financial.latest_label}
                  </span>
                )}
              </div>
              <IconBox variant="amber">
                <TrendingUp className="w-[18px] h-[18px]" strokeWidth={1.85} />
              </IconBox>
            </div>

            <div className="space-y-1.5">
              {canFinReports && financial.latest_period ? (
                <>
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span
                      className={`font-display text-2xl sm:text-[26px] font-bold tracking-[-0.02em] tabular-nums ${
                        financial.latest_net_surplus_actual >= 0
                          ? 'text-slate-900 dark:text-white'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {formatPhp(financial.latest_net_surplus_actual, false)}
                    </span>
                    {financial.reconciled !== null && (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                          financial.reconciled
                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                            : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30'
                        }`}
                      >
                        {financial.reconciled ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <AlertTriangle className="w-3 h-3" />
                        )}
                        {financial.reconciled ? 'Reconciled' : 'Variance'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    Rev {formatPhp(financial.latest_revenues_actual, false)} · Exp{' '}
                    {formatPhp(financial.latest_expenses_actual, false)}
                  </p>
                </>
              ) : (
                <>
                  <div className="font-display text-2xl sm:text-[26px] font-bold tracking-[-0.02em] text-slate-900 dark:text-white tabular-nums">
                    {canFinLoad ? formatPhpCurrency(financial.mtd_load_collection) : '—'}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {canFinLoad
                      ? `${financial.mtd_load_count} entries this month`
                      : 'No monthly report uploaded yet'}
                  </p>
                </>
              )}
            </div>

            {(() => {
              const finSubTarget: SubTab = canFinLoad ? 'fin-load-collection' : 'fin-reports';
              const finSubTitle = canFinLoad
                ? 'Open Daily Load Collections'
                : 'Open Monthly Financial Reports';
              const finSubContent = (
                <>
                  {canFinLoad ? (
                    <div className="min-w-0">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                        MTD Load Remittance
                      </span>
                      <span className="text-xs font-semibold font-mono tabular-nums text-slate-800 dark:text-slate-100">
                        {formatPhpCurrency(financial.mtd_load_collection)}
                      </span>
                    </div>
                  ) : (
                    <div className="min-w-0">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                        YTD Revenues
                      </span>
                      <span className="text-xs font-semibold font-mono tabular-nums text-slate-800 dark:text-slate-100">
                        {formatPhp(financial.ytd_revenues, false)}
                      </span>
                    </div>
                  )}

                  {canOpenFinSubCard && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 dark:text-teal-300 group-hover:underline shrink-0">
                      <span>Open</span>
                      <ArrowRight className="w-3 h-3 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 motion-reduce:transform-none" />
                    </span>
                  )}
                </>
              );

              return canOpenFinSubCard ? (
                <button
                  type="button"
                  onClick={() => navigateIfPermitted('financial', finSubTarget)}
                  title={finSubTitle}
                  className={`${KPI_SUBCARD_BUTTON_CLASS} flex items-center justify-between gap-2`}
                >
                  {finSubContent}
                </button>
              ) : (
                <div className={`${KPI_SUBCARD_BASE_CLASS} flex items-center justify-between gap-2`}>
                  {finSubContent}
                </div>
              );
            })()}
          </div>
        )}

        {/* KPI Card 2: Technical Service Memo Resolution + Active Backlog + Pending Movements */}
        {showTechnicalCard && (
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Technical Service SLA
              </span>
              <IconBox variant="teal">
                <Wrench className="w-[18px] h-[18px]" strokeWidth={1.85} />
              </IconBox>
            </div>

            <div className="space-y-1.5">
              {canMemoOps && memos ? (
                memos.total === 0 ? (
                  <>
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="font-display text-2xl sm:text-[26px] font-bold tracking-[-0.02em] text-slate-900 dark:text-white tabular-nums">
                        {loading ? '--' : '—'}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                        No memos
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      No memos logged
                      {canMovementOps && movements ? ` · ${movements.pending} pending movements` : ''}
                    </p>
                  </>
                ) : (
                  <>
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="font-display text-2xl sm:text-[26px] font-bold tracking-[-0.02em] text-slate-900 dark:text-white tabular-nums">
                        {loading ? '--%' : `${memos.resolution_rate_pct}%`}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 tabular-nums">
                        {memos.closed}/{memos.total} closed
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {memos.unattended + memos.in_progress} active backlog
                      {canMovementOps && movements ? ` · ${movements.pending} pending movements` : ''}
                    </p>
                  </>
                )
              ) : (
                <>
                  <div className="font-display text-2xl sm:text-[26px] font-bold tracking-[-0.02em] text-slate-900 dark:text-white tabular-nums">
                    {movements?.pending ?? 0}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    Pending unit movements ({movements?.total ?? 0} total)
                  </p>
                </>
              )}
            </div>

            {canMemoOps && memos ? (
              (() => {
                const techTarget: SubTab = canTechAlerts ? 'tech-alerts' : 'tech-memos';
                const techBody = (
                  <>
                    <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <span>
                        Unattended:{' '}
                        <strong
                          className={
                            memos.unattended > 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-700 dark:text-slate-200'
                          }
                        >
                          {memos.unattended}
                        </strong>
                      </span>
                      {canOpenTechSubCard && (
                        <span className="inline-flex items-center gap-1 font-semibold text-teal-700 dark:text-teal-300 group-hover:underline">
                          <span>Command</span>
                          <ArrowRight className="w-3 h-3 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 motion-reduce:transform-none" />
                        </span>
                      )}
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-teal-600 dark:bg-teal-400 transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                        style={{ width: `${Math.min(100, memos.resolution_rate_pct)}%` }}
                      />
                    </div>
                  </>
                );

                return canOpenTechSubCard ? (
                  <button
                    type="button"
                    onClick={() => navigateIfPermitted('technical', techTarget)}
                    title={
                      canTechAlerts
                        ? 'Open Technical Command Center'
                        : 'Open Service Memos'
                    }
                    className={`${KPI_SUBCARD_BUTTON_CLASS} space-y-1.5`}
                  >
                    {techBody}
                  </button>
                ) : (
                  <div className={`${KPI_SUBCARD_BASE_CLASS} space-y-1.5`}>{techBody}</div>
                );
              })()
            ) : canOpenMovementSubCard ? (
              <button
                type="button"
                onClick={() => navigateIfPermitted('technical', 'tech-movements')}
                title="Open Unit Movements"
                className={`${KPI_SUBCARD_BUTTON_CLASS} flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400`}
              >
                <span>Verified: {movements?.verified ?? 0}</span>
                <span className="inline-flex items-center gap-1 font-semibold text-teal-700 dark:text-teal-300 group-hover:underline">
                  <span>Movements</span>
                  <ArrowRight className="w-3 h-3 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 motion-reduce:transform-none" />
                </span>
              </button>
            ) : (
              <div
                className={`${KPI_SUBCARD_BASE_CLASS} flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400`}
              >
                <span>Verified: {movements?.verified ?? 0}</span>
              </div>
            )}
          </div>
        )}

        {/* KPI Card 3: MCO Active Rate + MoM Dormant Delta + Quarterly Barangay Coverage */}
        {showMcoCoverageCard && (
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                MCO Health &amp; Coverage
              </span>
              <IconBox variant="amber">
                <Users className="w-[18px] h-[18px]" strokeWidth={1.85} />
              </IconBox>
            </div>

            <div className="space-y-1.5">
              {canMcoOps && mco ? (
                <>
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="font-display text-2xl sm:text-[26px] font-bold tracking-[-0.02em] text-slate-900 dark:text-white tabular-nums">
                      {loading ? '--%' : `${mco.active_rate_pct}%`}
                    </span>
                    {mco.dormant_mom_delta !== null && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border tabular-nums ${
                          mco.dormant_mom_delta > 0
                            ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25'
                            : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                        }`}
                      >
                        {mco.dormant_mom_delta > 0 ? '+' : ''}
                        {mco.dormant_mom_delta} dormant MoM
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {mco.active.toLocaleString()} active · {mco.dormant.toLocaleString()} dormant
                    {mco.latest_period ? ` (${mco.latest_period})` : ''}
                  </p>
                </>
              ) : (
                <>
                  <div className="font-display text-2xl sm:text-[26px] font-bold tracking-[-0.02em] text-slate-900 dark:text-white tabular-nums">
                    {coverage ? `${coverage.coverage_pct}%` : '--%'}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {coverage
                      ? `${coverage.current_quarter} ${coverage.current_year}: ${coverage.visited_this_quarter}/${coverage.total_registered} barangays`
                      : 'Quarterly visit coverage'}
                  </p>
                </>
              )}
            </div>

            {canBarangayOps && coverage ? (
              <div className={`${KPI_SUBCARD_BASE_CLASS} space-y-1.5`}>
                <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <span>
                    {coverage.current_quarter} Coverage ({coverage.visited_this_quarter}/
                    {coverage.total_registered})
                  </span>
                  <span className="font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                    {coverage.coverage_pct}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-amber-500 dark:bg-amber-400 transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{ width: `${Math.min(100, coverage.coverage_pct)}%` }}
                  />
                </div>
              </div>
            ) : canOpenTaggingSubCard ? (
              <button
                type="button"
                onClick={() => navigateIfPermitted('technical', 'tech-tagging')}
                title="Open Active / Dormant Tagging"
                className={`${KPI_SUBCARD_BUTTON_CLASS} flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400`}
              >
                <span>Expired: {mco?.expired ?? 0} · Never loaded: {mco?.never_loaded ?? 0}</span>
                <span className="inline-flex items-center gap-1 font-semibold text-teal-700 dark:text-teal-300 group-hover:underline shrink-0">
                  <span>Tagging</span>
                  <ArrowRight className="w-3 h-3 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 motion-reduce:transform-none" />
                </span>
              </button>
            ) : (
              <div
                className={`${KPI_SUBCARD_BASE_CLASS} flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400`}
              >
                <span>Expired: {mco?.expired ?? 0} · Never loaded: {mco?.never_loaded ?? 0}</span>
              </div>
            )}
          </div>
        )}

        {/* KPI Card 4: Pending Travel Allowance Approvals + 14-Day Calendar Events + Active Personnel */}
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {canTravelApprovals ? 'Approvals & SBU Cadence' : '14-Day Schedule & Roster'}
            </span>
            <IconBox variant="teal">
              <ClipboardCheck className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
          </div>

          <div className="space-y-1.5">
            {canTravelApprovals && approvals ? (
              <>
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="font-display text-2xl sm:text-[26px] font-bold tracking-[-0.02em] text-slate-900 dark:text-white tabular-nums">
                    {approvals.pending_count}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 tabular-nums">
                    {approvals.is_org_wide ? 'Awaiting approval' : 'My pending'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {formatPhpCurrency(approvals.pending_total_amount)} pending ·{' '}
                  {schedule?.upcoming_14d_count ?? 0} calendar events (14d)
                </p>
              </>
            ) : (
              <>
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="font-display text-2xl sm:text-[26px] font-bold tracking-[-0.02em] text-slate-900 dark:text-white tabular-nums">
                    {schedule?.upcoming_14d_count ?? 0}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-teal-500/12 text-teal-700 dark:text-teal-300 border border-teal-500/25 tabular-nums">
                    Next 14 days
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {schedule?.pending_14d_count ?? 0} scheduled events open
                </p>
              </>
            )}
          </div>

          {(() => {
            const rosterSubContent = (
              <>
                <div className="min-w-0">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                    Active SBU Personnel
                  </span>
                  <span className="text-xs font-semibold font-mono tabular-nums text-slate-800 dark:text-slate-100">
                    {personnel ? `${personnel.active_count} / ${personnel.total_count} active` : '--'}
                  </span>
                </div>
                {canOpenRosterSubCard && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 dark:text-teal-300 group-hover:underline shrink-0">
                    <span>{canTravelApprovals ? 'Queue' : 'Calendar'}</span>
                    <ArrowRight className="w-3 h-3 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 motion-reduce:transform-none" />
                  </span>
                )}
              </>
            );

            return canOpenRosterSubCard ? (
              <button
                type="button"
                onClick={() =>
                  canTravelApprovals
                    ? navigateIfPermitted('requests', 'req-travel-allowance')
                    : navigateIfPermitted('general', 'general-calendar')
                }
                title={
                  canTravelApprovals
                    ? 'Open Travel Allowance approvals queue'
                    : 'Open SBU Calendar'
                }
                className={`${KPI_SUBCARD_BUTTON_CLASS} flex items-center justify-between gap-2`}
              >
                {rosterSubContent}
              </button>
            ) : (
              <div className={`${KPI_SUBCARD_BASE_CLASS} flex items-center justify-between gap-2`}>
                {rosterSubContent}
              </div>
            );
          })()}
        </div>
      </div>

      {/* ========================================================
          4-ITEM EXECUTIVE ATTENTION WATCHLIST (Permission Gated)
         ======================================================== */}
      {watchlistCount > 0 && (
        <div className="p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3.5 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" strokeWidth={1.85} />
              <h3 className="font-display text-[15px] sm:text-base font-semibold tracking-[-0.01em] text-slate-800 dark:text-slate-100">
                Executive Attention Watchlist
              </h3>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
              <Radio
                className={`w-3 h-3 ${loading ? 'text-slate-400' : 'text-emerald-500'}`}
                strokeWidth={2}
              />
              {loading ? 'Syncing Telemetry...' : 'Live Operations Sync'}
            </span>
          </div>

          <div className={`grid grid-cols-1 ${watchlistGridColsClass} gap-3.5 min-w-0`}>
            {/* Item 1: Unattended Service Memos */}
            {canMemoOps && memos &&
              (() => {
                const memoWatchlistBody = (
                  <>
                    <div className="space-y-1 w-full">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                          Unattended Service Memos
                        </span>
                        {memos.oldest_unattended_days !== null && memos.unattended > 0 && (
                          <span className="px-1.5 py-0.5 rounded text-[11px] font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300 tabular-nums">
                            {memos.oldest_unattended_days}d oldest
                          </span>
                        )}
                      </div>
                      <div className="font-display text-2xl font-bold tracking-[-0.02em] tabular-nums text-slate-900 dark:text-white">
                        {memos.unattended}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                        {memos.in_progress} in progress · {memos.total} total tickets
                      </p>
                    </div>
                    {canOpenWatchlistMemos && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-300 group-hover:underline w-fit">
                        <span>Review Unattended</span>
                        <ArrowRight className={WATCHLIST_ARROW_CLASS} strokeWidth={2} />
                      </span>
                    )}
                  </>
                );

                return canOpenWatchlistMemos ? (
                  <button
                    type="button"
                    onClick={() => navigateIfPermitted('technical', 'tech-memos', 'unattended')}
                    title="Review unattended service memos"
                    className="group w-full text-left p-3.5 rounded-lg border border-rose-200/90 dark:border-rose-900/60 border-l-4 border-l-rose-500 bg-rose-50/45 dark:bg-rose-950/20 hover:bg-rose-50/85 dark:hover:bg-rose-950/35 hover:border-rose-300 dark:hover:border-rose-700 hover:shadow-xs flex flex-col justify-between gap-2.5 transition-[background-color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
                  >
                    {memoWatchlistBody}
                  </button>
                ) : (
                  <div className="p-3.5 rounded-lg border border-rose-200/90 dark:border-rose-900/60 border-l-4 border-l-rose-500 bg-rose-50/45 dark:bg-rose-950/20 flex flex-col justify-between gap-2.5">
                    {memoWatchlistBody}
                  </div>
                );
              })()}

            {/* Item 2: Pending Unit Movements */}
            {canMovementOps && movements &&
              (() => {
                const movementsWatchlistBody = (
                  <>
                    <div className="space-y-1 w-full">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                          Pending Unit Movements
                        </span>
                        <ArrowLeftRight className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      </div>
                      <div className="font-display text-2xl font-bold tracking-[-0.02em] tabular-nums text-slate-900 dark:text-white">
                        {movements.pending}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                        {movements.completed} completed · {movements.verified} verified
                      </p>
                    </div>
                    {canOpenWatchlistMovements && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 dark:text-amber-300 group-hover:underline w-fit">
                        <span>Inspect Movements</span>
                        <ArrowRight className={WATCHLIST_ARROW_CLASS} strokeWidth={2} />
                      </span>
                    )}
                  </>
                );

                return canOpenWatchlistMovements ? (
                  <button
                    type="button"
                    onClick={() => navigateIfPermitted('technical', 'tech-movements')}
                    title="Inspect pending unit movements"
                    className="group w-full text-left p-3.5 rounded-lg border border-amber-200/90 dark:border-amber-900/60 border-l-4 border-l-amber-500 bg-amber-50/45 dark:bg-amber-950/20 hover:bg-amber-50/85 dark:hover:bg-amber-950/35 hover:border-amber-300 dark:hover:border-amber-700 hover:shadow-xs flex flex-col justify-between gap-2.5 transition-[background-color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40"
                  >
                    {movementsWatchlistBody}
                  </button>
                ) : (
                  <div className="p-3.5 rounded-lg border border-amber-200/90 dark:border-amber-900/60 border-l-4 border-l-amber-500 bg-amber-50/45 dark:bg-amber-950/20 flex flex-col justify-between gap-2.5">
                    {movementsWatchlistBody}
                  </div>
                );
              })()}

            {/* Item 3: Dormant Hotspots & Unvisited Barangays (Dual-Action Card — Aggregate Barangay Names Only) */}
            {(canMcoOps || canBarangayOps) && (mco || coverage) && (
              <div className="p-3.5 rounded-lg border border-teal-200/90 dark:border-teal-900/60 border-l-4 border-l-teal-600 bg-teal-50/45 dark:bg-teal-950/20 flex flex-col justify-between gap-2.5">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                      {canBarangayOps ? 'Unvisited Sites & Dormancy' : 'Top Dormant Hotspots'}
                    </span>
                    <MapPin className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  </div>
                  <div className="font-display text-2xl font-bold tracking-[-0.02em] tabular-nums text-slate-900 dark:text-white">
                    {canBarangayOps && coverage
                      ? coverage.unvisited_count
                      : (mco?.dormant ?? 0).toLocaleString()}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">
                    {canMcoOps && mco && mco.top_dormant_barangays.length > 0
                      ? `Hotspots: ${mco.top_dormant_barangays
                          .slice(0, 2)
                          .map((b) => `${b.barangay} (${b.dormant_count})`)
                          .join(', ')}`
                      : canBarangayOps && coverage && coverage.unvisited_sample.length > 0
                        ? `Unvisited: ${coverage.unvisited_sample.slice(0, 2).join(', ')}`
                        : 'All registered sites tracked'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {onNavigate && canBarangayOps && canAccessSubtab('tech-barangay') && (
                    <button
                      type="button"
                      onClick={() => navigateIfPermitted('technical', 'tech-barangay')}
                      title="Open Barangay Visits coverage"
                      className="group/btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-white/80 dark:bg-slate-900/70 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/70 hover:bg-teal-100/80 dark:hover:bg-teal-900/50 hover:border-teal-300 dark:hover:border-teal-600 transition-[background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
                    >
                      <span>Barangays</span>
                      <ArrowRight
                        className="w-3.5 h-3.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/btn:translate-x-0.5 motion-reduce:transform-none"
                        strokeWidth={2}
                      />
                    </button>
                  )}
                  {onNavigate && canMcoOps && canAccessSubtab('tech-tagging') && (
                    <button
                      type="button"
                      onClick={() => navigateIfPermitted('technical', 'tech-tagging')}
                      title="Open MCO Active / Dormant Tagging"
                      className="group/btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-white/80 dark:bg-slate-900/70 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/70 hover:bg-teal-100/80 dark:hover:bg-teal-900/50 hover:border-teal-300 dark:hover:border-teal-600 transition-[background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
                    >
                      <span>MCO Tagging</span>
                      <ArrowRight
                        className="w-3.5 h-3.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/btn:translate-x-0.5 motion-reduce:transform-none"
                        strokeWidth={2}
                      />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Item 4: Pending Travel Allowances (Non-Drafts Only) */}
            {canTravelApprovals && approvals &&
              (() => {
                const travelWatchlistBody = (
                  <>
                    <div className="space-y-1 w-full">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-indigo-800 dark:text-indigo-300">
                          Travel Allowance Queue
                        </span>
                        <Wallet className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      </div>
                      <div className="font-display text-2xl font-bold tracking-[-0.02em] tabular-nums text-slate-900 dark:text-white">
                        {approvals.pending_count}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                        {approvals.approved_unpaid_count} approved awaiting release ·{' '}
                        {approvals.disbursed_mtd_count} disbursed MTD
                      </p>
                    </div>
                    {canOpenWatchlistTravel && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300 group-hover:underline w-fit">
                        <span>Review Queue</span>
                        <ArrowRight className={WATCHLIST_ARROW_CLASS} strokeWidth={2} />
                      </span>
                    )}
                  </>
                );

                return canOpenWatchlistTravel ? (
                  <button
                    type="button"
                    onClick={() => navigateIfPermitted('requests', 'req-travel-allowance')}
                    title="Open Travel Allowance approvals queue"
                    className="group w-full text-left p-3.5 rounded-lg border border-indigo-200/90 dark:border-indigo-900/60 border-l-4 border-l-indigo-500 bg-indigo-50/45 dark:bg-indigo-950/20 hover:bg-indigo-50/85 dark:hover:bg-indigo-950/35 hover:border-indigo-300 dark:hover:border-indigo-700 hover:shadow-xs flex flex-col justify-between gap-2.5 transition-[background-color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                  >
                    {travelWatchlistBody}
                  </button>
                ) : (
                  <div className="p-3.5 rounded-lg border border-indigo-200/90 dark:border-indigo-900/60 border-l-4 border-l-indigo-500 bg-indigo-50/45 dark:bg-indigo-950/20 flex flex-col justify-between gap-2.5">
                    {travelWatchlistBody}
                  </div>
                );
              })()}
          </div>
        </div>
      )}

      {/* ========================================================
          CHART 1 & DISTRIBUTION BARS ROW (Permission Gated)
         ======================================================== */}
      {(showReportsChartCard || showDistributionCard) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 min-w-0">
          {/* Chart 1: Multi-Month Financial Performance (Strictly Monthly Reports) */}
          {showReportsChartCard && financial && (
            <div
              className={`${
                showDistributionCard ? 'lg:col-span-7' : 'lg:col-span-12'
              } p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 min-w-0 overflow-hidden`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-[15px] sm:text-base font-semibold tracking-[-0.01em] text-slate-800 dark:text-slate-100">
                    Multi-Month Financial Performance
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Monthly report revenues, expenses &amp; net surplus trend ({financial.reports_count}{' '}
                    period{financial.reports_count === 1 ? '' : 's'})
                  </p>
                </div>
                {onNavigate && canAccessSubtab('fin-reports') && (
                  <button
                    type="button"
                    onClick={() => navigateIfPermitted('financial', 'fin-reports')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline shrink-0 cursor-pointer"
                  >
                    <span>Financial Reports</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {sortedMonthlySeries.length < 2 ? (
                <div className="h-60 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center text-center p-6 gap-2.5">
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xs">
                    <TrendingUp className="w-5 h-5 text-amber-500" strokeWidth={1.85} />
                  </div>
                  <div className="space-y-1 max-w-md">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {sortedMonthlySeries.length === 1
                        ? `1 Report Period Recorded (${sortedMonthlySeries[0].label})`
                        : 'No Monthly Financial Reports Uploaded Yet'}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Upload at least two monthly financial workbooks to render the multi-month comparison chart.
                    </p>
                  </div>
                  {onNavigate && canAccessSubtab('fin-reports') && (
                    <button
                      type="button"
                      onClick={() => navigateIfPermitted('financial', 'fin-reports')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white transition-colors cursor-pointer"
                    >
                      <span>Go to Monthly Reports</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ) : (
                <div className="relative h-64 w-full min-w-0 overflow-hidden [contain:layout_paint]">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={50}>
                    <ComposedChart
                      data={sortedMonthlySeries}
                      margin={{ top: 12, right: 16, left: 4, bottom: 8 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke={isDark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(148, 163, 184, 0.28)'}
                      />
                      <XAxis
                        dataKey="period"
                        interval={0}
                        tickFormatter={(val) => formatCompactMonthTick(String(val))}
                        tick={{ fontSize: 10.5, fill: isDark ? '#94A3B8' : '#64748B' }}
                        axisLine={{ stroke: isDark ? '#334155' : '#CBD5E1' }}
                        tickLine={false}
                        tickMargin={6}
                        padding={{ left: 8, right: 8 }}
                      />
                      <YAxis
                        tickFormatter={formatCompactAxisPhp}
                        tick={{ fontSize: 11, fill: isDark ? '#94A3B8' : '#64748B' }}
                        axisLine={false}
                        tickLine={false}
                        width={62}
                      />
                      <Tooltip
                        content={<ExecutiveFinancialTooltip />}
                        allowEscapeViewBox={{ x: false, y: false }}
                        isAnimationActive={false}
                        cursor={{
                          fill: isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(15, 23, 42, 0.04)',
                        }}
                      />
                      <Legend
                        content={() => (
                          <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                              <span
                                className="w-2.5 h-2.5 rounded-xs shrink-0"
                                style={{ backgroundColor: '#006677' }}
                              />
                              <span>Revenues</span>
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                              <span
                                className="w-2.5 h-2.5 rounded-xs shrink-0"
                                style={{ backgroundColor: '#F59E0B' }}
                              />
                              <span>Expenses</span>
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                              <span
                                className="w-3 h-0.5 rounded-full shrink-0"
                                style={{ backgroundColor: '#10B981' }}
                              />
                              <span>Net Surplus</span>
                            </span>
                          </div>
                        )}
                      />
                      <Bar
                        dataKey="revenues"
                        name="Revenues"
                        fill="#006677"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={26}
                        isAnimationActive={false}
                      />
                      <Bar
                        dataKey="expenses"
                        name="Expenses"
                        fill="#F59E0B"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={26}
                        isAnimationActive={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="net_surplus"
                        name="Net Surplus"
                        stroke="#10B981"
                        strokeWidth={2.5}
                        dot={{ r: 3.5, fill: '#10B981', stroke: '#ffffff', strokeWidth: 2 }}
                        activeDot={{ r: 5, fill: '#10B981', stroke: '#ffffff', strokeWidth: 2 }}
                        isAnimationActive={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          )}

          {/* MCO Lifecycle & Memo Findings Distribution Card */}
          {showDistributionCard && (
            <div
              className={`${
                showReportsChartCard ? 'lg:col-span-5' : 'lg:col-span-12'
              } p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5 min-w-0 overflow-hidden`}
            >
              <div>
                <h3 className="font-display text-[15px] sm:text-base font-semibold tracking-[-0.01em] text-slate-800 dark:text-slate-100">
                  MCO &amp; Field Findings Breakdown
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Aggregated consumer status mix &amp; service memo unit inspection findings
                </p>
              </div>

              {/* MCO Lifecycle Distribution Bar */}
              {canMcoOps && mco && (() => {
                const canNavigateTagging = Boolean(onNavigate) && canAccessSubtab('tech-tagging');
                const mcoStatusTiles = [
                  { label: 'Active', val: mco.active, dotCls: 'bg-emerald-500', filter: 'ACTIVE' },
                  { label: 'Expired', val: mco.expired, dotCls: 'bg-amber-500', filter: 'EXPIRED' },
                  { label: 'Dormant', val: mco.dormant, dotCls: 'bg-rose-500', filter: 'DORMANT' },
                  {
                    label: 'Never Loaded',
                    val: mco.never_loaded,
                    dotCls: 'bg-slate-400',
                    filter: 'NEVER LOADED',
                  },
                ];

                return (
                  <div className="space-y-2.5">
                    {canNavigateTagging ? (
                      <button
                        type="button"
                        onClick={() => navigateIfPermitted('technical', 'tech-tagging', 'ALL')}
                        title="Open Active / Dormant Tagging"
                        className="w-full flex items-center justify-between text-xs rounded-md py-0.5 -mx-1 px-1 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 group"
                      >
                        <span className="font-semibold text-slate-700 dark:text-slate-200 group-hover:text-teal-700 dark:group-hover:text-teal-300 inline-flex items-center gap-1 transition-colors">
                          <span>MCO Lifecycle Snapshot</span>
                          <ArrowRight className="w-3 h-3 opacity-70 group-hover:translate-x-0.5 transition-transform" />
                        </span>
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                          {mco.total.toLocaleString()} accounts
                        </span>
                      </button>
                    ) : (
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          MCO Lifecycle Snapshot
                        </span>
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                          {mco.total.toLocaleString()} accounts
                        </span>
                      </div>
                    )}
                    {mco.total > 0 ? (
                      <>
                        <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                          {[
                            { key: 'active', val: mco.active, cls: 'bg-emerald-500' },
                            { key: 'expired', val: mco.expired, cls: 'bg-amber-500' },
                            { key: 'dormant', val: mco.dormant, cls: 'bg-rose-500' },
                            { key: 'never', val: mco.never_loaded, cls: 'bg-slate-400 dark:bg-slate-600' },
                          ].map((seg) =>
                            seg.val > 0 ? (
                              <div
                                key={seg.key}
                                className={`${seg.cls} h-full transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]`}
                                style={{ width: `${(seg.val / mco.total) * 100}%` }}
                                title={`${seg.key}: ${seg.val}`}
                              />
                            ) : null
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-[11px]">
                          {mcoStatusTiles.map((tile) =>
                            canNavigateTagging ? (
                              <button
                                key={tile.filter}
                                type="button"
                                onClick={() =>
                                  navigateIfPermitted('technical', 'tech-tagging', tile.filter)
                                }
                                title={`Filter Active / Dormant Tagging by ${tile.label}`}
                                className="w-full flex items-center justify-between rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-transparent hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-100/70 dark:hover:bg-slate-800 px-2.5 py-1.5 transition-[transform,opacity,background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
                              >
                                <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                  <span className={`w-2 h-2 rounded-full ${tile.dotCls}`} />
                                  {tile.label}
                                </span>
                                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                                  {tile.val.toLocaleString()}
                                </span>
                              </button>
                            ) : (
                              <div
                                key={tile.filter}
                                className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-slate-800/50 px-2.5 py-1.5"
                              >
                                <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                  <span className={`w-2 h-2 rounded-full ${tile.dotCls}`} />
                                  {tile.label}
                                </span>
                                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                                  {tile.val.toLocaleString()}
                                </span>
                              </div>
                            )
                          )}
                        </div>
                      </>
                    ) : (
                      <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                        No account snapshot imported yet.
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* Service Memo Findings Distribution Bar */}
              {canMemoOps && memos && (
                <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {(() => {
                    const canNavigateMemos = Boolean(onNavigate) && canAccessSubtab('tech-memos');
                    const f = memos.findings;
                    const totalFindings =
                      f.operational +
                      f.tampered +
                      f.replacement +
                      f.fire_damaged +
                      f.other;
                    const findingPills = [
                      { label: 'Operational', val: f.operational, dotCls: 'bg-emerald-500', show: true },
                      { label: 'Replacements', val: f.replacement, dotCls: 'bg-amber-500', show: true },
                      { label: 'Tampered', val: f.tampered, dotCls: 'bg-rose-500', show: true },
                      { label: 'Fire', val: f.fire_damaged, dotCls: 'bg-orange-600', show: f.fire_damaged > 0 },
                    ].filter((p) => p.show);

                    return (
                      <>
                        {canNavigateMemos ? (
                          <button
                            type="button"
                            onClick={() => navigateIfPermitted('technical', 'tech-memos')}
                            title="Open Service Memos"
                            className="w-full flex items-center justify-between text-xs rounded-md py-0.5 -mx-1 px-1 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 group"
                          >
                            <span className="font-semibold text-slate-700 dark:text-slate-200 group-hover:text-teal-700 dark:group-hover:text-teal-300 inline-flex items-center gap-1 transition-colors">
                              <span>Service Memo Unit Findings</span>
                              <ArrowRight className="w-3 h-3 opacity-70 group-hover:translate-x-0.5 transition-transform" />
                            </span>
                            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                              {totalFindings.toLocaleString()} units
                            </span>
                          </button>
                        ) : (
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-700 dark:text-slate-200">
                              Service Memo Unit Findings
                            </span>
                            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                              {totalFindings.toLocaleString()} units
                            </span>
                          </div>
                        )}
                        {totalFindings > 0 ? (
                          <>
                            <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                              {[
                                { key: 'Operational', val: f.operational, cls: 'bg-emerald-500' },
                                { key: 'Replacement', val: f.replacement, cls: 'bg-amber-500' },
                                { key: 'Tampered', val: f.tampered, cls: 'bg-rose-500' },
                                { key: 'Fire Damaged', val: f.fire_damaged, cls: 'bg-orange-600' },
                                { key: 'Other', val: f.other, cls: 'bg-slate-400 dark:bg-slate-600' },
                              ].map((seg) =>
                                seg.val > 0 ? (
                                  <div
                                    key={seg.key}
                                    className={`${seg.cls} h-full transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]`}
                                    style={{ width: `${(seg.val / totalFindings) * 100}%` }}
                                    title={`${seg.key}: ${seg.val}`}
                                  />
                                ) : null
                              )}
                            </div>
                            <div className="flex flex-wrap gap-2 text-[11px]">
                              {findingPills.map((pill) =>
                                canNavigateMemos ? (
                                  <button
                                    key={pill.label}
                                    type="button"
                                    onClick={() => navigateIfPermitted('technical', 'tech-memos')}
                                    title={`View ${pill.label} findings in Service Memos`}
                                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-slate-50 dark:bg-slate-800/50 border border-transparent hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-100/70 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-[transform,opacity,background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
                                  >
                                    <span className={`w-2 h-2 rounded-full ${pill.dotCls}`} />
                                    {pill.label}: <strong className="tabular-nums">{pill.val}</strong>
                                  </button>
                                ) : (
                                  <span
                                    key={pill.label}
                                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-slate-50 dark:bg-slate-800/50 text-slate-700 dark:text-slate-300"
                                  >
                                    <span className={`w-2 h-2 rounded-full ${pill.dotCls}`} />
                                    {pill.label}: <strong className="tabular-nums">{pill.val}</strong>
                                  </span>
                                )
                              )}
                            </div>
                          </>
                        ) : canNavigateMemos ? (
                          <button
                            type="button"
                            onClick={() => navigateIfPermitted('technical', 'tech-memos')}
                            title="Open Service Memos"
                            className="w-full text-left py-1.5 px-2.5 -mx-1 rounded-lg text-xs text-slate-500 dark:text-slate-400 border border-transparent hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-teal-700 dark:hover:text-teal-300 flex items-center justify-between transition-[transform,opacity,background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
                          >
                            <span>No unit inspection findings logged yet.</span>
                            <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
                          </button>
                        ) : (
                          <p className="text-xs text-slate-500 dark:text-slate-400 py-1">
                            No unit inspection findings logged yet.
                          </p>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ========================================================
          CHART 2: DAILY LOAD REMITTANCE OVERVIEW (fin-load-collection)
         ======================================================== */}
      {showLoadRemittanceCard && loadRemittance && (
        <div className="p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5 min-w-0 overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <IconBox variant="teal">
                <Wallet className="w-[18px] h-[18px]" strokeWidth={1.85} />
              </IconBox>
              <div>
                <h3 className="font-display text-[15px] sm:text-base font-semibold tracking-[-0.01em] text-slate-800 dark:text-slate-100">
                  Daily Load Remittance Overview
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Total Remitted:{' '}
                  <strong className="font-semibold text-slate-800 dark:text-slate-100">
                    {formatPhpCurrency(loadRemittance.total_amount)}
                  </strong>{' '}
                  across {loadRemittance.total_count} logged{' '}
                  {loadRemittance.total_count === 1 ? 'entry' : 'entries'} · MTD:{' '}
                  {formatPhpCurrency(loadRemittance.mtd_amount)} ({loadRemittance.mtd_count})
                </p>
              </div>
            </div>
            {onNavigate && canAccessSubtab('fin-load-collection') && (
              <button
                type="button"
                onClick={() => navigateIfPermitted('financial', 'fin-load-collection')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline shrink-0 cursor-pointer"
              >
                <span>Load Collections</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {loadRemittance.total_count === 0 ? (
            <div className="py-5 px-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/30 border border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center gap-2 text-center">
              <Wallet className="w-4 h-4 text-slate-400 shrink-0" />
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                No daily load remittance entries logged yet.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch min-w-0">
              {/* Collection Category Breakdown */}
              <div className="lg:col-span-5 rounded-xl bg-slate-50/70 dark:bg-slate-800/35 border border-slate-200/70 dark:border-slate-800 p-4 sm:p-5 space-y-3.5 min-w-0">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Collection Category Breakdown
                  </span>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {loadRemittance.total_count} entries
                  </span>
                </div>

                <div className="space-y-3">
                  {loadRemittance.categories.map((cat) => {
                    const style = LOAD_CATEGORY_STYLES[cat.category] || LOAD_CATEGORY_STYLES.Others;
                    return (
                      <div key={cat.category} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200 min-w-0">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${style.dotClass}`} />
                            <span className="truncate">{cat.category}</span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              ({cat.count})
                            </span>
                          </span>
                          <span className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              {cat.share_pct}%
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {formatPhpCurrency(cat.amount)}
                            </span>
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-700/70 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${style.barClass} transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]`}
                            style={{ width: `${Math.min(100, Math.max(cat.amount > 0 ? 3 : 0, cat.share_pct))}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Remittance Trend Chart by Logged Date or Period */}
              <div className="lg:col-span-7 flex flex-col justify-between space-y-2 min-w-0">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {loadRemittance.trend_granularity === 'month'
                      ? 'Monthly Remittance Trend'
                      : 'Remittance Trend by Logged Date'}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {loadRemittance.trend_granularity === 'month'
                      ? `${loadRemittance.trend_points.length} active months`
                      : `${loadRemittance.trend_points.length} active collection day${loadRemittance.trend_points.length === 1 ? '' : 's'}`}
                  </span>
                </div>

                <div className="relative h-52 w-full min-w-0 overflow-hidden [contain:layout_paint]">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={50}>
                    <BarChart
                      data={loadRemittance.trend_points}
                      margin={{ top: 12, right: 16, left: 4, bottom: 8 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke={isDark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(148, 163, 184, 0.28)'}
                      />
                      <XAxis
                        dataKey="label"
                        interval={0}
                        tick={{ fontSize: 10.5, fill: isDark ? '#94A3B8' : '#64748B' }}
                        axisLine={{ stroke: isDark ? '#334155' : '#CBD5E1' }}
                        tickLine={false}
                        tickMargin={6}
                        padding={{ left: 8, right: 8 }}
                      />
                      <YAxis
                        tickFormatter={formatCompactAxisPhp}
                        tick={{ fontSize: 11, fill: isDark ? '#94A3B8' : '#64748B' }}
                        axisLine={false}
                        tickLine={false}
                        width={58}
                      />
                      <Tooltip
                        content={<LoadRemittanceTooltip />}
                        allowEscapeViewBox={{ x: false, y: false }}
                        isAnimationActive={false}
                        cursor={{
                          fill: isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(15, 23, 42, 0.04)',
                        }}
                      />
                      <Bar
                        dataKey="amount"
                        name="Remitted"
                        fill="#0284c7"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={36}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================
          BOTTOM FEEDS: 14-DAY CALENDAR HORIZON + RECENT INSTITUTIONAL PDFS
         ======================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 min-w-0">
        {/* Upcoming 14-Day Calendar Events */}
        <div
          className={`${
            canInstitutional ? 'lg:col-span-6' : 'lg:col-span-12'
          } p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 min-w-0`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <IconBox variant="teal">
                <Calendar className="w-[18px] h-[18px]" strokeWidth={1.85} />
              </IconBox>
              <div>
                <h3 className="font-display text-[15px] sm:text-base font-semibold tracking-[-0.01em] text-slate-800 dark:text-slate-100">
                  Upcoming 14-Day SBU Schedule
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Shared cooperative events &amp; milestones ({schedule?.upcoming_14d_count ?? 0} total)
                </p>
              </div>
            </div>
            {onNavigate && canCalendar && (
              <button
                type="button"
                onClick={() => navigateIfPermitted('general', 'general-calendar')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline shrink-0 cursor-pointer"
              >
                <span>Open Calendar</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {!schedule || schedule.upcoming_events.length === 0 ? (
            <div className="py-3.5 px-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/30 border border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center gap-2 text-center">
              <Clock className="w-4 h-4 text-slate-400 shrink-0" />
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                No calendar events scheduled in the next 14 days
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {schedule.upcoming_events.map((ev, idx) => {
                const colorMeta = getEventColorClasses(ev.color);
                return (
                  <div
                    key={`${ev.id}-${ev.date}-${idx}`}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${colorMeta.dotClass}`} />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {ev.title}
                        </p>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="tabular-nums">{formatDisplayDate(ev.date)}</span>
                          <span>·</span>
                          <span>
                            {ev.is_all_day
                              ? 'All day'
                              : formatTime12h(ev.start_time) || 'Scheduled'}
                          </span>
                          <span>·</span>
                          <span className="truncate">{ev.category}</span>
                        </div>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${
                        ev.status === 'Completed'
                          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                          : ev.status === 'In Progress'
                            ? 'bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/25'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {ev.status}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Institutional PDFs (Title, Category, Date Issued — Permission Gated) */}
        {canInstitutional && (
          <div className="lg:col-span-6 p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <IconBox variant="amber">
                  <Landmark className="w-[18px] h-[18px]" strokeWidth={1.85} />
                </IconBox>
                <div>
                  <h3 className="font-display text-[15px] sm:text-base font-semibold tracking-[-0.01em] text-slate-800 dark:text-slate-100">
                    Recent Institutional Documents
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Latest archived governance PDFs across permitted repositories
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
                <ShieldCheck className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                {summary?.institutional?.total_docs ?? 0} PDFs
              </span>
            </div>

            {/* Category Quick-Filter Pills */}
            <div className="flex flex-wrap gap-1.5">
              {permittedInstCategories.map((cat) => (
                <button
                  key={cat.category}
                  type="button"
                  onClick={() => navigateIfPermitted('institutional', cat.subtab as SubTab)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-50 dark:bg-slate-800/70 hover:bg-teal-50 dark:hover:bg-teal-950/40 text-slate-700 dark:text-slate-200 hover:text-teal-800 dark:hover:text-teal-300 border border-slate-200/80 dark:border-slate-700/80 transition-colors cursor-pointer"
                >
                  <span>{cat.label}</span>
                  <span className="px-1.5 py-0.2 rounded-full text-[11px] font-bold bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200 tabular-nums">
                    {cat.count}
                  </span>
                </button>
              ))}
            </div>

            {permittedRecentPdfs.length === 0 ? (
              <div className="py-3.5 px-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/30 border border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center gap-2 text-center">
                <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  No Institutional PDFs archived yet
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {permittedRecentPdfs.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => navigateIfPermitted('institutional', doc.subtab as SubTab)}
                    className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 dark:hover:bg-slate-800/40 -mx-2 px-2 rounded-lg transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText
                        className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0"
                        strokeWidth={1.85}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 group-hover:text-teal-700 dark:group-hover:text-teal-300 truncate">
                          {doc.title}
                        </p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="px-1.5 py-0.2 rounded text-[11px] font-medium bg-amber-500/12 text-amber-800 dark:text-amber-300 border border-amber-500/20">
                            {doc.category_label}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            Issued {formatDisplayDate(doc.date_issued)}
                          </span>
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-teal-600 dark:group-hover:text-teal-300 shrink-0 transition-colors" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </BlankState>
  );
};
