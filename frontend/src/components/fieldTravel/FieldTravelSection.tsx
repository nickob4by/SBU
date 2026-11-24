import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Plus,
  Search,
  Eye,
  Pencil,
  History,
  FileCheck2,
  Ban,
  Trash2,
  MoreVertical,
  Moon,
  RefreshCw,
  Loader2,
  MapPin,
} from 'lucide-react';
import { API_BASE } from '../../config/apiConfig';
import { authFetch } from '../../utils/authToken';
import { BarangayItem, PersonnelAccount } from '../../types/auth';
import {
  ALL_TRAVEL_STATUSES,
  FieldTravelFormPayload,
  FieldTravelSchedule,
  TRAVEL_STATUS_META,
  TravelScheduleStatus,
  formatCompactDateRange,
  getTravelStatusMeta,
  normalizeFieldTravelSchedule,
} from '../../types/fieldTravel';
import { useConfirm, useNotification } from '../../context/NotificationContext';
import { IconBox } from '../common/IconBox';
import { CopySerialButton } from '../common/CopySerialButton';
import {
  TableContainer,
  TableThead,
  TABLE_BODY_CLASS,
  getClickableRowProps,
  getTableCellClass,
  getTableRowClass,
} from '../common/TableContainer';
import { RowActionMenuState } from '../common/RowActionMenuPortal';
import { RowActionMenu, RowActionMenuItem } from '../common/RowActionMenu';
import { AdminDeleteConfirmModal } from '../common/AdminDeleteConfirmModal';
import { FieldVisitGanttChart } from './FieldVisitGanttChart';
import {
  CoordinatorFilterMode,
  CoordinatorMultiSelect,
  CoordinatorOption,
} from './CoordinatorMultiSelect';
import {
  FieldTravelFormModal,
  TravelFormMode,
  TravelFormPrefill,
} from './FieldTravelFormModal';
import { TravelSavedConfirmationModal } from './TravelSavedConfirmationModal';
import { FieldTravelDetailsModal } from './FieldTravelDetailsModal';
import { CreateAllowanceRequestModal } from './CreateAllowanceRequestModal';

interface FieldTravelSectionProps {
  currentUser?: {
    id?: string;
    name: string;
    username: string;
    personnel_type?: string;
    is_admin?: boolean;
    allowed_subtabs?: string[];
  } | null;
  onNavigateToRequests?: (travelId?: string) => void;
}

export const FieldTravelSection: React.FC<FieldTravelSectionProps> = ({
  currentUser,
  onNavigateToRequests,
}) => {
  const notify = useNotification();
  const { confirm } = useConfirm();

  const isAdmin = Boolean(currentUser?.is_admin);
  const canViewAllSchedules = Boolean(
    isAdmin || currentUser?.allowed_subtabs?.includes('req-travel-allowance-approve')
  );
  const activeUsername = currentUser?.username || 'admin';
  const activeName = currentUser?.name || 'DASURECO SBU Administrator';

  // Role-based scope default: Admin/Approvers default to 'all', Coordinator defaults to 'mine'
  const [coordinatorMode, setCoordinatorMode] = useState<CoordinatorFilterMode>(() =>
    canViewAllSchedules ? 'all' : 'mine'
  );
  const [selectedCoordinators, setSelectedCoordinators] = useState<string[]>(() =>
    canViewAllSchedules ? [] : [activeUsername]
  );

  const [schedules, setSchedules] = useState<FieldTravelSchedule[]>([]);
  const [legacyApiDetected, setLegacyApiDetected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [projectBatches, setProjectBatches] = useState<{ id: string; name: string }[]>([
    { id: 'PB-001', name: 'Window 1' },
    { id: 'PB-002', name: 'Window 2 - Yamog' },
    { id: 'PB-003', name: 'Window 2 - NPC' },
    { id: 'PB-004', name: 'NEA-PVM' },
  ]);
  const [adminBarangays, setAdminBarangays] = useState<BarangayItem[]>([]);
  const [personnelList, setPersonnelList] = useState<PersonnelAccount[]>([]);

  // Unified Filters
  const [statusFilter, setStatusFilter] = useState<'ALL' | TravelScheduleStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal States
  const [formModalState, setFormModalState] = useState<{
    isOpen: boolean;
    mode: TravelFormMode;
    schedule: FieldTravelSchedule | null;
    prefill: TravelFormPrefill | null;
  }>({
    isOpen: false,
    mode: 'create',
    schedule: null,
    prefill: null,
  });

  const [savedConfirmationSchedule, setSavedConfirmationSchedule] =
    useState<FieldTravelSchedule | null>(null);
  const [detailsSchedule, setDetailsSchedule] = useState<FieldTravelSchedule | null>(null);
  const [allowanceTargetSchedule, setAllowanceTargetSchedule] =
    useState<FieldTravelSchedule | null>(null);
  const [deleteTargetSchedule, setDeleteTargetSchedule] =
    useState<FieldTravelSchedule | null>(null);

  const [actionMenu, setActionMenu] = useState<RowActionMenuState<FieldTravelSchedule> | null>(null);
  const tableScrollRef = useRef<HTMLDivElement>(null);

  const actorHeaders = useMemo<Record<string, string>>(
    () => ({
      'Content-Type': 'application/json',
    }),
    []
  );

  const fetchSchedules = useCallback(async () => {
    try {
      setLoading(true);
      const res = await authFetch(
        `${API_BASE}/api/technical/travels?scope=${canViewAllSchedules ? 'all' : 'mine'}`
      );
      if (!res.ok) throw new Error('Failed to load travel schedules');
      const raw: any[] = await res.json();
      const isLegacy =
        Array.isArray(raw) &&
        raw.length > 0 &&
        typeof raw[0]?.travel_id !== 'string';
      setLegacyApiDetected(isLegacy);
      setSchedules(
        Array.isArray(raw) && !isLegacy
          ? raw.map(normalizeFieldTravelSchedule)
          : []
      );
    } catch {
      notify.error('Could not load Field Travel Schedules from backend.');
    } finally {
      setLoading(false);
    }
  }, [canViewAllSchedules, notify]);

  useEffect(() => {
    fetchSchedules();
  }, [fetchSchedules]);

  useEffect(() => {
    authFetch(`${API_BASE}/api/reference/project-batches`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) setProjectBatches(data);
      })
      .catch(() => {});

    authFetch(`${API_BASE}/api/reference/barangays`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data)) setAdminBarangays(data);
      })
      .catch(() => {});

    authFetch(`${API_BASE}/api/reference/personnel`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data)) setPersonnelList(data);
      })
      .catch(() => {});
  }, []);

  // Build searchable personnel/coordinator list combining active personnel & schedule owners
  const coordinatorOptions = useMemo<CoordinatorOption[]>(() => {
    const map = new Map<string, CoordinatorOption>();
    for (const p of personnelList) {
      if (!p.is_active) continue;
      if (p.is_admin || p.allowed_subtabs?.includes('tech-travels')) {
        map.set(p.username.toLowerCase(), {
          username: p.username,
          name: p.name,
          role: p.personnel_type,
        });
      }
    }
    for (const s of schedules) {
      const uname = (s.coordinator_username || s.coordinator_name).toLowerCase();
      if (uname && !map.has(uname)) {
        map.set(uname, {
          username: s.coordinator_username || s.coordinator_name,
          name: s.coordinator_name,
        });
      }
    }
    if (!map.has(activeUsername.toLowerCase())) {
      map.set(activeUsername.toLowerCase(), {
        username: activeUsername,
        name: activeName,
        role: currentUser?.personnel_type,
      });
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [personnelList, schedules, activeUsername, activeName, currentUser?.personnel_type]);

  // Step 1: Apply Coordinator/Personnel + Search filtering (feeds Status KPI counts & unified filters)
  const personnelAndSearchFiltered = useMemo(() => {
    const selectedSet = new Set(selectedCoordinators.map((u) => u.toLowerCase()));
    const q = searchQuery.trim().toLowerCase();

    return schedules.filter((s) => {
      const coordKey = (s.coordinator_username || s.coordinator_name).toLowerCase();
      if (coordinatorMode === 'mine') {
        if (coordKey !== activeUsername.toLowerCase()) return false;
      } else if (coordinatorMode === 'custom' && selectedSet.size > 0) {
        if (!selectedSet.has(coordKey)) return false;
      }

      if (q) {
        const matchId = s.travel_id.toLowerCase().includes(q);
        const matchBgy = (s.itinerary_items || []).some((it) =>
          it.barangay.toLowerCase().includes(q)
        );
        const matchPurpose = s.general_purpose.toLowerCase().includes(q);
        const matchCoord = s.coordinator_name.toLowerCase().includes(q);
        if (!matchId && !matchBgy && !matchPurpose && !matchCoord) return false;
      }

      return true;
    });
  }, [schedules, coordinatorMode, selectedCoordinators, activeUsername, searchQuery]);

  // Status counts for KPI overview pills
  const statusCounts = useMemo(() => {
    const counts: Record<'ALL' | TravelScheduleStatus, number> = {
      ALL: personnelAndSearchFiltered.length,
      Draft: 0,
      'Saved - Awaiting Travel Allowance Request': 0,
      'Linked to Travel Allowance Request': 0,
      Amended: 0,
      Cancelled: 0,
    };
    for (const s of personnelAndSearchFiltered) {
      if (s.status in counts) {
        counts[s.status] += 1;
      }
    }
    return counts;
  }, [personnelAndSearchFiltered]);

  // Step 2: Unified filtered schedules (feeds BOTH FieldVisitGanttChart and Travel Schedules Ledger)
  const unifiedFilteredSchedules = useMemo(() => {
    if (statusFilter === 'ALL') return personnelAndSearchFiltered;
    return personnelAndSearchFiltered.filter((s) => s.status === statusFilter);
  }, [personnelAndSearchFiltered, statusFilter]);

  const canManageSchedule = (s: FieldTravelSchedule) => {
    if (isAdmin) return true;
    return s.coordinator_username.toLowerCase() === activeUsername.toLowerCase();
  };

  const handleCoordinatorFilterChange = (
    nextMode: CoordinatorFilterMode,
    nextSelected: string[]
  ) => {
    setCoordinatorMode(nextMode);
    setSelectedCoordinators(nextSelected);
  };

  const handleSaveCreate = async (payload: FieldTravelFormPayload) => {
    try {
      const res = await authFetch(`${API_BASE}/api/technical/travels`, {
        method: 'POST',
        headers: actorHeaders,
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: body.message || body.error || 'Failed to save travel schedule.' };
      }
      const created = normalizeFieldTravelSchedule(body);
      await fetchSchedules();
      setSavedConfirmationSchedule(created);
      notify.success(`Travel schedule ${created.travel_id} saved.`);
      return { ok: true, schedule: created };
    } catch {
      return { ok: false, error: 'Network error while saving travel schedule.' };
    }
  };

  const handleSaveEdit = async (travelId: string, payload: FieldTravelFormPayload) => {
    try {
      const res = await authFetch(`${API_BASE}/api/technical/travels/${encodeURIComponent(travelId)}`, {
        method: 'PUT',
        headers: actorHeaders,
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: body.message || body.error || 'Failed to update travel schedule.' };
      }
      const updated = normalizeFieldTravelSchedule(body);
      await fetchSchedules();
      if (updated.status === 'Saved - Awaiting Travel Allowance Request') {
        setSavedConfirmationSchedule(updated);
      } else {
        notify.success(`Updated ${updated.travel_id}.`);
      }
      return { ok: true, schedule: updated };
    } catch {
      return { ok: false, error: 'Network error while updating travel schedule.' };
    }
  };

  const handleSaveAmend = async (
    travelId: string,
    reason: string,
    payload: FieldTravelFormPayload
  ) => {
    try {
      const res = await authFetch(
        `${API_BASE}/api/technical/travels/${encodeURIComponent(travelId)}/amend`,
        {
          method: 'POST',
          headers: actorHeaders,
          body: JSON.stringify({
            reason,
            start_date: payload.start_date,
            end_date: payload.end_date,
            default_project_batch: payload.default_project_batch,
            transportation: payload.transportation,
            general_purpose: payload.general_purpose,
            general_remarks: payload.general_remarks,
            itinerary_items: payload.itinerary_items,
          }),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: body.message || body.error || 'Failed to amend travel schedule.' };
      }
      const amended = normalizeFieldTravelSchedule(body);
      await fetchSchedules();
      setDetailsSchedule(amended);
      notify.success(
        amended.linked_allowance_request_id
          ? `Logged amendment for ${amended.travel_id} and re-synced linked Travel Allowance Request ${amended.linked_allowance_request_id}.`
          : `Logged amendment for ${amended.travel_id}.`
      );
      return { ok: true, schedule: amended };
    } catch {
      return { ok: false, error: 'Network error while amending travel schedule.' };
    }
  };

  const handleCancelSchedule = async (sched: FieldTravelSchedule) => {
    const ok = await confirm({
      title: `Cancel ${sched.travel_id}?`,
      message:
        'Cancelling this travel schedule marks it read-only and permanently retires its SBU-TR transaction number so it will never be reused.',
      confirmText: 'Cancel Schedule',
      cancelText: 'Keep Schedule',
      variant: 'danger',
      targetBadge: sched.travel_id,
    });
    if (!ok) return;

    try {
      const res = await authFetch(
        `${API_BASE}/api/technical/travels/${encodeURIComponent(sched.travel_id)}/cancel`,
        {
          method: 'POST',
          headers: actorHeaders,
          body: JSON.stringify({ reason: 'Cancelled by coordinator from Field Travel Scheduling.' }),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify.error(body.message || body.error || 'Could not cancel schedule.');
        return;
      }
      await fetchSchedules();
      setDetailsSchedule(null);
      notify.warning(`${sched.travel_id} marked as Cancelled.`);
    } catch {
      notify.error('Network error while cancelling travel schedule.');
    }
  };

  const handleDeleteSchedule = (sched: FieldTravelSchedule) => {
    setDeleteTargetSchedule(sched);
  };

  const executeDeleteSchedule = async (sched: FieldTravelSchedule, adminPassword: string) => {
    const res = await authFetch(
      `${API_BASE}/api/technical/travels/${encodeURIComponent(sched.travel_id)}`,
      {
        method: 'DELETE',
        headers: {
          ...actorHeaders,
          'X-Admin-Password': adminPassword,
        },
        body: JSON.stringify({ password: adminPassword }),
      }
    );
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(body.message || body.error || 'Could not delete travel schedule.');
    }
    await fetchSchedules();
    setDetailsSchedule((prev) => (prev?.travel_id === sched.travel_id ? null : prev));
    notify.success(`${sched.travel_id} permanently deleted.`);
  };

  const handleCreateAllowanceRequest = async (
    travelId: string,
    amount: number,
    remarks: string
  ) => {
    try {
      const res = await authFetch(
        `${API_BASE}/api/technical/travels/${encodeURIComponent(travelId)}/create-allowance-request`,
        {
          method: 'POST',
          headers: actorHeaders,
          body: JSON.stringify({ amount, remarks }),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          ok: false,
          error: body.message || body.error || 'Failed to create Travel Allowance Request.',
        };
      }
      await fetchSchedules();
      if (body.schedule) {
        setDetailsSchedule(normalizeFieldTravelSchedule(body.schedule));
      }
      notify.success(
        `Created ${body.allowance_request?.id || 'Travel Allowance Request'} linked to ${travelId}.`
      );
      if (onNavigateToRequests) {
        onNavigateToRequests();
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error while creating Travel Allowance Request.' };
    }
  };

  const openActionMenu = (buttonEl: HTMLButtonElement, sched: FieldTravelSchedule) => {
    if (actionMenu?.item.travel_id === sched.travel_id) {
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
      item: sched,
      key: sched.travel_id,
    });
  };

  const openCreateModal = (prefill: TravelFormPrefill | null = null) => {
    setFormModalState({
      isOpen: true,
      mode: 'create',
      schedule: null,
      prefill,
    });
  };

  const openAllowanceCreationFlow = (sched: FieldTravelSchedule) => {
    if (onNavigateToRequests) {
      onNavigateToRequests(sched.travel_id);
    } else {
      setAllowanceTargetSchedule(sched);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Top Action & Unified Filter Card */}
      <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <IconBox variant="teal">
              <Calendar className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base sm:text-lg font-semibold tracking-[-0.015em] text-slate-900 dark:text-white">
                  Field Travel Scheduling
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/60">
                  {activeName}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Plan multi-barangay coordinator itineraries, generate non-reusable <span className="font-mono">SBU-TR</span> references, and link to Travel Allowance Requests.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={fetchSchedules}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              title="Refresh travel schedules"
              aria-label="Refresh travel schedules"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.85} />
            </button>
            <button
              type="button"
              onClick={() => openCreateModal(null)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={2} />
              New Travel Schedule
            </button>
          </div>
        </div>

        {/* Unified Status Overview Pills (filters both Gantt & Ledger) */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setStatusFilter('ALL')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              statusFilter === 'ALL'
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white shadow-2xs'
                : 'bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <span>All</span>
            <span className="font-mono text-[11px] opacity-80">{statusCounts.ALL}</span>
          </button>

          {ALL_TRAVEL_STATUSES.map((st) => {
            const meta = TRAVEL_STATUS_META[st];
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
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

        {/* Unified Search + Searchable Multi-Select Personnel Filter */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              strokeWidth={2}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by Travel_ID (SBU-TR-...) or Barangay..."
              className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>

          {canViewAllSchedules ? (
            <CoordinatorMultiSelect
              options={coordinatorOptions}
              mode={coordinatorMode}
              selectedUsernames={selectedCoordinators}
              currentUsername={activeUsername}
              onChange={handleCoordinatorFilterChange}
            />
          ) : (
            <span className="inline-flex items-center px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
              Scope: My Schedules ({activeName})
            </span>
          )}
        </div>

        {legacyApiDetected && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-900 dark:text-amber-200">
            The running backend on port 8080 is serving the legacy travel format. Restart{' '}
            <span className="font-mono font-semibold">sbu_backend</span> to activate Field Travel Scheduling persistence and endpoints.
          </div>
        )}
      </div>

      {/* Field Visit Gantt Chart (synchronized with unified Search, Status, and Coordinator filters) */}
      <FieldVisitGanttChart
        schedules={unifiedFilteredSchedules}
        statusFilter={statusFilter}
        coordinatorOptions={coordinatorOptions}
        coordinatorMode={coordinatorMode}
        selectedCoordinators={selectedCoordinators}
        currentUsername={activeUsername}
        onCoordinatorFilterChange={handleCoordinatorFilterChange}
        onSelectSchedule={(sched) => setDetailsSchedule(sched)}
        onClickEmptyCell={(prefill) =>
          openCreateModal({
            coordinatorUsername: isAdmin ? prefill.coordinatorUsername : activeUsername,
            coordinatorName: isAdmin ? prefill.coordinatorName : activeName,
            visitDate: prefill.visitDate,
            barangay: prefill.barangay,
          })
        }
      />

      {/* Travel Schedules Ledger (no clipped Status pills, visible one-click Copy on Travel_ID) */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <h3 className="font-display text-sm sm:text-[15px] font-semibold text-slate-900 dark:text-white">
            Travel Schedules Ledger ({unifiedFilteredSchedules.length})
          </h3>
          <span className="text-[11px] text-slate-400">
            Click any schedule row to inspect chronological daily visits &amp; audit logs
          </span>
        </div>

        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading field travel schedules...
          </div>
        ) : (
          <TableContainer scrollRef={tableScrollRef} maxHeight="max-h-[460px]">
            <table className="w-full text-left text-xs table-auto">
              <TableThead>
                <tr>
                  <th className="py-2.5 px-2.5 whitespace-nowrap">
                    Travel_ID
                  </th>
                  <th className="py-2.5 px-2.5">
                    Coordinator
                  </th>
                  <th className="py-2.5 px-2.5 whitespace-nowrap">
                    Travel Dates
                  </th>
                  <th className="py-2.5 px-2.5">
                    Barangays &amp; Stops
                  </th>
                  <th className="py-2.5 px-2.5">
                    Batch &amp; Transport
                  </th>
                  <th className="py-2.5 px-2.5 whitespace-nowrap">
                    Status
                  </th>
                  <th className="py-2.5 px-2 text-right w-10">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </TableThead>
              <tbody className={TABLE_BODY_CLASS}>
                  {unifiedFilteredSchedules.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-12 text-center text-slate-400 dark:text-slate-500"
                      >
                        No travel schedules match your current filter. Click{' '}
                        <strong className="text-teal-600 dark:text-teal-400">
                          + New Travel Schedule
                        </strong>{' '}
                        to create one.
                      </td>
                    </tr>
                  ) : (
                    unifiedFilteredSchedules.map((sched) => {
                      const cellClass = getTableCellClass({ selected: false });
                      const meta = getTravelStatusMeta(sched.status);
                      const uniqueBarangays = Array.from(
                        new Set((sched.itinerary_items || []).map((i) => i.barangay).filter(Boolean))
                      );
                      const hasOvernight = (sched.itinerary_items || []).some((i) => i.is_overnight);

                      return (
                        <tr
                          key={sched.travel_id}
                          onClick={() => setDetailsSchedule(sched)}
                          {...getClickableRowProps(() => setDetailsSchedule(sched))}
                          className={getTableRowClass(true)}
                        >
                          <td
                            className={`py-2.5 px-2.5 font-semibold text-teal-700 dark:text-teal-300 whitespace-nowrap ${cellClass}`}
                          >
                            <CopySerialButton value={sched.travel_id} alwaysVisible />
                          </td>
                          <td
                            className={`py-2.5 px-2.5 font-medium text-slate-900 dark:text-white ${cellClass}`}
                          >
                            <span className="block truncate max-w-[165px]" title={sched.coordinator_name}>
                              {sched.coordinator_name}
                            </span>
                          </td>
                          <td
                            className={`py-2.5 px-2.5 whitespace-nowrap text-slate-600 dark:text-slate-300 ${cellClass}`}
                          >
                            {formatCompactDateRange(sched.start_date, sched.end_date)}
                          </td>
                          <td className={`py-2.5 px-2.5 max-w-[220px] ${cellClass}`}>
                            <div className="flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                              <span
                                className="truncate font-medium"
                                title={uniqueBarangays.join(', ')}
                              >
                                {uniqueBarangays.join(', ') || 'No stops yet'}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 mt-0.5 text-[10.5px] text-slate-400">
                              <span>
                                {sched.itinerary_items.length}{' '}
                                {sched.itinerary_items.length === 1 ? 'stop' : 'stops'}
                              </span>
                              {hasOvernight && (
                                <span className="inline-flex items-center gap-0.5 text-indigo-600 dark:text-indigo-400 font-semibold">
                                  <Moon className="w-2.5 h-2.5 fill-current" /> Overnight
                                </span>
                              )}
                            </div>
                          </td>
                          <td className={`py-2.5 px-2.5 ${cellClass}`}>
                            <div className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[140px]">
                              {sched.default_project_batch || '—'}
                            </div>
                            <div className="text-[10.5px] text-slate-400 truncate max-w-[140px]">
                              {sched.transportation || '—'}
                            </div>
                          </td>
                          <td className={`py-2.5 px-2.5 whitespace-nowrap ${cellClass}`}>
                            <div className="flex flex-col items-start gap-0.5">
                              <span
                                title={meta.label}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${meta.badgeClass}`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                                {meta.ledgerLabel}
                              </span>
                              {sched.linked_allowance_request_id && (
                                <span className="font-mono text-[10px] text-emerald-700 dark:text-emerald-300 font-semibold pl-1">
                                  {sched.linked_allowance_request_id}
                                </span>
                              )}
                            </div>
                          </td>
                          <td
                            className={`py-2.5 px-2 text-right w-10 ${cellClass}`}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              data-row-menu-trigger="true"
                              aria-haspopup="menu"
                              aria-expanded={actionMenu?.item.travel_id === sched.travel_id}
                              onClick={(e) => openActionMenu(e.currentTarget, sched)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              aria-label={`Actions for ${sched.travel_id}`}
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </TableContainer>
        )}
      </div>

      {/* Row Context Action Menu (Solid Portal Overlay above table rows & status pills) */}
      <RowActionMenu
        menu={actionMenu}
        scrollContainerRef={tableScrollRef}
        onClose={() => setActionMenu(null)}
        getMenu={(sched) => {
          const manageable = canManageSchedule(sched);
          const canDirectEdit =
            sched.status === 'Draft' ||
            sched.status === 'Saved - Awaiting Travel Allowance Request';
          const isLinkedOrAmended =
            sched.status === 'Linked to Travel Allowance Request' ||
            sched.status === 'Amended';
          const hasLinkedAllowance =
            sched.status === 'Linked to Travel Allowance Request' ||
            Boolean(sched.linked_allowance_request_id);

          const items: RowActionMenuItem[] = [
            {
              key: 'view',
              label: 'View Schedule & Itinerary',
              icon: Eye,
              tone: 'view',
              onClick: () => setDetailsSchedule(sched),
            },
          ];

          if (manageable && canDirectEdit) {
            items.push({
              key: 'edit',
              label: 'Edit Schedule',
              icon: Pencil,
              tone: 'edit',
              onClick: () =>
                setFormModalState({
                  isOpen: true,
                  mode: 'edit',
                  schedule: sched,
                  prefill: null,
                }),
            });
          }

          if (manageable && sched.status === 'Saved - Awaiting Travel Allowance Request') {
            items.push({
              key: 'create-ta',
              label: 'Create Travel Allowance',
              icon: FileCheck2,
              tone: 'edit',
              onClick: () => openAllowanceCreationFlow(sched),
            });
          }

          if (manageable && isLinkedOrAmended) {
            items.push({
              key: 'amend',
              label: 'Amend Schedule',
              icon: History,
              tone: 'edit',
              onClick: () =>
                setFormModalState({
                  isOpen: true,
                  mode: 'amend',
                  schedule: sched,
                  prefill: null,
                }),
            });
          }

          if (manageable) {
            if (sched.status !== 'Cancelled') {
              items.push({
                key: 'cancel',
                label: 'Cancel Schedule',
                icon: Ban,
                tone: 'danger',
                disabled: hasLinkedAllowance,
                badge: hasLinkedAllowance ? 'Linked TA' : undefined,
                title: hasLinkedAllowance
                  ? `Cancel or unlink ${sched.linked_allowance_request_id || 'the linked Travel Allowance Request'} before cancelling this schedule.`
                  : 'Cancel this travel schedule',
                dividerBefore: true,
                onClick: () => handleCancelSchedule(sched),
              });
            }

            items.push({
              key: 'delete',
              label: 'Delete Schedule',
              icon: Trash2,
              tone: 'danger',
              disabled: hasLinkedAllowance,
              badge: hasLinkedAllowance ? 'Linked TA' : undefined,
              title: hasLinkedAllowance
                ? `Delete or cancel ${sched.linked_allowance_request_id || 'the linked Travel Allowance Request'} before deleting this schedule.`
                : 'Permanently delete this travel schedule',
              dividerBefore: sched.status === 'Cancelled',
              onClick: () => {
                void handleDeleteSchedule(sched);
              },
            });
          }

          return {
            code: sched.travel_id,
            status: getTravelStatusMeta(sched.status).ledgerLabel,
            items,
          };
        }}
      />

      {/* Create / Edit / Amend Form Modal */}
      <FieldTravelFormModal
        isOpen={formModalState.isOpen}
        mode={formModalState.mode}
        initialSchedule={formModalState.schedule}
        prefill={formModalState.prefill}
        currentUser={{
          name: activeName,
          username: activeUsername,
          is_admin: isAdmin,
        }}
        coordinators={personnelList}
        projectBatches={projectBatches}
        adminBarangays={adminBarangays}
        onClose={() =>
          setFormModalState((prev) => ({
            ...prev,
            isOpen: false,
          }))
        }
        onSaveCreate={handleSaveCreate}
        onSaveEdit={handleSaveEdit}
        onSaveAmend={handleSaveAmend}
      />

      {/* Post-Save Confirmation Modal */}
      <TravelSavedConfirmationModal
        schedule={savedConfirmationSchedule}
        onClose={() => setSavedConfirmationSchedule(null)}
        onCreateAllowanceRequest={(sched) => {
          setSavedConfirmationSchedule(null);
          openAllowanceCreationFlow(sched);
        }}
      />

      {/* Schedule Details & Chronological Itinerary Modal */}
      <FieldTravelDetailsModal
        schedule={detailsSchedule}
        canManage={detailsSchedule ? canManageSchedule(detailsSchedule) : false}
        onClose={() => setDetailsSchedule(null)}
        onEdit={(sched) => {
          setDetailsSchedule(null);
          setFormModalState({
            isOpen: true,
            mode: 'edit',
            schedule: sched,
            prefill: null,
          });
        }}
        onAmend={(sched) => {
          setDetailsSchedule(null);
          setFormModalState({
            isOpen: true,
            mode: 'amend',
            schedule: sched,
            prefill: null,
          });
        }}
        onCreateAllowanceRequest={(sched) => {
          setDetailsSchedule(null);
          openAllowanceCreationFlow(sched);
        }}
        onCancelSchedule={handleCancelSchedule}
        onDeleteSchedule={handleDeleteSchedule}
      />

      {/* Create & Link Travel Allowance Request Modal */}
      <CreateAllowanceRequestModal
        schedule={allowanceTargetSchedule}
        onClose={() => setAllowanceTargetSchedule(null)}
        onSubmit={handleCreateAllowanceRequest}
      />

      {/* Admin Password Protected Delete Modal */}
      <AdminDeleteConfirmModal
        isOpen={Boolean(deleteTargetSchedule)}
        title={deleteTargetSchedule ? `Delete ${deleteTargetSchedule.travel_id}?` : 'Delete Schedule'}
        targetBadge={deleteTargetSchedule?.travel_id || ''}
        subtitle={deleteTargetSchedule?.coordinator_name}
        warningMessage="Permanently delete this travel schedule record? Its SBU-TR transaction number remains retired and will never be reused."
        onClose={() => setDeleteTargetSchedule(null)}
        onConfirmDelete={async (adminPassword) => {
          if (!deleteTargetSchedule) return;
          await executeDeleteSchedule(deleteTargetSchedule, adminPassword);
        }}
      />
    </div>
  );
};
