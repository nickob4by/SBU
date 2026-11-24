import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  Clock,
  Calendar,
  Plus,
  FileCheck2,
  Search,
  CheckCircle2,
  Building2,
  Briefcase,
  MapPin,
  X,
  Pencil,
  Trash2,
  Eye,
  Camera,
  ChevronDown,
  ChevronRight,
  MoreVertical,
  ClipboardList,
} from 'lucide-react';
import { BlankState } from '../components/BlankState';
import { IconBox } from '../components/common/IconBox';
import { SubTab } from '../components/Sidebar';
import {
  ServiceMemo,
  BarangaySummary,
  PersonnelUser,
  ServiceMemoType,
  ServiceMemoStatus,
  FINDING_CATEGORIES,
  getFindingMeta,
  formatInspectedItem,
  getAllMemoProofPhotos,
} from '../types/serviceMemo';
import { BarangaySummaryTable } from '../components/serviceMemos/BarangaySummaryTable';
import { UnitInspectionLedger } from '../components/serviceMemos/UnitInspectionLedger';
import { CreateServiceMemoModal } from '../components/serviceMemos/CreateServiceMemoModal';
import {
  AttendServiceMemoModal,
  AttendSubmissionData,
} from '../components/serviceMemos/AttendServiceMemoModal';
import { DeleteServiceMemoModal } from '../components/serviceMemos/DeleteServiceMemoModal';
import { ServiceMemoDetailsModal } from '../components/serviceMemos/ServiceMemoDetailsModal';
import { PersonnelServiceMemoView } from './technical/PersonnelServiceMemoView';
import { TechnicalAlertsCommandCenter } from './technical/TechnicalAlertsCommandCenter';
import { UnitMovementsSection } from '../components/unitMovements/UnitMovementsSection';
import { BarangayVisitsSection } from '../components/barangayVisits/BarangayVisitsSection';
import { FieldTravelSection } from '../components/fieldTravel/FieldTravelSection';
import { AccountStatusSection } from '../components/accountStatus/AccountStatusSection';
import type { BarangayItem } from '../types/auth';
import type { BarangayVisit } from '../types/barangayVisit';
import { getQuarterFromDate, getTodayLocalDate, getYearFromDate, normalizeBarangayKey } from '../types/barangayVisit';
import type { UnitMovement } from '../types/unitMovement';
import type { FieldTravelSchedule } from '../types/fieldTravel';
import type {
  AccountTaggingFilterPreset,
  BarangayVisitFilterPreset,
  MovementFilterPreset,
  TechnicalSummaryResponse,
} from '../types/technicalSummary';
import { useNotification } from '../context/NotificationContext';
import { API_BASE } from '../config/apiConfig';
import { authFetch } from '../utils/authToken';
import { RowActionMenuState } from '../components/common/RowActionMenuPortal';
import { RowActionMenu, RowActionMenuItem } from '../components/common/RowActionMenu';
import {
  TableContainer,
  TableThead,
  TABLE_BODY_CLASS,
  STICKY_LEFT_SHADOW_CLASS,
  STICKY_RIGHT_SHADOW_CLASS,
  getClickableRowProps,
  getTableCellClass,
  getTableRowClass,
  useHorizontalScrollShadow,
} from '../components/common/TableContainer';

interface TechnicalViewProps {
  currentSubTab: SubTab;
  onSubTabChange: (sub: SubTab) => void;
  onNavigateToRequests?: (travelId?: string) => void;
  statusPreset?: { status: 'all' | ServiceMemoStatus; nonce: number } | null;
  externalTaggingPreset?: AccountTaggingFilterPreset | null;
  currentUser?: {
    id?: string;
    name: string;
    username: string;
    personnel_type?: string;
    is_admin?: boolean;
    allowed_subtabs?: string[];
  } | null;
}

export const TechnicalView: React.FC<TechnicalViewProps> = ({
  currentSubTab,
  onSubTabChange,
  onNavigateToRequests,
  statusPreset,
  externalTaggingPreset,
  currentUser,
}) => {
  const notify = useNotification();
  // ========================================================
  // PERSONNEL DIRECTORY (Dynamically Loaded from Admin Accounts)
  // ========================================================
  const [availablePersonnel, setAvailablePersonnel] = useState<PersonnelUser[]>([]);
  const [personnelLoading, setPersonnelLoading] = useState(true);
  const [personnelError, setPersonnelError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    authFetch(`${API_BASE}/api/reference/personnel`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error('Failed to fetch personnel');
        return res.json();
      })
      .then((data: any[]) => {
        if (Array.isArray(data) && data.length > 0) {
          const mapped: PersonnelUser[] = data
            .filter((u) => u.username !== 'admin')
            .map((u) => ({
              id: u.id,
              name: u.name,
              role: u.personnel_type,
              category: u.personnel_type?.includes('MENBA')
                ? 'MENBA Service Provider'
                : u.personnel_type?.includes('Technician')
                ? 'Solar Technician'
                : 'DASURECO Coordinator',
              contact: u.contact || 'N/A',
              avatar_initials: u.name
                .split(' ')
                .map((n: string) => n[0])
                .join('')
                .substring(0, 2)
                .toUpperCase(),
            }));
          setAvailablePersonnel(mapped);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setPersonnelError('Personnel directory could not be loaded. Reopen Technical Operations to retry.');
      })
      .finally(() => { if (!controller.signal.aborted) setPersonnelLoading(false); });
    return () => controller.abort();
  }, []);

  // ========================================================
  // INITIAL SERVICE MEMOS & TECHNICAL COMMAND CENTER SUMMARY
  // ========================================================
  const [memos, setMemos] = useState<ServiceMemo[]>([]);
  const [memosLoaded, setMemosLoaded] = useState(false);
  const [techSummary, setTechSummary] = useState<TechnicalSummaryResponse | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(() => currentSubTab === 'tech-alerts');
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [movementPreset, setMovementPreset] = useState<MovementFilterPreset | null>(null);
  const [barangayPreset, setBarangayPreset] = useState<BarangayVisitFilterPreset | null>(null);
  const [taggingPreset, setTaggingPreset] = useState<AccountTaggingFilterPreset | null>(null);

  const fetchTechnicalSummary = useCallback(async () => {
    try {
      setLoadingSummary(true);
      setSummaryError(null);
      const res = await authFetch(`${API_BASE}/api/technical/summary`);
      if (!res.ok) {
        throw new Error(`Summary request failed (${res.status})`);
      }
      const raw: Partial<TechnicalSummaryResponse> = await res.json();

      // If connected to an older backend binary missing enriched sub-objects, hydrate from existing endpoints
      if (!raw.barangay_coverage || !raw.unit_movements || !raw.field_travels || !raw.account_snapshot) {
        const [bgysRes, visitsRes, movementsRes, travelsRes] = await Promise.all([
          authFetch(`${API_BASE}/api/reference/barangays`).then((r) => (r.ok ? r.json() : [])).catch(() => []),
          authFetch(`${API_BASE}/api/technical/barangay-visits`).then((r) => (r.ok ? r.json() : [])).catch(() => []),
          authFetch(`${API_BASE}/api/technical/movements`).then((r) => (r.ok ? r.json() : [])).catch(() => []),
          authFetch(`${API_BASE}/api/technical/travels?scope=all`)
            .then((r) => (r.ok ? r.json() : []))
            .catch(() => []),
        ]);

        const bgys: BarangayItem[] = Array.isArray(bgysRes) ? bgysRes : [];
        const visits: BarangayVisit[] = Array.isArray(visitsRes) ? visitsRes : [];
        const movements: UnitMovement[] = Array.isArray(movementsRes) ? movementsRes : [];
        const travels: FieldTravelSchedule[] = Array.isArray(travelsRes) ? travelsRes : [];

        const todayIso = getTodayLocalDate();
        const curYear = Number(todayIso.slice(0, 4));
        const curQuarter = getQuarterFromDate(todayIso) || 'Q4';

        const visitedKeys = new Set<string>();
        const lastVisitMap = new Map<string, string>();
        for (const v of visits) {
          const key = normalizeBarangayKey(v.barangay || '');
          const head = key.split(',')[0]?.trim();
          const prev = lastVisitMap.get(key);
          if (!prev || v.visit_date > prev) {
            lastVisitMap.set(key, v.visit_date);
          }
          if (
            getYearFromDate(v.visit_date) === String(curYear) &&
            getQuarterFromDate(v.visit_date) === curQuarter
          ) {
            visitedKeys.add(key);
            if (head) visitedKeys.add(head);
          }
        }

        const unvisitedBgys = bgys
          .filter((b) => {
            const key = normalizeBarangayKey(b.name);
            const head = key.split(',')[0]?.trim();
            return !visitedKeys.has(key) && (!head || !visitedKeys.has(head));
          })
          .map((b) => ({
            id: b.id,
            barangay: b.name,
            municipality: b.municipality || 'Davao del Sur / Occidental',
            dormant_count: 0,
            expired_count: 0,
            active_count: 0,
            last_visited_date: lastVisitMap.get(normalizeBarangayKey(b.name)) ?? null,
          }));

        const pendingMovements = movements.filter((m) => m.status === 'Pending');
        const completedMovements = movements.filter((m) => m.status === 'Completed').length;
        const verifiedMovements = movements.filter((m) => m.status === 'Verified').length;

        const nowDate = new Date();
        const dow = nowDate.getDay() || 7;
        const isoSunday = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() + (7 - dow));
        const sevenDaysOut = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() + 7);
        const windowEnd = isoSunday > sevenDaysOut ? isoSunday : sevenDaysOut;
        const windowEndIso = `${windowEnd.getFullYear()}-${String(windowEnd.getMonth() + 1).padStart(2, '0')}-${String(windowEnd.getDate()).padStart(2, '0')}`;

        const upcomingTravels = travels
          .filter((t) => t.status !== 'Cancelled' && t.end_date >= todayIso && t.start_date <= windowEndIso)
          .map((t) => {
            const seenBgy = new Set<string>();
            const uniqBgys: string[] = [];
            for (const it of t.itinerary_items || []) {
              const name = (it.barangay || '').trim();
              if (name && !seenBgy.has(name.toLowerCase())) {
                seenBgy.add(name.toLowerCase());
                uniqBgys.push(name);
              }
            }
            return {
              id: t.id,
              travel_id: t.travel_id,
              coordinator_name: t.coordinator_name,
              coordinator_username: t.coordinator_username,
              start_date: t.start_date,
              end_date: t.end_date,
              status: t.status,
              barangays: uniqBgys,
              has_overnight: (t.itinerary_items || []).some((it) => it.is_overnight),
              is_active_today: t.start_date <= todayIso && t.end_date >= todayIso,
              general_purpose: t.general_purpose,
            };
          });

        const dormantCount = raw.dormant_accounts ?? 0;
        const totalMco = raw.total_mco_accounts ?? 0;

        setTechSummary({
          unattended_service_memos: raw.unattended_service_memos ?? 0,
          unvisited_agents: raw.unvisited_agents ?? unvisitedBgys.length,
          dormant_accounts: dormantCount,
          total_service_memos: raw.total_service_memos ?? 0,
          total_travels: raw.total_travels ?? travels.length,
          total_barangay_visits: raw.total_barangay_visits ?? visits.length,
          total_mco_accounts: totalMco,
          memo_summary: raw.memo_summary ?? {
            unattended: raw.unattended_service_memos ?? 0,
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
          },
          barangay_coverage: raw.barangay_coverage ?? {
            current_year: curYear,
            current_quarter: curQuarter,
            total_registered: bgys.length,
            visited_this_quarter: bgys.length - unvisitedBgys.length,
            unvisited_count: unvisitedBgys.length,
            unvisited_barangays: unvisitedBgys,
          },
          unit_movements: raw.unit_movements ?? {
            pending_count: pendingMovements.length,
            completed_count: completedMovements,
            verified_count: verifiedMovements,
            total_count: movements.length,
            recent_pending: pendingMovements.map((m) => ({
              id: m.id,
              movement_number: m.movement_number,
              date: m.date,
              barangay: m.barangay,
              project_batch: m.project_batch,
              activity_type: m.activity_type,
              account_name: m.account_name,
              unit_serial_no: m.unit_serial_no,
              personnel: m.personnel,
              days_age: 0,
            })),
          },
          field_travels: raw.field_travels ?? {
            active_count: upcomingTravels.filter((t) => t.is_active_today).length,
            upcoming_count: upcomingTravels.filter((t) => !t.is_active_today).length,
            window_start: todayIso,
            window_end: windowEndIso,
            schedules: upcomingTravels,
          },
          account_snapshot: raw.account_snapshot ?? {
            has_snapshot: totalMco > 0,
            latest_period: null,
            previous_period: null,
            active: 0,
            expired: 0,
            dormant: dormantCount,
            never_loaded: 0,
            total: totalMco,
            dormant_mom_delta: null,
          },
        });
        return;
      }

      setTechSummary(raw as TechnicalSummaryResponse);
    } catch (err) {
      setSummaryError(
        err instanceof Error ? err.message : 'Unable to sync Technical Operations summary.'
      );
    } finally {
      setLoadingSummary(false);
    }
  }, [currentUser?.username]);

  useEffect(() => {
    if (currentSubTab !== 'tech-alerts') return;
    void fetchTechnicalSummary();
  }, [currentSubTab, fetchTechnicalSummary]);

  // ========================================================
  // FILTER STATES
  // ========================================================
  const [memoTypeFilter, setMemoTypeFilter] = useState<'all' | ServiceMemoType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ServiceMemoStatus>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedBarangay, setSelectedBarangay] = useState<string | null>(null);
  const [memoSubView, setMemoSubView] = useState<'memos' | 'ledger'>('memos');
  const [expandedMemoId, setExpandedMemoId] = useState<string | null>(null);

  useEffect(() => {
    if (statusPreset) {
      setStatusFilter(statusPreset.status);
      setMemoSubView('memos');
    }
  }, [statusPreset]);

  // Date Filtering State
  type DateFilterMode = 'all' | 'today' | 'this_week' | 'custom';
  const [dateFilterMode, setDateFilterMode] = useState<DateFilterMode>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  const todayMemosCount = useMemo(() => {
    return memos.filter((m) => m.date_created === todayStr).length;
  }, [memos, todayStr]);

  // Modals and Context Menu state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isAttendModalOpen, setIsAttendModalOpen] = useState(false);
  const [selectedMemoToAttend, setSelectedMemoToAttend] = useState<ServiceMemo | null>(null);
  const [selectedMemoForDetails, setSelectedMemoForDetails] = useState<ServiceMemo | null>(null);
  const [memoToEdit, setMemoToEdit] = useState<ServiceMemo | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [memoToDelete, setMemoToDelete] = useState<ServiceMemo | null>(null);
  const [actionMenu, setActionMenu] = useState<RowActionMenuState<ServiceMemo> | null>(null);
  const tableScrollRef = useRef<HTMLDivElement | null>(null);
  const { canScrollLeft, canScrollRight } = useHorizontalScrollShadow(
    tableScrollRef,
    `${memoSubView}-${memos.length}-${expandedMemoId ?? ''}`
  );

  const openActionMenu = (buttonEl: HTMLButtonElement, memo: ServiceMemo) => {
    if (actionMenu?.item.id === memo.id) {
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
      item: memo,
      key: memo.id,
    });
  };

  // Next reference number generator (starts at SM-00001 when empty)
  const nextReferenceNumber = useMemo(() => {
    if (memos.length === 0) return 'SM-00001';
    const highestNum = memos.reduce((acc, m) => {
      const match = m.memo_number.match(/SM-(\d+)/i);
      if (match) {
        const num = parseInt(match[1], 10);
        return num > acc ? num : acc;
      }
      return acc;
    }, 0);
    return `SM-${String(highestNum + 1).padStart(5, '0')}`;
  }, [memos]);

  // ========================================================
  // DYNAMIC BARANGAY SUMMARY MONITORING CALCULATION
  // ========================================================
  const barangaySummaries = useMemo<BarangaySummary[]>(() => {
    const map = new Map<string, BarangaySummary>();

    const inferMunicipality = (bgy: string): string => {
      if (bgy.includes(',')) {
        const afterComma = bgy.split(',').slice(1).join(',').trim();
        if (afterComma) return afterComma;
      }
      if (bgy.includes('Kapatagan') || bgy.includes('Goma') || bgy.includes('Igpit')) return 'Digos City';
      if (bgy.includes('Asbang') || bgy.includes('Donganpekong')) return 'Matanao';
      if (bgy.includes('Tacub') || bgy.includes('Balasiao')) return 'Kiblawan';
      if (bgy.includes('Poblacion') || bgy.includes('Baybay')) return 'Malalag';
      if (bgy.includes('Managa') || bgy.includes('Darapuay')) return 'Bansalan';
      return 'Davao del Sur';
    };

    const getOrCreate = (bgy: string): BarangaySummary => {
      if (!map.has(bgy)) {
        map.set(bgy, {
          barangay: bgy,
          municipality: inferMunicipality(bgy),
          total_units_inspected: 0,
          operational: 0,
          tampered: 0,
          battery_replacement: 0,
          unit_replacement: 0,
          fire_damaged: 0,
          other_findings: 0,
          memo_count: 0,
        });
      }
      return map.get(bgy)!;
    };

    memos.forEach((memo) => {
      const units = memo.unit_findings || [];
      const countedMemoForBgy = new Set<string>();

      memo.barangays.forEach((bgy) => {
        const summary = getOrCreate(bgy);
        summary.memo_count += 1;
        countedMemoForBgy.add(bgy);
      });

      if (units.length > 0) {
        units.forEach((unit) => {
          const targetBgy = unit.location || memo.barangays[0] || 'Unspecified';
          const summary = getOrCreate(targetBgy);
          if (!countedMemoForBgy.has(targetBgy)) {
            summary.memo_count += 1;
            countedMemoForBgy.add(targetBgy);
          }

          summary.total_units_inspected += 1;
          if (unit.finding_category === 'operational') summary.operational += 1;
          else if (unit.finding_category === 'tampered') summary.tampered += 1;
          else if (unit.finding_category === 'battery_replacement') summary.battery_replacement += 1;
          else if (unit.finding_category === 'unit_replacement') summary.unit_replacement += 1;
          else if (unit.finding_category === 'fire_damaged') summary.fire_damaged += 1;
          else summary.other_findings += 1;
        });
      } else if (memo.status === 'attended' || memo.status === 'paid' || memo.status === 'billed') {
        // Legacy memo fallback when no per-unit records exist
        memo.barangays.forEach((bgy) => {
          const summary = getOrCreate(bgy);
          summary.total_units_inspected += memo.units_for_inspection;
          summary.operational += memo.findings_operational || 0;
          summary.tampered += memo.findings_tampered || 0;
          summary.battery_replacement += memo.findings_battery_replacement || 0;
          summary.unit_replacement += memo.findings_unit_replacement || 0;
          summary.fire_damaged += memo.findings_fire_damaged || 0;
          summary.other_findings += memo.findings_other || 0;
        });
      }
    });

    return Array.from(map.values()).sort((a, b) => b.total_units_inspected - a.total_units_inspected);
  }, [memos]);

  // Calculate Days Pending or Turnaround
  const calculateDaysPending = (dateCreated: string, dateAttended?: string) => {
    const created = new Date(dateCreated);
    if (dateAttended) {
      const attended = new Date(dateAttended);
      const diffTime = Math.max(0, attended.getTime() - created.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return {
        label: `${diffDays}d Turnaround`,
        isTurnaround: true,
      };
    }
    const today = new Date();
    const diffTime = Math.max(0, today.getTime() - created.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return {
      label: `${diffDays}d Pending`,
      isTurnaround: false,
    };
  };

  // Fetch latest service memos from backend on initial mount (with graceful seed fallback)
  useEffect(() => {
    authFetch(`${API_BASE}/api/technical/memos`)
      .then((res) => {
        if (!res.ok) throw new Error('Network error');
        return res.json();
      })
      .then((data: ServiceMemo[]) => {
        if (Array.isArray(data)) {
          setMemos(data);
        }
        setMemosLoaded(true);
      })
      .catch((err) => {
        console.info('Backend initial sync notice (using seed cache):', err);
      });
  }, []);

  // Filtered Memos List
  const filteredMemos = useMemo(() => {
    return memos.filter((memo) => {
      // Type Filter
      if (memoTypeFilter !== 'all' && memo.memo_type !== memoTypeFilter) {
        return false;
      }
      // Status Filter
      if (statusFilter !== 'all') {
        if (statusFilter === 'paid' && !memo.is_paid) return false;
        if (statusFilter !== 'paid' && memo.status !== statusFilter) return false;
      }
      // Barangay Drilldown Filter (matches memo barangays or logged unit locations)
      if (selectedBarangay) {
        const inMemoBarangays = memo.barangays.includes(selectedBarangay);
        const inUnitLocations = (memo.unit_findings || []).some(
          (u) => u.location === selectedBarangay
        );
        if (!inMemoBarangays && !inUnitLocations) {
          return false;
        }
      }
      // Date Filter (matches date_created)
      if (dateFilterMode === 'today') {
        if (memo.date_created !== todayStr) return false;
      } else if (dateFilterMode === 'this_week') {
        const now = new Date();
        const dayOfWeek = now.getDay() || 7; // 1 = Mon, 7 = Sun
        const monday = new Date(now);
        monday.setDate(now.getDate() - dayOfWeek + 1);
        const mondayStr = monday.toISOString().split('T')[0];
        if (memo.date_created < mondayStr || memo.date_created > todayStr) return false;
      } else if (dateFilterMode === 'custom') {
        if (startDate && memo.date_created < startDate) return false;
        if (endDate && memo.date_created > endDate) return false;
      }
      // Search Term
      if (searchTerm.trim() !== '') {
        const q = searchTerm.toLowerCase();
        const matchesRef = memo.memo_number.toLowerCase().includes(q);
        const matchesTitle = memo.title.toLowerCase().includes(q);
        const matchesPersonnel = memo.assigned_personnel.some((p) => p.toLowerCase().includes(q));
        const matchesBarangay = memo.barangays.some((b) => b.toLowerCase().includes(q));
        const matchesNature = memo.nature_of_request.some((n) => n.toLowerCase().includes(q));
        if (!matchesRef && !matchesTitle && !matchesPersonnel && !matchesBarangay && !matchesNature) {
          return false;
        }
      }
      return true;
    });
  }, [memos, memoTypeFilter, statusFilter, selectedBarangay, dateFilterMode, startDate, endDate, todayStr, searchTerm]);

  // Handler: Create Service Memo
  const handleCreateMemo = async (newMemoData: Omit<ServiceMemo, 'id' | 'findings_operational' | 'findings_tampered' | 'findings_battery_replacement' | 'findings_unit_replacement' | 'findings_fire_damaged' | 'findings_other'>) => {
    const cleanRef = newMemoData.memo_number.trim().toLowerCase();
    if (memos.some((m) => m.memo_number.trim().toLowerCase() === cleanRef)) {
      notify.warning(`Reference number "${newMemoData.memo_number}" already exists.`);
      return;
    }

    const tempId = `memo-${Date.now()}`;
    const newMemo: ServiceMemo = {
      ...newMemoData,
      id: tempId,
      findings_operational: 0,
      findings_tampered: 0,
      findings_battery_replacement: 0,
      findings_unit_replacement: 0,
      findings_fire_damaged: 0,
      findings_other: 0,
    };
    setMemos((prev) => [newMemo, ...prev]);

    try {
      const res = await authFetch(`${API_BASE}/api/technical/memos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          memo_number: newMemoData.memo_number,
          memo_type: newMemoData.memo_type,
          title: newMemoData.title,
          incident_description: newMemoData.incident_description,
          assigned_personnel: newMemoData.assigned_personnel,
          project_batch: newMemoData.project_batch,
          barangays: newMemoData.barangays,
          nature_of_request: newMemoData.nature_of_request,
          priority: newMemoData.priority,
          units_for_inspection: newMemoData.units_for_inspection,
          contractor_fee: newMemoData.contractor_fee,
        }),
      });
      if (res.ok) {
        const created: ServiceMemo = await res.json();
        setMemos((prev) => prev.map((m) => (m.id === tempId ? created : m)));
        notify.success(`Service memo ${created.memo_number} created successfully.`);
      } else if (res.status === 409) {
        setMemos((prev) => prev.filter((m) => m.id !== tempId));
        notify.warning(`Reference number "${newMemoData.memo_number}" already exists in the backend database.`);
      }
    } catch (err) {
      console.warn('Backend create memo notice (saved locally):', err);
    }
  };

  // Handler: Attend Service Memo (Save In Progress or Complete & Mark Attended)
  const handleConfirmAttend = async (memoId: string, data: AttendSubmissionData) => {
    setMemos((prev) =>
      prev.map((m) => {
        if (m.id === memoId || m.memo_number === memoId) {
          const isInProgress = data.status === 'in_progress';
          const nextStatus: ServiceMemoStatus = isInProgress
            ? 'in_progress'
            : m.memo_type === 'menba' && data.is_paid
            ? 'paid'
            : 'attended';
          return {
            ...m,
            units_for_inspection: Math.max(m.units_for_inspection, data.unit_findings.length),
            date_attended: isInProgress ? m.date_attended : data.date_attended,
            status: nextStatus,
            findings_operational: data.findings_operational,
            findings_tampered: data.findings_tampered,
            findings_battery_replacement: data.findings_battery_replacement,
            findings_unit_replacement: data.findings_unit_replacement,
            findings_fire_damaged: data.findings_fire_damaged,
            findings_other: data.findings_other,
            findings_notes: data.findings_notes,
            unit_findings: data.unit_findings,
            proof_photos: data.proof_photos ?? m.proof_photos,
            contractor_fee: data.contractor_fee ?? m.contractor_fee,
            contractor_receipt_no: data.contractor_receipt_no ?? m.contractor_receipt_no,
            is_paid: data.is_paid ?? m.is_paid,
          };
        }
        return m;
      })
    );

    try {
      const res = await authFetch(`${API_BASE}/api/technical/memos/${memoId}/attend`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (res.ok) {
        const updated: ServiceMemo = await res.json();
        setMemos((prev) => prev.map((m) => (m.id === memoId || m.memo_number === memoId ? updated : m)));
        if (data.status === 'in_progress') {
          notify.success(`Saved inspection progress (${updated.unit_findings?.length || 0}/${updated.units_for_inspection} units) for ${updated.memo_number}.`);
        } else {
          notify.success(`Service memo ${updated.memo_number} attended successfully.`);
        }
      } else {
        const errBody = await res.json().catch(() => null);
        if (errBody?.message || errBody?.error) {
          notify.error(errBody.message || errBody.error);
        }
      }
    } catch (err) {
      console.warn('Backend attend memo notice (updated locally):', err);
    }
  };

  // Handler: Update Existing Service Memo
  const handleUpdateMemo = async (memoId: string, updatedData: Partial<ServiceMemo>) => {
    // Prevent duplicate reference numbers across other memos
    if (updatedData.memo_number) {
      const cleanRef = updatedData.memo_number.trim().toLowerCase();
      if (memos.some((m) => m.id !== memoId && m.memo_number.trim().toLowerCase() === cleanRef)) {
        notify.warning(`Reference number "${updatedData.memo_number}" is already used by another service memo.`);
        return;
      }
    }

    setMemos((prev) =>
      prev.map((m) => {
        if (m.id === memoId || m.memo_number === memoId) {
          return {
            ...m,
            ...updatedData,
          };
        }
        return m;
      })
    );

    try {
      const res = await authFetch(`${API_BASE}/api/technical/memos/${memoId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedData),
      });
      if (res.ok) {
        const saved: ServiceMemo = await res.json();
        setMemos((prev) => prev.map((m) => (m.id === memoId || m.memo_number === memoId ? saved : m)));
        notify.success(`Service memo ${saved.memo_number} updated.`);
      } else if (res.status === 409) {
        notify.warning(`Reference number "${updatedData.memo_number}" already exists in the backend database.`);
      }
    } catch (err) {
      console.warn('Backend update memo notice (saved locally):', err);
    }
  };

  // Handler: Delete Service Memo
  const handleConfirmDelete = async (memoId: string, adminPassword: string) => {
    const res = await authFetch(`${API_BASE}/api/technical/memos/${memoId}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        'X-Admin-Password': adminPassword,
      },
      body: JSON.stringify({ password: adminPassword }),
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => null);
      throw new Error(
        errBody?.message || errBody?.error || 'Invalid admin authorization password.'
      );
    }

    const matchesTarget = (m: ServiceMemo | null) =>
      Boolean(m && (m.id === memoId || m.memo_number === memoId));

    setActionMenu(null);
    setMemoToDelete(null);
    setIsDeleteModalOpen(false);
    setExpandedMemoId((prev) => (prev === memoId ? null : prev));
    setSelectedMemoForDetails((prev) => (matchesTarget(prev) ? null : prev));
    setSelectedMemoToAttend((prev) => (matchesTarget(prev) ? null : prev));
    setMemoToEdit((prev) => (matchesTarget(prev) ? null : prev));
    setMemos((prev) => prev.filter((m) => m.id !== memoId && m.memo_number !== memoId));
    notify.success('Service memo permanently deleted.');
  };

  return (
    <BlankState>
      {/* ========================================================
          SUB-TAB: MY SERVICE MEMOS (Field Personnel Portal)
         ======================================================== */}
      {currentSubTab === 'tech-my-memos' && (
        <PersonnelServiceMemoView
          currentUser={currentUser || { name: 'Field Personnel', username: 'personnel' }}
          memos={memos}
          onAttendMemo={handleConfirmAttend}
        />
      )}

      {/* ========================================================
          SUB-TAB: UNIT MOVEMENT AND DEPLOYMENT
         ======================================================== */}
      {currentSubTab === 'tech-movements' && (
        <UnitMovementsSection currentUser={currentUser} filterPreset={movementPreset} />
      )}

      {/* ========================================================
          SUB-TAB: SERVICE MEMOS COMPLETE INTERFACE (Master Directory)
         ======================================================== */}
      {currentSubTab === 'tech-memos' && (
        <div className="space-y-6">
          {/* 1. TOP SUMMARY MONITORING PER BARANGAY */}
          <BarangaySummaryTable
            summaries={barangaySummaries}
            selectedBarangay={selectedBarangay}
            onSelectBarangay={(bgy) => setSelectedBarangay(bgy)}
          />

          {/* 2. MAIN SERVICE MEMOS / UNIT LEDGER CONTAINER */}
          <div className="p-4 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            {/* Header with Title, View Switcher, and Create Button */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <IconBox variant="teal">
                  <FileCheck2 className="w-[18px] h-[18px]" strokeWidth={1.85} />
                </IconBox>
                <div>
                  <h3 className="font-display text-[15px] sm:text-base font-semibold tracking-[-0.01em] text-slate-800 dark:text-slate-100">
                    Service Memos (Incident Tracking &amp; Field Execution)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Manage internal cooperative dispatches, third-party contractor orders, and per-unit field findings.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {/* Segmented Toggle: Service Memos | Unit Inspection Ledger */}
                <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/70">
                  <button
                    type="button"
                    onClick={() => setMemoSubView('memos')}
                    className={`min-h-[38px] sm:min-h-[32px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-[background-color,color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                      memoSubView === 'memos'
                        ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <FileCheck2 className="w-3.5 h-3.5" strokeWidth={2} />
                    Service Memos
                  </button>
                  <button
                    type="button"
                    onClick={() => setMemoSubView('ledger')}
                    className={`min-h-[38px] sm:min-h-[32px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-[background-color,color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                      memoSubView === 'ledger'
                        ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <ClipboardList className="w-3.5 h-3.5" strokeWidth={2} />
                    Unit Inspection Ledger
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-teal-500/15 text-teal-700 dark:text-teal-300 tabular-nums">
                      {memos.reduce((acc, m) => acc + (m.unit_findings?.length || 0), 0)}
                    </span>
                  </button>
                </div>

                {currentUser?.is_admin ? (
                  <button
                    onClick={() => {
                      setMemoToEdit(null);
                      setIsCreateModalOpen(true);
                    }}
                    className="min-h-[40px] sm:min-h-[36px] flex items-center gap-1.5 px-4 py-2 rounded-xl bg-dasureco-teal hover:bg-dasureco-teal-dark dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold active:scale-[0.98] transition-[transform,opacity,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] shadow-sm cursor-pointer"
                  >
                    <Plus className="w-4 h-4" strokeWidth={1.85} /> Create Service Memo
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-xs font-semibold border border-slate-200 dark:border-slate-700/60 shadow-2xs">
                    <Eye className="w-3.5 h-3.5 text-slate-400" strokeWidth={2} />
                    <span>View-Only Directory</span>
                  </div>
                )}
              </div>
            </div>

            {memoSubView === 'ledger' ? (
              <UnitInspectionLedger
                memos={memos}
                onSelectMemo={(memo) => setSelectedMemoForDetails(memo)}
                selectedBarangay={selectedBarangay}
                onClearBarangay={() => setSelectedBarangay(null)}
              />
            ) : (
              <>

            {/* Drilldown Filter Banner */}
            {selectedBarangay && (
              <div className="p-3 rounded-xl bg-teal-500/10 border border-teal-500/25 flex items-center justify-between text-xs">
                <span className="font-semibold text-teal-900 dark:text-teal-200 flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-dasureco-teal dark:text-teal-400" strokeWidth={2} />
                  Showing service memos covering <strong>{selectedBarangay}</strong> ({filteredMemos.length} record{filteredMemos.length === 1 ? '' : 's'})
                </span>
                <button
                  onClick={() => setSelectedBarangay(null)}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 font-bold text-dasureco-teal dark:text-teal-300 border border-teal-500/30 hover:bg-teal-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  Clear Drilldown
                </button>
              </div>
            )}

            {/* Filtering and Search Controls */}
            <div className="space-y-3 pt-1">
              {/* Top Controls Row: Type Tabs & Date Filter Segmented Control */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                {/* 1. Type Tabs: All / DASURECO Staff / MENBA */}
                <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-xs font-semibold">
                  <button
                    onClick={() => setMemoTypeFilter('all')}
                    className={`px-3 py-1.5 rounded-lg active:scale-[0.98] transition-[transform,opacity,background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                      memoTypeFilter === 'all'
                        ? 'bg-dasureco-teal dark:bg-teal-600 text-white shadow-xs font-semibold'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    All Types ({memos.length})
                  </button>

                  <button
                    onClick={() => setMemoTypeFilter('dasureco')}
                    className={`flex items-center gap-1 px-3 py-1.5 rounded-lg active:scale-[0.98] transition-[transform,opacity,background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                      memoTypeFilter === 'dasureco'
                        ? 'bg-dasureco-teal dark:bg-teal-600 text-white shadow-xs font-semibold'
                        : 'text-slate-500 dark:text-slate-400 hover:text-teal-600 dark:hover:text-teal-300'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5" strokeWidth={2} />
                    DASURECO Staff
                  </button>

                  <button
                    onClick={() => setMemoTypeFilter('menba')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg active:scale-[0.98] transition-[transform,opacity,background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                      memoTypeFilter === 'menba'
                        ? 'bg-amber-600 text-white shadow-xs font-semibold'
                        : 'text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-300'
                    }`}
                  >
                    <Briefcase className="w-3.5 h-3.5" strokeWidth={2} />
                    MENBA
                  </button>
                </div>

                {/* 2. Date Filter Segmented Control */}
                <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-xs font-medium">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 px-2 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" strokeWidth={2} /> Date:
                  </span>

                  <button
                    onClick={() => setDateFilterMode('all')}
                    className={`px-2.5 py-1 rounded-lg active:scale-[0.98] transition-[transform,opacity,background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                      dateFilterMode === 'all'
                        ? 'bg-dasureco-teal dark:bg-teal-600 text-white shadow-xs font-semibold'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    All Dates
                  </button>

                  <button
                    onClick={() => setDateFilterMode('today')}
                    className={`px-2.5 py-1 rounded-lg active:scale-[0.98] transition-[transform,opacity,background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] flex items-center gap-1.5 cursor-pointer ${
                      dateFilterMode === 'today'
                        ? 'bg-dasureco-teal dark:bg-teal-600 text-white shadow-xs font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Today
                    {todayMemosCount > 0 && (
                      <span
                        className={`px-1.5 py-0.2 rounded text-[10px] font-mono tabular-nums ${
                          dateFilterMode === 'today'
                            ? 'bg-white/20 text-white'
                            : 'bg-teal-500/20 text-teal-700 dark:text-teal-300'
                        }`}
                      >
                        {todayMemosCount}
                      </span>
                    )}
                  </button>

                  <button
                    onClick={() => setDateFilterMode('this_week')}
                    className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                      dateFilterMode === 'this_week'
                        ? 'bg-dasureco-teal dark:bg-teal-600 text-white shadow-xs font-semibold'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    This Week
                  </button>

                  <button
                    onClick={() => setDateFilterMode('custom')}
                    className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                      dateFilterMode === 'custom'
                        ? 'bg-dasureco-teal dark:bg-teal-600 text-white shadow-xs font-semibold'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Custom Range
                  </button>
                </div>
              </div>

              {/* Custom Date Range Picker Bar (shows when Custom Range is active) */}
              {dateFilterMode === 'custom' && (
                <div className="flex flex-wrap items-center gap-2.5 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" strokeWidth={2} /> Filter by Date Created:
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-slate-400 font-medium">From:</span>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="px-2 py-1 rounded-md text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500 font-mono"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-slate-400 font-medium">To:</span>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="px-2 py-1 rounded-md text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500 font-mono"
                    />
                  </div>
                  {(startDate || endDate) && (
                    <button
                      onClick={() => {
                        setStartDate('');
                        setEndDate('');
                      }}
                      className="flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" strokeWidth={2} /> Clear Dates
                    </button>
                  )}
                </div>
              )}

              {/* Bottom Controls Row: Status Pills & Search */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                {/* Search */}
                <div className="relative w-full sm:w-72">
                  <Search
                    className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    strokeWidth={2}
                  />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search ref #, personnel, barangay..."
                    className="w-full pl-9 pr-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>

                {/* Status Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['all', 'unattended', 'in_progress', 'attended', 'paid'] as const).map((s) => (
                    <button
                      key={s}
                      onClick={() => setStatusFilter(s)}
                      className={`min-h-[36px] sm:min-h-0 px-3 py-1 rounded-full text-[11px] font-semibold border capitalize active:scale-[0.98] transition-[transform,opacity,background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                        statusFilter === s
                          ? 'bg-dasureco-teal dark:bg-teal-600 text-white border-dasureco-teal dark:border-teal-500 shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {s === 'all' ? `All (${memos.length})` : s === 'in_progress' ? 'In Progress' : s}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Mobile Card Stack (< md) */}
            <div className="md:hidden space-y-3">
              {filteredMemos.length === 0 ? (
                <div className="py-10 px-4 text-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-400 space-y-2">
                  <FileCheck2 className="w-5 h-5 mx-auto text-slate-400" strokeWidth={1.85} />
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                    {memos.length === 0 ? 'No service memos recorded' : 'No matching service memos'}
                  </p>
                  <p className="text-xs text-slate-400">
                    {memos.length === 0
                      ? "Tap '+ Create Service Memo' to issue a dispatch ticket."
                      : 'Try adjusting your search keywords, status, or date filters.'}
                  </p>
                </div>
              ) : (
                filteredMemos.map((memo) => {
                  const daysInfo = calculateDaysPending(memo.date_created, memo.date_attended);
                  const units = memo.unit_findings || [];
                  const photoCount = getAllMemoProofPhotos(memo).length;
                  const isExpanded = expandedMemoId === memo.id;

                  return (
                    <div
                      key={memo.id}
                      onClick={() => setSelectedMemoForDetails(memo)}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 p-3.5 space-y-3 cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-bold text-xs text-teal-600 dark:text-teal-400">
                              {memo.memo_number}
                            </span>
                            {memo.memo_type === 'menba' ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                <Briefcase className="w-3 h-3" strokeWidth={2} /> MENBA
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/20">
                                <Building2 className="w-3 h-3" strokeWidth={2} /> DASURECO
                              </span>
                            )}
                            <span
                              className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold capitalize ${
                                memo.status === 'paid'
                                  ? 'bg-teal-600 text-white'
                                  : memo.status === 'attended'
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                                  : memo.status === 'in_progress'
                                  ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30'
                                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                              }`}
                            >
                              {memo.status === 'paid' ? 'Paid / Settled' : memo.status === 'in_progress' ? 'In Progress' : memo.status}
                            </span>
                          </div>
                          <p className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2">
                            {memo.title}
                          </p>
                        </div>

                        <button
                          type="button"
                          data-row-menu-trigger="true"
                          onClick={(e) => {
                            e.stopPropagation();
                            openActionMenu(e.currentTarget, memo);
                          }}
                          aria-label={`Actions for ${memo.memo_number}`}
                          aria-haspopup="menu"
                          aria-expanded={actionMenu?.item.id === memo.id}
                          className="min-h-[44px] min-w-[44px] shrink-0 inline-flex items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 active:scale-95 transition-[transform,opacity,background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
                        >
                          <MoreVertical className="w-4 h-4" strokeWidth={1.85} />
                        </button>
                      </div>

                      {/* Team & Barangays */}
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                        <span className="font-semibold text-slate-500 dark:text-slate-400">{memo.project_batch}</span>
                        <span>•</span>
                        <span>{memo.barangays.join(', ')}</span>
                      </div>

                      {/* Units Progress & Findings Breakdown */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800 text-[11px]">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="inline-flex items-center gap-1.5">
                            <div
                              className="w-16 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
                              aria-hidden="true"
                            >
                              <div
                                className={`h-full rounded-full transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                  memo.units_for_inspection > 0 && units.length >= memo.units_for_inspection
                                    ? 'bg-emerald-500'
                                    : units.length > 0
                                    ? 'bg-teal-500'
                                    : 'bg-slate-300 dark:bg-slate-700'
                                }`}
                                style={{
                                  width: `${
                                    memo.units_for_inspection > 0
                                      ? Math.min(100, Math.round((units.length / memo.units_for_inspection) * 100))
                                      : 0
                                  }%`,
                                }}
                              />
                            </div>
                            <span className="font-mono font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                              {units.length} / {memo.units_for_inspection}
                            </span>
                          </div>
                          {photoCount > 0 && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium tabular-nums">
                              <Camera className="w-3.5 h-3.5" strokeWidth={2} /> {photoCount}
                            </span>
                          )}
                          {FINDING_CATEGORIES.map((cat) => {
                            const count =
                              cat.key === 'operational'
                                ? memo.findings_operational
                                : cat.key === 'tampered'
                                ? memo.findings_tampered
                                : cat.key === 'battery_replacement'
                                ? memo.findings_battery_replacement
                                : cat.key === 'unit_replacement'
                                ? memo.findings_unit_replacement
                                : cat.key === 'fire_damaged'
                                ? memo.findings_fire_damaged
                                : memo.findings_other;
                            if (!count) return null;
                            return (
                              <span
                                key={cat.key}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${cat.badgeClass}`}
                              >
                                {count} {cat.shortLabel}
                              </span>
                            );
                          })}
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 font-mono font-bold ${
                            daysInfo.isTurnaround ? 'text-teal-600 dark:text-teal-400' : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {daysInfo.isTurnaround ? (
                            <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2} />
                          ) : (
                            <Clock className="w-3.5 h-3.5" strokeWidth={2} />
                          )}
                          {daysInfo.label}
                        </span>
                      </div>

                      {units.length > 0 && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedMemoId(isExpanded ? null : memo.id);
                            }}
                            className="min-h-[40px] w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-xs font-semibold text-slate-700 dark:text-slate-200"
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-3.5 h-3.5" strokeWidth={2} />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" strokeWidth={2} />
                            )}
                            {isExpanded ? 'Hide Unit Findings' : `Show ${units.length} Unit Finding${units.length === 1 ? '' : 's'}`}
                          </button>

                          {isExpanded && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="mt-2 space-y-2 border-t border-slate-200 dark:border-slate-800 pt-2"
                            >
                              {units.map((u) => {
                                const meta = getFindingMeta(u.finding_category);
                                return (
                                  <div
                                    key={u.id}
                                    className="rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 p-2.5 space-y-1 text-[11px]"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-bold text-slate-900 dark:text-white">{u.owner_name}</span>
                                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${meta.badgeClass}`}>
                                        {meta.shortLabel}
                                      </span>
                                    </div>
                                    <div className="text-slate-600 dark:text-slate-300">
                                      {formatInspectedItem(u.item_inspected, u.item_other_specify)} • <span className="font-mono">{u.serial_number}</span>
                                    </div>
                                    <div className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                                      <MapPin className="w-3 h-3 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} />
                                      <span>{u.location}</span>
                                    </div>
                                    <p className="text-slate-500 dark:text-slate-400 italic">{u.remarks}</p>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Service Memos Master Table with Scrollable Viewport & Sticky Header (Desktop md+) */}
            <TableContainer
              scrollRef={tableScrollRef}
              maxHeight="max-h-[560px]"
              wrapperClassName="hidden md:block"
              tabIndex={0}
              role="region"
              aria-label="Service memos records table"
            >
              <table className="w-full text-left text-[12px] leading-snug">
                <TableThead className="z-20">
                  <tr>
                    <th
                      scope="col"
                      className={`sticky left-0 z-30 bg-slate-50/95 dark:bg-slate-900/95 py-3 pl-3.5 pr-3 text-center whitespace-nowrap transition-shadow ${
                        canScrollLeft ? STICKY_LEFT_SHADOW_CLASS : ''
                      }`}
                    >
                      Ref No.
                    </th>
                    <th scope="col" className="py-3 px-2.5 text-center whitespace-nowrap">Type</th>
                    <th scope="col" className="py-3 px-2.5 text-center whitespace-nowrap">Assigned Team</th>
                    <th scope="col" className="py-3 px-2.5 text-center whitespace-nowrap">Batch &amp; Barangays</th>
                    <th scope="col" className="py-3 px-2.5 text-center whitespace-nowrap">Nature of Request</th>
                    <th scope="col" className="py-3 px-2.5 text-center whitespace-nowrap">Priority</th>
                    <th scope="col" className="py-3 px-2.5 text-center whitespace-nowrap">Units &amp; Findings</th>
                    <th scope="col" className="py-3 px-2.5 text-center whitespace-nowrap">Created / Attended</th>
                    <th scope="col" className="py-3 px-2.5 text-center whitespace-nowrap">Days Pending</th>
                    <th scope="col" className="py-3 px-2.5 text-center whitespace-nowrap">Amount (₱)</th>
                    <th scope="col" className="py-3 px-2.5 text-center whitespace-nowrap">Status</th>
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
                  {filteredMemos.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-12 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-2 max-w-sm mx-auto">
                          <div className="p-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400">
                            <FileCheck2 className="w-5 h-5" strokeWidth={1.85} />
                          </div>
                          <span className="text-sm font-bold text-slate-700 dark:text-slate-300">
                            {memos.length === 0 ? 'No service memos recorded' : 'No matching service memos'}
                          </span>
                          <p className="text-xs text-slate-400 text-center">
                            {memos.length === 0
                              ? "Click '+ Create Service Memo' to issue your first cooperative incident ticket."
                              : 'Try adjusting your search keywords, status, or date filters.'}
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredMemos.map((memo) => {
                      const daysInfo = calculateDaysPending(memo.date_created, memo.date_attended);
                      const isMenuActive = actionMenu?.item.id === memo.id;
                      const isRowActive = isMenuActive || selectedMemoForDetails?.id === memo.id;
                      const units = memo.unit_findings || [];
                      const photoCount = getAllMemoProofPhotos(memo).length;
                      const isExpanded = expandedMemoId === memo.id;
                      const firstCellClass = getTableCellClass({ selected: isRowActive, stickyOpaque: true });
                      const midCellClass = getTableCellClass({ selected: isRowActive });
                      const stickyRightClass = getTableCellClass({ selected: isRowActive, stickyOpaque: true });

                      return (
                        <React.Fragment key={memo.id}>
                          <tr
                            onClick={() => setSelectedMemoForDetails(memo)}
                            {...getClickableRowProps(() => setSelectedMemoForDetails(memo))}
                            className={`${getTableRowClass(true, isRowActive)} select-none`}
                            title="Click to view details"
                          >
                            {/* Pinned Ref No + Expand Unit Findings Toggle */}
                            <td
                              className={`sticky left-0 z-10 py-3 pl-3.5 pr-3 text-center font-mono font-bold text-teal-600 dark:text-teal-400 whitespace-nowrap transition-shadow ${
                                canScrollLeft ? STICKY_LEFT_SHADOW_CLASS : ''
                              } ${firstCellClass}`}
                            >
                              <div className="inline-flex items-center justify-center gap-1.5">
                                {units.length > 0 ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setExpandedMemoId(isExpanded ? null : memo.id);
                                    }}
                                    title={isExpanded ? 'Collapse inspected units' : 'Expand inspected units'}
                                    aria-label={isExpanded ? `Collapse units for ${memo.memo_number}` : `Expand units for ${memo.memo_number}`}
                                    className="w-6 h-6 inline-flex items-center justify-center rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-pointer"
                                  >
                                    {isExpanded ? (
                                      <ChevronDown className="w-3.5 h-3.5" strokeWidth={2} />
                                    ) : (
                                      <ChevronRight className="w-3.5 h-3.5" strokeWidth={2} />
                                    )}
                                  </button>
                                ) : (
                                  <span className="w-6 inline-block" />
                                )}
                                <span>{memo.memo_number}</span>
                                {memo.status === 'unattended' && (
                                  <span
                                    className="w-2 h-2 rounded-full bg-rose-500 shrink-0"
                                    title="Unattended"
                                    aria-label="Unattended"
                                  />
                                )}
                              </div>
                            </td>

                            {/* Type */}
                            <td className={`py-3 px-2.5 text-center whitespace-nowrap ${midCellClass}`}>
                              {memo.memo_type === 'menba' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                  <Briefcase className="w-3 h-3" strokeWidth={2} /> MENBA
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/20">
                                  <Building2 className="w-3 h-3" strokeWidth={2} /> DASURECO
                                </span>
                              )}
                            </td>

                            {/* Assigned Personnel */}
                            <td className={`py-3 px-2.5 min-w-[140px] ${midCellClass}`}>
                              <div className="flex flex-wrap gap-1.5 max-w-xs">
                                {memo.assigned_personnel.map((person, idx) => (
                                  <span
                                    key={idx}
                                    className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-medium text-slate-800 dark:text-slate-200"
                                  >
                                    {person}
                                  </span>
                                ))}
                              </div>
                            </td>

                            {/* Batch & Covered Barangays */}
                            <td className={`py-3 px-2.5 min-w-[150px] ${midCellClass}`}>
                              <div className="space-y-1">
                                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 block">
                                  {memo.project_batch}
                                </span>
                                <div className="flex flex-wrap gap-1.5 max-w-xs">
                                  {memo.barangays.map((bgy, idx) => (
                                    <span
                                      key={idx}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedBarangay(bgy);
                                      }}
                                      className="cursor-pointer hover:underline inline-flex items-center gap-1 text-[10px] font-medium text-slate-700 dark:text-slate-300"
                                    >
                                      <MapPin className="w-3 h-3 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} />
                                      {bgy}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            </td>

                            {/* Nature of Request */}
                            <td className={`py-3 px-2.5 min-w-[155px] ${midCellClass}`}>
                              <div className="flex flex-wrap gap-1.5 max-w-xs">
                                {memo.nature_of_request.map((nature, idx) => (
                                  <span
                                    key={idx}
                                    className="px-2 py-0.5 rounded text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                                  >
                                    {nature}
                                  </span>
                                ))}
                              </div>
                            </td>

                            {/* Priority */}
                            <td className={`py-3 px-2.5 text-center whitespace-nowrap ${midCellClass}`}>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-medium capitalize ${
                                  memo.priority === 'critical'
                                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                                    : memo.priority === 'high'
                                    ? 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-500/30'
                                    : memo.priority === 'medium'
                                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                                    : 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30'
                                }`}
                              >
                                {memo.priority}
                              </span>
                            </td>

                            {/* Units & Findings Summary */}
                            <td className={`py-3 px-2.5 min-w-[170px] ${midCellClass}`}>
                              <div className="space-y-1.5">
                                <div className="flex items-center gap-2">
                                  <div
                                    className="w-16 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden shrink-0"
                                    aria-hidden="true"
                                  >
                                    <div
                                      className={`h-full rounded-full transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                        memo.units_for_inspection > 0 && units.length >= memo.units_for_inspection
                                          ? 'bg-emerald-500'
                                          : units.length > 0
                                          ? 'bg-dasureco-teal dark:bg-teal-400'
                                          : 'bg-slate-300 dark:bg-slate-700'
                                      }`}
                                      style={{
                                        width: `${
                                          memo.units_for_inspection > 0
                                            ? Math.min(100, Math.round((units.length / memo.units_for_inspection) * 100))
                                            : 0
                                        }%`,
                                      }}
                                    />
                                  </div>
                                  <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                                    {units.length} / {memo.units_for_inspection}
                                  </span>
                                  {photoCount > 0 && (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                                      <Camera className="w-3 h-3" strokeWidth={2} /> {photoCount}
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap gap-1">
                                  {FINDING_CATEGORIES.map((cat) => {
                                    const count =
                                      cat.key === 'operational'
                                        ? memo.findings_operational
                                        : cat.key === 'tampered'
                                        ? memo.findings_tampered
                                        : cat.key === 'battery_replacement'
                                        ? memo.findings_battery_replacement
                                        : cat.key === 'unit_replacement'
                                        ? memo.findings_unit_replacement
                                        : cat.key === 'fire_damaged'
                                        ? memo.findings_fire_damaged
                                        : memo.findings_other;
                                    if (!count) return null;
                                    return (
                                      <span
                                        key={cat.key}
                                        className={`px-1.5 py-0.5 rounded text-[9px] font-semibold border ${cat.badgeClass}`}
                                      >
                                        {count} {cat.shortLabel}
                                      </span>
                                    );
                                  })}
                                </div>
                              </div>
                            </td>

                            {/* Created / Attended Dates */}
                            <td className={`py-3 px-2.5 text-center whitespace-nowrap ${midCellClass}`}>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5 tabular-nums">
                                <div>
                                  Created:{' '}
                                  <span className="font-mono font-medium text-slate-600 dark:text-slate-300">
                                    {memo.date_created}
                                  </span>
                                </div>
                                {memo.date_attended ? (
                                  <div className="text-teal-600 dark:text-teal-400 font-semibold">
                                    Attended:{' '}
                                    <span className="font-mono">{memo.date_attended}</span>
                                  </div>
                                ) : (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 text-[10px] font-semibold">
                                    Not yet attended
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* Days Pending / Turnaround */}
                            <td className={`py-3 px-2.5 text-center whitespace-nowrap ${midCellClass}`}>
                              <span
                                className={`inline-flex items-center justify-center gap-1 font-mono text-[11px] font-bold ${
                                  daysInfo.isTurnaround
                                    ? 'text-teal-600 dark:text-teal-400'
                                    : 'text-amber-600 dark:text-amber-400'
                                }`}
                              >
                                {daysInfo.isTurnaround ? (
                                  <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2} />
                                ) : (
                                  <Clock className="w-3.5 h-3.5" strokeWidth={2} />
                                )}
                                {daysInfo.label}
                              </span>
                            </td>

                            {/* Amount (₱) */}
                            <td className={`py-3 px-2.5 text-right whitespace-nowrap font-mono ${midCellClass}`}>
                              {memo.memo_type === 'menba' && memo.contractor_fee != null ? (
                                <span className="font-bold text-slate-900 dark:text-white">
                                  ₱ {Number(memo.contractor_fee).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </span>
                              ) : (
                                <span className="text-slate-400 font-normal">—</span>
                              )}
                            </td>

                            {/* Status */}
                            <td className={`py-3 px-2.5 text-center whitespace-nowrap ${midCellClass}`}>
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium capitalize ${
                                  memo.status === 'paid'
                                    ? 'bg-teal-600 text-white'
                                    : memo.status === 'attended'
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                                    : memo.status === 'in_progress'
                                    ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30'
                                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                                }`}
                              >
                                {memo.status === 'paid' ? 'Paid / Settled' : memo.status === 'in_progress' ? 'In Progress' : memo.status}
                              </span>
                            </td>

                            {/* Sticky Right ⋮ Action Trigger */}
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
                                    openActionMenu(e.currentTarget, memo);
                                  }}
                                  aria-label={`Actions for ${memo.memo_number}`}
                                  aria-haspopup="menu"
                                  aria-expanded={isMenuActive}
                                  className={`rounded-full p-1.5 active:scale-95 transition-[transform,opacity,background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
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

                          {/* Expanded Per-Unit Inspection Findings Sub-Table */}
                          {isExpanded && units.length > 0 && (
                            <tr className="bg-slate-50/90 dark:bg-slate-900/60">
                              <td colSpan={12} className="p-4">
                                <div className="rounded-2xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-900 overflow-hidden">
                                  <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
                                    <span className="font-bold text-slate-800 dark:text-slate-200">
                                      Inspected Units for {memo.memo_number} ({units.length}/{memo.units_for_inspection})
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setSelectedMemoForDetails(memo)}
                                      className="text-teal-600 dark:text-teal-400 font-semibold hover:underline cursor-pointer"
                                    >
                                      Open Full Audit & Photos →
                                    </button>
                                  </div>
                                  <div className="overflow-x-auto">
                                  <table className="w-full text-left text-[11px]">
                                    <TableThead>
                                      <tr>
                                        <th className="py-2.5 px-4 text-center whitespace-nowrap">Finding</th>
                                        <th className="py-2.5 px-4 text-center whitespace-nowrap">Owner</th>
                                        <th className="py-2.5 px-4 text-center whitespace-nowrap">Item Inspected</th>
                                        <th className="py-2.5 px-4 text-center whitespace-nowrap">Serial Number</th>
                                        <th className="py-2.5 px-4 text-center whitespace-nowrap">Location</th>
                                        <th className="py-2.5 px-4 text-center whitespace-nowrap">Proofs</th>
                                        <th className="py-2.5 px-4 text-center whitespace-nowrap">Remarks</th>
                                      </tr>
                                    </TableThead>
                                    <tbody className={TABLE_BODY_CLASS}>
                                      {units.map((u) => {
                                        const meta = getFindingMeta(u.finding_category);
                                        const subCellClass = getTableCellClass({ selected: false });
                                        return (
                                          <tr key={u.id} className={getTableRowClass(false)}>
                                            <td className={`py-2.5 px-4 text-center whitespace-nowrap ${subCellClass}`}>
                                              <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${meta.badgeClass}`}>
                                                {meta.label}
                                              </span>
                                            </td>
                                            <td className={`py-2.5 px-4 font-medium text-slate-900 dark:text-white ${subCellClass}`}>{u.owner_name}</td>
                                            <td className={`py-2.5 px-4 text-slate-700 dark:text-slate-300 ${subCellClass}`}>{formatInspectedItem(u.item_inspected, u.item_other_specify)}</td>
                                            <td className={`py-2.5 px-4 text-center font-mono text-slate-700 dark:text-slate-300 ${subCellClass}`}>{u.serial_number}</td>
                                            <td className={`py-2.5 px-4 text-slate-600 dark:text-slate-400 ${subCellClass}`}>{u.location}</td>
                                            <td className={`py-2.5 px-4 text-center ${subCellClass}`}>
                                              <button
                                                type="button"
                                                onClick={() => setSelectedMemoForDetails(memo)}
                                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-teal-500/15 hover:text-teal-700 dark:hover:text-teal-300 cursor-pointer"
                                              >
                                                <Camera className="w-3.5 h-3.5" strokeWidth={2} /> {u.proof_photos?.length || 0}
                                              </button>
                                            </td>
                                            <td className={`py-2.5 px-4 text-slate-500 dark:text-slate-400 max-w-xs truncate ${subCellClass}`} title={u.remarks}>
                                              {u.remarks}
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                  </div>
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
              </>
            )}
          </div>

          {/* ========================================================
              FLOATING ROW ACTION MENU (Triggered by Row ⋮ Button)
             ======================================================== */}
          <RowActionMenu
            menu={actionMenu}
            scrollContainerRef={tableScrollRef}
            onClose={() => setActionMenu(null)}
            getMenu={(menuMemo) => {
              const items: RowActionMenuItem[] = [
                {
                  key: 'view',
                  label: 'View Memo Details',
                  icon: Eye,
                  tone: 'view',
                  onClick: () => setSelectedMemoForDetails(menuMemo),
                },
              ];

              if (currentUser?.is_admin) {
                items.push(
                  {
                    key: 'edit',
                    label: 'Edit Service Memo',
                    icon: Pencil,
                    tone: 'edit',
                    onClick: () => {
                      setMemoToEdit(menuMemo);
                      setIsCreateModalOpen(true);
                    },
                  },
                  {
                    key: 'attend',
                    label:
                      menuMemo.status === 'attended' || menuMemo.status === 'paid'
                        ? 'Update Findings'
                        : 'Mark as Attended',
                    icon: CheckCircle2,
                    tone: 'edit',
                    onClick: () => {
                      setSelectedMemoToAttend(menuMemo);
                      setIsAttendModalOpen(true);
                    },
                  },
                  {
                    key: 'delete',
                    label: 'Delete Service Memo',
                    icon: Trash2,
                    tone: 'danger',
                    dividerBefore: true,
                    onClick: () => {
                      setMemoToDelete(menuMemo);
                      setIsDeleteModalOpen(true);
                    },
                  }
                );
              }

              const typeLabel = menuMemo.memo_type === 'menba' ? 'MENBA' : 'DASURECO';
              return {
                code: menuMemo.memo_number,
                status: !currentUser?.is_admin ? `${typeLabel} · View Only` : typeLabel,
                items,
              };
            }}
          />
        </div>
      )}

      {/* ========================================================
          OTHER SUB-TABS (Retained)
         ======================================================== */}
      {/* SUB-TAB: FIELD TRAVEL SCHEDULING */}
      {currentSubTab === 'tech-travels' && (
        <FieldTravelSection
          currentUser={currentUser}
          onNavigateToRequests={onNavigateToRequests}
        />
      )}

      {/* SUB-TAB: BARANGAY VISIT MONITORING */}
      {currentSubTab === 'tech-barangay' && (
        <BarangayVisitsSection currentUser={currentUser} filterPreset={barangayPreset} />
      )}

      {/* SUB-TAB: ACTIVE / DORMANT TAGGING */}
      {currentSubTab === 'tech-tagging' && (
        <AccountStatusSection
          currentUser={currentUser}
          filterPreset={
            externalTaggingPreset &&
            (!taggingPreset || externalTaggingPreset.nonce >= taggingPreset.nonce)
              ? externalTaggingPreset
              : taggingPreset
          }
        />
      )}

      {/* SUB-TAB: OVERVIEW / ALERTS COMMAND CENTER */}
      {currentSubTab === 'tech-alerts' && (
        <TechnicalAlertsCommandCenter
          summary={techSummary}
          loading={loadingSummary}
          error={summaryError}
          onRetry={() => void fetchTechnicalSummary()}
          memos={memos}
          memosLoaded={memosLoaded}
          currentUser={currentUser}
          onOpenMyMemos={() => onSubTabChange('tech-my-memos')}
          onNavigateMemos={({ status, view, search }) => {
            if (status !== undefined) setStatusFilter(status);
            if (view !== undefined) setMemoSubView(view);
            if (search !== undefined) setSearchTerm(search);
            setSelectedBarangay(null);
            onSubTabChange('tech-memos');
          }}
          onInspectMemoDetails={(memo) => setSelectedMemoForDetails(memo)}
          onNavigateBarangay={(preset) => {
            setBarangayPreset({ ...preset, nonce: Date.now() });
            onSubTabChange('tech-barangay');
          }}
          onNavigateTagging={(preset) => {
            setTaggingPreset({ ...preset, nonce: Date.now() });
            onSubTabChange('tech-tagging');
          }}
          onNavigateMovements={(preset) => {
            setMovementPreset({ ...preset, nonce: Date.now() });
            onSubTabChange('tech-movements');
          }}
          onNavigateTravels={() => onSubTabChange('tech-travels')}
        />
      )}

      {/* ========================================================
          HOISTED SERVICE MEMO MODALS (Accessible from Memos & Alerts)
         ======================================================== */}
      <CreateServiceMemoModal
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false);
          setMemoToEdit(null);
        }}
        onSubmit={handleCreateMemo}
        onUpdate={handleUpdateMemo}
        memoToEdit={memoToEdit}
        nextReferenceNumber={nextReferenceNumber}
        existingReferenceNumbers={memos.map((m) => m.memo_number)}
        availablePersonnel={availablePersonnel}
        personnelLoading={personnelLoading}
        personnelError={personnelError}
      />

      <AttendServiceMemoModal
        isOpen={isAttendModalOpen}
        onClose={() => {
          setIsAttendModalOpen(false);
          setSelectedMemoToAttend(null);
        }}
        memo={selectedMemoToAttend}
        isAdmin={Boolean(currentUser?.is_admin)}
        onConfirmAttend={handleConfirmAttend}
        recordedByName={currentUser?.name}
      />

      <DeleteServiceMemoModal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setMemoToDelete(null);
        }}
        memo={memoToDelete}
        onConfirmDelete={handleConfirmDelete}
      />

      <ServiceMemoDetailsModal
        isOpen={Boolean(selectedMemoForDetails)}
        onClose={() => setSelectedMemoForDetails(null)}
        memo={selectedMemoForDetails}
        isAdmin={Boolean(currentUser?.is_admin)}
        onEditMemo={
          currentUser?.is_admin
            ? (memo) => {
                setSelectedMemoForDetails(null);
                setMemoToEdit(memo);
                setIsCreateModalOpen(true);
              }
            : undefined
        }
        onAttendMemo={
          currentUser?.is_admin
            ? (memo) => {
                setSelectedMemoForDetails(null);
                setSelectedMemoToAttend(memo);
                setIsAttendModalOpen(true);
              }
            : undefined
        }
        onDeleteMemo={
          currentUser?.is_admin
            ? (memo) => {
                setSelectedMemoForDetails(null);
                setMemoToDelete(memo);
                setIsDeleteModalOpen(true);
              }
            : undefined
        }
      />
    </BlankState>
  );
};
