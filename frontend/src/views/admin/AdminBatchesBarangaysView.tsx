import React, { useState, useEffect, useMemo } from 'react';
import {
  Layers,
  MapPin,
  Plus,
  Search,
  Filter,
  Pencil,
  Trash2,
  Loader2,
  Building,
} from 'lucide-react';
import { IconBox } from '../../components/common/IconBox';
import {
  TABLE_FRAME_CLASS,
  TableThead,
  TABLE_BODY_CLASS,
  getTableCellClass,
  getTableRowClass,
} from '../../components/common/TableContainer';
import { ProjectBatch, BarangayItem } from '../../types/auth';
import { ServiceMemo } from '../../types/serviceMemo';
import { BarangayVisit } from '../../types/barangayVisit';
import { AddProjectBatchModal } from '../../components/admin/AddProjectBatchModal';
import { EditProjectBatchModal } from '../../components/admin/EditProjectBatchModal';
import { AddBarangayModal } from '../../components/admin/AddBarangayModal';
import { EditBarangayModal } from '../../components/admin/EditBarangayModal';
import { useConfirm, useNotification } from '../../context/NotificationContext';
import { API_BASE } from '../../config/apiConfig';
import { authFetch } from '../../utils/authToken';

export const AdminBatchesBarangaysView: React.FC = () => {
  const { confirm, alert } = useConfirm();
  const notify = useNotification();

  const [activeTab, setActiveTab] = useState<'batches' | 'barangays'>('batches');

  const [batchesList, setBatchesList] = useState<ProjectBatch[]>([]);
  const [barangaysList, setBarangaysList] = useState<BarangayItem[]>([]);
  const [memos, setMemos] = useState<ServiceMemo[]>([]);
  const [visits, setVisits] = useState<BarangayVisit[]>([]);
  const [loading, setLoading] = useState(true);

  // Search & Filter
  const [batchSearch, setBatchSearch] = useState('');
  const [bgySearch, setBgySearch] = useState('');
  const [selectedMuniFilter, setSelectedMuniFilter] = useState('ALL');

  // Modals
  const [isAddBatchOpen, setIsAddBatchOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState<ProjectBatch | null>(null);
  const [isAddBgyOpen, setIsAddBgyOpen] = useState(false);
  const [editingBgy, setEditingBgy] = useState<BarangayItem | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [resBatches, resBgys, resMemos, resVisits] = await Promise.all([
        authFetch(`${API_BASE}/api/admin/project-batches`),
        authFetch(`${API_BASE}/api/admin/barangays`),
        authFetch(`${API_BASE}/api/technical/memos`),
        authFetch(`${API_BASE}/api/technical/barangay-visits`),
      ]);

      if (resBatches.ok && resBgys.ok) {
        const batchesData = await resBatches.json();
        const bgysData = await resBgys.json();
        setBatchesList(batchesData);
        setBarangaysList(bgysData);
      }
      if (resMemos.ok) {
        const memosData = await resMemos.json();
        setMemos(memosData);
      }
      if (resVisits.ok) {
        const visitsData = await resVisits.json();
        setVisits(visitsData);
      }
    } catch (err) {
      console.error('Error fetching batches and barangays:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Filtered Project Batches
  const filteredBatches = useMemo(() => {
    return batchesList.filter((b) => {
      const q = batchSearch.toLowerCase();
      return (
        b.name.toLowerCase().includes(q) ||
        (b.description && b.description.toLowerCase().includes(q))
      );
    });
  }, [batchesList, batchSearch]);

  // Unique Municipalities list for filter dropdown
  const municipalities = useMemo(() => {
    const set = new Set<string>();
    barangaysList.forEach((b) => {
      if (b.municipality) set.add(b.municipality);
    });
    return Array.from(set).sort();
  }, [barangaysList]);

  // Filtered Barangays
  const filteredBarangays = useMemo(() => {
    return barangaysList.filter((b) => {
      const matchesSearch =
        b.name.toLowerCase().includes(bgySearch.toLowerCase()) ||
        (b.municipality && b.municipality.toLowerCase().includes(bgySearch.toLowerCase()));

      const matchesMuni =
        selectedMuniFilter === 'ALL' || b.municipality === selectedMuniFilter;

      return matchesSearch && matchesMuni;
    });
  }, [barangaysList, bgySearch, selectedMuniFilter]);

  // Handler: Delete Project Batch
  const handleDeleteBatch = async (batch: ProjectBatch) => {
    // Check if referenced by active service memos
    const memoCount = memos.filter((m) => m.project_batch === batch.name).length;
    if (memoCount > 0) {
      await alert({
        title: 'Cannot Delete Project Batch',
        message: `The project batch "${batch.name}" is currently referenced by ${memoCount} service memo ticket(s). Please reassign or update those tickets before deleting this batch.`,
        variant: 'danger',
      });
      return;
    }

    const confirmed = await confirm({
      title: 'Delete Project Batch',
      message: `Are you sure you want to permanently delete project batch "${batch.name}"? This action cannot be undone.`,
      confirmText: 'Delete Batch',
      variant: 'danger',
    });

    if (!confirmed) return;

    try {
      const res = await authFetch(`${API_BASE}/api/admin/project-batches/${batch.id}`, {
        method: 'DELETE',
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || 'Failed to delete project batch.');
      }

      setBatchesList((prev) => prev.filter((b) => b.id !== batch.id));
      notify.success(`Project batch "${batch.name}" deleted.`);
    } catch (err: any) {
      notify.error(err.message || 'Error deleting project batch.');
    }
  };

  // Handler: Delete Barangay
  const handleDeleteBarangay = async (bgy: BarangayItem) => {
    // Check if referenced by active service memos or barangay visit logs
    const memoCount = memos.filter((m) => m.barangays.includes(bgy.name)).length;
    const visitCount = visits.filter((v) => v.barangay === bgy.name).length;
    if (memoCount > 0 || visitCount > 0) {
      const refs: string[] = [];
      if (memoCount > 0) refs.push(`${memoCount} active service memo ticket(s)`);
      if (visitCount > 0) refs.push(`${visitCount} barangay visit log(s)`);
      await alert({
        title: 'Cannot Delete Barangay / Site',
        message: `The barangay/site "${bgy.name}" is currently referenced by ${refs.join(' and ')}. Please reassign or remove those records before deleting this location.`,
        variant: 'danger',
      });
      return;
    }

    const confirmed = await confirm({
      title: 'Delete Barangay / Site',
      message: `Are you sure you want to delete "${bgy.name}"? This action cannot be undone.`,
      confirmText: 'Delete Barangay',
      variant: 'danger',
    });

    if (!confirmed) return;

    try {
      const res = await authFetch(`${API_BASE}/api/admin/barangays/${bgy.id}`, {
        method: 'DELETE',
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || 'Failed to delete barangay.');
      }

      setBarangaysList((prev) => prev.filter((b) => b.id !== bgy.id));
      notify.success(`Barangay / Site "${bgy.name}" deleted.`);
    } catch (err: any) {
      notify.error(err.message || 'Error deleting barangay.');
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Top Segmented Pill Navigation Switcher */}
      <div className="flex items-center justify-between flex-wrap gap-4 bg-white dark:bg-slate-900 p-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs">
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveTab('batches')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors cursor-pointer ${
              activeTab === 'batches'
                ? 'bg-white dark:bg-slate-700 text-teal-700 dark:text-teal-300 shadow-xs font-semibold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Layers className="w-4 h-4" strokeWidth={1.85} />
            <span>Project Batches</span>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-mono tabular-nums ${
                activeTab === 'batches'
                  ? 'bg-teal-500/20 text-teal-700 dark:text-teal-300'
                  : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {batchesList.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('barangays')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors cursor-pointer ${
              activeTab === 'barangays'
                ? 'bg-white dark:bg-slate-700 text-teal-700 dark:text-teal-300 shadow-xs font-semibold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <MapPin className="w-4 h-4" strokeWidth={1.85} />
            <span>Barangays & Sites</span>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-mono tabular-nums ${
                activeTab === 'barangays'
                  ? 'bg-teal-500/20 text-teal-700 dark:text-teal-300'
                  : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {barangaysList.length}
            </span>
          </button>
        </div>

        <div className="text-xs text-slate-400 dark:text-slate-500 hidden sm:block">
          Centralized Electrification Master Lists & Operations Config
        </div>
      </div>

      {loading ? (
        <div className="p-12 flex flex-col items-center justify-center text-slate-400 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
          <Loader2 className="w-5 h-5 animate-spin text-teal-600 mb-2" strokeWidth={1.85} />
          <p className="text-xs font-medium">Loading batches and barangay records...</p>
        </div>
      ) : activeTab === 'batches' ? (
        /* ================= 1. PROJECT BATCHES PANEL ================= */
        <div className={`${TABLE_FRAME_CLASS} shadow-xs space-y-0`}>
          {/* Header */}
          <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-start gap-3">
              <IconBox variant="teal">
                <Layers className="w-[18px] h-[18px]" strokeWidth={1.85} />
              </IconBox>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Project Batches
                  </h2>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md font-mono tabular-nums">
                    {batchesList.length} Batches
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Funding windows and electrification implementation batches used in service memos and project tracking.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsAddBatchOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs shadow-sm transition-[transform,opacity,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={1.85} />
              <span>Add Batch</span>
            </button>
          </div>

          {/* Search bar */}
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" strokeWidth={2} />
              <input
                type="text"
                value={batchSearch}
                onChange={(e) => setBatchSearch(e.target.value)}
                placeholder="Search project batch name..."
                className="w-full pl-9 pr-3 py-1.5 rounded-xl text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
            <span className="text-xs font-semibold text-slate-400">
              Showing {filteredBatches.length} of {batchesList.length}
            </span>
          </div>

          {/* Table */}
          <div className="max-h-[520px] overflow-y-auto overflow-x-auto scrollbar-thin">
            <table className="w-full text-left text-xs">
              <TableThead>
                <tr>
                  <th className="py-2.5 px-4">Batch Name</th>
                  <th className="py-2.5 px-4">Description</th>
                  <th className="py-2.5 px-4 text-center">Associated Memos</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </TableThead>
              <tbody className={TABLE_BODY_CLASS}>
                {filteredBatches.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-slate-400">
                      No project batches match your search query.
                    </td>
                  </tr>
                ) : (
                  filteredBatches.map((batch) => {
                    const memoCount = memos.filter((m) => m.project_batch === batch.name).length;
                    const cellClass = getTableCellClass({ selected: false });
                    return (
                      <tr key={batch.id} className={getTableRowClass(false)}>
                        <td className={`py-2.5 px-4 font-semibold text-slate-900 dark:text-white ${cellClass}`}>
                          {batch.name}
                        </td>
                        <td className={`py-2.5 px-4 text-slate-500 dark:text-slate-400 ${cellClass}`}>
                          {batch.description || '—'}
                        </td>
                        <td className={`py-2.5 px-4 text-center ${cellClass}`}>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-medium font-mono tabular-nums ${
                              memoCount > 0
                                ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                            }`}
                          >
                            {memoCount} memo{memoCount === 1 ? '' : 's'}
                          </span>
                        </td>
                        <td className={`py-2.5 px-4 text-right ${cellClass}`}>
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingBatch(batch)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              title="Rename Project Batch"
                            >
                              <Pencil className="w-3.5 h-3.5" strokeWidth={2} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteBatch(batch)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              title={
                                memoCount > 0
                                  ? `Cannot delete: referenced by ${memoCount} memo(s)`
                                  : 'Delete Project Batch'
                              }
                            >
                              <Trash2 className="w-3.5 h-3.5" strokeWidth={2} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Subtext info footer */}
          <div className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between">
            <span>
              Configured Project Batches: <strong className="text-slate-800 dark:text-slate-200">{batchesList.length}</strong>
            </span>
            <span className="text-[11px] text-slate-400">
              Renaming updates all associated tickets automatically.
            </span>
          </div>
        </div>
      ) : (
        /* ================= 2. BARANGAYS & SITES PANEL ================= */
        <div className={`${TABLE_FRAME_CLASS} shadow-2xs space-y-0`}>
          {/* Header */}
          <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-start gap-3">
              <IconBox variant="teal">
                <MapPin className="w-[18px] h-[18px]" strokeWidth={1.85} />
              </IconBox>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Barangays & Service Sites
                  </h2>
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full font-mono">
                    {barangaysList.length} Locations
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Covered barangays, sitios, and off-grid load centers across Davao del Sur and Davao Occidental.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsAddBgyOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs shadow-sm transition-[transform,opacity,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={1.85} />
              <span>Add Barangay / Site</span>
            </button>
          </div>

          {/* Controls: Search and Municipality Filter */}
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 w-full sm:w-auto flex-1">
              <div className="relative w-full sm:w-80">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" strokeWidth={2} />
                <input
                  type="text"
                  value={bgySearch}
                  onChange={(e) => setBgySearch(e.target.value)}
                  placeholder="Search barangay, sitio, or code..."
                  className="w-full pl-9 pr-3 py-1.5 rounded-xl text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-slate-400" strokeWidth={2} />
                <select
                  value={selectedMuniFilter}
                  onChange={(e) => setSelectedMuniFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-semibold focus:outline-none focus:ring-1 focus:ring-teal-500"
                >
                  <option value="ALL">All Municipalities ({barangaysList.length})</option>
                  {municipalities.map((m) => {
                    const count = barangaysList.filter((b) => b.municipality === m).length;
                    return (
                      <option key={m} value={m}>
                        {m} ({count})
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            <span className="text-xs font-semibold text-slate-400 shrink-0">
              Showing {filteredBarangays.length} of {barangaysList.length}
            </span>
          </div>

          {/* Table */}
          <div className="max-h-[520px] overflow-y-auto overflow-x-auto scrollbar-thin">
            <table className="w-full text-left text-xs">
              <TableThead>
                <tr>
                  <th className="py-2.5 px-4">Barangay / Site Name</th>
                  <th className="py-2.5 px-4">Municipality / Area Cluster</th>
                  <th className="py-2.5 px-4 text-center">Associated Memos</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </TableThead>
              <tbody className={TABLE_BODY_CLASS}>
                {filteredBarangays.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-slate-400">
                      No barangays match your search filter.
                    </td>
                  </tr>
                ) : (
                  filteredBarangays.map((bgy) => {
                    const memoCount = memos.filter((m) => m.barangays.includes(bgy.name)).length;
                    const cellClass = getTableCellClass({ selected: false });
                    return (
                      <tr key={bgy.id} className={getTableRowClass(false)}>
                        <td className={`py-2.5 px-4 font-semibold text-slate-900 dark:text-white ${cellClass}`}>
                          {bgy.name}
                        </td>
                        <td className={`py-2.5 px-4 ${cellClass}`}>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            <Building className="w-3 h-3 text-slate-400 dark:text-slate-500" strokeWidth={2} />
                            {bgy.municipality || 'General / Off-Grid'}
                          </span>
                        </td>
                        <td className={`py-2.5 px-4 text-center ${cellClass}`}>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-medium font-mono tabular-nums ${
                              memoCount > 0
                                ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                            }`}
                          >
                            {memoCount} memo{memoCount === 1 ? '' : 's'}
                          </span>
                        </td>
                        <td className={`py-2.5 px-4 text-right ${cellClass}`}>
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingBgy(bgy)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              title="Rename Barangay / Site"
                            >
                              <Pencil className="w-3.5 h-3.5" strokeWidth={2} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteBarangay(bgy)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              title={
                                memoCount > 0
                                  ? `Cannot delete: referenced by ${memoCount} active memo(s)`
                                  : 'Delete Barangay / Site'
                              }
                            >
                              <Trash2 className="w-3.5 h-3.5" strokeWidth={2} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Subtext info footer */}
          <div className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>
              Total Registered Sites: <strong className="text-slate-800 dark:text-slate-200">{barangaysList.length}</strong> locations
            </span>
            <div className="flex flex-wrap gap-1.5 text-[10px]">
              {municipalities.slice(0, 6).map((m) => {
                const count = barangaysList.filter((b) => b.municipality === m).length;
                return (
                  <span
                    key={m}
                    className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold"
                  >
                    {m}: {count}
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Add Project Batch Modal */}
      <AddProjectBatchModal
        isOpen={isAddBatchOpen}
        onClose={() => setIsAddBatchOpen(false)}
        onBatchCreated={(newBatch) => {
          setBatchesList((prev) => [...prev, newBatch]);
        }}
      />

      {/* Edit Project Batch Modal */}
      <EditProjectBatchModal
        isOpen={!!editingBatch}
        onClose={() => setEditingBatch(null)}
        batch={editingBatch}
        onBatchUpdated={(updated, oldName) => {
          setBatchesList((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
          // Update local memos state if affected
          setMemos((prev) =>
            prev.map((m) => (m.project_batch === oldName ? { ...m, project_batch: updated.name } : m))
          );
        }}
      />

      {/* Add Barangay Modal */}
      <AddBarangayModal
        isOpen={isAddBgyOpen}
        onClose={() => setIsAddBgyOpen(false)}
        onBarangayCreated={(newBgy) => {
          setBarangaysList((prev) => [...prev, newBgy]);
        }}
      />

      {/* Edit Barangay Modal */}
      <EditBarangayModal
        isOpen={!!editingBgy}
        onClose={() => setEditingBgy(null)}
        barangay={editingBgy}
        onBarangayUpdated={(updated, oldName) => {
          setBarangaysList((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
          // Update local memos state if affected
          setMemos((prev) =>
            prev.map((m) => ({
              ...m,
              barangays: m.barangays.map((b) => (b === oldName ? updated.name : b)),
            }))
          );
        }}
      />
    </div>
  );
};
