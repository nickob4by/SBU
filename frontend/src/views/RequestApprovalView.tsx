import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Plane,
  Plus,
  Clock,
  CheckCircle2,
  DollarSign,
  Search,
  Link2,
  Loader2,
  SlidersHorizontal,
  Eye,
  Pencil,
  Printer,
  Lock,
  MoreVertical,
  Ban,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import { BlankState } from '../components/BlankState';
import { IconBox } from '../components/common/IconBox';
import { CopySerialButton } from '../components/common/CopySerialButton';
import {
  TableContainer,
  TableThead,
  TABLE_BODY_CLASS,
  getClickableRowProps,
  getTableCellClass,
  getTableRowClass,
} from '../components/common/TableContainer';
import { RowActionMenuState } from '../components/common/RowActionMenuPortal';
import { RowActionMenu, RowActionMenuItem } from '../components/common/RowActionMenu';
import { AdminDeleteConfirmModal } from '../components/common/AdminDeleteConfirmModal';
import { clampViewportRect, toZoomedCssCoord } from '../utils/zoomPosition';
import { SubTab } from '../components/Sidebar';
import { API_BASE } from '../config/apiConfig';
import { authFetch } from '../utils/authToken';
import {
  FieldTravelSchedule,
  formatCompactDateRange,
  normalizeFieldTravelSchedule,
} from '../types/fieldTravel';
import {
  ALL_TA_STATUSES,
  AllowanceRateConfig,
  TA_STATUS_META,
  TravelAllowanceRequest,
  TravelAllowanceStatus,
  formatPeso,
  getLatestApproverFeedback,
  getTaStatusMeta,
  isSelfOwnedRequest,
  normalizeTravelAllowanceRequest,
} from '../types/travelAllowance';
import { useConfirm, useNotification } from '../context/NotificationContext';
import { AdminAllowanceRatesModal } from '../components/admin/AdminAllowanceRatesModal';
import { TravelAllowanceWizardModal } from '../components/requests/TravelAllowanceWizardModal';
import { TravelAllowanceReviewModal } from '../components/requests/TravelAllowanceReviewModal';
import { TravelAllowancePrintableModal } from '../components/requests/TravelAllowancePrintableModal';
import { FieldTravelDetailsModal } from '../components/fieldTravel/FieldTravelDetailsModal';

interface RequestApprovalViewProps {
  currentSubTab: SubTab;
  onSubTabChange: (sub: SubTab) => void;
  deepLinkTravel?: { travelId: string; nonce: number } | null;
  onConsumeDeepLink?: () => void;
  currentUser?: {
    id?: string;
    name: string;
    username: string;
    is_admin?: boolean;
    allowed_subtabs?: string[];
  } | null;
}

const DEFAULT_RATE_CONFIG: AllowanceRateConfig = {
  base_daily_rate: 950,
  overnight_multiplier: 1.5,
  via_gensan_multiplier: 1.2,
  location_multipliers: [],
  updated_at: '',
  updated_by: '',
};

type TaFilterSelection =
  | 'ALL'
  | TravelAllowanceStatus
  | 'AWAITING_GROUP'
  | 'DRAFTS_REVISIONS_GROUP';

export const RequestApprovalView: React.FC<RequestApprovalViewProps> = ({
  currentSubTab,
  onSubTabChange,
  deepLinkTravel,
  onConsumeDeepLink,
  currentUser,
}) => {
  const notify = useNotification();
  const { confirm } = useConfirm();
  const tableScrollRef = useRef<HTMLDivElement>(null);

  const isAdmin = Boolean(currentUser?.is_admin);
  const canViewAllTravels = Boolean(
    isAdmin || currentUser?.allowed_subtabs?.includes('req-travel-allowance-approve')
  );
  const actorUsername = currentUser?.username || 'admin';

  // Module B Travel Allowance States
  const [taStatusFilter, setTaStatusFilter] = useState<TaFilterSelection>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [travelRequests, setTravelRequests] = useState<TravelAllowanceRequest[]>([]);
  const [loadingTravels, setLoadingTravels] = useState(true);
  const [rateConfig, setRateConfig] = useState<AllowanceRateConfig>(DEFAULT_RATE_CONFIG);

  // Modals
  const [wizardState, setWizardState] = useState<{
    isOpen: boolean;
    editingRequest: TravelAllowanceRequest | null;
    initialTravelId: string | null;
  }>({
    isOpen: false,
    editingRequest: null,
    initialTravelId: null,
  });
  const [reviewRequest, setReviewRequest] = useState<TravelAllowanceRequest | null>(null);
  const [printRequest, setPrintRequest] = useState<TravelAllowanceRequest | null>(null);
  const [previewSchedule, setPreviewSchedule] = useState<FieldTravelSchedule | null>(null);
  const [deleteTargetRequest, setDeleteTargetRequest] =
    useState<TravelAllowanceRequest | null>(null);
  const [isRatesModalOpen, setIsRatesModalOpen] = useState(false);
  const [actionMenu, setActionMenu] =
    useState<RowActionMenuState<TravelAllowanceRequest> | null>(null);
  const [hoverTooltip, setHoverTooltip] = useState<{
    id: string;
    text: string;
    anchorRect: { top: number; bottom: number; left: number; right: number };
  } | null>(null);

  const fetchTravelRequestsAndRates = useCallback(async () => {
    try {
      setLoadingTravels(true);
      const [reqRes, rateRes] = await Promise.all([
        authFetch(`${API_BASE}/api/requests/travel-allowances`),
        authFetch(`${API_BASE}/api/reference/allowance-rates`),
      ]);
      if (reqRes.ok) {
        const data: any[] = await reqRes.json();
        setTravelRequests(
          Array.isArray(data) ? data.map(normalizeTravelAllowanceRequest) : []
        );
      }
      if (rateRes.ok) {
        const cfg: AllowanceRateConfig = await rateRes.json();
        setRateConfig(cfg);
      }
    } catch {
      notify.error('Could not load Travel Allowance Requests.');
    } finally {
      setLoadingTravels(false);
    }
  }, [actorUsername, notify]);

  useEffect(() => {
    void fetchTravelRequestsAndRates();
  }, [fetchTravelRequestsAndRates]);

  // Handle Deep-Link from Module A (Field Travel Scheduling)
  useEffect(() => {
    if (
      currentSubTab === 'req-travel-allowance' &&
      deepLinkTravel &&
      deepLinkTravel.travelId
    ) {
      setWizardState({
        isOpen: true,
        editingRequest: null,
        initialTravelId: deepLinkTravel.travelId,
      });
      onConsumeDeepLink?.();
    }
  }, [currentSubTab, deepLinkTravel, onConsumeDeepLink]);

  // Search-filtered list (drives status counts)
  const searchFilteredRequests = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return travelRequests;
    return travelRequests.filter((req) => {
      return (
        req.id.toLowerCase().includes(q) ||
        req.ta_id.toLowerCase().includes(q) ||
        (req.travel_id || '').toLowerCase().includes(q) ||
        req.coordinator_name.toLowerCase().includes(q) ||
        req.personnel.toLowerCase().includes(q) ||
        req.destination.toLowerCase().includes(q) ||
        req.purpose.toLowerCase().includes(q)
      );
    });
  }, [travelRequests, searchTerm]);

  const statusCounts = useMemo(() => {
    const counts: Record<'ALL' | TravelAllowanceStatus, number> = {
      ALL: searchFilteredRequests.length,
      Draft: 0,
      'For Approval': 0,
      'Returned for Revision': 0,
      Resubmitted: 0,
      Approved: 0,
      Disapproved: 0,
      Cancelled: 0,
    };
    for (const r of searchFilteredRequests) {
      if (r.status in counts) {
        counts[r.status as TravelAllowanceStatus] += 1;
      }
    }
    return counts;
  }, [searchFilteredRequests]);

  const filteredTravelRequests = useMemo(() => {
    if (taStatusFilter === 'ALL') return searchFilteredRequests;
    if (taStatusFilter === 'AWAITING_GROUP') {
      return searchFilteredRequests.filter(
        (r) => r.status === 'For Approval' || r.status === 'Resubmitted'
      );
    }
    if (taStatusFilter === 'DRAFTS_REVISIONS_GROUP') {
      return searchFilteredRequests.filter(
        (r) => r.status === 'Draft' || r.status === 'Returned for Revision'
      );
    }
    return searchFilteredRequests.filter((r) => r.status === taStatusFilter);
  }, [searchFilteredRequests, taStatusFilter]);

  const kpis = useMemo(() => {
    const awaiting = travelRequests.filter(
      (r) => r.status === 'For Approval' || r.status === 'Resubmitted'
    );
    const approved = travelRequests.filter((r) => r.status === 'Approved');
    const draftAndRevision = travelRequests.filter(
      (r) => r.status === 'Draft' || r.status === 'Returned for Revision'
    );
    return {
      awaitingCount: awaiting.length,
      awaitingTotal: awaiting.reduce((sum, r) => sum + (r.grand_total || r.amount || 0), 0),
      approvedCount: approved.length,
      approvedTotal: approved.reduce((sum, r) => sum + (r.grand_total || r.amount || 0), 0),
      draftAndRevisionCount: draftAndRevision.length,
      draftAndRevisionTotal: draftAndRevision.reduce(
        (sum, r) => sum + (r.grand_total || r.amount || 0),
        0
      ),
    };
  }, [travelRequests]);

  const handleToggleKpiFilter = (target: TaFilterSelection) => {
    if (currentSubTab !== 'req-travel-allowance') {
      onSubTabChange('req-travel-allowance');
    }
    setTaStatusFilter((prev) => (prev === target ? 'ALL' : target));
  };

  const handlePreviewSourceSchedule = async (req: TravelAllowanceRequest) => {
    if (!req.travel_id) return;
    if (req.schedule_snapshot && req.schedule_snapshot.travel_id) {
      setPreviewSchedule(req.schedule_snapshot);
      return;
    }
    try {
      const res = await authFetch(
        `${API_BASE}/api/technical/travels?scope=${canViewAllTravels ? 'all' : 'mine'}`
      );
      if (res.ok) {
        const list: any[] = await res.json();
        const found = list.find(
          (s) =>
            String(s.travel_id || '').toLowerCase() === req.travel_id?.toLowerCase()
        );
        if (found) {
          setPreviewSchedule(normalizeFieldTravelSchedule(found));
          return;
        }
      }
      notify.error(`Could not load source schedule ${req.travel_id}.`);
    } catch {
      notify.error(`Network error loading schedule ${req.travel_id}.`);
    }
  };

  const showRowTooltip = (el: HTMLElement, id: string, text: string) => {
    if (actionMenu) return;
    const rect = el.getBoundingClientRect();
    setHoverTooltip({
      id,
      text,
      anchorRect: {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
      },
    });
  };

  useEffect(() => {
    if (!hoverTooltip) return;
    const clearTooltip = () => setHoverTooltip(null);
    const scrollEl = tableScrollRef.current;
    window.addEventListener('scroll', clearTooltip, true);
    window.addEventListener('resize', clearTooltip);
    scrollEl?.addEventListener('scroll', clearTooltip);
    return () => {
      window.removeEventListener('scroll', clearTooltip, true);
      window.removeEventListener('resize', clearTooltip);
      scrollEl?.removeEventListener('scroll', clearTooltip);
    };
  }, [hoverTooltip]);

  const openActionMenu = (buttonEl: HTMLButtonElement, req: TravelAllowanceRequest) => {
    setHoverTooltip(null);
    if (actionMenu?.item.id === req.id) {
      setActionMenu(null);
      return;
    }
    const rect = buttonEl.getBoundingClientRect();
    const containerRect = tableScrollRef.current?.getBoundingClientRect();
    setActionMenu({
      anchorRect: {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
      },
      containerBottom:
        containerRect && containerRect.height > 0 ? containerRect.bottom : window.innerHeight,
      item: req,
      key: req.id,
    });
  };

  const handleQuickCancel = async (req: TravelAllowanceRequest) => {
    const ok = await confirm({
      title: `Cancel ${req.id}?`,
      message: req.travel_id
        ? `Cancelling ${req.id} retires its SBU-TA number permanently and releases linked schedule ${req.travel_id} back to Saved - Awaiting Travel Allowance Request.`
        : `Cancelling ${req.id} marks it permanently Cancelled.`,
      confirmText: 'Cancel Request',
      cancelText: 'Keep Request',
      variant: 'danger',
      targetBadge: req.id,
    });
    if (!ok) return;

    try {
      const res = await authFetch(
        `${API_BASE}/api/requests/travel-allowances/${encodeURIComponent(req.id)}/cancel`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ reason: 'Cancelled from Travel Allowance Ledger.' }),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify.error(body.message || body.error || 'Could not cancel request.');
        return;
      }
      notify.warning(`${req.id} marked as Cancelled.`);
      await fetchTravelRequestsAndRates();
    } catch {
      notify.error('Network error while cancelling request.');
    }
  };

  const handleQuickDelete = (req: TravelAllowanceRequest) => {
    setDeleteTargetRequest(req);
  };

  const executeQuickDelete = async (req: TravelAllowanceRequest, adminPassword: string) => {
    const res = await authFetch(
      `${API_BASE}/api/requests/travel-allowances/${encodeURIComponent(req.id)}`,
      {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Password': adminPassword,
        },
        body: JSON.stringify({ password: adminPassword }),
      }
    );
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(body.message || body.error || 'Could not delete request.');
    }
    setReviewRequest((prev) => (prev?.id === req.id ? null : prev));
    notify.success(`${req.id} permanently deleted.`);
    await fetchTravelRequestsAndRates();
  };

  return (
    <BlankState
      title="Request & Approval Operations"
      subtitle="Cooperative authorization hub for Field Travel Allowance Requests and policy allowance breakdowns."
      blueprintRef="Request & Approval Workflows"
    >
      {/* ========================================================
          TOP 3 INTERACTIVE KPI CARDS (Dual Count + Peso Metrics)
         ======================================================== */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          aria-pressed={taStatusFilter === 'AWAITING_GROUP'}
          onClick={() => handleToggleKpiFilter('AWAITING_GROUP')}
          className={`text-left p-5 rounded-xl bg-white dark:bg-slate-900 border transition-[transform,opacity,background-color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] shadow-xs space-y-2 cursor-pointer ${
            taStatusFilter === 'AWAITING_GROUP'
              ? 'border-amber-500 ring-2 ring-amber-500/30 dark:border-amber-400'
              : 'border-slate-200 dark:border-slate-800 hover:border-amber-300 dark:hover:border-amber-700'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-2">
              Awaiting Approval
              {taStatusFilter === 'AWAITING_GROUP' && (
                <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                  Filtered
                </span>
              )}
            </span>
            <IconBox variant="amber">
              <Clock className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="font-display text-2xl font-bold tracking-[-0.02em] text-slate-900 dark:text-white tabular-nums">
              {kpis.awaitingCount}{' '}
              <span className="text-xs font-normal text-slate-400 font-sans">
                {kpis.awaitingCount === 1 ? 'Request' : 'Requests'}
              </span>
            </div>
            <div className="font-mono text-sm font-bold text-amber-700 dark:text-amber-300 tabular-nums">
              {formatPeso(kpis.awaitingTotal)}
            </div>
          </div>
          <p className="text-[11px] text-slate-400">
            For Approval &amp; Resubmitted · Click to filter
          </p>
        </button>

        <button
          type="button"
          aria-pressed={taStatusFilter === 'Approved'}
          onClick={() => handleToggleKpiFilter('Approved')}
          className={`text-left p-5 rounded-xl bg-white dark:bg-slate-900 border transition-[transform,opacity,background-color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] shadow-xs space-y-2 cursor-pointer ${
            taStatusFilter === 'Approved'
              ? 'border-teal-500 ring-2 ring-teal-500/30 dark:border-teal-400'
              : 'border-slate-200 dark:border-slate-800 hover:border-teal-300 dark:hover:border-teal-700'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-2">
              Approved Allowances
              {taStatusFilter === 'Approved' && (
                <span className="px-1.5 py-0.5 rounded bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 text-[10px] font-semibold">
                  Filtered
                </span>
              )}
            </span>
            <IconBox variant="teal">
              <CheckCircle2 className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="font-display text-2xl font-bold tracking-[-0.02em] text-slate-900 dark:text-white tabular-nums">
              {formatPeso(kpis.approvedTotal)}
            </div>
            <div className="text-xs font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
              {kpis.approvedCount}{' '}
              {kpis.approvedCount === 1 ? 'Request' : 'Requests'}
            </div>
          </div>
          <p className="text-[11px] text-slate-400">
            Authorized for PDF &amp; release · Click to filter
          </p>
        </button>

        <button
          type="button"
          aria-pressed={taStatusFilter === 'DRAFTS_REVISIONS_GROUP'}
          onClick={() => handleToggleKpiFilter('DRAFTS_REVISIONS_GROUP')}
          className={`text-left p-5 rounded-xl bg-white dark:bg-slate-900 border transition-[transform,opacity,background-color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] shadow-xs space-y-2 cursor-pointer ${
            taStatusFilter === 'DRAFTS_REVISIONS_GROUP'
              ? 'border-emerald-500 ring-2 ring-emerald-500/30 dark:border-emerald-400'
              : 'border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-2">
              Drafts &amp; Revisions
              {taStatusFilter === 'DRAFTS_REVISIONS_GROUP' && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-semibold">
                  Filtered
                </span>
              )}
            </span>
            <IconBox variant="emerald">
              <DollarSign className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="font-display text-2xl font-bold tracking-[-0.02em] text-slate-900 dark:text-white tabular-nums">
              {kpis.draftAndRevisionCount}{' '}
              <span className="text-xs font-normal text-slate-400 font-sans">
                {kpis.draftAndRevisionCount === 1 ? 'Active' : 'Active'}
              </span>
            </div>
            <div className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {formatPeso(kpis.draftAndRevisionTotal)}
            </div>
          </div>
          <p className="text-[11px] text-slate-400">
            Draft &amp; Returned for Revision · Click to filter
          </p>
        </button>
      </div>

      {/* ========================================================
          TAB 1: TRAVEL ALLOWANCES LEDGER (MODULE B)
         ======================================================== */}
      {currentSubTab === 'req-travel-allowance' && (
        <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <IconBox variant="teal">
                <Plane className="w-[18px] h-[18px]" strokeWidth={1.85} />
              </IconBox>
              <div>
                <h3 className="font-display text-[15px] sm:text-base font-semibold tracking-[-0.01em] text-slate-800 dark:text-slate-100">
                  Travel Allowance Requests
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Retrieve saved <span className="font-mono">SBU-TR</span> itineraries, calculate policy daily allowances &amp; incidentals, and manage approval decisions.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setIsRatesModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  Allowance Rates
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  setWizardState({
                    isOpen: true,
                    editingRequest: null,
                    initialTravelId: null,
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" strokeWidth={2} /> New Allowance Request
              </button>
            </div>
          </div>

          {/* 8 Status Filter Pills */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setTaStatusFilter('ALL')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                taStatusFilter === 'ALL'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white shadow-2xs'
                  : 'bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <span>All</span>
              <span className="font-mono text-[11px] opacity-80">{statusCounts.ALL}</span>
            </button>

            {ALL_TA_STATUSES.map((st) => {
              const meta = TA_STATUS_META[st];
              const active = taStatusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setTaStatusFilter(st)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-[transform,opacity,background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                    active
                      ? `${meta.badgeClass} ring-2 ring-offset-1 ring-teal-500/40 dark:ring-offset-slate-900`
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                  <span>{meta.label}</span>
                  <span className="font-mono text-[11px] opacity-75">{statusCounts[st]}</span>
                </button>
              );
            })}
          </div>

          {/* Search Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search
                className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                strokeWidth={2}
              />
              <input
                type="text"
                placeholder="Search by SBU-TA#, Travel_ID, coordinator, destination..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>

            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Policy Base Rate:{' '}
              <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                {formatPeso(rateConfig.base_daily_rate)}
              </span>{' '}
              · Overnight {rateConfig.overnight_multiplier.toFixed(2)}× · Via Gensan{' '}
              {rateConfig.via_gensan_multiplier.toFixed(2)}×
            </div>
          </div>

          {/* Ledger Table */}
          {loadingTravels ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading Travel Allowance Requests...
            </div>
          ) : (
            <TableContainer scrollRef={tableScrollRef} noVerticalScroll>
              <table className="w-full text-left text-xs table-auto">
                <TableThead>
                  <tr>
                    <th className="py-2.5 px-2 whitespace-nowrap">
                      Request ID
                    </th>
                    <th className="py-2.5 px-2 whitespace-nowrap">
                      Travel_ID
                    </th>
                    <th className="py-2.5 px-2">
                      Coordinator
                    </th>
                    <th className="py-2.5 px-2 whitespace-nowrap">
                      Travel Dates
                    </th>
                    <th className="py-2.5 px-2 text-right whitespace-nowrap">
                      Grand Total
                    </th>
                    <th className="py-2.5 px-2 whitespace-nowrap">
                      Status
                    </th>
                    <th className="py-2.5 px-2 text-right whitespace-nowrap">
                      Quick Actions
                    </th>
                  </tr>
                </TableThead>
                <tbody className={TABLE_BODY_CLASS}>
                    {filteredTravelRequests.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-slate-400">
                          No Travel Allowance Requests match the active filters.
                        </td>
                      </tr>
                    ) : (
                      filteredTravelRequests.map((req) => {
                        const cellClass = getTableCellClass({ selected: false });
                        const meta = getTaStatusMeta(req.status);
                        const isApproved = req.status === 'Approved';
                        const isEditable =
                          (isAdmin || isSelfOwnedRequest(req, currentUser)) &&
                          (req.status === 'Draft' || req.status === 'Returned for Revision');
                        const feedback = getLatestApproverFeedback(req);

                        return (
                          <React.Fragment key={req.id}>
                            <tr
                              onClick={() => setReviewRequest(req)}
                              {...getClickableRowProps(() => setReviewRequest(req))}
                              className={getTableRowClass(true)}
                            >
                              <td
                                className={`py-2.5 px-2 font-semibold text-teal-700 dark:text-teal-300 whitespace-nowrap ${cellClass}`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <CopySerialButton value={req.ta_id || req.id} alwaysVisible />
                              </td>
                              <td
                                className={`py-2.5 px-2 font-mono text-[11px] whitespace-nowrap ${cellClass}`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                {req.travel_id ? (
                                  <button
                                    type="button"
                                    onClick={() => void handlePreviewSourceSchedule(req)}
                                    title={`Preview source schedule ${req.travel_id}`}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/40 dark:hover:bg-teal-900/50 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/60 font-semibold transition-colors cursor-pointer"
                                  >
                                    <Link2 className="w-3 h-3 shrink-0" />
                                    {req.travel_id}
                                  </button>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                              <td className={`py-2.5 px-2 ${cellClass}`}>
                                <div className="font-medium text-slate-900 dark:text-white truncate max-w-[155px]">
                                  {req.coordinator_name || req.personnel}
                                </div>
                                <div
                                  className="text-[10.5px] text-slate-400 truncate max-w-[170px]"
                                  title={req.destination}
                                >
                                  {req.destination || req.purpose}
                                </div>
                              </td>
                              <td className={`py-2.5 px-2 text-slate-600 dark:text-slate-300 whitespace-nowrap ${cellClass}`}>
                                {formatCompactDateRange(req.departure_date, req.return_date)}
                              </td>
                              <td className={`py-2.5 px-2 text-right font-mono font-bold tabular-nums whitespace-nowrap text-slate-900 dark:text-white ${cellClass}`}>
                                <div>{formatPeso(req.grand_total)}</div>
                                {req.incidental_fund?.has_incidental && (
                                  <div className="text-[10px] font-normal text-amber-600 dark:text-amber-400">
                                    incl. {formatPeso(req.incidental_fund.requested_amount)} inc.
                                  </div>
                                )}
                              </td>
                              <td className={`py-2.5 px-2 whitespace-nowrap ${cellClass}`}>
                                <div className="inline-flex items-center gap-1">
                                  <span
                                    title={meta.label}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${meta.badgeClass}`}
                                  >
                                    <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                                    {meta.label}
                                  </span>
                                  <span className="text-[10px] font-mono text-slate-400">
                                    v{req.version}
                                  </span>
                                </div>
                              </td>
                              <td
                                className={`py-2.5 px-2 text-right whitespace-nowrap ${cellClass}`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="inline-flex items-center justify-end gap-1">
                                  {isEditable && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setWizardState({
                                          isOpen: true,
                                          editingRequest: req,
                                          initialTravelId: null,
                                        })
                                      }
                                      className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold transition-colors cursor-pointer"
                                    >
                                      {req.status === 'Returned for Revision' ? 'Revise' : 'Edit'}
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => setReviewRequest(req)}
                                    className="px-2 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/40 dark:hover:bg-teal-900/50 text-teal-700 dark:text-teal-300 text-[11px] font-semibold transition-colors cursor-pointer"
                                  >
                                    Inspect
                                  </button>

                                  <span
                                    className="inline-flex items-center"
                                    onMouseEnter={(e) => {
                                      if (!isApproved && !actionMenu) {
                                        showRowTooltip(
                                          e.currentTarget,
                                          `pdf-lock-tip-${req.id}`,
                                          'Available only after approval'
                                        );
                                      }
                                    }}
                                    onMouseLeave={() => setHoverTooltip(null)}
                                    onFocus={(e) => {
                                      if (!isApproved && !actionMenu) {
                                        showRowTooltip(
                                          e.currentTarget,
                                          `pdf-lock-tip-${req.id}`,
                                          'Available only after approval'
                                        );
                                      }
                                    }}
                                    onBlur={() => setHoverTooltip(null)}
                                  >
                                    <button
                                      type="button"
                                      disabled={!isApproved}
                                      onClick={() => {
                                        if (isApproved) setPrintRequest(req);
                                      }}
                                      title={
                                        isApproved && !actionMenu
                                          ? 'Generate Printable PDF'
                                          : undefined
                                      }
                                      aria-label={
                                        isApproved
                                          ? `Generate Printable PDF for ${req.id}`
                                          : `Generate Printable PDF for ${req.id} (Available only after approval)`
                                      }
                                      aria-describedby={
                                        !isApproved &&
                                        !actionMenu &&
                                        hoverTooltip?.id === `pdf-lock-tip-${req.id}`
                                          ? `pdf-lock-tip-${req.id}`
                                          : undefined
                                      }
                                      className={`p-1.5 rounded-lg transition-colors ${
                                        isApproved
                                          ? 'text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer'
                                          : 'text-slate-300 dark:text-slate-600 cursor-not-allowed'
                                      }`}
                                    >
                                      {isApproved ? (
                                        <Printer className="w-3.5 h-3.5" />
                                      ) : (
                                        <Lock className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  </span>

                                  <button
                                    type="button"
                                    data-row-menu-trigger="true"
                                    aria-haspopup="menu"
                                    aria-expanded={actionMenu?.item.id === req.id}
                                    onClick={(e) => openActionMenu(e.currentTarget, req)}
                                    className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                    aria-label={`More actions for ${req.id}`}
                                  >
                                    <MoreVertical className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>

                            {feedback && (
                              <tr
                                onClick={() =>
                                  isEditable
                                    ? setWizardState({
                                        isOpen: true,
                                        editingRequest: req,
                                        initialTravelId: null,
                                      })
                                    : setReviewRequest(req)
                                }
                                {...getClickableRowProps(() =>
                                  isEditable
                                    ? setWizardState({
                                        isOpen: true,
                                        editingRequest: req,
                                        initialTravelId: null,
                                      })
                                    : setReviewRequest(req)
                                )}
                                className="cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400"
                              >
                                <td
                                  colSpan={7}
                                  className={`px-3 py-1.5 border-b border-slate-200/80 dark:border-slate-800 text-[11px] ${
                                    req.status === 'Disapproved'
                                      ? 'bg-rose-50/70 dark:bg-rose-950/20 text-rose-800 dark:text-rose-200'
                                      : 'bg-orange-50/70 dark:bg-orange-950/20 text-orange-900 dark:text-orange-200'
                                  }`}
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-start gap-1.5 min-w-0">
                                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                      <span className="font-semibold shrink-0">
                                        {feedback.actorName}:
                                      </span>
                                      <span className="truncate sm:whitespace-normal">
                                        {feedback.remarks}
                                      </span>
                                    </div>
                                    {feedback.timestamp && (
                                      <span className="font-mono text-[10px] opacity-75 shrink-0">
                                        {feedback.timestamp}
                                      </span>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </TableContainer>
          )}

          {/* Context Menu */}
          <RowActionMenu
            menu={actionMenu}
            scrollContainerRef={tableScrollRef}
            onClose={() => setActionMenu(null)}
            getMenu={(req) => {
              const isSelf = isSelfOwnedRequest(req, currentUser);
              const editable =
                (isAdmin || isSelf) &&
                (req.status === 'Draft' || req.status === 'Returned for Revision');
              const cancellable =
                (isAdmin || isSelf) &&
                req.status !== 'Approved' &&
                req.status !== 'Cancelled';
              const deletable = isAdmin || (isSelf && req.status !== 'Approved');
              const isApproved = req.status === 'Approved';

              const items: RowActionMenuItem[] = [
                {
                  key: 'view',
                  label: 'Inspect & Approval Log',
                  icon: Eye,
                  tone: 'view',
                  onClick: () => setReviewRequest(req),
                },
              ];

              if (editable) {
                items.push({
                  key: 'edit',
                  label:
                    req.status === 'Returned for Revision'
                      ? 'Revise & Resubmit'
                      : 'Edit Draft',
                  icon: Pencil,
                  tone: 'edit',
                  onClick: () =>
                    setWizardState({
                      isOpen: true,
                      editingRequest: req,
                      initialTravelId: null,
                    }),
                });
              }

              items.push({
                key: 'print',
                label: 'Generate Printable PDF',
                icon: isApproved ? Printer : Lock,
                tone: 'utility',
                disabled: !isApproved,
                badge: !isApproved ? 'Locked' : undefined,
                ariaLabel: isApproved
                  ? 'Generate Printable PDF'
                  : 'Generate Printable PDF (Available only after approval)',
                onClick: () => setPrintRequest(req),
              });

              if (cancellable) {
                items.push({
                  key: 'cancel',
                  label: 'Cancel Request',
                  icon: Ban,
                  tone: 'danger',
                  dividerBefore: true,
                  onClick: () => {
                    void handleQuickCancel(req);
                  },
                });
              }

              if (deletable) {
                items.push({
                  key: 'delete',
                  label: 'Delete Request',
                  icon: Trash2,
                  tone: 'danger',
                  dividerBefore: !cancellable,
                  onClick: () => {
                    void handleQuickDelete(req);
                  },
                });
              }

              return {
                code: req.id,
                status: req.status,
                items,
              };
            }}
          />

          {hoverTooltip &&
            !actionMenu &&
            (() => {
              const approxW = 190;
              const approxH = 28;
              const rawY =
                hoverTooltip.anchorRect.top - approxH - 6 >= 12
                  ? hoverTooltip.anchorRect.top - approxH - 6
                  : hoverTooltip.anchorRect.bottom + 6;
              const rawX = hoverTooltip.anchorRect.right - approxW;
              const { x, y } = clampViewportRect(rawX, rawY, approxW, approxH, 12);
              return createPortal(
                <div
                  id={hoverTooltip.id}
                  role="tooltip"
                  style={{
                    position: 'fixed',
                    top: `${toZoomedCssCoord(y)}px`,
                    left: `${toZoomedCssCoord(x)}px`,
                  }}
                  className="pointer-events-none z-50 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-medium whitespace-nowrap shadow-lg"
                >
                  {hoverTooltip.text}
                </div>,
                document.body
              );
            })()}
        </div>
      )}

      {/* Module B 5-Step Request Creation / Draft / Revision Wizard */}
      <TravelAllowanceWizardModal
        isOpen={wizardState.isOpen}
        editingRequest={wizardState.editingRequest}
        initialTravelId={wizardState.initialTravelId}
        rateConfig={rateConfig}
        onClose={() =>
          setWizardState({ isOpen: false, editingRequest: null, initialTravelId: null })
        }
        onSaved={(saved) => {
          const normalized = normalizeTravelAllowanceRequest(saved);
          setWizardState({ isOpen: false, editingRequest: null, initialTravelId: null });
          void fetchTravelRequestsAndRates();
          notify.success(
            `${normalized.id} saved (${normalized.status}).`
          );
        }}
      />

      {/* Approver Review, Audit Log & Gated PDF Modal */}
      <TravelAllowanceReviewModal
        request={reviewRequest}
        currentUser={currentUser}
        onClose={() => setReviewRequest(null)}
        onUpdated={(updated) => {
          const normalized = normalizeTravelAllowanceRequest(updated);
          setReviewRequest(normalized);
          void fetchTravelRequestsAndRates();
        }}
        onDeleted={() => {
          setReviewRequest(null);
          void fetchTravelRequestsAndRates();
        }}
        onEditDraftOrRevision={(req) => {
          setReviewRequest(null);
          setWizardState({
            isOpen: true,
            editingRequest: req,
            initialTravelId: null,
          });
        }}
        onOpenPrintPdf={(req) => setPrintRequest(req)}
        onPreviewSchedule={(req) => void handlePreviewSourceSchedule(req)}
      />

      {/* Read-Only Source Travel Schedule Preview Modal */}
      <FieldTravelDetailsModal
        schedule={previewSchedule}
        canManage={false}
        onClose={() => setPreviewSchedule(null)}
        onEdit={() => {}}
        onAmend={() => {}}
        onCreateAllowanceRequest={() => {}}
        onCancelSchedule={() => {}}
      />

      {/* Gated Printable PDF Modal (Approved Only) */}
      <TravelAllowancePrintableModal
        request={printRequest}
        onClose={() => setPrintRequest(null)}
      />

      {/* Admin Allowance Rate Configuration Modal */}
      <AdminAllowanceRatesModal
        isOpen={isRatesModalOpen}
        onClose={() => setIsRatesModalOpen(false)}
        onSaved={(updatedCfg) => setRateConfig(updatedCfg)}
      />

      {/* Admin Password Protected Delete Modal */}
      <AdminDeleteConfirmModal
        isOpen={Boolean(deleteTargetRequest)}
        title={deleteTargetRequest ? `Delete ${deleteTargetRequest.id}?` : 'Delete Request'}
        targetBadge={deleteTargetRequest?.id || ''}
        subtitle={deleteTargetRequest?.coordinator_name || deleteTargetRequest?.personnel}
        warningMessage={
          deleteTargetRequest?.travel_id
            ? `Permanently delete ${deleteTargetRequest.id}? Its SBU-TA number remains retired, and linked schedule ${deleteTargetRequest.travel_id} will be released back to Saved - Awaiting Travel Allowance Request.`
            : 'Permanently delete this Travel Allowance Request? Its SBU-TA number remains retired and will never be reused.'
        }
        onClose={() => setDeleteTargetRequest(null)}
        onConfirmDelete={async (adminPassword) => {
          if (!deleteTargetRequest) return;
          await executeQuickDelete(deleteTargetRequest, adminPassword);
        }}
      />
    </BlankState>
  );
};
