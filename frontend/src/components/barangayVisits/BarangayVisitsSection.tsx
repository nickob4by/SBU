import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Calendar,
  CalendarRange,
  MapPin,
  Search,
  Plus,
  Pencil,
  Trash2,
  Eye,
  ShieldCheck,
  Filter,
  Loader2,
  RefreshCw,
  X,
  MoreVertical,
  AlertTriangle,
  FileSpreadsheet,
  ChevronDown,
  RotateCcw,
} from 'lucide-react';
import { API_BASE } from '../../config/apiConfig';
import { authFetch } from '../../utils/authToken';
import { BarangayItem } from '../../types/auth';
import {
  BarangayCoverageSummary,
  BarangayVisit,
  DatePresetFilter,
  QUARTER_OPTIONS,
  QuarterFilter,
  canEncodeBarangayVisits,
  getDatePresetBounds,
  getQuarterFromDate,
  getTodayLocalDate,
  getYearFromDate,
  normalizeBarangayKey,
  normalizeBarangayVisit,
} from '../../types/barangayVisit';
import {
  BarangayExportMode,
  exportBarangayVisitsToExcel,
} from '../../utils/exportBarangayVisitsExcel';
import { useNotification } from '../../context/NotificationContext';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { IconBox } from '../common/IconBox';
import {
  TableContainer,
  TableThead,
  TABLE_BODY_CLASS,
  STICKY_RIGHT_SHADOW_CLASS,
  getTableCellClass,
  getTableRowClass,
  useHorizontalScrollShadow,
} from '../common/TableContainer';
import { RowActionMenuState } from '../common/RowActionMenuPortal';
import { RowActionMenu } from '../common/RowActionMenu';
import { BarangayCoverageTable, CoverageStatusFilter } from './BarangayCoverageTable';
import { EditBarangayVisitModal } from './EditBarangayVisitModal';
import { LogBarangayVisitModal } from './LogBarangayVisitModal';
import type { BarangayVisitFilterPreset } from '../../types/technicalSummary';

interface BarangayVisitsSectionProps {
  currentUser?: {
    name: string;
    username: string;
    password?: string;
    personnel_type?: string;
    is_admin?: boolean;
    allowed_subtabs?: string[];
  } | null;
  filterPreset?: BarangayVisitFilterPreset | null;
}

export const BarangayVisitsSection: React.FC<BarangayVisitsSectionProps> = ({
  currentUser,
  filterPreset,
}) => {
  const notify = useNotification();

  const isAdmin = Boolean(currentUser?.is_admin);
  const canEncode = canEncodeBarangayVisits(currentUser);

  const [visits, setVisits] = useState<BarangayVisit[]>([]);
  const [adminBarangays, setAdminBarangays] = useState<BarangayItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters (lazy initial date values keep render pure)
  const [defaultToday] = useState<string>(() => getTodayLocalDate());
  const currentYear = defaultToday.slice(0, 4);
  const defaultMonthStart = `${defaultToday.slice(0, 7)}-01`;

  const [quarterFilter, setQuarterFilter] = useState<QuarterFilter | null>('ALL');
  const [datePreset, setDatePreset] = useState<DatePresetFilter | null>(null);
  const [customStartDate, setCustomStartDate] = useState<string>(defaultMonthStart);
  const [customEndDate, setCustomEndDate] = useState<string>(defaultToday);
  const [isCustomPopoverOpen, setIsCustomPopoverOpen] = useState(false);
  const [draftStartDate, setDraftStartDate] = useState<string>(defaultMonthStart);
  const [draftEndDate, setDraftEndDate] = useState<string>(defaultToday);
  const customRangeRef = useRef<HTMLDivElement>(null);

  const [yearFilter, setYearFilter] = useState<string>(currentYear);
  const [municipalityFilter, setMunicipalityFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedBarangay, setSelectedBarangay] = useState<string | null>(null);
  const [coveragePreset, setCoveragePreset] = useState<{
    statusFilter: CoverageStatusFilter;
    nonce: number;
  } | null>(null);

  useEffect(() => {
    if (!filterPreset) return;
    setDatePreset(null);
    setMunicipalityFilter('ALL');
    setSearchQuery('');
    if (filterPreset.year) setYearFilter(filterPreset.year);
    if (filterPreset.quarter) setQuarterFilter(filterPreset.quarter);
    if (filterPreset.barangay !== undefined) setSelectedBarangay(filterPreset.barangay);
    if (filterPreset.coverageFilter) {
      setCoveragePreset({ statusFilter: filterPreset.coverageFilter, nonce: filterPreset.nonce });
    }
  }, [filterPreset]);

  // Log Barangay Visit Modal State
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [logModalBarangay, setLogModalBarangay] = useState('');
  const [logModalFocusRemarks, setLogModalFocusRemarks] = useState(false);

  // Edit & Password-Gated Delete Modal + 3-Dot Row Action Menu (Admin only)
  const [editingVisit, setEditingVisit] = useState<BarangayVisit | null>(null);
  const [deletingVisit, setDeletingVisit] = useState<BarangayVisit | null>(null);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  useBodyScrollLock(Boolean(deletingVisit));

  const [actionMenu, setActionMenu] = useState<RowActionMenuState<BarangayVisit> | null>(null);
  const logTableScrollRef = useRef<HTMLDivElement>(null);
  const { canScrollRight } = useHorizontalScrollShadow(logTableScrollRef, visits.length);

  // Excel Export State
  const [isExporting, setIsExporting] = useState(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  const actorHeaders = useMemo<Record<string, string>>(
    () => ({ 'Content-Type': 'application/json' }),
    []
  );

  const fetchAllData = async () => {
    try {
      setLoading(true);
      const [resVisits, resBgys] = await Promise.all([
        authFetch(`${API_BASE}/api/technical/barangay-visits`),
        authFetch(`${API_BASE}/api/reference/barangays`),
      ]);

      if (resVisits.ok) {
        const rawVisits: any[] = await resVisits.json();
        setVisits(Array.isArray(rawVisits) ? rawVisits.map(normalizeBarangayVisit) : []);
      }
      if (resBgys.ok) {
        const bgyData: BarangayItem[] = await resBgys.json();
        setAdminBarangays(Array.isArray(bgyData) ? bgyData : []);
      }
    } catch {
      notify.error('Connection Error: Could not load Barangay Visits or Admin Barangays.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  useEffect(() => {
    if (!isCustomPopoverOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (customRangeRef.current && !customRangeRef.current.contains(e.target as Node)) {
        setIsCustomPopoverOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsCustomPopoverOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isCustomPopoverOpen]);

  useEffect(() => {
    if (!isExportMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setIsExportMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsExportMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isExportMenuOpen]);

  const openActionMenu = (buttonEl: HTMLButtonElement, visit: BarangayVisit) => {
    if (actionMenu?.item.id === visit.id) {
      setActionMenu(null);
      return;
    }
    const rect = buttonEl.getBoundingClientRect();
    const containerRect = logTableScrollRef.current?.getBoundingClientRect();
    setActionMenu({
      anchorRect: {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
      },
      containerBottom:
        containerRect && containerRect.height > 0 ? containerRect.bottom : window.innerHeight,
      item: visit,
      key: visit.id,
    });
  };

  const availableYears = useMemo(() => {
    const set = new Set<string>([currentYear]);
    visits.forEach((v) => {
      const yr = getYearFromDate(v.visit_date);
      if (yr) set.add(yr);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [visits, currentYear]);

  const municipalities = useMemo(() => {
    const set = new Set<string>();
    adminBarangays.forEach((b) => {
      if (b.municipality) set.add(b.municipality);
    });
    visits.forEach((v) => {
      if (v.municipality) set.add(v.municipality);
    });
    return Array.from(set).sort();
  }, [adminBarangays, visits]);

  const activeDateBounds = useMemo(() => {
    if (!datePreset) return null;
    return getDatePresetBounds(datePreset, customStartDate, customEndDate);
  }, [datePreset, customStartDate, customEndDate]);

  // Visits matching either active relative/custom Date Range OR Year + Quarter
  const periodVisits = useMemo(() => {
    if (activeDateBounds) {
      const { start, end } = activeDateBounds;
      return visits.filter((v) => {
        const d = v.visit_date.slice(0, 10);
        if (!d) return false;
        if (start && d < start) return false;
        if (end && d > end) return false;
        return true;
      });
    }

    return visits.filter((v) => {
      if (yearFilter !== 'ALL') {
        const yr = getYearFromDate(v.visit_date);
        if (yr !== yearFilter) return false;
      }
      if (quarterFilter && quarterFilter !== 'ALL') {
        const q = getQuarterFromDate(v.visit_date);
        if (q !== quarterFilter) return false;
      }
      return true;
    });
  }, [visits, activeDateBounds, yearFilter, quarterFilter]);

  const periodLabel = useMemo(() => {
    if (activeDateBounds) {
      return activeDateBounds.label;
    }
    const qLabel = !quarterFilter || quarterFilter === 'ALL' ? 'All Quarters' : quarterFilter;
    const yLabel = yearFilter === 'ALL' ? 'All Years' : yearFilter;
    return `${qLabel} · ${yLabel}`;
  }, [activeDateBounds, quarterFilter, yearFilter]);

  // Match each visit to an Admin Barangay name (exact first, then normalized prefix/short-name fallback)
  const resolveAdminBarangayName = useMemo(() => {
    const exactMap = new Map<string, string>();
    const shortMap = new Map<string, string>();
    for (const b of adminBarangays) {
      exactMap.set(b.name.trim().toLowerCase(), b.name);
      const norm = normalizeBarangayKey(b.name);
      if (!shortMap.has(norm)) shortMap.set(norm, b.name);
      const commaHead = norm.split(',')[0]?.trim();
      if (commaHead && !shortMap.has(commaHead)) shortMap.set(commaHead, b.name);
    }

    return (visitBarangay: string): string => {
      const exact = exactMap.get(visitBarangay.trim().toLowerCase());
      if (exact) return exact;
      const norm = normalizeBarangayKey(visitBarangay);
      if (shortMap.has(norm)) return shortMap.get(norm)!;
      const head = norm.split(',')[0]?.trim();
      if (head && shortMap.has(head)) return shortMap.get(head)!;
      return visitBarangay.trim();
    };
  }, [adminBarangays]);

  // Per-Barangay Coverage Summary synchronized directly with periodVisits
  const { coverageSummaries, visitedBarangaysSet } = useMemo(() => {
    const visitsByCanonical = new Map<string, BarangayVisit[]>();
    const visitedSet = new Set<string>();

    for (const v of periodVisits) {
      const canonical = resolveAdminBarangayName(v.barangay);
      const key = canonical.toLowerCase();
      visitedSet.add(key);
      const list = visitsByCanonical.get(key) || [];
      list.push(v);
      visitsByCanonical.set(key, list);
    }

    const q = searchQuery.trim().toLowerCase();
    const seenKeys = new Set<string>();

    const buildSummary = (
      id: string,
      name: string,
      municipality: string,
      bVisits: BarangayVisit[]
    ): BarangayCoverageSummary => {
      const sorted = [...bVisits].sort(
        (a, c) =>
          c.visit_date.localeCompare(a.visit_date) ||
          c.created_at.localeCompare(a.created_at) ||
          c.id.localeCompare(a.id)
      );
      const latest = sorted[0] || null;
      return {
        id,
        barangay: name,
        municipality,
        visit_count: sorted.length,
        last_visited_date: latest ? latest.visit_date : null,
        latest_remarks: latest ? latest.remarks : null,
        latest_encoded_by: latest ? latest.encoded_by : null,
      };
    };

    const rows: BarangayCoverageSummary[] = [];

    for (const b of adminBarangays) {
      const key = b.name.trim().toLowerCase();
      seenKeys.add(key);
      const muni = b.municipality || 'Davao del Sur / Occidental';
      if (municipalityFilter !== 'ALL' && muni !== municipalityFilter) {
        continue;
      }
      const bVisits = visitsByCanonical.get(key) || [];
      if (q) {
        const matchesMeta =
          b.name.toLowerCase().includes(q) || muni.toLowerCase().includes(q);
        const matchesVisit = bVisits.some(
          (v) =>
            v.remarks.toLowerCase().includes(q) ||
            v.encoded_by.toLowerCase().includes(q)
        );
        if (!matchesMeta && !matchesVisit) continue;
      }
      rows.push(buildSummary(b.id, b.name, muni, bVisits));
    }

    // Surface any unlinked/legacy visit locations so Coverage and Visit Log totals always agree
    for (const [key, bVisits] of visitsByCanonical.entries()) {
      if (seenKeys.has(key)) continue;
      const sample = bVisits[0];
      if (!sample) continue;
      const muni = sample.municipality || 'Unassigned';
      if (municipalityFilter !== 'ALL' && muni !== municipalityFilter) continue;
      if (q) {
        const matchesMeta =
          sample.barangay.toLowerCase().includes(q) || muni.toLowerCase().includes(q);
        const matchesVisit = bVisits.some(
          (v) =>
            v.remarks.toLowerCase().includes(q) ||
            v.encoded_by.toLowerCase().includes(q)
        );
        if (!matchesMeta && !matchesVisit) continue;
      }
      rows.push(buildSummary(`LEGACY-${sample.id}`, sample.barangay, muni, bVisits));
    }

    return { coverageSummaries: rows, visitedBarangaysSet: visitedSet };
  }, [adminBarangays, periodVisits, resolveAdminBarangayName, municipalityFilter, searchQuery]);

  // Filtered Visit Log rows
  const filteredVisits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return periodVisits.filter((v) => {
      if (municipalityFilter !== 'ALL' && v.municipality !== municipalityFilter) {
        return false;
      }
      if (selectedBarangay) {
        const canonical = resolveAdminBarangayName(v.barangay);
        if (
          canonical.toLowerCase() !== selectedBarangay.toLowerCase() &&
          v.barangay.toLowerCase() !== selectedBarangay.toLowerCase()
        ) {
          return false;
        }
      }
      if (q) {
        const hit =
          v.id.toLowerCase().includes(q) ||
          v.barangay.toLowerCase().includes(q) ||
          v.municipality.toLowerCase().includes(q) ||
          v.remarks.toLowerCase().includes(q) ||
          v.encoded_by.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [periodVisits, municipalityFilter, selectedBarangay, resolveAdminBarangayName, searchQuery]);

  const hasActiveFilters =
    quarterFilter !== 'ALL' ||
    datePreset !== null ||
    yearFilter !== currentYear ||
    municipalityFilter !== 'ALL' ||
    searchQuery.trim() !== '' ||
    selectedBarangay !== null;

  const isCustomDraftValid =
    Boolean(draftStartDate && draftEndDate) && draftStartDate <= draftEndDate;

  const handleSelectQuarter = (q: QuarterFilter) => {
    setQuarterFilter(q);
    setDatePreset(null);
    setIsCustomPopoverOpen(false);
  };

  const handleSelectDatePreset = (preset: Exclude<DatePresetFilter, 'CUSTOM'>) => {
    setDatePreset(preset);
    setQuarterFilter(null);
    setIsCustomPopoverOpen(false);
  };

  const handleToggleCustomPopover = () => {
    setDraftStartDate(customStartDate || defaultMonthStart);
    setDraftEndDate(customEndDate || defaultToday);
    setIsCustomPopoverOpen((prev) => !prev);
  };

  const handleApplyCustomRange = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCustomDraftValid) return;
    setCustomStartDate(draftStartDate);
    setCustomEndDate(draftEndDate);
    setDatePreset('CUSTOM');
    setQuarterFilter(null);
    setIsCustomPopoverOpen(false);
  };

  const handleChangeYear = (nextYear: string) => {
    setYearFilter(nextYear);
    if (datePreset !== null) {
      setDatePreset(null);
      setQuarterFilter('ALL');
    }
  };

  const resetFilters = () => {
    setQuarterFilter('ALL');
    setDatePreset(null);
    setIsCustomPopoverOpen(false);
    setYearFilter(currentYear);
    setMunicipalityFilter('ALL');
    setSearchQuery('');
    setSelectedBarangay(null);
  };

  // Open "+ Log Visit" Modal (optionally prefilled from an Unvisited row)
  const handleOpenLogModal = (barangayName = '', focusRemarks = false) => {
    setLogModalBarangay(barangayName);
    setLogModalFocusRemarks(focusRemarks);
    setIsLogModalOpen(true);
  };

  // Export Styled Excel Workbook Handler
  const handleExportExcel = async (mode: BarangayExportMode = 'FULL') => {
    setIsExportMenuOpen(false);
    if (isExporting) return;

    try {
      setIsExporting(true);
      const result = await exportBarangayVisitsToExcel({
        mode,
        yearFilter,
        quarterFilter,
        datePreset,
        dateBounds: activeDateBounds,
        municipalityFilter,
        searchQuery,
        selectedBarangay,
        coverageSummaries,
        filteredVisits,
      });
      notify.success(result.toastMessage);
    } catch {
      notify.error('Could not generate Excel report. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  // Encode Visit Handler
  const handleCreateVisit = async (payload: {
    barangay: string;
    visit_date: string;
    remarks: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await authFetch(`${API_BASE}/api/technical/barangay-visits`, {
        method: 'POST',
        headers: actorHeaders,
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        return {
          ok: false,
          error: errBody?.message || errBody?.error || 'Failed to save barangay visit.',
        };
      }

      const createdRaw = await res.json();
      const created = normalizeBarangayVisit(createdRaw);
      setVisits((prev) => [created, ...prev]);
      notify.success(`Logged visit for ${created.barangay}.`);
      return { ok: true };
    } catch (err: any) {
      return {
        ok: false,
        error: err.message || 'Unable to log barangay visit.',
      };
    }
  };

  // Admin Edit Visit Handler
  const handleUpdateVisit = async (
    id: string,
    payload: { barangay: string; visit_date: string; remarks: string }
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await authFetch(`${API_BASE}/api/technical/barangay-visits/${id}`, {
        method: 'PUT',
        headers: actorHeaders,
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        return {
          ok: false,
          error: errBody?.message || errBody?.error || 'Failed to update visit record.',
        };
      }

      const updatedRaw = await res.json();
      const updated = normalizeBarangayVisit(updatedRaw);
      setVisits((prev) => prev.map((v) => (v.id === id ? updated : v)));
      notify.success(`Updated visit ${updated.id} (${updated.barangay}).`);
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err.message || 'Connection error while updating visit.' };
    }
  };

  // Admin Password-Confirmed Delete Handlers
  const handleOpenDelete = (visit: BarangayVisit) => {
    setActionMenu(null);
    setDeletePassword('');
    setDeleteError(null);
    setDeletingVisit(visit);
  };

  const handleConfirmDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deletingVisit) return;

    const entered = deletePassword.trim();
    if (!entered) {
      setDeleteError('Admin authorization password is required.');
      return;
    }

    const targetId = deletingVisit.id;
    try {
      setIsDeleting(true);
      const res = await authFetch(`${API_BASE}/api/technical/barangay-visits/${targetId}`, {
        method: 'DELETE',
        headers: {
          ...actorHeaders,
          'X-Admin-Password': entered,
        },
        body: JSON.stringify({ password: entered }),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        setDeleteError(errBody?.message || errBody?.error || 'Failed to delete visit.');
        return;
      }

      setVisits((prev) => prev.filter((v) => v.id !== targetId));
      setActionMenu(null);
      setDeletingVisit(null);
      setEditingVisit((prev) => (prev?.id === targetId ? null : prev));
      notify.success(`Deleted visit ${targetId}.`);
    } catch {
      setDeleteError('Network error while deleting barangay visit.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      {/* 1. COMPACT PAGE HEADER + SLIM SINGLE-ROW FILTER TOOLBAR */}
      <div className="p-3.5 sm:px-5 sm:py-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <IconBox variant="teal">
              <Compass className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-[15px] sm:text-base font-semibold tracking-[-0.01em] text-slate-800 dark:text-slate-100">
                  Barangay Visit Monitoring
                </h3>
                {isAdmin ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-[10px] font-semibold border border-amber-200 dark:border-amber-800/60">
                    <ShieldCheck className="w-3 h-3" strokeWidth={2} />
                    Admin Full Access
                  </span>
                ) : canEncode ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 text-[10px] font-semibold border border-teal-200 dark:border-teal-800/60">
                    <Plus className="w-3 h-3" strokeWidth={2} />
                    Encoder Access
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-[10px] font-semibold border border-slate-200 dark:border-slate-700/60">
                    <Eye className="w-3 h-3 text-slate-400" strokeWidth={2} />
                    View-Only Access
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Track quarterly field visits synced with the Admin Barangays directory.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={fetchAllData}
            disabled={loading}
            className="self-start sm:self-auto min-h-[32px] px-3 py-1 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 shrink-0"
            title="Refresh barangay list and visit logs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} strokeWidth={2} />
            <span>Sync</span>
          </button>
        </div>

        {/* Two-Row Filter Toolbar */}
        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 space-y-2.5">
          {/* Row 1 — Timeframe & Quick Date Presets */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              {/* Quarterly Segmented Pills */}
              <div className="flex flex-wrap items-center gap-0.5 p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-[11px] font-semibold">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 px-2 flex items-center gap-1">
                  <Calendar className="w-3 h-3" strokeWidth={2} /> Quarter:
                </span>
                {QUARTER_OPTIONS.map((q) => {
                  const isActive = datePreset === null && quarterFilter === q.value;
                  return (
                    <button
                      key={q.value}
                      type="button"
                      onClick={() => handleSelectQuarter(q.value)}
                      className={`px-2.5 py-1 rounded-lg active:scale-[0.98] transition-[transform,opacity,background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                        isActive
                          ? 'bg-[#006784] dark:bg-teal-600 text-white shadow-xs font-semibold'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span className="hidden xl:inline">{q.label}</span>
                      <span className="xl:hidden">{q.shortLabel}</span>
                    </button>
                  );
                })}
              </div>

              {/* Subtle Vertical Divider */}
              <div
                className="hidden sm:block h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1"
                aria-hidden="true"
              />

              {/* Quick Relative Date Presets + Custom Range Popover */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                {(
                  [
                    { value: 'TODAY', label: 'Today' },
                    { value: 'LAST_7_DAYS', label: 'Last 7 Days' },
                    { value: 'THIS_MONTH', label: 'This Month' },
                  ] as const
                ).map((preset) => {
                  const isActive = datePreset === preset.value;
                  return (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => handleSelectDatePreset(preset.value)}
                      className={`px-2.5 py-1.5 rounded-xl border active:scale-[0.98] transition-[transform,opacity,background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                        isActive
                          ? 'bg-[#006784] dark:bg-teal-600 text-white border-[#006784] dark:border-teal-500 shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}

                {/* Custom Range Trigger & Popover */}
                <div ref={customRangeRef} className="relative">
                  <button
                    type="button"
                    onClick={handleToggleCustomPopover}
                    aria-expanded={isCustomPopoverOpen}
                    aria-haspopup="dialog"
                    className={`px-2.5 py-1.5 rounded-xl border inline-flex items-center gap-1.5 active:scale-[0.98] transition-[transform,opacity,background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                      datePreset === 'CUSTOM'
                        ? 'bg-[#006784] dark:bg-teal-600 text-white border-[#006784] dark:border-teal-500 shadow-xs'
                        : isCustomPopoverOpen
                        ? 'bg-teal-50 dark:bg-teal-950/50 text-[#006784] dark:text-teal-300 border-teal-500/40'
                        : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <CalendarRange className="w-3.5 h-3.5 shrink-0" strokeWidth={1.9} />
                    <span>
                      {datePreset === 'CUSTOM' && activeDateBounds
                        ? activeDateBounds.label
                        : 'Custom Range'}
                    </span>
                  </button>

                  {isCustomPopoverOpen && (
                    <form
                      onSubmit={handleApplyCustomRange}
                      role="dialog"
                      aria-label="Custom date range filter"
                      className="absolute left-0 sm:left-auto sm:right-0 lg:left-0 top-full mt-2 z-30 w-72 sm:w-80 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-3.5 space-y-3 text-xs animate-in fade-in duration-100"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                          <CalendarRange className="w-3.5 h-3.5 text-[#006784] dark:text-teal-400" strokeWidth={2} />
                          Custom Date Range
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsCustomPopoverOpen(false)}
                          className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          aria-label="Close custom date range"
                        >
                          <X className="w-3.5 h-3.5" strokeWidth={2} />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="space-y-1 block">
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                            From
                          </span>
                          <input
                            type="date"
                            value={draftStartDate}
                            onChange={(e) => setDraftStartDate(e.target.value)}
                            className="w-full min-h-[34px] px-2.5 py-1 rounded-xl font-mono text-[11px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#006784]"
                            required
                          />
                        </label>
                        <label className="space-y-1 block">
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                            To
                          </span>
                          <input
                            type="date"
                            value={draftEndDate}
                            onChange={(e) => setDraftEndDate(e.target.value)}
                            className="w-full min-h-[34px] px-2.5 py-1 rounded-xl font-mono text-[11px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#006784]"
                            required
                          />
                        </label>
                      </div>

                      {!isCustomDraftValid && draftStartDate && draftEndDate && (
                        <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                          Start date must be on or before end date.
                        </p>
                      )}

                      <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => setIsCustomPopoverOpen(false)}
                          className="px-3 py-1.5 rounded-xl text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={!isCustomDraftValid}
                          className="px-3.5 py-1.5 rounded-xl text-[11px] font-semibold bg-[#006784] hover:bg-[#00556e] text-white shadow-xs transition-colors cursor-pointer disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 disabled:cursor-not-allowed"
                        >
                          Apply
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            </div>

            {/* Year Select Anchored Far Right */}
            <select
              value={yearFilter}
              onChange={(e) => handleChangeYear(e.target.value)}
              aria-label="Filter by year"
              title={
                datePreset !== null
                  ? 'Select a year to switch back to quarterly view'
                  : 'Filter visits by year'
              }
              className={`ml-auto min-h-[34px] px-2.5 py-1 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-teal-500 cursor-pointer shrink-0 transition-opacity ${
                datePreset !== null ? 'opacity-65 hover:opacity-100' : ''
              }`}
            >
              <option value="ALL">All Years</option>
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          {/* Row 2 — Scope, Search & Active Reset */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            {/* Municipality Select (w-56 on sm+) */}
            <div className="relative w-full sm:w-56 shrink-0">
              <Filter className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" strokeWidth={2} />
              <select
                value={municipalityFilter}
                onChange={(e) => setMunicipalityFilter(e.target.value)}
                aria-label="Filter by municipality"
                className="w-full min-h-[34px] pl-7 pr-2.5 py-1 rounded-xl text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-teal-500 cursor-pointer truncate"
              >
                <option value="ALL">All Municipalities</option>
                {municipalities.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            {/* Search */}
            <div className="flex-1 min-w-0 relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" strokeWidth={2} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search barangay, municipality, remarks, encoder..."
                className="w-full min-h-[34px] pl-8 pr-7 py-1 rounded-xl text-xs bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={2} />
                </button>
              )}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="self-end sm:self-auto min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer inline-flex items-center gap-1.5 shrink-0"
              >
                <RotateCcw className="w-3 h-3" strokeWidth={2} />
                <span>Reset Filters</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 2. PER-BARANGAY COVERAGE SUMMARY */}
      <BarangayCoverageTable
        summaries={coverageSummaries}
        selectedBarangay={selectedBarangay}
        onSelectBarangay={setSelectedBarangay}
        periodLabel={periodLabel}
        canEncode={canEncode}
        onQuickLog={(bgy) => handleOpenLogModal(bgy, true)}
        presetFilter={coveragePreset}
      />

      {/* 3. BARANGAY VISIT LOG TABLE */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h4 className="font-display text-[15px] sm:text-base font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <span>Barangay Visit Log</span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
                {filteredVisits.length} {filteredVisits.length === 1 ? 'record' : 'records'}
              </span>
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Chronological record of encoded barangay visits ({periodLabel}).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {selectedBarangay && (
              <div className="flex items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-500/10 text-teal-800 dark:text-teal-200 border border-teal-500/25 font-semibold">
                  <MapPin className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" strokeWidth={2} />
                  {selectedBarangay}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedBarangay(null)}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 font-semibold text-teal-700 dark:text-teal-300 border border-teal-500/30 hover:bg-teal-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  Clear Drilldown
                </button>
              </div>
            )}

            {/* Export Excel Split Dropdown Button */}
            <div ref={exportMenuRef} className="relative inline-flex items-stretch">
              <div className="inline-flex items-stretch rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-xs">
                <button
                  type="button"
                  onClick={() => handleExportExcel('FULL')}
                  disabled={isExporting || loading}
                  className="hover:bg-slate-50 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-200 font-medium rounded-l-xl px-3.5 py-2 text-sm flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  title="Export filtered multi-sheet report (.xlsx)"
                >
                  {isExporting ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#006784] dark:text-teal-400" strokeWidth={2} />
                  ) : (
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" strokeWidth={1.85} />
                  )}
                  <span>{isExporting ? 'Exporting...' : 'Export Excel'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsExportMenuOpen((prev) => !prev)}
                  disabled={isExporting || loading}
                  aria-haspopup="menu"
                  aria-expanded={isExportMenuOpen}
                  aria-label="Choose Excel export format"
                  className="px-2 py-2 border-l border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/80 hover:text-slate-700 dark:hover:text-white rounded-r-xl flex items-center justify-center transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-150 ${
                      isExportMenuOpen ? 'rotate-180' : ''
                    }`}
                    strokeWidth={2}
                  />
                </button>
              </div>

              {isExportMenuOpen && (
                <div
                  role="menu"
                  aria-label="Excel export options"
                  className="absolute right-0 top-full mt-1.5 w-60 z-30 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl py-1.5 text-xs animate-in fade-in duration-100"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportExcel('FULL')}
                    className="w-full px-3.5 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/80 flex items-start gap-2.5 cursor-pointer transition-colors"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-[#006784] dark:text-teal-400 mt-0.5 shrink-0" strokeWidth={1.85} />
                    <div>
                      <div className="font-semibold text-slate-800 dark:text-slate-100">
                        Export Full Report (.xlsx)
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Summary, Barangay Coverage &amp; Visit Log
                      </div>
                    </div>
                  </button>

                  <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportExcel('COVERAGE_ONLY')}
                    className="w-full px-3.5 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/80 flex items-start gap-2.5 cursor-pointer transition-colors"
                  >
                    <MapPin className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" strokeWidth={1.85} />
                    <div>
                      <div className="font-semibold text-slate-800 dark:text-slate-100">
                        Coverage Summary Only
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Barangay Coverage sheet ({coverageSummaries.length} sites)
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportExcel('LOG_ONLY')}
                    className="w-full px-3.5 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/80 flex items-start gap-2.5 cursor-pointer transition-colors"
                  >
                    <Calendar className="w-4 h-4 text-sky-600 dark:text-sky-400 mt-0.5 shrink-0" strokeWidth={1.85} />
                    <div>
                      <div className="font-semibold text-slate-800 dark:text-slate-100">
                        Visit Log Only
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Chronological Visit Log ({filteredVisits.length}{' '}
                        {filteredVisits.length === 1 ? 'record' : 'records'})
                      </div>
                    </div>
                  </button>
                </div>
              )}
            </div>

            {canEncode && (
              <button
                type="button"
                onClick={() => handleOpenLogModal('', false)}
                className="min-h-[38px] px-3.5 py-2 rounded-xl bg-[#006784] hover:bg-[#00556e] text-white text-xs font-semibold inline-flex items-center gap-1.5 active:scale-[0.98] transition-[transform,opacity,background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" strokeWidth={2.1} />
                <span>Log Visit</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile Cards (< md) */}
        <div className="md:hidden space-y-2.5">
          {loading ? (
            <div className="py-10 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
              Loading barangay visits...
            </div>
          ) : filteredVisits.length === 0 ? (
            <div className="py-10 text-center text-slate-400 space-y-1">
              <Compass className="w-6 h-6 mx-auto opacity-50" strokeWidth={1.75} />
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                No barangay visits logged for {periodLabel}
              </p>
              <p className="text-[11px] text-slate-400">
                {canEncode
                  ? "Click '+ Log Visit' to record a field visit for an Admin Barangay."
                  : 'No matching visit entries found.'}
              </p>
            </div>
          ) : (
            filteredVisits.map((v) => (
              <div
                key={v.id}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono tabular-nums text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {v.id}
                      </span>
                      <span className="font-mono tabular-nums text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        {v.visit_date}
                      </span>
                    </div>
                    <h5 className="font-bold text-sm text-slate-900 dark:text-white mt-1">
                      {v.barangay}
                    </h5>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {v.municipality}
                    </p>
                  </div>

                  {isAdmin && (
                    <button
                      type="button"
                      data-row-menu-trigger="true"
                      onClick={(e) => {
                        e.stopPropagation();
                        openActionMenu(e.currentTarget, v);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                      aria-label={`Actions for ${v.id}`}
                    >
                      <MoreVertical className="w-4 h-4" strokeWidth={1.85} />
                    </button>
                  )}
                </div>

                <p className="text-xs text-left bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200/70 dark:border-slate-800">
                  {v.remarks ? (
                    <span className="text-slate-700 dark:text-slate-200">{v.remarks}</span>
                  ) : (
                    <span className="text-slate-400 italic">No remarks</span>
                  )}
                </p>

                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Encoded by: <strong className="text-slate-600 dark:text-slate-300">{v.encoded_by}</strong></span>
                  <span className="font-mono tabular-nums">{v.created_at}</span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table (md+) */}
        <TableContainer
          scrollRef={logTableScrollRef}
          wrapperClassName="hidden md:block"
          maxHeight="max-h-[460px]"
        >
          <table className="w-full text-left text-xs">
            <TableThead>
              <tr>
                <th scope="col" className="py-2.5 px-3.5 whitespace-nowrap">
                  Visit ID
                </th>
                <th scope="col" className="py-2.5 px-3.5 whitespace-nowrap">
                  Barangay / Municipality
                </th>
                <th scope="col" className="py-2.5 px-3.5 whitespace-nowrap">
                  Visit Date
                </th>
                <th scope="col" className="py-2.5 px-3.5 text-left">
                  Remarks
                </th>
                <th scope="col" className="py-2.5 px-3.5 whitespace-nowrap">
                  Encoded By
                </th>
                {isAdmin && (
                  <th
                    scope="col"
                    className={`sticky right-0 z-20 w-11 px-2 bg-slate-50/95 dark:bg-slate-900/95 transition-shadow ${
                      canScrollRight ? STICKY_RIGHT_SHADOW_CLASS : ''
                    }`}
                  >
                    <span className="sr-only">Actions</span>
                  </th>
                )}
              </tr>
            </TableThead>
            <tbody className={TABLE_BODY_CLASS}>
              {loading ? (
                <tr>
                  <td colSpan={isAdmin ? 6 : 5} className="py-12 text-center text-slate-400">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
                      Loading barangay visits...
                    </span>
                  </td>
                </tr>
              ) : filteredVisits.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 6 : 5} className="py-12 text-center text-slate-400 dark:text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-1.5">
                      <Compass className="w-5 h-5 opacity-50" strokeWidth={1.75} />
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        No barangay visits logged for {periodLabel}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {canEncode
                          ? "Click '+ Log Visit' to record a field visit for an Admin Barangay."
                          : 'Try adjusting your quarter, year, or search filters.'}
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredVisits.map((v) => {
                  const isMenuActive = actionMenu?.item.id === v.id;
                  const isRowActive =
                    isMenuActive || editingVisit?.id === v.id || deletingVisit?.id === v.id;
                  const firstCellClass = getTableCellClass({ selected: isRowActive });
                  const midCellClass = getTableCellClass({ selected: isRowActive });
                  const lastCellClass = getTableCellClass({ selected: isRowActive });
                  const stickyRightClass = getTableCellClass({ selected: isRowActive, stickyOpaque: true });

                  return (
                    <tr key={v.id} className={getTableRowClass(false, isRowActive)}>
                      <td className={`py-2.5 px-3.5 font-mono tabular-nums font-semibold text-dasureco-teal dark:text-teal-400 whitespace-nowrap ${firstCellClass}`}>
                        {v.id}
                      </td>
                      <td className={`py-2.5 px-3.5 ${midCellClass}`}>
                        <div className="font-semibold text-slate-900 dark:text-white">{v.barangay}</div>
                        <div className="text-[11px] text-slate-400">{v.municipality}</div>
                      </td>
                      <td className={`py-2.5 px-3.5 font-mono tabular-nums whitespace-nowrap ${midCellClass}`}>
                        {v.visit_date}
                      </td>
                      <td className={`py-2.5 px-3.5 max-w-md text-left ${midCellClass}`}>
                        {v.remarks ? (
                          <p className="text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words">
                            {v.remarks}
                          </p>
                        ) : (
                          <span className="text-slate-400 italic">No remarks</span>
                        )}
                      </td>
                      <td className={`py-2.5 px-3.5 whitespace-nowrap ${lastCellClass}`}>
                        <div className="font-medium text-slate-800 dark:text-slate-200">{v.encoded_by}</div>
                        <div className="text-[10px] font-mono tabular-nums text-slate-400">{v.created_at}</div>
                      </td>
                      {isAdmin && (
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
                                openActionMenu(e.currentTarget, v);
                              }}
                              className={`rounded-full p-1.5 active:scale-95 transition-[transform,opacity,background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                                isMenuActive
                                  ? 'opacity-100 pointer-events-auto text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800'
                                  : 'opacity-0 pointer-events-none text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 group-hover:opacity-100 group-hover:pointer-events-auto focus-visible:opacity-100 focus-visible:pointer-events-auto [@media(hover:none)]:opacity-100 [@media(hover:none)]:pointer-events-auto'
                              }`}
                              aria-label={`Actions for ${v.id}`}
                              aria-haspopup="menu"
                              aria-expanded={isMenuActive}
                            >
                              <MoreVertical className="w-4 h-4" strokeWidth={1.85} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </TableContainer>
      </div>

      {/* Portal 3-Dot Row Action Menu (Admin Only) */}
      {isAdmin && (
        <RowActionMenu
          menu={actionMenu}
          scrollContainerRef={logTableScrollRef}
          onClose={() => setActionMenu(null)}
          getMenu={(menuVisit) => ({
            code: menuVisit.id,
            status: menuVisit.visit_date,
            items: [
              {
                key: 'edit',
                label: 'Edit Visit',
                icon: Pencil,
                tone: 'edit',
                onClick: () => setEditingVisit(menuVisit),
              },
              {
                key: 'delete',
                label: 'Delete Visit',
                icon: Trash2,
                tone: 'danger',
                dividerBefore: true,
                onClick: () => handleOpenDelete(menuVisit),
              },
            ],
          })}
        />
      )}

      {/* Log Barangay Visit Modal (Admins & Can-Encode Users) */}
      {canEncode && (
        <LogBarangayVisitModal
          isOpen={isLogModalOpen}
          onClose={() => setIsLogModalOpen(false)}
          onSubmit={handleCreateVisit}
          adminBarangays={adminBarangays}
          visitedBarangays={visitedBarangaysSet}
          encoderName={currentUser?.name || 'System User'}
          preselectedBarangay={logModalBarangay}
          focusRemarksOnOpen={logModalFocusRemarks}
        />
      )}

      {/* Admin Edit Modal */}
      {isAdmin && (
        <EditBarangayVisitModal
          visit={editingVisit}
          adminBarangays={adminBarangays}
          onClose={() => setEditingVisit(null)}
          onSave={handleUpdateVisit}
        />
      )}

      {/* Admin Password-Confirmed Delete Modal */}
      {isAdmin && deletingVisit && (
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
                    Delete Barangay Visit
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeletingVisit(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.85} />
              </button>
            </div>

            <form onSubmit={handleConfirmDelete} className="p-5 space-y-4 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-mono tabular-nums font-bold text-teal-600 dark:text-teal-400">
                    {deletingVisit.id}
                  </span>
                  <span className="font-mono tabular-nums text-[11px] font-semibold text-slate-500">
                    {deletingVisit.visit_date}
                  </span>
                </div>
                <div className="font-semibold text-slate-900 dark:text-white">
                  {deletingVisit.barangay}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {deletingVisit.municipality} · Encoded by {deletingVisit.encoded_by}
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
                  onClick={() => setDeletingVisit(null)}
                  className="min-h-[38px] px-4 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isDeleting}
                  className="min-h-[38px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
                >
                  {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={2} />}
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
