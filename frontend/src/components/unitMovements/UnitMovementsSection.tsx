import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ArrowLeftRight,
  Plus,
  Search,
  Filter,
  Calendar,
  MapPin,
  Eye,
  Pencil,
  CheckCircle2,
  ShieldCheck,
  Trash2,
  MoreVertical,
  Lock,
  AlertTriangle,
  X,
  ArrowRight,
  User,
  Printer,
} from 'lucide-react';
import { IconBox } from '../common/IconBox';
import {
  TableContainer,
  TableThead,
  TABLE_BODY_CLASS,
  STICKY_RIGHT_SHADOW_CLASS,
  getClickableRowProps,
  getTableCellClass,
  getTableRowClass,
  useHorizontalScrollShadow,
} from '../common/TableContainer';
import { API_BASE } from '../../config/apiConfig';
import { authFetch } from '../../utils/authToken';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { BarangayItem, PersonnelAccount } from '../../types/auth';
import { useNotification } from '../../context/NotificationContext';
import {
  ACTIVITY_TYPES,
  MOVEMENT_STATUS_META,
  MovementBarangaySummary,
  MovementStatus,
  UnitMovement,
  canEditUnitMovements,
  getActivityMeta,
} from '../../types/unitMovement';
import { MovementSummaryTable } from './MovementSummaryTable';
import { UnitMovementModal, MovementFormPayload } from './UnitMovementModal';
import { UnitMovementDetailsModal } from './UnitMovementDetailsModal';
import { RowActionMenuState } from '../common/RowActionMenuPortal';
import { RowActionMenu, RowActionMenuItem } from '../common/RowActionMenu';
import type { MovementFilterPreset } from '../../types/technicalSummary';

interface UnitMovementsSectionProps {
  currentUser?: {
    name: string;
    username: string;
    personnel_type?: string;
    is_admin?: boolean;
    allowed_subtabs?: string[];
  } | null;
  filterPreset?: MovementFilterPreset | null;
}

export const UnitMovementsSection: React.FC<UnitMovementsSectionProps> = ({
  currentUser,
  filterPreset,
}) => {
  const notify = useNotification();
  const isAdmin = !!currentUser?.is_admin;
  const canInput = canEditUnitMovements(currentUser);

  const [movements, setMovements] = useState<UnitMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [projectBatches, setProjectBatches] = useState<{ id: string; name: string }[]>([
    { id: 'PB-001', name: 'Window 1' },
    { id: 'PB-002', name: 'Window 2 - Yamog' },
    { id: 'PB-003', name: 'Window 2 - NPC' },
    { id: 'PB-004', name: 'NEA-PVM' },
  ]);
  const [barangays, setBarangays] = useState<BarangayItem[]>([]);
  const [personnelNames, setPersonnelNames] = useState<string[]>([
    'Engr. Jerry Dela Cruz',
    'Reynaldo Santos',
    'Eduardo Morales',
  ]);

  // Filters
  const [selectedBarangay, setSelectedBarangay] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activityFilter, setActivityFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [dateFilterType, setDateFilterType] = useState<'ALL' | 'TODAY' | 'WEEK' | 'CUSTOM'>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  useEffect(() => {
    if (!filterPreset) return;
    if (filterPreset.status) setStatusFilter(filterPreset.status);
    if (filterPreset.searchQuery !== undefined) setSearchQuery(filterPreset.searchQuery);
    setSelectedBarangay(null);
    setActivityFilter('ALL');
    setDateFilterType('ALL');
  }, [filterPreset]);

  // Modals & Row Action Dropdown Menu
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingMovement, setEditingMovement] = useState<UnitMovement | null>(null);
  const [detailsMovement, setDetailsMovement] = useState<UnitMovement | null>(null);
  const [deletingMovement, setDeletingMovement] = useState<UnitMovement | null>(null);
  useBodyScrollLock(Boolean(deletingMovement));
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [actionMenu, setActionMenu] = useState<RowActionMenuState<UnitMovement> | null>(null);
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const { canScrollRight } = useHorizontalScrollShadow(tableScrollRef, movements.length);

  const actorHeaders = useMemo<Record<string, string>>(
    () => ({ 'Content-Type': 'application/json' }),
    []
  );

  const fetchMovements = async () => {
    try {
      setLoading(true);
      const res = await authFetch(`${API_BASE}/api/technical/movements`);
      if (res.ok) {
        const data: UnitMovement[] = await res.json();
        setMovements(data);
      }
    } catch {
      notify.error('Connection Error: Could not load Unit Movement records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMovements();

    authFetch(`${API_BASE}/api/reference/project-batches`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) setProjectBatches(data);
      })
      .catch(() => {});

    authFetch(`${API_BASE}/api/reference/barangays`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data)) setBarangays(data);
      })
      .catch(() => {});

    authFetch(`${API_BASE}/api/reference/personnel`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: PersonnelAccount[] | null) => {
        if (Array.isArray(data) && data.length > 0) {
          const names = data.filter((p) => p.is_active).map((p) => p.name);
          if (names.length > 0) setPersonnelNames(names);
        }
      })
      .catch(() => {});
  }, []);

  const openActionMenu = (buttonEl: HTMLButtonElement, movement: UnitMovement) => {
    if (actionMenu?.item.id === movement.id) {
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
      item: movement,
      key: movement.id,
    });
  };

  const escapeHtml = (value: string) =>
    value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const handlePrintSlip = (m: UnitMovement) => {
    const printWin = window.open('', '_blank', 'width=760,height=720');
    if (!printWin) {
      notify.error('Please allow pop-ups in your browser to print movement slips.');
      return;
    }

    const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Unit Movement Slip - ${escapeHtml(m.movement_number)}</title>
    <style>
      body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; }
      .header { border-bottom: 2px solid #006784; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; }
      .brand { font-size: 16px; font-weight: 800; color: #006784; }
      .sub { font-size: 11px; color: #475569; margin-top: 2px; }
      .ref { text-align: right; font-family: monospace; font-size: 14px; font-weight: 700; }
      .grid { width: 100%; border-collapse: collapse; font-size: 12px; }
      .grid th, .grid td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
      .grid th { width: 32%; background: #f8fafc; color: #334155; font-weight: 600; }
      .sigs { margin-top: 36px; display: grid; grid-template-columns: 1fr 1fr; gap: 36px; font-size: 11px; }
      .sig-line { border-top: 1px solid #475569; padding-top: 6px; margin-top: 32px; text-align: center; color: #475569; }
      @media print { body { margin: 14mm; } }
    </style>
  </head>
  <body>
    <div class="header">
      <div>
        <div class="brand">DASURECO SOLAR BUSINESS UNIT</div>
        <div class="sub">Unit Movement &amp; Deployment Slip</div>
      </div>
      <div class="ref">${escapeHtml(m.movement_number)}<div class="sub">${escapeHtml(m.date)} · ${escapeHtml(m.status)}</div></div>
    </div>
    <table class="grid">
      <tr><th>Activity Type</th><td>${escapeHtml(m.activity_type)}</td></tr>
      <tr><th>Project Batch</th><td>${escapeHtml(m.project_batch)}</td></tr>
      <tr><th>Barangay</th><td>${escapeHtml(m.barangay)}</td></tr>
      <tr><th>Account Name / No.</th><td>${escapeHtml(m.account_name)} (${escapeHtml(m.account_no)})</td></tr>
      <tr><th>Unit Serial No.</th><td>${escapeHtml(m.unit_serial_no)}</td></tr>
      <tr><th>PV Serial No.</th><td>${escapeHtml(m.pv_serial_no)}</td></tr>
      <tr><th>Previous Location</th><td>${escapeHtml(m.previous_location)}</td></tr>
      <tr><th>New Location</th><td>${escapeHtml(m.new_location)}</td></tr>
      <tr><th>Assigned Personnel</th><td>${escapeHtml(m.personnel)}</td></tr>
      <tr><th>Remarks</th><td>${escapeHtml(m.remarks || '—')}</td></tr>
    </table>
    <div class="sigs">
      <div><div class="sig-line">Prepared / Field Personnel (${escapeHtml(m.personnel)})</div></div>
      <div><div class="sig-line">Verified By (SBU Administrator / Engineer)</div></div>
    </div>
  </body>
</html>`;

    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => printWin.print(), 150);
  };

  const canEditRow = (m: UnitMovement) => {
    if (isAdmin) return true;
    return canInput && m.status !== 'Verified';
  };

  // Summary Monitoring aggregation per Barangay across all 7 Activity Types
  const barangaySummaries = useMemo<MovementBarangaySummary[]>(() => {
    const map = new Map<string, MovementBarangaySummary>();
    const muniLookup = new Map<string, string>();
    for (const b of barangays) {
      if (b.municipality) muniLookup.set(b.name.toLowerCase(), b.municipality);
    }

    for (const m of movements) {
      const bgy = m.barangay || 'Unspecified';
      let entry = map.get(bgy);
      if (!entry) {
        entry = {
          barangay: bgy,
          municipality: muniLookup.get(bgy.toLowerCase()) || 'Davao del Sur / Occidental',
          movement_count: 0,
          installation: 0,
          pull_out: 0,
          replacement: 0,
          transfer_in: 0,
          transfer_out: 0,
          relocation: 0,
          repair_reinstallation: 0,
        };
        map.set(bgy, entry);
      }
      entry.movement_count += 1;
      switch (m.activity_type) {
        case 'Installation':
          entry.installation += 1;
          break;
        case 'Pull-Out':
          entry.pull_out += 1;
          break;
        case 'Replacement':
          entry.replacement += 1;
          break;
        case 'Transfer-In':
          entry.transfer_in += 1;
          break;
        case 'Transfer-Out':
          entry.transfer_out += 1;
          break;
        case 'Relocation':
          entry.relocation += 1;
          break;
        case 'Repair and Reinstallation':
          entry.repair_reinstallation += 1;
          break;
      }
    }

    return Array.from(map.values()).sort((a, b) => b.movement_count - a.movement_count);
  }, [movements, barangays]);

  // Filtered list for Main Table
  const filteredMovements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const today = new Date().toISOString().split('T')[0];
    const weekAgoDate = new Date();
    weekAgoDate.setDate(weekAgoDate.getDate() - 7);
    const weekAgo = weekAgoDate.toISOString().split('T')[0];

    return movements.filter((m) => {
      if (selectedBarangay && m.barangay.toLowerCase() !== selectedBarangay.toLowerCase()) {
        return false;
      }
      if (activityFilter !== 'ALL' && m.activity_type !== activityFilter) {
        return false;
      }
      if (statusFilter !== 'ALL' && m.status !== statusFilter) {
        return false;
      }
      if (dateFilterType === 'TODAY' && m.date !== today) {
        return false;
      }
      if (dateFilterType === 'WEEK' && (m.date < weekAgo || m.date > today)) {
        return false;
      }
      if (dateFilterType === 'CUSTOM') {
        if (dateFrom && m.date < dateFrom) return false;
        if (dateTo && m.date > dateTo) return false;
      }
      if (q) {
        const hay = [
          m.movement_number,
          m.project_batch,
          m.barangay,
          m.account_name,
          m.account_no,
          m.unit_serial_no,
          m.pv_serial_no,
          m.activity_type,
          m.previous_location,
          m.new_location,
          m.personnel,
          m.remarks,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    movements,
    selectedBarangay,
    activityFilter,
    statusFilter,
    dateFilterType,
    dateFrom,
    dateTo,
    searchQuery,
  ]);

  const handleSaveMovement = async (
    payload: MovementFormPayload
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const isUpdate = !!editingMovement;
      const url = isUpdate
        ? `${API_BASE}/api/technical/movements/${editingMovement.id}`
        : `${API_BASE}/api/technical/movements`;
      const method = isUpdate ? 'PUT' : 'POST';

      const res = await authFetch(url, {
        method,
        headers: actorHeaders,
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        const msg = errBody.message || errBody.error || 'Failed to save unit movement.';
        return { ok: false, error: msg };
      }

      const saved: UnitMovement = await res.json();
      setMovements((prev) =>
        isUpdate ? prev.map((m) => (m.id === saved.id ? saved : m)) : [saved, ...prev]
      );
      notify.success(
        `${isUpdate ? 'Movement Updated' : 'Movement Logged'}: ${saved.movement_number} (${saved.activity_type}) saved.`
      );
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error connecting to backend.' };
    }
  };

  const handleChangeStatus = async (movement: UnitMovement, nextStatus: MovementStatus) => {
    try {
      const res = await authFetch(`${API_BASE}/api/technical/movements/${movement.id}/status`, {
        method: 'PATCH',
        headers: actorHeaders,
        body: JSON.stringify({ status: nextStatus }),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        notify.error(errBody.message || 'Could not update status.');
        return;
      }

      const updated: UnitMovement = await res.json();
      setMovements((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      if (detailsMovement?.id === updated.id) setDetailsMovement(updated);
      notify.success(`${updated.movement_number} marked as ${updated.status}.`);
    } catch {
      notify.error('Failed to update movement status.');
    }
  };

  const handleOpenDelete = (movement: UnitMovement) => {
    setActionMenu(null);
    setDeletePassword('');
    setDeleteError(null);
    setDeletingMovement(movement);
  };

  const handleConfirmDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deletingMovement) return;
    const entered = deletePassword.trim();
    if (!entered) {
      setDeleteError('Admin authorization password is required.');
      return;
    }

    const targetId = deletingMovement.id;
    const targetRef = deletingMovement.movement_number;
    try {
      const res = await authFetch(`${API_BASE}/api/technical/movements/${targetId}`, {
        method: 'DELETE',
        headers: {
          ...actorHeaders,
          'X-Admin-Password': entered,
        },
        body: JSON.stringify({ password: entered }),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        setDeleteError(errBody.message || errBody.error || 'Delete failed.');
        return;
      }

      setMovements((prev) => prev.filter((m) => m.id !== targetId));
      setActionMenu(null);
      setDeletingMovement(null);
      setDetailsMovement((prev) => (prev?.id === targetId ? null : prev));
      setEditingMovement((prev) => (prev?.id === targetId ? null : prev));
      notify.success(`${targetRef} has been removed.`);
    } catch {
      setDeleteError('Network error while deleting record.');
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. TOP SUMMARY MONITORING PER BARANGAY */}
      <MovementSummaryTable
        summaries={barangaySummaries}
        selectedBarangay={selectedBarangay}
        onSelectBarangay={setSelectedBarangay}
      />

      {/* 2. MAIN UNIT MOVEMENT & DEPLOYMENT DIRECTORY */}
      <div className="p-4 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        {/* Header Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <IconBox variant="teal">
              <ArrowLeftRight className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-[15px] sm:text-base font-semibold tracking-[-0.01em] text-slate-800 dark:text-slate-100">
                  Unit Movement and Deployment
                </h3>
                {isAdmin ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                    <ShieldCheck className="w-3 h-3" strokeWidth={2} /> Admin Full Access
                  </span>
                ) : canInput ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                    <Pencil className="w-3 h-3" strokeWidth={2} /> Can Input &amp; Update
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                    <Lock className="w-3 h-3" strokeWidth={2} /> View Only Access
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Track installations, pull-outs, replacements, transfers, relocations, and repairs across solar deployments.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-start lg:self-auto">
            {canInput && (
              <button
                type="button"
                onClick={() => {
                  setEditingMovement(null);
                  setIsFormOpen(true);
                }}
                className="min-h-[40px] sm:min-h-[36px] px-4 py-2 rounded-xl bg-dasureco-teal hover:bg-dasureco-teal-dark dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-2 shadow-sm active:scale-[0.98] transition-[transform,opacity,background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
              >
                <Plus className="w-4 h-4" strokeWidth={1.85} />
                Log Unit Movement
              </button>
            )}
          </div>
        </div>

        {/* Search & Filters */}
        <div className="flex flex-col xl:flex-row gap-3 pt-1">
          {/* Search Input */}
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              strokeWidth={2}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Ref #, Account Name / No., Unit or PV Serial, Personnel, Locations..."
              className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500"
            />
          </div>

          {/* Activity Type + Date Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activityFilter}
              onChange={(e) => setActivityFilter(e.target.value)}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 focus:outline-none focus:border-teal-500"
            >
              <option value="ALL">All Activity Types</option>
              {ACTIVITY_TYPES.map((act) => (
                <option key={act.value} value={act.value}>
                  {act.value}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl p-1">
              {(['ALL', 'TODAY', 'WEEK', 'CUSTOM'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setDateFilterType(mode)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold active:scale-[0.98] transition-[transform,opacity,background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                    dateFilterType === mode
                      ? 'bg-dasureco-teal dark:bg-teal-600 text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {mode === 'ALL' ? 'All Dates' : mode === 'TODAY' ? 'Today' : mode === 'WEEK' ? '7D' : 'Custom'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Custom Date Range Pickers */}
        {dateFilterType === 'CUSTOM' && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" strokeWidth={2} />
            <span className="text-slate-500">From:</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-xs"
            />
            <span className="text-slate-500">To:</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-xs"
            />
          </div>
        )}

        {/* Status Filter Pills + Active Barangay Pill */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-400 mr-1 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" strokeWidth={2} /> Status:
            </span>
            {(['ALL', 'Pending', 'Completed', 'Verified'] as const).map((st) => {
              const active = statusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold border active:scale-[0.98] transition-[transform,opacity,background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                    active
                      ? st === 'ALL'
                        ? 'bg-dasureco-teal dark:bg-teal-600 text-white border-dasureco-teal dark:border-teal-500 shadow-xs'
                        : MOVEMENT_STATUS_META[st].pillClass
                      : 'bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {st === 'ALL' ? `All (${movements.length})` : st}
                </button>
              );
            })}
          </div>

          <span className="text-[11px] text-slate-400 font-medium">
            Showing {filteredMovements.length} of {movements.length} records
          </span>
        </div>

        {/* Mobile Cards (< md) */}
        <div className="md:hidden space-y-3">
          {loading ? (
            <div className="py-8 text-center text-xs text-slate-400">Loading unit movements...</div>
          ) : filteredMovements.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No movement records match the current filters.
            </div>
          ) : (
            filteredMovements.map((m) => {
              const actMeta = getActivityMeta(m.activity_type);
              const statusMeta = MOVEMENT_STATUS_META[m.status] || MOVEMENT_STATUS_META.Pending;
              return (
                <div
                  key={m.id}
                  onClick={() => setDetailsMovement(m)}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 space-y-2.5 cursor-pointer hover:border-teal-500/40 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-teal-600 dark:text-teal-400 tabular-nums">
                          {m.movement_number}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums">{m.date}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${statusMeta.badgeClass}`}>
                          {statusMeta.label}
                        </span>
                      </div>
                      <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold border ${actMeta.badgeClass}`}>
                        {m.activity_type}
                      </span>
                    </div>

                    <button
                      type="button"
                      data-row-menu-trigger="true"
                      onClick={(e) => {
                        e.stopPropagation();
                        openActionMenu(e.currentTarget, m);
                      }}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 shrink-0 transition-[transform,opacity,background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
                      aria-label={`Actions for ${m.movement_number}`}
                      aria-haspopup="menu"
                      aria-expanded={actionMenu?.item.id === m.id}
                    >
                      <MoreVertical className="w-4 h-4" strokeWidth={1.85} />
                    </button>
                  </div>

                  <div className="text-xs space-y-1">
                    <div className="font-bold text-slate-900 dark:text-white">
                      {m.account_name}{' '}
                      <span className="font-mono font-normal text-slate-400">({m.account_no})</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} />
                      <span>{m.barangay}</span>
                      <span>·</span>
                      <span>{m.project_batch}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-[11px] font-mono">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-sans">Unit Serial</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{m.unit_serial_no}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-sans">PV Serial</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{m.pv_serial_no}</span>
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-1.5 flex-wrap">
                    <span className="truncate max-w-[44%]">{m.previous_location}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-teal-500 shrink-0" strokeWidth={2} />
                    <span className="font-semibold text-slate-900 dark:text-white truncate max-w-[44%]">
                      {m.new_location}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                    <span className="flex items-center gap-1">
                      <User className="w-3.5 h-3.5" strokeWidth={2} /> {m.personnel}
                    </span>
                    {m.remarks && <span className="truncate max-w-[55%]">{m.remarks}</span>}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table (md+) */}
        <TableContainer
          scrollRef={tableScrollRef}
          wrapperClassName="hidden md:block"
          maxHeight="max-h-[540px]"
          tabIndex={0}
          role="region"
          aria-label="Unit movement and deployment records"
        >
          <table className="w-full text-left text-[12px] leading-snug">
            <TableThead>
              <tr>
                <th scope="col" className="py-2.5 pl-3.5 pr-2 text-center whitespace-nowrap">Ref / Date</th>
                <th scope="col" className="py-2.5 px-2 text-center whitespace-nowrap">Batch</th>
                <th scope="col" className="py-2.5 px-2 text-center whitespace-nowrap">Barangay</th>
                <th scope="col" className="py-2.5 px-2 text-center whitespace-nowrap">Account</th>
                <th scope="col" className="py-2.5 px-2 text-center whitespace-nowrap">Serial Numbers</th>
                <th scope="col" className="py-2.5 px-2 text-center whitespace-nowrap">Activity Type</th>
                <th scope="col" className="py-2.5 px-2 text-center whitespace-nowrap">Location Transfer</th>
                <th scope="col" className="py-2.5 px-2 text-center whitespace-nowrap">Personnel</th>
                <th scope="col" className="py-2.5 px-2 text-center whitespace-nowrap">Status</th>
                <th scope="col" className="py-2.5 px-2 text-center whitespace-nowrap">Remarks</th>
                <th
                  scope="col"
                  className={`sticky right-0 z-20 w-11 px-2 bg-slate-50/95 dark:bg-slate-900/95 transition-shadow ${
                    canScrollRight ? STICKY_RIGHT_SHADOW_CLASS : ''
                  }`}
                >
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </TableThead>
            <tbody className={TABLE_BODY_CLASS}>
              {loading ? (
                <tr>
                  <td colSpan={11} className="py-10 text-center text-slate-400">
                    Loading unit movement records...
                  </td>
                </tr>
              ) : filteredMovements.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-10 text-center text-slate-400">
                    No movement records found matching your filters.
                  </td>
                </tr>
              ) : (
                filteredMovements.map((m) => {
                  const actMeta = getActivityMeta(m.activity_type);
                  const statusMeta = MOVEMENT_STATUS_META[m.status] || MOVEMENT_STATUS_META.Pending;
                  const isMenuActive = actionMenu?.item.id === m.id;
                  const isRowActive = isMenuActive || detailsMovement?.id === m.id;
                  const firstCellClass = getTableCellClass({ selected: isRowActive });
                  const midCellClass = getTableCellClass({ selected: isRowActive });
                  const lastCellClass = getTableCellClass({ selected: isRowActive });
                  const stickyRightClass = getTableCellClass({ selected: isRowActive, stickyOpaque: true });
                  return (
                    <tr
                      key={m.id}
                      onClick={() => setDetailsMovement(m)}
                      {...getClickableRowProps(() => setDetailsMovement(m))}
                      className={getTableRowClass(true, isRowActive)}
                    >
                      <td
                        className={`py-2.5 pl-3.5 pr-2 whitespace-nowrap tabular-nums ${firstCellClass}`}
                      >
                        <div className="font-mono font-bold text-dasureco-teal dark:text-teal-400">
                          {m.movement_number}
                        </div>
                        <div className="font-mono text-[10.5px] text-slate-400 tabular-nums">{m.date}</div>
                      </td>
                      <td className={`py-2.5 px-2 text-center font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap ${midCellClass}`}>
                        {m.project_batch}
                      </td>
                      <td className={`py-2.5 px-2 font-medium text-slate-800 dark:text-slate-200 max-w-[120px] ${midCellClass}`}>
                        <div className="flex items-start gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" strokeWidth={2} />
                          <span className="leading-snug">{m.barangay}</span>
                        </div>
                      </td>
                      <td className={`py-2.5 px-2 max-w-[140px] ${midCellClass}`}>
                        <div className="font-semibold text-slate-900 dark:text-white leading-snug">
                          {m.account_name}
                        </div>
                        <div className="font-mono text-[10.5px] text-slate-400 tabular-nums">{m.account_no}</div>
                      </td>
                      <td className={`py-2.5 px-2 whitespace-nowrap font-mono text-[10.5px] tabular-nums ${midCellClass}`}>
                        <div>
                          <span className="text-slate-400 font-sans">Unit: </span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {m.unit_serial_no}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 font-sans">PV: </span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {m.pv_serial_no}
                          </span>
                        </div>
                      </td>
                      <td className={`py-2.5 px-2 text-center whitespace-nowrap ${midCellClass}`}>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${actMeta.badgeClass}`}
                          title={actMeta.description}
                        >
                          {m.activity_type}
                        </span>
                      </td>
                      <td className={`py-2.5 px-2 max-w-[165px] ${midCellClass}`}>
                        <div className="text-[10.5px] text-slate-400 leading-tight line-clamp-1" title={m.previous_location}>
                          From: {m.previous_location}
                        </div>
                        <div className="text-[11.5px] font-semibold text-slate-800 dark:text-slate-200 leading-tight line-clamp-1 mt-0.5" title={m.new_location}>
                          To: {m.new_location}
                        </div>
                      </td>
                      <td className={`py-2.5 px-2 text-center font-medium text-slate-800 dark:text-slate-200 max-w-[130px] ${midCellClass}`}>
                        <span className="leading-snug block">{m.personnel}</span>
                      </td>
                      <td className={`py-2.5 px-2 text-center whitespace-nowrap ${midCellClass}`}>
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${statusMeta.badgeClass}`}>
                          {statusMeta.label}
                        </span>
                      </td>
                      <td className={`py-2.5 px-2 max-w-[140px] ${lastCellClass}`}>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2 leading-snug" title={m.remarks}>
                          {m.remarks || '—'}
                        </p>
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
                              openActionMenu(e.currentTarget, m);
                            }}
                            className={`rounded-full p-1.5 active:scale-95 transition-[transform,opacity,background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                              isMenuActive
                                ? 'opacity-100 pointer-events-auto text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800'
                                : 'opacity-0 pointer-events-none text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 group-hover:opacity-100 group-hover:pointer-events-auto focus-visible:opacity-100 focus-visible:pointer-events-auto [@media(hover:none)]:opacity-100 [@media(hover:none)]:pointer-events-auto'
                            }`}
                            aria-label={`Actions for ${m.movement_number}`}
                            aria-haspopup="menu"
                            aria-expanded={isMenuActive}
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
      </div>

      {/* Portal Row Action Dropdown Menu */}
      <RowActionMenu
        menu={actionMenu}
        scrollContainerRef={tableScrollRef}
        onClose={() => setActionMenu(null)}
        getMenu={(menuMovement) => {
          const items: RowActionMenuItem[] = [
            {
              key: 'view',
              label: 'View Details',
              icon: Eye,
              tone: 'view',
              onClick: () => setDetailsMovement(menuMovement),
            },
          ];

          if (isAdmin && menuMovement.status !== 'Verified') {
            items.push({
              key: 'verify',
              label: 'Verify',
              icon: ShieldCheck,
              tone: 'view',
              onClick: () => handleChangeStatus(menuMovement, 'Verified'),
            });
          }

          if (canEditRow(menuMovement)) {
            items.push({
              key: 'edit',
              label: 'Edit',
              icon: Pencil,
              tone: 'edit',
              onClick: () => {
                setEditingMovement(menuMovement);
                setIsFormOpen(true);
              },
            });
            if (menuMovement.status === 'Pending') {
              items.push({
                key: 'complete',
                label: 'Mark Completed',
                icon: CheckCircle2,
                tone: 'edit',
                onClick: () => handleChangeStatus(menuMovement, 'Completed'),
              });
            }
            if (menuMovement.status === 'Completed') {
              items.push({
                key: 'revert',
                label: 'Revert to Pending',
                icon: CheckCircle2,
                tone: 'utility',
                onClick: () => handleChangeStatus(menuMovement, 'Pending'),
              });
            }
          } else if (!isAdmin && menuMovement.status === 'Verified' && canInput) {
            items.push({
              key: 'locked',
              label: 'Verified row locked',
              icon: Lock,
              tone: 'utility',
              disabled: true,
            });
          }

          items.push({
            key: 'print',
            label: 'Print Slip',
            icon: Printer,
            tone: 'utility',
            onClick: () => handlePrintSlip(menuMovement),
          });

          if (isAdmin) {
            items.push({
              key: 'delete',
              label: 'Delete Movement',
              icon: Trash2,
              tone: 'danger',
              dividerBefore: true,
              onClick: () => handleOpenDelete(menuMovement),
            });
          }

          return {
            code: menuMovement.movement_number,
            status: menuMovement.status,
            items,
          };
        }}
      />

      {/* Create / Edit Modal */}
      <UnitMovementModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingMovement(null);
        }}
        onSubmit={handleSaveMovement}
        initialData={editingMovement}
        existingMovements={movements}
        projectBatches={projectBatches}
        barangays={barangays}
        personnelNames={personnelNames}
        isAdmin={isAdmin}
      />

      {/* View Details Modal */}
      <UnitMovementDetailsModal
        movement={detailsMovement}
        onClose={() => setDetailsMovement(null)}
        canEditRecord={detailsMovement ? canEditRow(detailsMovement) : false}
        isAdmin={isAdmin}
        onEdit={(m) => {
          setEditingMovement(m);
          setIsFormOpen(true);
        }}
        onChangeStatus={handleChangeStatus}
        onDelete={handleOpenDelete}
        onPrint={handlePrintSlip}
      />

      {/* Password-Confirmed Delete Modal (Admin Only) */}
      {deletingMovement && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-slate-950/70 overscroll-contain sbu-backdrop-enter">
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden sbu-modal-enter">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-rose-50/50 dark:bg-rose-950/20">
              <div className="flex items-center gap-2.5">
                <IconBox variant="rose">
                  <AlertTriangle className="w-[18px] h-[18px]" strokeWidth={1.85} />
                </IconBox>
                <div>
                  <span className="text-xs font-medium text-rose-600 dark:text-rose-400 block">
                    Destructive Action
                  </span>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Delete Unit Movement
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeletingMovement(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.85} />
              </button>
            </div>

            <form onSubmit={handleConfirmDelete} className="p-5 space-y-4 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-teal-600 dark:text-teal-400">
                    {deletingMovement.movement_number}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {deletingMovement.activity_type}
                  </span>
                </div>
                <div className="font-semibold text-slate-900 dark:text-white">
                  {deletingMovement.account_name} ({deletingMovement.account_no})
                </div>
                <div className="text-[11px] text-slate-500">
                  {deletingMovement.barangay} · {deletingMovement.unit_serial_no}
                </div>
              </div>

              {deleteError && (
                <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 font-medium">
                  {deleteError}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700 dark:text-slate-300 block">
                  Enter Admin Password to Confirm
                </label>
                <input
                  type="password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="Enter admin password"
                  autoFocus
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500/40 focus:border-rose-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDeletingMovement(null)}
                  className="min-h-[38px] px-4 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[38px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
                >
                  Confirm Delete
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
