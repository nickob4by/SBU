import React, { useMemo, useRef, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  AlertTriangle,
  ArrowLeftRight,
  Calendar,
  CalendarRange,
  CheckCircle2,
  ClipboardList,
  Clock,
  Compass,
  Eye,
  FileCheck2,
  Flame,
  HardHat,
  Lock,
  MapPin,
  Moon,
  MoreVertical,
  RefreshCw,
  ShieldAlert,
  Users,
  Wrench,
} from 'lucide-react';
import { IconBox } from '../../components/common/IconBox';
import {
  TableContainer,
  TableThead,
  TABLE_BODY_CLASS,
  STICKY_RIGHT_SHADOW_CLASS,
  getClickableRowProps,
  getTableCellClass,
  getTableRowClass,
  useHorizontalScrollShadow,
} from '../../components/common/TableContainer';
import { RowActionMenuState } from '../../components/common/RowActionMenuPortal';
import { RowActionMenu, RowActionMenuItem } from '../../components/common/RowActionMenu';
import { SubTab } from '../../components/Sidebar';
import { ServiceMemo, ServiceMemoStatus } from '../../types/serviceMemo';
import { QuarterFilter } from '../../types/barangayVisit';
import { formatShortPeriod } from '../../types/accountStatus';
import { formatCompactDateRange } from '../../types/fieldTravel';
import type {
  AccountTaggingFilterPreset,
  BarangayVisitFilterPreset,
  MovementFilterPreset,
  PriorityAlertFilter,
  TechnicalMemoSummary,
  TechnicalSummaryResponse,
} from '../../types/technicalSummary';

interface CurrentUserInfo {
  id?: string;
  name: string;
  username: string;
  personnel_type?: string;
  is_admin?: boolean;
  allowed_subtabs?: string[];
}

interface TechnicalAlertsCommandCenterProps {
  summary: TechnicalSummaryResponse | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  memos: ServiceMemo[];
  memosLoaded: boolean;
  currentUser?: CurrentUserInfo | null;
  onOpenMyMemos: () => void;
  onNavigateMemos: (options: {
    status?: 'all' | ServiceMemoStatus;
    view?: 'memos' | 'ledger';
    search?: string;
  }) => void;
  onInspectMemoDetails: (memo: ServiceMemo) => void;
  onNavigateBarangay: (preset: Omit<BarangayVisitFilterPreset, 'nonce'>) => void;
  onNavigateTagging: (preset: Omit<AccountTaggingFilterPreset, 'nonce'>) => void;
  onNavigateMovements: (preset: Omit<MovementFilterPreset, 'nonce'>) => void;
  onNavigateTravels: () => void;
}

type QueueCategory = 'overdue_memos' | 'unverified_movements' | 'dormant_hotspots';

interface PriorityQueueRow {
  key: string;
  category: QueueCategory;
  categoryLabel: string;
  categoryBadgeClass: string;
  referenceCode: string;
  locationLabel: string;
  detailTitle: string;
  detailSub: string;
  ageStatusLabel: string;
  ageStatusBadgeClass: string;
  sortWeight: number;
  memo?: ServiceMemo;
  memoNumber?: string;
  isAssignedToMe?: boolean;
  movementNumber?: string;
  barangayName?: string;
  barangaySearchToken?: string;
}

interface MemoCountTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    dataKey?: string | number;
    value?: number | string;
    color?: string;
  }>;
  label?: string;
}

const MemoCountTooltip: React.FC<MemoCountTooltipProps> = ({ active, payload, label }) => {
  if (!active || !payload || payload.length === 0) return null;

  const total = payload.reduce((acc, item) => acc + (Number(item.value) || 0), 0);

  return (
    <div
      style={{
        backgroundColor: '#0F172A',
        border: '1px solid #1E293B',
        borderRadius: '10px',
        boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.35)',
        padding: '10px 14px',
        maxWidth: '260px',
      }}
      className="min-w-[180px] text-xs space-y-2 pointer-events-none"
    >
      {label && (
        <div className="font-semibold text-white pb-1 border-b border-slate-800 flex items-center justify-between gap-3">
          <span>{label}</span>
          <span className="font-mono text-[11px] text-slate-300 tabular-nums">{total} total</span>
        </div>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const val = Number(entry.value) || 0;
          return (
            <div key={`${entry.name || idx}`} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-2 text-slate-300">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: entry.color || '#0d9488' }}
                />
                <span>{entry.name}</span>
              </span>
              <span className="font-mono font-semibold text-white tabular-nums">
                {val} {val === 1 ? 'memo' : 'memos'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

function computeDaysSinceDate(dateStr?: string | null): number {
  if (!dateStr) return 0;
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return 0;
  const parsed = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(parsed.getTime())) return 0;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = today.getTime() - parsed.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

function isUserAssignedToMemo(memo: { assigned_personnel?: string[] }, user?: CurrentUserInfo | null): boolean {
  if (!user) return false;
  const currentName = (user.name || '').trim().toLowerCase();
  const currentUsername = (user.username || '').trim().toLowerCase();
  if (!currentName && !currentUsername) return false;
  return (memo.assigned_personnel || []).some((p) => {
    const pLower = p.toLowerCase();
    return (
      (currentName.length > 0 && (pLower.includes(currentName) || currentName.includes(pLower))) ||
      (currentUsername.length > 0 && pLower.includes(currentUsername))
    );
  });
}

function buildMemoSummaryFromList(memos: ServiceMemo[]): TechnicalMemoSummary {
  const result: TechnicalMemoSummary = {
    unattended: 0,
    in_progress: 0,
    attended: 0,
    paid: 0,
    dasureco: { unattended: 0, in_progress: 0, attended: 0, paid: 0 },
    menba: { unattended: 0, in_progress: 0, attended: 0, paid: 0 },
    oldest_unattended_days: null,
    findings: {
      operational: 0,
      tampered: 0,
      replacement: 0,
      battery_replacement: 0,
      unit_replacement: 0,
      fire_damaged: 0,
      other: 0,
    },
    overdue_memos: [],
  };

  for (const memo of memos) {
    const isMenba = memo.memo_type === 'menba';
    const team = isMenba ? result.menba : result.dasureco;
    const rawStatus = String(memo.status || '').toLowerCase();

    const normalized =
      rawStatus === 'paid' ||
      (isMenba && memo.is_paid && rawStatus !== 'unattended' && rawStatus !== 'in_progress')
        ? 'paid'
        : rawStatus === 'attended' || rawStatus === 'billed'
        ? 'attended'
        : rawStatus === 'in_progress'
        ? 'in_progress'
        : 'unattended';

    result[normalized] += 1;
    team[normalized] += 1;

    if (normalized === 'unattended') {
      const daysPending = computeDaysSinceDate(memo.date_created);
      result.oldest_unattended_days =
        result.oldest_unattended_days === null
          ? daysPending
          : Math.max(result.oldest_unattended_days, daysPending);
      result.overdue_memos.push({
        id: memo.id,
        memo_number: memo.memo_number,
        memo_type: memo.memo_type,
        title: memo.title,
        barangays: memo.barangays || [],
        assigned_personnel: memo.assigned_personnel || [],
        priority: memo.priority,
        date_created: memo.date_created,
        days_pending: daysPending,
      });
    }

    const units = memo.unit_findings || [];
    if (units.length > 0) {
      for (const u of units) {
        if (u.finding_category === 'operational') result.findings.operational += 1;
        else if (u.finding_category === 'tampered') result.findings.tampered += 1;
        else if (u.finding_category === 'battery_replacement') result.findings.battery_replacement += 1;
        else if (u.finding_category === 'unit_replacement') result.findings.unit_replacement += 1;
        else if (u.finding_category === 'fire_damaged') result.findings.fire_damaged += 1;
        else result.findings.other += 1;
      }
    } else if (normalized !== 'unattended') {
      result.findings.operational += memo.findings_operational || 0;
      result.findings.tampered += memo.findings_tampered || 0;
      result.findings.battery_replacement += memo.findings_battery_replacement || 0;
      result.findings.unit_replacement += memo.findings_unit_replacement || 0;
      result.findings.fire_damaged += memo.findings_fire_damaged || 0;
      result.findings.other += memo.findings_other || 0;
    }
  }

  result.findings.replacement =
    result.findings.battery_replacement + result.findings.unit_replacement;

  result.overdue_memos.sort(
    (a, b) =>
      b.days_pending - a.days_pending ||
      a.date_created.localeCompare(b.date_created) ||
      a.memo_number.localeCompare(b.memo_number)
  );

  return result;
}

export const TechnicalAlertsCommandCenter: React.FC<TechnicalAlertsCommandCenterProps> = ({
  summary,
  loading,
  error,
  onRetry,
  memos,
  memosLoaded,
  currentUser,
  onOpenMyMemos,
  onNavigateMemos,
  onInspectMemoDetails,
  onNavigateBarangay,
  onNavigateTagging,
  onNavigateMovements,
  onNavigateTravels,
}) => {
  const [queueFilter, setQueueFilter] = useState<PriorityAlertFilter>('all');
  const [hiddenTeamSeries, setHiddenTeamSeries] = useState<Record<string, boolean>>({});
  const [actionMenu, setActionMenu] = useState<RowActionMenuState<PriorityQueueRow> | null>(null);
  const queueScrollRef = useRef<HTMLDivElement | null>(null);
  const [fallbackCalendar] = useState(() => {
    const now = new Date();
    const month = now.getMonth() + 1;
    const quarter = month <= 3 ? 'Q1' : month <= 6 ? 'Q2' : month <= 9 ? 'Q3' : 'Q4';
    return { quarter, year: now.getFullYear() };
  });

  const canAccessSubtab = (subTab: SubTab): boolean => {
    if (!currentUser) return true;
    if (currentUser.is_admin) return true;
    return Array.isArray(currentUser.allowed_subtabs)
      ? currentUser.allowed_subtabs.includes(subTab)
      : false;
  };

  const canOpenMyMemos = canAccessSubtab('tech-my-memos');
  const canOpenMemos = canAccessSubtab('tech-memos');
  const canOpenBarangay = canAccessSubtab('tech-barangay');
  const canOpenTagging = canAccessSubtab('tech-tagging');
  const canOpenMovements = canAccessSubtab('tech-movements');
  const canOpenTravels = canAccessSubtab('tech-travels');

  // Reconcile live memos state with backend summary so local edits reflect immediately
  const liveMemoSummary = useMemo<TechnicalMemoSummary>(() => {
    if (memosLoaded) {
      return buildMemoSummaryFromList(memos);
    }
    if (summary?.memo_summary) {
      return summary.memo_summary;
    }
    return buildMemoSummaryFromList([]);
  }, [memos, memosLoaded, summary]);

  const memoMapByIdOrNumber = useMemo(() => {
    const map = new Map<string, ServiceMemo>();
    for (const m of memos) {
      map.set(m.id, m);
      map.set(m.memo_number, m);
    }
    return map;
  }, [memos]);

  // Personal open dispatches for the conditional dispatch banner
  const myOpenMemos = useMemo(() => {
    if (!currentUser || !memosLoaded) return [];
    return memos.filter((m) => {
      const st = String(m.status || '').toLowerCase();
      if (st !== 'unattended' && st !== 'in_progress') return false;
      return isUserAssignedToMemo(m, currentUser);
    });
  }, [memos, memosLoaded, currentUser]);

  const myUnattendedCount = useMemo(
    () => myOpenMemos.filter((m) => String(m.status).toLowerCase() === 'unattended').length,
    [myOpenMemos]
  );
  const myInProgressCount = myOpenMemos.length - myUnattendedCount;

  // Recharts horizontal bar dataset: Team vs Status
  const memoChartData = useMemo(
    () => [
      {
        status: 'Unattended',
        dasureco: liveMemoSummary.dasureco.unattended,
        menba: liveMemoSummary.menba.unattended,
      },
      {
        status: 'In Progress',
        dasureco: liveMemoSummary.dasureco.in_progress,
        menba: liveMemoSummary.menba.in_progress,
      },
      {
        status: 'Attended',
        dasureco: liveMemoSummary.dasureco.attended,
        menba: liveMemoSummary.menba.attended,
      },
      {
        status: 'Paid',
        dasureco: liveMemoSummary.dasureco.paid,
        menba: liveMemoSummary.menba.paid,
      },
    ],
    [liveMemoSummary]
  );

  const totalMemoCount =
    liveMemoSummary.unattended +
    liveMemoSummary.in_progress +
    liveMemoSummary.attended +
    liveMemoSummary.paid;

  // Build unified Priority Action Queue rows
  const allQueueRows = useMemo<PriorityQueueRow[]>(() => {
    const rows: PriorityQueueRow[] = [];

    for (const item of liveMemoSummary.overdue_memos) {
      const isOverdue = item.days_pending >= 3;
      const fullMemo = memoMapByIdOrNumber.get(item.id) || memoMapByIdOrNumber.get(item.memo_number);
      const barangayStr =
        item.barangays.length > 0 ? item.barangays.join(', ') : 'No barangay tagged';
      const personnelStr =
        item.assigned_personnel.length > 0
          ? item.assigned_personnel.join(', ')
          : 'Unassigned team';
      const teamTag = item.memo_type === 'menba' ? 'MENBA' : 'DASURECO';

      rows.push({
        key: `memo-${item.id}`,
        category: 'overdue_memos',
        categoryLabel: isOverdue ? 'Overdue Memo' : 'Unattended Memo',
        categoryBadgeClass: isOverdue
          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30',
        referenceCode: item.memo_number,
        locationLabel: barangayStr,
        detailTitle: item.title || 'Service Memo Dispatch',
        detailSub: `${teamTag} · ${personnelStr} · Priority: ${item.priority}`,
        ageStatusLabel: isOverdue
          ? `Overdue (${item.days_pending}d)`
          : item.days_pending === 0
          ? 'Today · Unattended'
          : `${item.days_pending}d Pending`,
        ageStatusBadgeClass: isOverdue
          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30',
        sortWeight: (isOverdue ? 3000 : 1800) + item.days_pending,
        memo: fullMemo,
        memoNumber: item.memo_number,
        isAssignedToMe: isUserAssignedToMemo(item, currentUser),
      });
    }

    if (summary?.unit_movements?.recent_pending) {
      for (const mv of summary.unit_movements.recent_pending) {
        rows.push({
          key: `mv-${mv.id}`,
          category: 'unverified_movements',
          categoryLabel: 'Unverified Movement',
          categoryBadgeClass:
            'bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30',
          referenceCode: mv.movement_number,
          locationLabel: mv.barangay || mv.project_batch,
          detailTitle: `${mv.activity_type}: ${mv.account_name}`,
          detailSub: `Serial ${mv.unit_serial_no} · ${mv.personnel} (${mv.project_batch})`,
          ageStatusLabel: mv.days_age === 0 ? 'Pending · Today' : `Pending · ${mv.days_age}d`,
          ageStatusBadgeClass:
            'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30',
          sortWeight: 1500 + mv.days_age,
          movementNumber: mv.movement_number,
        });
      }
    }

    if (summary?.barangay_coverage?.unvisited_barangays) {
      const dormantHotspots = summary.barangay_coverage.unvisited_barangays
        .filter((b) => b.dormant_count > 0)
        .slice(0, 12);

      for (const hotspot of dormantHotspots) {
        const searchToken = hotspot.barangay.split(',')[0]?.trim() || hotspot.barangay;
        rows.push({
          key: `hotspot-${hotspot.id}`,
          category: 'dormant_hotspots',
          categoryLabel: 'Dormant Hotspot',
          categoryBadgeClass:
            'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30',
          referenceCode: hotspot.id,
          locationLabel: `${hotspot.barangay} (${hotspot.municipality})`,
          detailTitle: `${hotspot.dormant_count.toLocaleString()} dormant MCO ${
            hotspot.dormant_count === 1 ? 'account' : 'accounts'
          }`,
          detailSub:
            hotspot.expired_count > 0
              ? `${hotspot.expired_count.toLocaleString()} expired · ${
                  hotspot.last_visited_date
                    ? `Last visited ${hotspot.last_visited_date}`
                    : 'No visit logged'
                }`
              : hotspot.last_visited_date
              ? `Last visited ${hotspot.last_visited_date}`
              : 'Unvisited this quarter · No visit logged',
          ageStatusLabel: `Unvisited (${summary.barangay_coverage.current_quarter})`,
          ageStatusBadgeClass:
            'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30',
          sortWeight: 1000 + Math.min(hotspot.dormant_count, 499),
          barangayName: hotspot.barangay,
          barangaySearchToken: searchToken,
        });
      }
    }

    return rows.sort((a, b) => b.sortWeight - a.sortWeight);
  }, [liveMemoSummary.overdue_memos, memoMapByIdOrNumber, summary, currentUser]);

  const queueCounts = useMemo(() => {
    let overdue = 0;
    let movements = 0;
    let hotspots = 0;
    for (const r of allQueueRows) {
      if (r.category === 'overdue_memos') overdue += 1;
      else if (r.category === 'unverified_movements') movements += 1;
      else if (r.category === 'dormant_hotspots') hotspots += 1;
    }
    return {
      all: allQueueRows.length,
      overdue_memos: overdue,
      unverified_movements: movements,
      dormant_hotspots: hotspots,
    };
  }, [allQueueRows]);

  const filteredQueueRows = useMemo(() => {
    if (queueFilter === 'all') return allQueueRows;
    return allQueueRows.filter((r) => r.category === queueFilter);
  }, [allQueueRows, queueFilter]);

  const { canScrollRight } = useHorizontalScrollShadow(
    queueScrollRef,
    `${queueFilter}-${filteredQueueRows.length}`
  );

  const openActionMenu = (buttonEl: HTMLButtonElement, row: PriorityQueueRow) => {
    if (actionMenu?.item.key === row.key) {
      setActionMenu(null);
      return;
    }
    const rect = buttonEl.getBoundingClientRect();
    const containerRect = queueScrollRef.current?.getBoundingClientRect();
    setActionMenu({
      anchorRect: {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
      },
      containerBottom:
        containerRect && containerRect.height > 0 ? containerRect.bottom : window.innerHeight,
      item: row,
      key: row.key,
    });
  };

  const handlePrimaryRowAction = (row: PriorityQueueRow) => {
    if (row.category === 'overdue_memos') {
      if (row.memo) {
        onInspectMemoDetails(row.memo);
      } else if (canOpenMemos) {
        onNavigateMemos({ status: 'unattended', view: 'memos', search: row.memoNumber || '' });
      }
      return;
    }
    if (row.category === 'unverified_movements') {
      if (canOpenMovements) {
        onNavigateMovements({ status: 'Pending', searchQuery: row.movementNumber || '' });
      }
      return;
    }
    if (row.category === 'dormant_hotspots') {
      if (canOpenTagging) {
        onNavigateTagging({ status: 'DORMANT', searchQuery: row.barangaySearchToken || '' });
      } else if (canOpenBarangay && summary) {
        onNavigateBarangay({
          coverageFilter: 'UNVISITED',
          barangay: row.barangayName || null,
          quarter: summary.barangay_coverage.current_quarter as QuarterFilter,
          year: String(summary.barangay_coverage.current_year),
        });
      }
    }
  };

  const buildRowMenuConfig = (row: PriorityQueueRow) => {
    const items: RowActionMenuItem[] = [];

    if (row.category === 'overdue_memos') {
      if (row.memo) {
        items.push({
          key: 'inspect-memo',
          label: 'View Memo Details',
          icon: Eye,
          tone: 'view',
          onClick: () => onInspectMemoDetails(row.memo!),
        });
      }
      items.push({
        key: 'open-memos',
        label: 'Open in Service Memos',
        icon: FileCheck2,
        tone: 'edit',
        disabled: !canOpenMemos,
        title: !canOpenMemos ? 'Access restricted for your account' : undefined,
        onClick: () =>
          onNavigateMemos({ status: 'unattended', view: 'memos', search: row.memoNumber || '' }),
      });
      if (row.isAssignedToMe) {
        items.push({
          key: 'open-my-memos',
          label: 'Open My Service Memos',
          icon: HardHat,
          tone: 'utility',
          disabled: !canOpenMyMemos,
          title: !canOpenMyMemos ? 'Access restricted for your account' : undefined,
          onClick: onOpenMyMemos,
        });
      }
    } else if (row.category === 'unverified_movements') {
      items.push({
        key: 'verify-movement',
        label: 'Open in Unit Movements',
        icon: ArrowLeftRight,
        tone: 'view',
        disabled: !canOpenMovements,
        title: !canOpenMovements ? 'Access restricted for your account' : undefined,
        onClick: () =>
          onNavigateMovements({ status: 'Pending', searchQuery: row.movementNumber || '' }),
      });
    } else if (row.category === 'dormant_hotspots') {
      items.push({
        key: 'inspect-dormant',
        label: 'Inspect Dormant Accounts',
        icon: Users,
        tone: 'view',
        disabled: !canOpenTagging,
        title: !canOpenTagging ? 'Access restricted for your account' : undefined,
        onClick: () =>
          onNavigateTagging({ status: 'DORMANT', searchQuery: row.barangaySearchToken || '' }),
      });
      items.push({
        key: 'open-barangay-visits',
        label: 'Open Barangay Visits',
        icon: Compass,
        tone: 'edit',
        disabled: !canOpenBarangay,
        title: !canOpenBarangay ? 'Access restricted for your account' : undefined,
        onClick: () => {
          if (!summary) return;
          onNavigateBarangay({
            coverageFilter: 'UNVISITED',
            barangay: row.barangayName || null,
            quarter: summary.barangay_coverage.current_quarter as QuarterFilter,
            year: String(summary.barangay_coverage.current_year),
          });
        },
      });
      items.push({
        key: 'schedule-travel',
        label: 'Schedule Field Travel',
        icon: Calendar,
        tone: 'utility',
        dividerBefore: true,
        disabled: !canOpenTravels,
        title: !canOpenTravels ? 'Access restricted for your account' : undefined,
        onClick: onNavigateTravels,
      });
    }

    return {
      code: row.referenceCode,
      status: row.categoryLabel,
      items,
    };
  };

  const isInitialLoading = loading && !summary;

  // Format Account Snapshot MoM subtitle
  const dormantSubMetric = useMemo(() => {
    if (isInitialLoading) return 'Loading latest snapshot';
    if (!summary) return '0 expired';
    const snap = summary.account_snapshot;
    if (!snap) {
      return summary.total_mco_accounts
        ? `${summary.total_mco_accounts.toLocaleString()} MCOs tracked`
        : '0 expired';
    }
    if (!snap.has_snapshot && snap.total === 0) {
      return 'No account snapshot imported';
    }
    const deltaText =
      snap.dormant_mom_delta === null
        ? snap.latest_period
          ? `Baseline (${formatShortPeriod(snap.latest_period, true)})`
          : 'Baseline period'
        : snap.dormant_mom_delta > 0
        ? `+${snap.dormant_mom_delta.toLocaleString()} MoM`
        : snap.dormant_mom_delta < 0
        ? `${snap.dormant_mom_delta.toLocaleString()} MoM`
        : '0 MoM';
    return `${deltaText} · ${snap.expired.toLocaleString()} expired`;
  }, [isInitialLoading, summary]);

  const activeTripsList = summary?.field_travels?.schedules ?? [];
  const activeTripsCount = activeTripsList.length;
  const barangayCoverage = summary?.barangay_coverage;
  const unitMovementsSummary = summary?.unit_movements;
  const accountSnapshot = summary?.account_snapshot;

  const unvisitedVal = barangayCoverage?.unvisited_count ?? 0;
  const visitedVal = barangayCoverage?.visited_this_quarter ?? 0;
  const totalBgysVal = barangayCoverage?.total_registered ?? 0;
  const activeQuarter = barangayCoverage?.current_quarter ?? fallbackCalendar.quarter;
  const activeYear = barangayCoverage?.current_year ?? fallbackCalendar.year;
  const dormantVal = accountSnapshot ? accountSnapshot.dormant : (summary?.dormant_accounts ?? 0);
  const pendingMovementsVal = unitMovementsSummary?.pending_count ?? 0;

  const kpiCards = [
    {
      key: 'memos',
      title: 'Unattended Service Memos',
      value:
        isInitialLoading && !memosLoaded
          ? '--'
          : liveMemoSummary.unattended.toLocaleString(),
      subMetric:
        isInitialLoading && !memosLoaded
          ? 'Syncing ticket queue'
          : `${liveMemoSummary.in_progress} in progress · ${
              liveMemoSummary.unattended > 0
                ? `Oldest: ${liveMemoSummary.oldest_unattended_days ?? 0}d`
                : 'All attended'
            }`,
      variant: 'rose' as const,
      icon: Clock,
      titleClass: 'text-rose-700 dark:text-rose-300',
      permitted: canOpenMemos,
      actionHint: 'Open unattended service memos',
      onClick: () => onNavigateMemos({ status: 'unattended', view: 'memos', search: '' }),
    },
    {
      key: 'barangay',
      title: 'Unvisited Barangays',
      value: isInitialLoading ? '--' : unvisitedVal.toLocaleString(),
      subMetric: isInitialLoading
        ? 'Syncing quarterly coverage'
        : `${visitedVal} of ${totalBgysVal} covered this quarter (${activeQuarter})`,
      variant: 'amber' as const,
      icon: Compass,
      titleClass: 'text-amber-700 dark:text-amber-300',
      permitted: canOpenBarangay,
      actionHint: 'Open unvisited barangays',
      onClick: () => {
        onNavigateBarangay({
          coverageFilter: 'UNVISITED',
          barangay: null,
          quarter: activeQuarter as QuarterFilter,
          year: String(activeYear),
        });
      },
    },
    {
      key: 'dormant',
      title: 'Dormant Accounts',
      value: isInitialLoading ? '--' : dormantVal.toLocaleString(),
      subMetric: dormantSubMetric,
      variant: 'rose' as const,
      icon: Users,
      titleClass: 'text-rose-700 dark:text-rose-300',
      permitted: canOpenTagging,
      actionHint: 'Open dormant account tagging',
      onClick: () => onNavigateTagging({ status: 'DORMANT', searchQuery: '' }),
    },
    {
      key: 'movements',
      title: 'Pending Unit Verifications',
      value: isInitialLoading ? '--' : pendingMovementsVal.toLocaleString(),
      subMetric: isInitialLoading
        ? 'Syncing unit movements'
        : `${activeTripsCount} active field ${activeTripsCount === 1 ? 'trip' : 'trips'}`,
      variant: 'teal' as const,
      icon: ArrowLeftRight,
      titleClass: 'text-teal-700 dark:text-teal-300',
      permitted: canOpenMovements,
      actionHint: 'Open pending unit movements',
      onClick: () => onNavigateMovements({ status: 'Pending', searchQuery: '' }),
    },
  ];

  const findingBadges = [
    {
      key: 'operational',
      label: 'Operational',
      count: liveMemoSummary.findings.operational,
      icon: CheckCircle2,
      className:
        'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
    },
    {
      key: 'tampered',
      label: 'Tampered',
      count: liveMemoSummary.findings.tampered,
      icon: ShieldAlert,
      className: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25',
    },
    {
      key: 'replacement',
      label: 'Replacement',
      count: liveMemoSummary.findings.replacement,
      icon: Wrench,
      className: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25',
    },
    {
      key: 'fire_damaged',
      label: 'Fire-Damaged',
      count: liveMemoSummary.findings.fire_damaged,
      icon: Flame,
      className: 'bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-500/25',
    },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Error Alert Banner (only shown if summary fetch failed) */}
      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/70 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 text-xs text-rose-800 dark:text-rose-200">
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="min-h-[34px] px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-700 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100/70 dark:hover:bg-rose-900/40 inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-rose-600"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry Sync
          </button>
        </div>
      )}

      {/* 1. Conditional Personal Dispatch Banner */}
      {canOpenMyMemos && myOpenMemos.length > 0 && (
        <div className="p-4 rounded-xl bg-teal-50/80 dark:bg-teal-950/35 border border-teal-200/90 dark:border-teal-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <IconBox variant="teal">
              <HardHat className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                You have {myOpenMemos.length} open{' '}
                {myOpenMemos.length === 1 ? 'service memo' : 'service memos'} assigned
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {myUnattendedCount} unattended · {myInProgressCount} in progress
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenMyMemos}
            className="min-h-[38px] px-4 py-2 rounded-xl bg-dasureco-teal hover:bg-dasureco-teal-dark dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
          >
            <FileCheck2 className="w-3.5 h-3.5" strokeWidth={2} />
            Open My Service Memos
          </button>
        </div>
      )}

      {/* 2. 4-Card Interactive Alert KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          const baseCardClass =
            'w-full text-left p-5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs flex flex-col justify-between gap-2.5';

          if (card.permitted) {
            return (
              <button
                key={card.key}
                type="button"
                onClick={card.onClick}
                aria-label={`${card.title}: ${card.value}. ${card.actionHint}`}
                className={`${baseCardClass} hover:border-teal-300 dark:hover:border-teal-700 hover:shadow-sm transition-[transform,opacity,background-color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40`}
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <span className={`text-xs font-semibold ${card.titleClass}`}>
                    {card.title}
                  </span>
                  <IconBox variant={card.variant}>
                    <Icon className="w-[18px] h-[18px]" strokeWidth={1.85} />
                  </IconBox>
                </div>
                <div className="font-display text-2xl sm:text-[26px] font-bold tracking-[-0.02em] text-slate-900 dark:text-white tabular-nums">
                  {card.value}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {card.subMetric}
                </p>
              </button>
            );
          }

          return (
            <div key={card.key} className={baseCardClass}>
              <div className="flex items-center justify-between gap-2 w-full">
                <span className={`text-xs font-semibold ${card.titleClass}`}>
                  {card.title}
                </span>
                <IconBox variant={card.variant}>
                  <Icon className="w-[18px] h-[18px]" strokeWidth={1.85} />
                </IconBox>
              </div>
              <div className="font-display text-2xl sm:text-[26px] font-bold tracking-[-0.02em] text-slate-900 dark:text-white tabular-nums">
                {card.value}
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="truncate">{card.subMetric}</span>
                <span className="inline-flex items-center gap-1 text-[10px] text-slate-400 shrink-0">
                  <Lock className="w-3 h-3" /> Restricted
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* 3. Two-Column Operational Radar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 min-w-0">
        {/* Left: Service Memos by Team & Unit Findings */}
        <section
          aria-labelledby="memo-radar-heading"
          className="lg:col-span-7 p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between gap-4 min-w-0 overflow-hidden"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3
                id="memo-radar-heading"
                className="font-display text-[15px] font-semibold text-slate-900 dark:text-white"
              >
                Service Memo Status by Dispatch Team
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Ticket resolution breakdown between DASURECO Staff and MENBA contractors ({totalMemoCount}{' '}
                {totalMemoCount === 1 ? 'memo' : 'memos'})
              </p>
            </div>

            {totalMemoCount > 0 && (
              <div className="flex items-center gap-3">
                {[
                  { key: 'dasureco', label: 'DASURECO Staff', color: '#0d9488' },
                  { key: 'menba', label: 'MENBA', color: '#d97706' },
                ].map((series) => {
                  const isHidden = Boolean(hiddenTeamSeries[series.key]);
                  return (
                    <button
                      key={series.key}
                      type="button"
                      aria-pressed={!isHidden}
                      onClick={() =>
                        setHiddenTeamSeries((prev) => ({ ...prev, [series.key]: !prev[series.key] }))
                      }
                      className={`inline-flex items-center gap-1.5 text-[11px] font-semibold transition-opacity cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-600 rounded px-1.5 py-0.5 ${
                        isHidden
                          ? 'opacity-40 line-through text-slate-400 dark:text-slate-500'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: series.color }}
                      />
                      <span>{series.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {totalMemoCount === 0 ? (
            <div className="h-56 w-full rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 p-6 flex flex-col items-center justify-center text-center gap-2">
              <FileCheck2 className="w-5 h-5 text-slate-400" strokeWidth={1.85} />
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 max-w-sm">
                No service memos logged yet; dispatch resolution metrics will appear here.
              </p>
            </div>
          ) : (
            <div className="relative h-56 w-full min-w-0 overflow-hidden [contain:layout_paint]">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={50}>
                <BarChart
                  data={memoChartData}
                  layout="vertical"
                  margin={{ top: 12, right: 16, left: 4, bottom: 8 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(148, 163, 184, 0.22)"
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    domain={[0, (dataMax: number) => Math.max(4, dataMax)]}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={{ stroke: 'rgba(148, 163, 184, 0.35)' }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="status"
                    width={84}
                    tick={{ fontSize: 11, fill: '#64748b', fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    content={<MemoCountTooltip />}
                    allowEscapeViewBox={{ x: false, y: false }}
                    isAnimationActive={false}
                    cursor={{ fill: 'rgba(15, 23, 42, 0.04)' }}
                  />
                  <Bar
                    dataKey="dasureco"
                    name="DASURECO Staff"
                    fill="#0d9488"
                    radius={[0, 4, 4, 0]}
                    maxBarSize={16}
                    hide={Boolean(hiddenTeamSeries.dasureco)}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="menba"
                    name="MENBA"
                    fill="#d97706"
                    radius={[0, 4, 4, 0]}
                    maxBarSize={16}
                    hide={Boolean(hiddenTeamSeries.menba)}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Unit Findings Summary Badges */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Unit Inspection Findings Summary
              </span>
              {canOpenMemos && (
                <button
                  type="button"
                  onClick={() => onNavigateMemos({ view: 'ledger' })}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-600 rounded px-1"
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  Unit Inspection Ledger
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {findingBadges.map((badge) => {
                const BadgeIcon = badge.icon;
                return (
                  <div
                    key={badge.key}
                    className={`px-3 py-2 rounded-lg border flex items-center justify-between gap-2 ${badge.className}`}
                  >
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium truncate">
                      <BadgeIcon className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                      <span className="truncate">{badge.label}</span>
                    </span>
                    <span className="font-mono text-xs font-bold tabular-nums shrink-0">
                      {badge.count.toLocaleString()}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right: Active & Upcoming Field Travels */}
        <section
          aria-labelledby="field-travels-heading"
          className="lg:col-span-5 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3
                id="field-travels-heading"
                className="font-display text-[15px] font-semibold text-slate-900 dark:text-white flex items-center gap-2"
              >
                <span>Active &amp; Upcoming Field Travels</span>
                {summary?.field_travels && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 tabular-nums">
                    {activeTripsCount}
                  </span>
                )}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {summary?.field_travels
                  ? `Trips overlapping ${summary.field_travels.window_start} to ${summary.field_travels.window_end}`
                  : 'Current week field schedules'}
              </p>
            </div>

            {canOpenTravels && (
              <button
                type="button"
                onClick={onNavigateTravels}
                className="min-h-[32px] px-3 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/50 dark:hover:bg-teal-900/60 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/70 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-teal-600"
              >
                <CalendarRange className="w-3.5 h-3.5" strokeWidth={2} />
                View Gantt
              </button>
            )}
          </div>

          <div className="flex-1 space-y-2.5 max-h-[310px] overflow-y-auto pr-1 scrollbar-thin">
            {loading && !summary ? (
              <div className="h-44 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                Loading field travel schedules...
              </div>
            ) : activeTripsList.length === 0 ? (
              <div className="h-44 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 p-4 flex flex-col items-center justify-center text-center gap-2">
                <Calendar className="w-5 h-5 text-slate-400" strokeWidth={1.85} />
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  No field trips scheduled for this week
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-xs">
                  Upcoming itineraries in the next 7 days will appear here once filed.
                </p>
              </div>
            ) : (
              activeTripsList.map((trip) => (
                <div
                  key={trip.id}
                  className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/45 border border-slate-200/80 dark:border-slate-800 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono text-xs font-bold text-teal-700 dark:text-teal-400">
                        {trip.travel_id}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                          trip.is_active_today
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                            : 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30'
                        }`}
                      >
                        {trip.is_active_today ? 'Active Today' : 'Upcoming'}
                      </span>
                      {trip.has_overnight && (
                        <span
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                          title="Includes overnight stay"
                        >
                          <Moon className="w-3 h-3" strokeWidth={2} />
                          Overnight
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[11px] font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                      {formatCompactDateRange(trip.start_date, trip.end_date)}
                    </span>
                  </div>

                  <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {trip.coordinator_name}
                  </div>

                  <div className="flex items-start gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" strokeWidth={2} />
                    <span className="line-clamp-2">
                      {trip.barangays.length > 0
                        ? trip.barangays.join(' · ')
                        : trip.general_purpose || 'Field visit itinerary'}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* 4. Unified Priority Action Queue */}
      <section
        aria-labelledby="priority-queue-heading"
        className="p-4 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <IconBox variant="rose">
              <AlertTriangle className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
            <div>
              <h3
                id="priority-queue-heading"
                className="font-display text-[15px] sm:text-base font-semibold tracking-[-0.01em] text-slate-800 dark:text-slate-100"
              >
                Unified Priority Action Queue
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Cross-module operational triage combining unattended memos, pending unit movements, and unvisited dormant barangay hotspots.
              </p>
            </div>
          </div>

          {/* Filter Pills */}
          <div
            role="group"
            aria-label="Filter priority action queue"
            className="flex flex-nowrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/70 text-xs font-semibold overflow-x-auto max-w-full shrink-0 scrollbar-thin"
          >
            {(
              [
                { id: 'all', label: 'All Alerts', count: queueCounts.all },
                { id: 'overdue_memos', label: 'Overdue Memos', count: queueCounts.overdue_memos },
                {
                  id: 'unverified_movements',
                  label: 'Unverified Movements',
                  count: queueCounts.unverified_movements,
                },
                {
                  id: 'dormant_hotspots',
                  label: 'Dormant Hotspots',
                  count: queueCounts.dormant_hotspots,
                },
              ] as Array<{ id: PriorityAlertFilter; label: string; count: number }>
            ).map((tab) => {
              const active = queueFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setQueueFilter(tab.id)}
                  className={`min-h-[30px] whitespace-nowrap shrink-0 px-2.5 py-1 text-xs rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold tabular-nums ${
                      active
                        ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300'
                        : 'bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <TableContainer
          scrollRef={queueScrollRef}
          maxHeight="max-h-[460px]"
          tabIndex={0}
          role="region"
          aria-label="Unified priority action queue"
        >
          <table className="w-full text-left text-[12px] leading-snug">
            <TableThead className="z-20">
              <tr>
                <th scope="col" className="py-3 px-3.5 whitespace-nowrap">
                  Category
                </th>
                <th scope="col" className="py-3 px-3.5 whitespace-nowrap">
                  Reference / Location
                </th>
                <th scope="col" className="py-3 px-3.5 whitespace-nowrap">
                  Alert Detail
                </th>
                <th scope="col" className="py-3 px-3.5 text-center whitespace-nowrap">
                  Age / Status
                </th>
                <th
                  scope="col"
                  className={`sticky right-0 z-30 w-11 px-2 bg-slate-50/95 dark:bg-slate-900/95 transition-shadow ${
                    canScrollRight ? STICKY_RIGHT_SHADOW_CLASS : ''
                  }`}
                >
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </TableThead>

            <tbody className={TABLE_BODY_CLASS}>
              {loading && !summary && allQueueRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                    Syncing priority alerts across Technical subsections...
                  </td>
                </tr>
              ) : filteredQueueRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center">
                    <div className="flex flex-col items-center justify-center gap-2 max-w-md mx-auto">
                      <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400">
                        <CheckCircle2 className="w-5 h-5 text-emerald-500" strokeWidth={1.85} />
                      </div>
                      <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                        {queueFilter === 'all'
                          ? 'No active priority alerts'
                          : `No alerts under "${
                              queueFilter === 'overdue_memos'
                                ? 'Overdue Memos'
                                : queueFilter === 'unverified_movements'
                                ? 'Unverified Movements'
                                : 'Dormant Hotspots'
                            }"`}
                      </span>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {queueFilter === 'all'
                          ? 'All service memos, unit movement verifications, and quarterly barangay checks are clear.'
                          : 'Switch back to All Alerts to inspect items in other operational queues.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredQueueRows.map((row) => {
                  const isMenuActive = actionMenu?.item.key === row.key;
                  const cellClass = getTableCellClass({ selected: isMenuActive });
                  const stickyRightClass = getTableCellClass({
                    selected: isMenuActive,
                    stickyOpaque: true,
                  });

                  return (
                    <tr
                      key={row.key}
                      onClick={() => handlePrimaryRowAction(row)}
                      {...getClickableRowProps(() => handlePrimaryRowAction(row))}
                      className={getTableRowClass(true, isMenuActive)}
                    >
                      <td className={`py-3 px-3.5 whitespace-nowrap ${cellClass}`}>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold ${row.categoryBadgeClass}`}
                        >
                          {row.categoryLabel}
                        </span>
                      </td>

                      <td className={`py-3 px-3.5 min-w-[200px] ${cellClass}`}>
                        <div className="space-y-0.5">
                          <div className="font-mono text-xs font-bold text-teal-700 dark:text-teal-400">
                            {row.referenceCode}
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-slate-400 shrink-0" strokeWidth={2} />
                            <span className="truncate max-w-[240px]" title={row.locationLabel}>
                              {row.locationLabel}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className={`py-3 px-3.5 min-w-[240px] ${cellClass}`}>
                        <div className="space-y-0.5">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {row.detailTitle}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[360px]" title={row.detailSub}>
                            {row.detailSub}
                          </div>
                        </div>
                      </td>

                      <td className={`py-3 px-3.5 text-center whitespace-nowrap ${cellClass}`}>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold tabular-nums ${row.ageStatusBadgeClass}`}
                        >
                          {row.ageStatusLabel}
                        </span>
                      </td>

                      <td
                        className={`sticky right-0 z-10 w-11 px-2 text-center align-middle transition-shadow ${
                          canScrollRight ? STICKY_RIGHT_SHADOW_CLASS : ''
                        } ${stickyRightClass}`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-center">
                          <button
                            type="button"
                            data-row-menu-trigger="true"
                            onClick={(e) => {
                              e.stopPropagation();
                              openActionMenu(e.currentTarget, row);
                            }}
                            aria-label={`Actions for ${row.referenceCode}`}
                            aria-haspopup="menu"
                            aria-expanded={isMenuActive}
                            className={`rounded-full p-1.5 active:scale-95 transition-[transform,opacity,background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-600 ${
                              isMenuActive
                                ? 'opacity-100 pointer-events-auto text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800'
                                : 'opacity-0 pointer-events-none text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 group-hover:opacity-100 group-hover:pointer-events-auto focus-visible:opacity-100 focus-visible:pointer-events-auto [@media(hover:none)]:opacity-100 [@media(hover:none)]:pointer-events-auto'
                            }`}
                          >
                            <MoreVertical className="w-4 h-4" strokeWidth={1.85} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </TableContainer>

        <RowActionMenu
          menu={actionMenu}
          scrollContainerRef={queueScrollRef}
          onClose={() => setActionMenu(null)}
          getMenu={buildRowMenuConfig}
        />
      </section>
    </div>
  );
};
