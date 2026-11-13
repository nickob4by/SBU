import React, { useState, useMemo, useEffect, useRef, useLayoutEffect } from 'react';
import {
  Wrench,
  AlertTriangle,
  Clock,
  Calendar,
  Compass,
  Users,
  Plus,
  UserCheck,
  FileText,
  Search,
  Filter,
  CheckCircle2,
  Building2,
  Briefcase,
  MapPin,
  X,
  Receipt,
  Pencil,
  Trash2,
  Eye,
} from 'lucide-react';
import { BlankState } from '../components/BlankState';
import { SubTab } from '../components/Sidebar';
import {
  ServiceMemo,
  BarangaySummary,
  PersonnelUser,
  ServiceMemoType,
  ServiceMemoStatus,
  ProofPhoto,
} from '../types/serviceMemo';
import { BarangaySummaryTable } from '../components/serviceMemos/BarangaySummaryTable';
import { CreateServiceMemoModal } from '../components/serviceMemos/CreateServiceMemoModal';
import { AttendServiceMemoModal } from '../components/serviceMemos/AttendServiceMemoModal';
import { DeleteServiceMemoModal } from '../components/serviceMemos/DeleteServiceMemoModal';
import { ServiceMemoDetailsModal } from '../components/serviceMemos/ServiceMemoDetailsModal';
import { PersonnelServiceMemoView } from './technical/PersonnelServiceMemoView';
import { useConfirm, useNotification } from '../context/NotificationContext';
import { API_BASE } from '../config/apiConfig';

interface TechnicalViewProps {
  currentSubTab: SubTab;
  onSubTabChange: (sub: SubTab) => void;
  currentUser?: {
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
  currentUser,
}) => {
  const { alert } = useConfirm();
  const notify = useNotification();
  // ========================================================
  // PERSONNEL DIRECTORY (Dynamically Loaded from Admin Accounts)
  // ========================================================
  const [availablePersonnel, setAvailablePersonnel] = useState<PersonnelUser[]>([
    {
      id: 'p1',
      name: 'Engr. Jerry Dela Cruz',
      role: 'Lead Engineer',
      category: 'DASURECO Coordinator',
      contact: '+63 919 443 8900',
      avatar_initials: 'JD',
    },
    {
      id: 'p2',
      name: 'Reynaldo Santos',
      role: 'Solar Field Technician',
      category: 'Solar Technician',
      contact: '+63 928 331 4455',
      avatar_initials: 'RS',
    },
    {
      id: 'p3',
      name: 'Eduardo Morales',
      role: 'MENBA Service Provider (Contractor Lead)',
      category: 'MENBA Service Provider',
      contact: '+63 945 882 1029',
      avatar_initials: 'EM',
    },
  ]);

  useEffect(() => {
    fetch(`${API_BASE}/api/admin/personnel`)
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
          if (mapped.length > 0) {
            setAvailablePersonnel(mapped);
          }
        }
      })
      .catch((err) => console.info('Dynamic personnel sync notice:', err));
  }, []);

  // ========================================================
  // INITIAL SERVICE MEMOS (Blank State)
  // ========================================================
  const [memos, setMemos] = useState<ServiceMemo[]>([]);

  // ========================================================
  // FILTER STATES
  // ========================================================
  const [memoTypeFilter, setMemoTypeFilter] = useState<'all' | ServiceMemoType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ServiceMemoStatus>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedBarangay, setSelectedBarangay] = useState<string | null>(null);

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
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    memo: ServiceMemo;
  } | null>(null);
  const contextMenuRef = useRef<HTMLDivElement | null>(null);

  // Dynamic self-measurement adjustment to guarantee the menu never overflows viewport boundaries
  useLayoutEffect(() => {
    if (contextMenu && contextMenuRef.current) {
      const rect = contextMenuRef.current.getBoundingClientRect();
      const margin = 16;
      let newX = contextMenu.x;
      let newY = contextMenu.y;
      let changed = false;

      if (rect.bottom > window.innerHeight - margin) {
        newY = Math.max(margin, window.innerHeight - rect.height - margin);
        changed = true;
      }
      if (rect.right > window.innerWidth - margin) {
        newX = Math.max(margin, window.innerWidth - rect.width - margin);
        changed = true;
      }
      if (rect.top < margin) {
        newY = margin;
        changed = true;
      }
      if (rect.left < margin) {
        newX = margin;
        changed = true;
      }

      if (changed) {
        setContextMenu((prev) => (prev ? { ...prev, x: newX, y: newY } : null));
      }
    }
  }, [contextMenu?.memo.id]);

  // Auto-dismiss context menu when clicking outside, scrolling, or pressing Escape
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (contextMenuRef.current && contextMenuRef.current.contains(e.target as Node)) {
        return;
      }
      setContextMenu(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    const handleScrollOrResize = () => setContextMenu(null);

    if (contextMenu) {
      window.addEventListener('click', handleOutsideClick);
      window.addEventListener('keydown', handleKeyDown);
      window.addEventListener('resize', handleScrollOrResize);
      window.addEventListener('scroll', handleScrollOrResize, true);
      return () => {
        window.removeEventListener('click', handleOutsideClick);
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('resize', handleScrollOrResize);
        window.removeEventListener('scroll', handleScrollOrResize, true);
      };
    }
  }, [contextMenu]);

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

    memos.forEach((memo) => {
      memo.barangays.forEach((bgy) => {
        if (!map.has(bgy)) {
          // Find municipality from barangay name
          let muni = 'Davao del Sur';
          if (bgy.includes('Kapatagan') || bgy.includes('Goma') || bgy.includes('Igpit')) muni = 'Digos City';
          else if (bgy.includes('Asbang') || bgy.includes('Donganpekong')) muni = 'Matanao';
          else if (bgy.includes('Tacub') || bgy.includes('Balasiao')) muni = 'Kiblawan';
          else if (bgy.includes('Poblacion') || bgy.includes('Baybay')) muni = 'Malalag';
          else if (bgy.includes('Managa') || bgy.includes('Darapuay')) muni = 'Bansalan';

          map.set(bgy, {
            barangay: bgy,
            municipality: muni,
            nature_summary: [],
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

        const summary = map.get(bgy)!;
        summary.memo_count += 1;

        // Collect unique nature tags
        memo.nature_of_request.forEach((nature) => {
          if (!summary.nature_summary.includes(nature)) {
            summary.nature_summary.push(nature);
          }
        });

        // Add findings if memo has been attended
        if (memo.status === 'attended' || memo.status === 'paid' || memo.status === 'billed') {
          summary.total_units_inspected += memo.units_for_inspection;
          summary.operational += memo.findings_operational || 0;
          summary.tampered += memo.findings_tampered || 0;
          summary.battery_replacement += memo.findings_battery_replacement || 0;
          summary.unit_replacement += memo.findings_unit_replacement || 0;
          summary.fire_damaged += memo.findings_fire_damaged || 0;
          summary.other_findings += memo.findings_other || 0;
        }
      });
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
    fetch(`${API_BASE}/api/technical/memos`)
      .then((res) => {
        if (!res.ok) throw new Error('Network error');
        return res.json();
      })
      .then((data: ServiceMemo[]) => {
        if (Array.isArray(data) && data.length > 0) {
          setMemos(data);
        }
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
      // Barangay Drilldown Filter
      if (selectedBarangay && !memo.barangays.includes(selectedBarangay)) {
        return false;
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
      const res = await fetch(`${API_BASE}/api/technical/memos`, {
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

  // Handler: Attend Service Memo
  const handleConfirmAttend = async (
    memoId: string,
    data: {
      date_attended: string;
      findings_operational: number;
      findings_tampered: number;
      findings_battery_replacement: number;
      findings_unit_replacement: number;
      findings_fire_damaged: number;
      findings_other: number;
      findings_notes?: string;
      proof_photos?: ProofPhoto[];
      contractor_fee?: number;
      contractor_receipt_no?: string;
      is_paid?: boolean;
    }
  ) => {
    setMemos((prev) =>
      prev.map((m) => {
        if (m.id === memoId || m.memo_number === memoId) {
          const isMenbaPaid = m.memo_type === 'menba' && data.is_paid;
          return {
            ...m,
            date_attended: data.date_attended,
            status: isMenbaPaid ? 'paid' : 'attended',
            findings_operational: data.findings_operational,
            findings_tampered: data.findings_tampered,
            findings_battery_replacement: data.findings_battery_replacement,
            findings_unit_replacement: data.findings_unit_replacement,
            findings_fire_damaged: data.findings_fire_damaged,
            findings_other: data.findings_other,
            findings_notes: data.findings_notes,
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
      const res = await fetch(`${API_BASE}/api/technical/memos/${memoId}/attend`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (res.ok) {
        const updated: ServiceMemo = await res.json();
        setMemos((prev) => prev.map((m) => (m.id === memoId || m.memo_number === memoId ? updated : m)));
        notify.success(`Service memo ${updated.memo_number} attended successfully.`);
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
      const res = await fetch(`${API_BASE}/api/technical/memos/${memoId}`, {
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
  const handleConfirmDelete = async (memoId: string) => {
    setMemos((prev) => prev.filter((m) => m.id !== memoId && m.memo_number !== memoId));
    notify.success('Service memo permanently deleted.');
    try {
      await fetch(`${API_BASE}/api/technical/memos/${memoId}`, {
        method: 'DELETE',
      });
    } catch (err) {
      console.warn('Backend delete memo notice (deleted locally):', err);
    }
  };

  // Total Unattended Memos Count
  const unattendedMemosCount = memos.filter((m) => m.status === 'unattended').length;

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

          {/* 2. MAIN SERVICE MEMOS TABLE CONTAINER */}
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            {/* Header with Title and Create Button */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <FileText size={16} className="text-teal-600 dark:text-teal-400" />
                  Service Memos (Incident Tracking & Field Execution)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Manage internal cooperative dispatches and third-party paid contractor work orders.
                </p>
              </div>

              {currentUser?.is_admin ? (
                <button
                  onClick={() => {
                    setMemoToEdit(null);
                    setIsCreateModalOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition-all shadow-sm cursor-pointer"
                >
                  <Plus size={15} /> Create Service Memo
                </button>
              ) : (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-xs font-semibold border border-slate-200 dark:border-slate-700/60 shadow-2xs">
                  <Eye size={13} className="text-slate-400" />
                  <span>View-Only Directory</span>
                </div>
              )}
            </div>

            {/* Drilldown Filter Banner */}
            {selectedBarangay && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-between text-xs">
                <span className="font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-2">
                  <MapPin size={14} className="text-amber-600" />
                  Showing service memos covering <strong>{selectedBarangay}</strong> ({filteredMemos.length} record{filteredMemos.length === 1 ? '' : 's'})
                </span>
                <button
                  onClick={() => setSelectedBarangay(null)}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 font-bold text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-50 dark:hover:bg-slate-700 transition-colors"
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
                    className={`px-3 py-1.5 rounded-lg transition-all ${
                      memoTypeFilter === 'all'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-bold'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    All Types ({memos.length})
                  </button>

                  <button
                    onClick={() => setMemoTypeFilter('dasureco')}
                    className={`flex items-center gap-1 px-3 py-1.5 rounded-lg transition-all ${
                      memoTypeFilter === 'dasureco'
                        ? 'bg-white dark:bg-slate-700 text-teal-700 dark:text-teal-300 shadow-xs font-bold'
                        : 'text-slate-500 dark:text-slate-400 hover:text-teal-600'
                    }`}
                  >
                    <Building2 size={13} />
                    DASURECO Staff
                  </button>

                  <button
                    onClick={() => setMemoTypeFilter('menba')}
                    className={`flex items-center gap-1 px-3 py-1.5 rounded-lg transition-all ${
                      memoTypeFilter === 'menba'
                        ? 'bg-white dark:bg-slate-700 text-amber-700 dark:text-amber-300 shadow-xs font-bold'
                        : 'text-slate-500 dark:text-slate-400 hover:text-amber-600'
                    }`}
                  >
                    <Briefcase size={13} />
                    MENBA
                  </button>
                </div>

                {/* 2. Date Filter Segmented Control */}
                <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-xs font-medium">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 px-2 flex items-center gap-1">
                    <Calendar size={13} /> Date:
                  </span>

                  <button
                    onClick={() => setDateFilterMode('all')}
                    className={`px-2.5 py-1.5 rounded-md transition-colors ${
                      dateFilterMode === 'all'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-semibold'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    All Dates
                  </button>

                  <button
                    onClick={() => setDateFilterMode('today')}
                    className={`px-2.5 py-1.5 rounded-md transition-colors flex items-center gap-1.5 ${
                      dateFilterMode === 'today'
                        ? 'bg-teal-600 text-white shadow-xs font-semibold'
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
                    className={`px-2.5 py-1.5 rounded-md transition-colors ${
                      dateFilterMode === 'this_week'
                        ? 'bg-white dark:bg-slate-700 text-teal-700 dark:text-teal-300 shadow-xs font-semibold'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    This Week
                  </button>

                  <button
                    onClick={() => setDateFilterMode('custom')}
                    className={`px-2.5 py-1.5 rounded-md transition-colors ${
                      dateFilterMode === 'custom'
                        ? 'bg-white dark:bg-slate-700 text-teal-700 dark:text-teal-300 shadow-xs font-semibold'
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
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1">
                    <Calendar size={13} className="text-teal-600" /> Filter by Date Created:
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
                      <X size={12} /> Clear Dates
                    </button>
                  )}
                </div>
              )}

              {/* Bottom Controls Row: Status Pills & Search */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                {/* Search */}
                <div className="relative w-full sm:w-72">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search ref #, personnel, barangay..."
                    className="w-full pl-9 pr-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>

                {/* Status Pills */}
                <div className="flex items-center gap-1">
                  {(['all', 'unattended', 'attended', 'paid'] as const).map((s) => (
                    <button
                      key={s}
                      onClick={() => setStatusFilter(s)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize transition-colors ${
                        statusFilter === s
                          ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30'
                          : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Service Memos Master Table with Scrollable Viewport & Sticky Header */}
            <div className="max-h-[520px] overflow-y-auto overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 scrollbar-thin">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-xs z-10 shadow-xs border-b border-slate-200 dark:border-slate-800">
                  <tr className="text-slate-500 dark:text-slate-400 font-medium text-xs">
                    <th className="py-2.5 px-3.5">Ref No.</th>
                    <th className="py-2.5 px-3.5">Type</th>
                    <th className="py-2.5 px-3.5">Assigned Team</th>
                    <th className="py-2.5 px-3.5">Batch & Barangays</th>
                    <th className="py-2.5 px-3.5">Nature of Request</th>
                    <th className="py-2.5 px-3.5 text-center">Priority</th>
                    <th className="py-2.5 px-3.5 text-center">Units</th>
                    <th className="py-2.5 px-3.5">Created / Attended</th>
                    <th className="py-2.5 px-3.5">Days Pending</th>
                    <th className="py-2.5 px-3.5 text-right">Amount (₱)</th>
                    <th className="py-2.5 px-3.5 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
                  {filteredMemos.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-12 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-2 max-w-sm mx-auto">
                          <div className="p-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400">
                            <FileText size={24} />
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
                      const isContextActive = contextMenu?.memo.id === memo.id;
                      return (
                        <tr
                          key={memo.id}
                          onClick={() => setSelectedMemoForDetails(memo)}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            const menuWidth = 240;
                            const estimatedMenuHeight = 295;
                            let x = e.clientX;
                            let y = e.clientY;

                            // Flip upward if cursor is close to the bottom edge
                            if (y + estimatedMenuHeight > window.innerHeight - 16) {
                              y = Math.max(16, e.clientY - estimatedMenuHeight);
                            }

                            // Flip leftward if cursor is close to the right edge
                            if (x + menuWidth > window.innerWidth - 16) {
                              x = Math.max(16, e.clientX - menuWidth);
                            }

                            // Safety clamps
                            x = Math.max(16, Math.min(x, window.innerWidth - menuWidth - 16));
                            y = Math.max(16, Math.min(y, window.innerHeight - estimatedMenuHeight - 16));

                            setContextMenu({ x, y, memo });
                          }}
                          className={`transition-colors cursor-pointer select-none ${
                            isContextActive
                              ? 'bg-teal-500/10 dark:bg-teal-500/15 ring-1 ring-inset ring-teal-500/40'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          }`}
                          title="Click to view details. Right-click for options."
                        >
                          {/* Ref No */}
                          <td className="py-2.5 px-3 font-mono font-bold text-teal-600 dark:text-teal-400 whitespace-nowrap">
                            {memo.memo_number}
                          </td>

                          {/* Type */}
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {memo.memo_type === 'menba' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                <Briefcase size={11} /> MENBA
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/20">
                                <Building2 size={11} /> DASURECO
                              </span>
                            )}
                          </td>

                          {/* Assigned Personnel (Multiple) */}
                          <td className="py-2.5 px-3">
                            <div className="flex flex-wrap gap-1 max-w-xs">
                              {memo.assigned_personnel.map((person, idx) => (
                                <span
                                  key={idx}
                                  className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-medium text-slate-800 dark:text-slate-200"
                                >
                                  {person}
                                </span>
                              ))}
                            </div>
                          </td>

                          {/* Batch & Covered Barangays (Multiple) */}
                          <td className="py-2.5 px-3">
                            <div className="space-y-0.5">
                              <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 block">
                                {memo.project_batch}
                              </span>
                              <div className="flex flex-wrap gap-1 max-w-xs">
                                {memo.barangays.map((bgy, idx) => (
                                  <span
                                    key={idx}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedBarangay(bgy);
                                    }}
                                    className="cursor-pointer hover:underline inline-flex items-center gap-0.5 text-[10px] font-medium text-slate-700 dark:text-slate-300"
                                  >
                                    <MapPin size={9} className="text-amber-500" />
                                    {bgy}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </td>

                          {/* Nature of Request */}
                          <td className="py-2.5 px-3">
                            <div className="flex flex-wrap gap-1 max-w-xs">
                              {memo.nature_of_request.map((nature, idx) => (
                                <span
                                  key={idx}
                                  className="px-1.5 py-0.5 rounded text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                                >
                                  {nature}
                                </span>
                              ))}
                            </div>
                          </td>

                          {/* Priority */}
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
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

                          {/* Units to Inspect */}
                          <td className="py-2.5 px-3 text-center font-mono font-medium whitespace-nowrap tabular-nums">
                            {memo.units_for_inspection}
                          </td>

                          {/* Created / Attended Dates */}
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              <div>Created: {memo.date_created}</div>
                              {memo.date_attended ? (
                                <div className="text-teal-600 dark:text-teal-400 font-semibold">
                                  Attended: {memo.date_attended}
                                </div>
                              ) : (
                                <div className="text-rose-500 italic">Not yet attended</div>
                              )}
                            </div>
                          </td>

                          {/* Days Pending / Turnaround */}
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 font-mono text-[11px] font-bold ${
                                daysInfo.isTurnaround
                                  ? 'text-teal-600 dark:text-teal-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {daysInfo.isTurnaround ? (
                                <CheckCircle2 size={12} />
                              ) : (
                                <Clock size={12} />
                              )}
                              {daysInfo.label}
                            </span>
                          </td>

                          {/* Amount (₱) (for MENBA Paid Contractor) */}
                          <td className="py-2.5 px-3 text-right whitespace-nowrap font-mono">
                            {memo.memo_type === 'menba' && memo.contractor_fee != null ? (
                              <span className="font-bold text-slate-900 dark:text-white">
                                ₱ {Number(memo.contractor_fee).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </span>
                            ) : (
                              <span className="text-slate-400 font-normal">—</span>
                            )}
                          </td>

                          {/* Status */}
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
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
                              {memo.status === 'paid' ? 'Paid / Settled' : memo.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* ========================================================
              FLOATING CONTEXT MENU (Triggered by Right-Clicking a Row)
             ======================================================== */}
          {contextMenu && (
            <div
              ref={contextMenuRef}
              style={{
                position: 'fixed',
                top: `${contextMenu.y}px`,
                left: `${contextMenu.x}px`,
                zIndex: 60,
                maxHeight: 'calc(100vh - 32px)',
              }}
              onClick={(e) => e.stopPropagation()}
              className="w-60 max-h-[calc(100vh-32px)] overflow-y-auto bg-white/95 dark:bg-slate-900/95 backdrop-blur-md rounded-xl shadow-lg border border-slate-200 dark:border-slate-800 p-1.5 animate-in fade-in zoom-in-95 duration-100 divide-y divide-slate-100 dark:divide-slate-800 scrollbar-thin"
            >
              {/* Header with Memo Ref & Type */}
              <div className="px-3 py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-medium text-slate-400 block">Service Memo</span>
                  <span className="text-xs font-mono font-semibold text-teal-600 dark:text-teal-400 truncate block">
                    {contextMenu.memo.memo_number}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {!currentUser?.is_admin && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                      View Only
                    </span>
                  )}
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                      contextMenu.memo.memo_type === 'menba'
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25'
                        : 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/25'
                    }`}
                  >
                    {contextMenu.memo.memo_type === 'menba' ? 'MENBA' : 'DASURECO'}
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-1.5 space-y-1">
                {/* 0. View Service Memo Details (Available to all) */}
                <button
                  onClick={() => {
                    const m = contextMenu.memo;
                    setContextMenu(null);
                    setSelectedMemoForDetails(m);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-teal-50 dark:hover:bg-teal-950/60 hover:text-teal-700 dark:hover:text-teal-300 transition-colors text-left group"
                >
                  <div className="p-1.5 rounded-lg bg-teal-50 dark:bg-teal-900/40 text-teal-600 dark:text-teal-400 group-hover:scale-110 transition-transform">
                    <Eye size={13} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-slate-900 dark:text-white">View Memo Details</div>
                    <div className="text-[10px] text-slate-400 font-normal">Full incident breakdown & photos</div>
                  </div>
                </button>

                {/* Management Actions (Strictly Administrator Only - Non-Admins are View Only) */}
                {currentUser?.is_admin && (
                  <>
                    {/* 1. Edit Service Memo (Admin Only) */}
                    <button
                      onClick={() => {
                        const m = contextMenu.memo;
                        setContextMenu(null);
                        setMemoToEdit(m);
                        setIsCreateModalOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-teal-50 dark:hover:bg-teal-950/60 hover:text-teal-700 dark:hover:text-teal-300 transition-colors text-left group"
                    >
                      <div className="p-1.5 rounded-lg bg-teal-50 dark:bg-teal-900/40 text-teal-600 dark:text-teal-400 group-hover:scale-110 transition-transform">
                        <Pencil size={13} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-slate-900 dark:text-white">Edit Service Memo</div>
                        <div className="text-[10px] text-slate-400 font-normal">Modify personnel, batch, nature</div>
                      </div>
                    </button>

                    {/* 2. Mark as Attended / Update Findings (Admin Only) */}
                    <button
                      onClick={() => {
                        const m = contextMenu.memo;
                        setContextMenu(null);
                        setSelectedMemoToAttend(m);
                        setIsAttendModalOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors text-left group"
                    >
                      <div className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 group-hover:scale-110 transition-transform">
                        <CheckCircle2 size={13} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-slate-900 dark:text-white">
                          {contextMenu.memo.status === 'attended' || contextMenu.memo.status === 'paid'
                            ? 'Update Findings'
                            : 'Mark as Attended'}
                        </div>
                        <div className="text-[10px] text-slate-400 font-normal">Record execution & findings</div>
                      </div>
                    </button>

                    {/* 3. Delete Service Memo (Admin Only) */}
                    <button
                      onClick={() => {
                        const m = contextMenu.memo;
                        setContextMenu(null);
                        setMemoToDelete(m);
                        setIsDeleteModalOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 transition-colors text-left group"
                    >
                      <div className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400 group-hover:scale-110 transition-transform">
                        <Trash2 size={13} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-rose-700 dark:text-rose-300">Delete Service Memo</div>
                        <div className="text-[10px] text-slate-400 font-normal">Permanently remove ticket</div>
                      </div>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* ========================================================
              MODAL: CREATE / EDIT SERVICE MEMO (Multi-Step with Progress Bar)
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
          />

          {/* ========================================================
              MODAL: ATTEND SERVICE MEMO (Record Date, Findings & Payment)
             ======================================================== */}
          <AttendServiceMemoModal
            isOpen={isAttendModalOpen}
            onClose={() => {
              setIsAttendModalOpen(false);
              setSelectedMemoToAttend(null);
            }}
            memo={selectedMemoToAttend}
            onConfirmAttend={handleConfirmAttend}
          />

          {/* ========================================================
              MODAL: DELETE SERVICE MEMO (Admin Password Authorized)
             ======================================================== */}
          <DeleteServiceMemoModal
            isOpen={isDeleteModalOpen}
            onClose={() => {
              setIsDeleteModalOpen(false);
              setMemoToDelete(null);
            }}
            memo={memoToDelete}
            onConfirmDelete={handleConfirmDelete}
          />

          {/* ========================================================
              MODAL: SERVICE MEMO DETAILS & PHOTO GALLERY
             ======================================================== */}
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
          />
        </div>
      )}

      {/* ========================================================
          OTHER SUB-TABS (Retained)
         ======================================================== */}
      {/* SUB-TAB: SCHEDULE OF TRAVELS SHELL */}
      {currentSubTab === 'tech-travels' && (
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Calendar size={16} className="text-teal-600 dark:text-teal-400" />
                Schedule of Travels
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Blueprint requirement: Itineraries, destination barangays, dispatch dates, and field personnel assignments.
              </p>
            </div>
            <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold opacity-60 cursor-not-allowed">
              <Plus size={14} /> Schedule Travel Slot
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="p-5 rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center text-center p-8 text-slate-400 space-y-1"
              >
                <Calendar size={22} className="text-slate-300 dark:text-slate-700" />
                <span className="text-xs font-semibold">Travel Itinerary Slot {i}</span>
                <span className="text-[10px] text-slate-400">Ready for data configuration</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUB-TAB: BARANGAY VISIT MONITORING SHELL */}
      {currentSubTab === 'tech-barangay' && (
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Compass size={16} className="text-teal-600 dark:text-teal-400" />
                Barangay Visit Monitoring
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Blueprint requirement: Log of site visits per barangay, visit frequencies, and community check-in findings.
              </p>
            </div>
            <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold opacity-60 cursor-not-allowed">
              <Plus size={14} /> Log Visit Slot
            </button>
          </div>

          <div className="max-h-[520px] overflow-y-auto overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 scrollbar-thin">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-xs z-10 shadow-xs border-b border-slate-200 dark:border-slate-800">
                <tr className="text-slate-500 dark:text-slate-400 font-medium text-xs">
                  <th className="py-2.5 px-3.5">Visit ID</th>
                  <th className="py-2.5 px-3.5">Barangay / Municipality</th>
                  <th className="py-2.5 px-3.5">Date</th>
                  <th className="py-2.5 px-3.5">Coordinator</th>
                  <th className="py-2.5 px-3.5">MCOs Visited</th>
                  <th className="py-2.5 px-3.5">Key Findings</th>
                  <th className="py-2.5 px-3.5">Status</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400 dark:text-slate-500">
                    <span className="italic">Barangay visit monitoring records will be configured here</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB: ACTIVE / DORMANT TAGGING SHELL */}
      {currentSubTab === 'tech-tagging' && (
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Users size={16} className="text-amber-500" />
                Accounts Tagged as Dormant or Active
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Blueprint requirement: Tagged per end user, then grouped by project batch.
              </p>
            </div>
            <div className="text-xs text-slate-400">Batch Filter Placeholder</div>
          </div>

          <div className="max-h-[520px] overflow-y-auto overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 scrollbar-thin">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-xs z-10 shadow-xs border-b border-slate-200 dark:border-slate-800">
                <tr className="text-slate-500 dark:text-slate-400 font-medium text-xs">
                  <th className="py-2.5 px-3.5">Account #</th>
                  <th className="py-2.5 px-3.5">MCO End-User</th>
                  <th className="py-2.5 px-3.5">Project Batch</th>
                  <th className="py-2.5 px-3.5">Location / Barangay</th>
                  <th className="py-2.5 px-3.5">System Type</th>
                  <th className="py-2.5 px-3.5">Status Tag (Active/Dormant)</th>
                  <th className="py-2.5 px-3.5 text-right">Tagging Action</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400 dark:text-slate-500">
                    <span className="italic">MCO account status ledger will be configured here</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB: OVERVIEW / ALERTS DEFAULT SHELL */}
      {currentSubTab === 'tech-alerts' && (
        <div className="space-y-6 animate-in fade-in duration-150">
          {/* Top 3 Interactive Warning KPI Counters */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Counter 1: Unattended Service Memos */}
            <div
              onClick={() => onSubTabChange('tech-memos')}
              className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs cursor-pointer hover:border-rose-300 dark:hover:border-rose-700 transition-colors space-y-2 group"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-rose-700 dark:text-rose-300">
                  Total Unattended Service Memos
                </span>
                <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                  <Clock size={16} />
                </div>
              </div>
              <div className="text-2xl font-semibold text-slate-900 dark:text-white font-mono tabular-nums">
                {unattendedMemosCount}{' '}
                <span className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {unattendedMemosCount === 1 ? 'Incident' : 'Incidents'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">Click to view tickets awaiting technician dispatch</p>
            </div>

            {/* Counter 2: Unvisited Agents */}
            <div
              onClick={() => onSubTabChange('tech-travels')}
              className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs cursor-pointer hover:border-amber-300 dark:hover:border-amber-700 transition-colors space-y-2 group"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
                  Total Unvisited Agents
                </span>
                <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                  <UserCheck size={16} />
                </div>
              </div>
              <div className="text-2xl font-semibold text-slate-900 dark:text-white font-mono tabular-nums">3 Agents</div>
              <p className="text-[11px] text-slate-400">Click to view scheduled travel itineraries</p>
            </div>

            {/* Counter 3: Dormant Accounts */}
            <div
              onClick={() => onSubTabChange('tech-tagging')}
              className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs cursor-pointer hover:border-teal-300 dark:hover:border-teal-700 transition-colors space-y-2 group"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-teal-700 dark:text-teal-300">
                  Total Dormant Accounts
                </span>
                <div className="p-2 rounded-lg bg-teal-50 dark:bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20">
                  <Users size={16} />
                </div>
              </div>
              <div className="text-2xl font-semibold text-slate-900 dark:text-white font-mono tabular-nums">14 Accounts</div>
              <p className="text-[11px] text-slate-400">Click to view MCO dormancy tagging ledger</p>
            </div>
          </div>

          {/* Overview Guide Banner */}
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Compass size={16} className="text-teal-600 dark:text-teal-400" />
              Technical Operations Executive Dashboard
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Field monitoring hub for cooperative incident ticketing, technician travel itineraries, site visit logs, and batch dormancy classification. Click any counter card above or sub-tab pill to access its active workspace.
            </p>
          </div>
        </div>
      )}
    </BlankState>
  );
};
