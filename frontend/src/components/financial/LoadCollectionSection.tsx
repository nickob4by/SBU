import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Wallet,
  Plus,
  Search,
  Calendar,
  MapPin,
  Eye,
  Pencil,
  Trash2,
  MoreVertical,
  Lock,
  ShieldCheck,
  FileSpreadsheet,
  Briefcase,
  Filter,
  X,
  Loader2,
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
import { RoundedSelect, RoundedSelectOption } from '../common/RoundedSelect';
import { RowActionMenuState } from '../common/RowActionMenuPortal';
import { RowActionMenu, RowActionMenuItem } from '../common/RowActionMenu';
import { API_BASE } from '../../config/apiConfig';
import { authFetch } from '../../utils/authToken';
import { api } from '../../api';
import { BarangayItem, PersonnelAccount, ProjectBatch } from '../../types/auth';
import {
  LoadCollectionBarangaySummary,
  LoadCollectionPayload,
  LoadCollectionRecord,
  PARTICULARS_LIST,
  SelectedBarangayFilter,
  canInputLoadCollection,
  formatPhpCurrency,
  getBarangaySelectionKey,
  getLocalDateISO,
  getParticularsMeta,
} from '../../types/loadCollection';
import { useNotification } from '../../context/NotificationContext';
import { exportLoadCollectionsToExcel } from '../../utils/exportLoadCollectionsExcel';
import { LoadCollectionSummaryTable } from './LoadCollectionSummaryTable';
import { LoadCollectionFormModal } from './LoadCollectionFormModal';
import { LoadCollectionDetailsModal } from './LoadCollectionDetailsModal';
import { DeleteLoadCollectionModal } from './DeleteLoadCollectionModal';

interface LoadCollectionSectionProps {
  currentUser?: PersonnelAccount | null;
}

type DateFilterMode = 'ALL' | 'TODAY' | 'WEEK' | 'MONTH' | 'CUSTOM';

export const LoadCollectionSection: React.FC<LoadCollectionSectionProps> = ({ currentUser }) => {
  const notify = useNotification();
  const isAdmin = Boolean(currentUser?.is_admin);
  const canInput = canInputLoadCollection(currentUser);

  const [records, setRecords] = useState<LoadCollectionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [projectBatches, setProjectBatches] = useState<ProjectBatch[]>([
    { id: 'PB-001', name: 'Window 1' },
    { id: 'PB-002', name: 'Window 2 - Yamog' },
    { id: 'PB-003', name: 'Window 2 - NPC' },
    { id: 'PB-004', name: 'NEA-PVM' },
  ]);
  const [barangays, setBarangays] = useState<BarangayItem[]>([]);

  // Filters
  const [selectedBarangay, setSelectedBarangay] = useState<SelectedBarangayFilter | null>(null);
  const [particularsFilter, setParticularsFilter] = useState<string>('ALL');
  const [batchFilter, setBatchFilter] = useState<string>('ALL');
  const [dateFilterMode, setDateFilterMode] = useState<DateFilterMode>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals & Menu
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<LoadCollectionRecord | null>(null);
  const [detailsRecord, setDetailsRecord] = useState<LoadCollectionRecord | null>(null);
  const [deletingRecord, setDeletingRecord] = useState<LoadCollectionRecord | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const [actionMenu, setActionMenu] = useState<RowActionMenuState<LoadCollectionRecord> | null>(null);
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const { canScrollRight } = useHorizontalScrollShadow(tableScrollRef, records.length);

  const fetchRecords = useCallback(async () => {
    try {
      setLoading(true);
      const data = await api.getLoadCollections(currentUser?.username);
      setRecords(data);
    } catch (err) {
      notify.error(
        err instanceof Error ? err.message : 'Could not load Daily Load Collection records.'
      );
    } finally {
      setLoading(false);
    }
  }, [currentUser?.username, notify]);

  useEffect(() => {
    void fetchRecords();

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
  }, [fetchRecords]);

  const openActionMenu = (buttonEl: HTMLButtonElement, record: LoadCollectionRecord) => {
    if (actionMenu?.item.id === record.id) {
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
      item: record,
      key: record.id,
    });
  };

  // Records matching toolbar filters (Particulars, Batch, Date, Search) prior to Barangay drilldown
  const recordsMatchingToolbar = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = new Date();
    const today = getLocalDateISO(now);
    const dayOfWeek = now.getDay() || 7; // Mon=1 .. Sun=7
    const monday = new Date(now);
    monday.setDate(now.getDate() - dayOfWeek + 1);
    const weekStart = getLocalDateISO(monday);
    const monthStart = `${today.slice(0, 7)}-01`;

    return records.filter((rec) => {
      if (particularsFilter !== 'ALL' && rec.particulars !== particularsFilter) {
        return false;
      }
      if (batchFilter !== 'ALL' && rec.projectBatch !== batchFilter) {
        return false;
      }
      if (dateFilterMode === 'TODAY' && rec.datePaid !== today) {
        return false;
      }
      if (dateFilterMode === 'WEEK' && (rec.datePaid < weekStart || rec.datePaid > today)) {
        return false;
      }
      if (dateFilterMode === 'MONTH' && (rec.datePaid < monthStart || rec.datePaid > today)) {
        return false;
      }
      if (dateFilterMode === 'CUSTOM') {
        if (dateFrom && rec.datePaid < dateFrom) return false;
        if (dateTo && rec.datePaid > dateTo) return false;
      }
      if (q) {
        const hay = [
          rec.refNo,
          rec.siNumber,
          rec.agentCode,
          rec.loadReference,
          rec.barangay,
          rec.projectBatch,
          rec.particulars,
          rec.remarks,
          rec.encodedBy,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, particularsFilter, batchFilter, dateFilterMode, dateFrom, dateTo, searchQuery]);

  const muniLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of barangays) {
      if (b.municipality) map.set(b.name.trim().toLowerCase(), b.municipality.trim());
    }
    return map;
  }, [barangays]);

  // Summary Monitoring per Barangay (aggregated across toolbar-filtered records so all rows stay clickable)
  const barangaySummaries = useMemo<LoadCollectionBarangaySummary[]>(() => {
    const map = new Map<string, LoadCollectionBarangaySummary>();

    for (const rec of recordsMatchingToolbar) {
      const bgy = (rec.barangay || 'Unspecified').trim();
      const municipality =
        muniLookup.get(bgy.toLowerCase()) || 'Davao del Sur / Occidental';
      const canonicalKey = getBarangaySelectionKey(bgy, municipality);
      let entry = map.get(canonicalKey);
      if (!entry) {
        entry = {
          barangay: bgy,
          municipality,
          collectionCount: 0,
          totalAmount: 0,
          loadAmount: 0,
          userCardsAmount: 0,
          loanPaymentAmount: 0,
          othersAmount: 0,
        };
        map.set(canonicalKey, entry);
      }

      entry.collectionCount += 1;
      entry.totalAmount += rec.amount;
      switch (rec.particulars) {
        case 'Load':
          entry.loadAmount += rec.amount;
          break;
        case 'User Cards':
          entry.userCardsAmount += rec.amount;
          break;
        case 'Loan Payment':
          entry.loanPaymentAmount += rec.amount;
          break;
        default:
          entry.othersAmount += rec.amount;
          break;
      }
    }

    return Array.from(map.values()).sort((a, b) => b.totalAmount - a.totalAmount);
  }, [recordsMatchingToolbar, muniLookup]);

  // Final filtered records including clicked Barangay row
  const filteredRecords = useMemo(() => {
    if (!selectedBarangay) return recordsMatchingToolbar;
    return recordsMatchingToolbar.filter((r) => {
      const bgy = (r.barangay || 'Unspecified').trim();
      const municipality =
        muniLookup.get(bgy.toLowerCase()) || 'Davao del Sur / Occidental';
      return getBarangaySelectionKey(bgy, municipality) === selectedBarangay.key;
    });
  }, [recordsMatchingToolbar, selectedBarangay, muniLookup]);

  const filteredTotalAmount = useMemo(
    () => filteredRecords.reduce((acc, r) => acc + r.amount, 0),
    [filteredRecords]
  );

  const batchOptions: RoundedSelectOption[] = useMemo(() => {
    const opts: RoundedSelectOption[] = [
      { value: 'ALL', label: 'All Project Batches', badge: `${records.length}` },
    ];
    const seen = new Set<string>();
    for (const pb of projectBatches) {
      seen.add(pb.name);
      const count = records.filter((r) => r.projectBatch === pb.name).length;
      opts.push({ value: pb.name, label: pb.name, badge: `${count}` });
    }
    for (const rec of records) {
      if (rec.projectBatch && !seen.has(rec.projectBatch)) {
        seen.add(rec.projectBatch);
        const count = records.filter((r) => r.projectBatch === rec.projectBatch).length;
        opts.push({ value: rec.projectBatch, label: rec.projectBatch, badge: `${count}` });
      }
    }
    return opts;
  }, [projectBatches, records]);

  const dateFilterLabel = useMemo(() => {
    switch (dateFilterMode) {
      case 'TODAY':
        return 'Today';
      case 'WEEK':
        return 'This Week';
      case 'MONTH':
        return 'This Month';
      case 'CUSTOM':
        return `${dateFrom || 'Start'} to ${dateTo || 'End'}`;
      default:
        return 'All Dates';
    }
  }, [dateFilterMode, dateFrom, dateTo]);

  const handleSaveRecord = async (
    payload: LoadCollectionPayload
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const isUpdate = Boolean(editingRecord);
      if (isUpdate && editingRecord) {
        const updated = await api.updateLoadCollection(
          editingRecord.id,
          payload,
          currentUser?.username
        );
        setRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
        if (detailsRecord?.id === updated.id) setDetailsRecord(updated);
        notify.success(`Updated collection ${updated.refNo} (${updated.siNumber}).`);
      } else {
        const created = await api.createLoadCollection(payload, currentUser?.username);
        setRecords((prev) => [created, ...prev]);
        notify.success(`Recorded collection ${created.refNo} (${created.siNumber}).`);
      }
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to save load collection.',
      };
    }
  };

  const handleConfirmDelete = async (record: LoadCollectionRecord, adminPassword: string) => {
    await api.deleteLoadCollection(record.id, adminPassword, currentUser?.username);
    setRecords((prev) => prev.filter((r) => r.id !== record.id));
    setActionMenu(null);
    setDetailsRecord((prev) => (prev?.id === record.id ? null : prev));
    setEditingRecord((prev) => (prev?.id === record.id ? null : prev));
    notify.success(`Deleted load collection ${record.refNo}.`);
  };

  const handleExportExcel = async () => {
    if (isExporting) return;
    try {
      setIsExporting(true);
      const res = await exportLoadCollectionsToExcel({
        particularsFilter,
        batchFilter,
        dateFilterLabel,
        searchQuery,
        selectedBarangay: selectedBarangay?.barangay || null,
        summaries: barangaySummaries,
        records: filteredRecords,
      });
      notify.success(res.toastMessage);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to export Excel report.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. TOP CARD: SUMMARY MONITORING PER BARANGAY */}
      <LoadCollectionSummaryTable
        summaries={barangaySummaries}
        selectedBarangay={selectedBarangay}
        onSelectBarangay={setSelectedBarangay}
      />

      {/* 2. MAIN DAILY LOAD COLLECTION LEDGER */}
      <div className="p-4 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        {/* Header Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <IconBox variant="teal">
              <Wallet className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-[15px] sm:text-base font-semibold tracking-[-0.01em] text-slate-800 dark:text-slate-100">
                  Daily Load Collection Ledger
                </h3>
                {isAdmin ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                    <ShieldCheck className="w-3 h-3" strokeWidth={2} /> Admin Full Access
                  </span>
                ) : canInput ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                    <Pencil className="w-3 h-3" strokeWidth={2} /> Can Input
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                    <Lock className="w-3 h-3" strokeWidth={2} /> View Only Access
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sales Invoice collection log for prepaid load, user cards, loan payments, and miscellaneous remittances.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={isExporting || loading}
              className="min-h-[40px] sm:min-h-[36px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs active:scale-[0.98] transition-[transform,opacity,background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] disabled:opacity-50 cursor-pointer"
            >
              {isExporting ? (
                <Loader2 className="w-4 h-4 animate-spin text-teal-600" strokeWidth={2} />
              ) : (
                <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" strokeWidth={1.85} />
              )}
              <span>Export Excel</span>
            </button>

            {canInput && (
              <button
                type="button"
                onClick={() => {
                  setEditingRecord(null);
                  setIsFormOpen(true);
                }}
                className="min-h-[40px] sm:min-h-[36px] px-4 py-2 rounded-xl bg-dasureco-teal hover:bg-dasureco-teal-dark dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-2 shadow-sm active:scale-[0.98] transition-[transform,opacity,background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
              >
                <Plus className="w-4 h-4" strokeWidth={1.85} />
                <span>Record Load Collection</span>
              </button>
            )}
          </div>
        </div>

        {/* Search, Batch Dropdown & Date Range Toolbar */}
        <div className="flex flex-col xl:flex-row gap-3 pt-1">
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              strokeWidth={2}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search SI #, agent code, load ref, barangay..."
              className="w-full min-h-[40px] pl-9 pr-8 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" strokeWidth={2} />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <RoundedSelect
              ariaLabel="Filter by Project Batch"
              value={batchFilter}
              options={batchOptions}
              onChange={setBatchFilter}
              prefixIcon={<Briefcase className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />}
              menuWidthClass="min-w-[220px] w-max"
              triggerClassName="min-h-[40px] text-xs"
            />

            <div className="flex flex-wrap items-center gap-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl p-1">
              {(
                [
                  { id: 'ALL', label: 'All Dates' },
                  { id: 'TODAY', label: 'Today' },
                  { id: 'WEEK', label: 'This Week' },
                  { id: 'MONTH', label: 'This Month' },
                  { id: 'CUSTOM', label: 'Custom Range' },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setDateFilterMode(mode.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold active:scale-[0.98] transition-[transform,opacity,background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                    dateFilterMode === mode.id
                      ? 'bg-dasureco-teal dark:bg-teal-600 text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Custom Date Range Pickers */}
        {dateFilterMode === 'CUSTOM' && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Calendar className="w-3.5 h-3.5 text-slate-400" strokeWidth={2} />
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

        {/* Particulars Filter Pills + Totals Summary */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-400 mr-1 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" strokeWidth={2} /> Particulars:
            </span>
            <button
              type="button"
              onClick={() => setParticularsFilter('ALL')}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold border active:scale-[0.98] transition-[transform,opacity,background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                particularsFilter === 'ALL'
                  ? 'bg-dasureco-teal dark:bg-teal-600 text-white border-dasureco-teal dark:border-teal-500 shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              All ({records.length})
            </button>
            {PARTICULARS_LIST.map((part) => {
              const active = particularsFilter === part.value;
              const count = records.filter((r) => r.particulars === part.value).length;
              return (
                <button
                  key={part.value}
                  type="button"
                  onClick={() =>
                    setParticularsFilter((prev) => (prev === part.value ? 'ALL' : part.value))
                  }
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold border active:scale-[0.98] transition-[transform,opacity,background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                    active
                      ? part.pillClass
                      : 'bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {part.value} ({count})
                </button>
              );
            })}

            {selectedBarangay && (
              <button
                type="button"
                onClick={() => setSelectedBarangay(null)}
                title={`Clear barangay filter for ${selectedBarangay.barangay}`}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-500/35 hover:bg-teal-100/80 dark:hover:bg-teal-900/60 active:scale-[0.98] transition-[transform,opacity,background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
              >
                <MapPin className="w-3 h-3 shrink-0" strokeWidth={2} />
                <span>Barangay: {selectedBarangay.barangay}</span>
                <span aria-hidden="true" className="ml-0.5 font-bold">
                  ×
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5 text-[11px] text-slate-500 dark:text-slate-400 font-medium">
            <span>
              Showing {filteredRecords.length} of {records.length} records
            </span>
            <span className="px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 font-mono font-bold tabular-nums border border-teal-200/70 dark:border-teal-800/60">
              {formatPhpCurrency(filteredTotalAmount)}
            </span>
          </div>
        </div>

        {/* Mobile Cards (< md) */}
        <div className="md:hidden space-y-3">
          {loading ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Loading daily load collections...
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No collection records match the current filters.
            </div>
          ) : (
            filteredRecords.map((rec) => {
              const partMeta = getParticularsMeta(rec.particulars);
              return (
                <div
                  key={rec.id}
                  onClick={() => setDetailsRecord(rec)}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 space-y-2.5 cursor-pointer hover:border-teal-500/40 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-teal-600 dark:text-teal-400 tabular-nums">
                          {rec.siNumber}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {rec.datePaid}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${partMeta.badgeClass}`}
                        >
                          {rec.particulars}
                        </span>
                      </div>
                      <div className="font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatPhpCurrency(rec.amount)}
                      </div>
                    </div>

                    <button
                      type="button"
                      data-row-menu-trigger="true"
                      onClick={(e) => {
                        e.stopPropagation();
                        openActionMenu(e.currentTarget, rec);
                      }}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 shrink-0 transition-[transform,opacity,background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
                      aria-label={`Actions for ${rec.refNo}`}
                      aria-haspopup="menu"
                      aria-expanded={actionMenu?.item.id === rec.id}
                    >
                      <MoreVertical className="w-4 h-4" strokeWidth={1.85} />
                    </button>
                  </div>

                  <div className="text-xs space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 font-medium">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={2} />
                      <span>{rec.barangay}</span>
                      <span>·</span>
                      <span>{rec.projectBatch}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                      <span>Agent: {rec.agentCode}</span>
                      <span>{rec.loadReference || '—'}</span>
                    </div>
                  </div>

                  {rec.remarks && (
                    <p className="text-[11px] text-slate-400 line-clamp-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                      {rec.remarks}
                    </p>
                  )}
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
          aria-label="Daily load collection ledger records"
        >
          <table className="w-full text-left text-[12px] leading-snug">
            <TableThead>
              <tr>
                <th scope="col" className="py-2.5 pl-4 pr-2 text-left whitespace-nowrap">
                  Date Paid
                </th>
                <th scope="col" className="py-2.5 px-2 text-left whitespace-nowrap">
                  SI Number
                </th>
                <th scope="col" className="py-2.5 px-2 text-left whitespace-nowrap">
                  Project Batch &amp; Barangay
                </th>
                <th scope="col" className="py-2.5 px-2 text-left whitespace-nowrap">
                  Agent Code
                </th>
                <th scope="col" className="py-2.5 px-2 text-center whitespace-nowrap">
                  Particulars
                </th>
                <th scope="col" className="py-2.5 px-2 text-right whitespace-nowrap">
                  Amount (₱)
                </th>
                <th scope="col" className="py-2.5 px-2 text-left whitespace-nowrap">
                  Load Reference
                </th>
                <th scope="col" className="py-2.5 px-2 text-left whitespace-nowrap">
                  Remarks
                </th>
                <th
                  scope="col"
                  className={`sticky right-0 z-20 w-12 px-2 bg-slate-50 dark:bg-slate-900 transition-shadow ${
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
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    Loading daily load collection records...
                  </td>
                </tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    No load collection records found matching your filters.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec) => {
                  const partMeta = getParticularsMeta(rec.particulars);
                  const isMenuActive = actionMenu?.item.id === rec.id;
                  const isRowActive = isMenuActive || detailsRecord?.id === rec.id;
                  const cellClass = getTableCellClass({ selected: isRowActive });
                  const stickyRightClass = getTableCellClass({
                    selected: isRowActive,
                    stickyOpaque: true,
                  });

                  return (
                    <tr
                      key={rec.id}
                      onClick={() => setDetailsRecord(rec)}
                      {...getClickableRowProps(() => setDetailsRecord(rec))}
                      className={getTableRowClass(true, isRowActive)}
                    >
                      <td className={`py-2.5 pl-4 pr-2 whitespace-nowrap tabular-nums ${cellClass}`}>
                        <div className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                          {rec.datePaid}
                        </div>
                        <div className="font-mono text-[10.5px] text-slate-400">{rec.refNo}</div>
                      </td>
                      <td className={`py-2.5 px-2 whitespace-nowrap tabular-nums ${cellClass}`}>
                        <span className="font-mono font-bold text-dasureco-teal dark:text-teal-400">
                          {rec.siNumber}
                        </span>
                      </td>
                      <td className={`py-2.5 px-2 max-w-[210px] ${cellClass}`}>
                        <div className="font-semibold text-slate-900 dark:text-white leading-snug truncate">
                          {rec.barangay}
                        </div>
                        <div className="text-[10.5px] text-slate-400 truncate">
                          {rec.projectBatch}
                        </div>
                      </td>
                      <td
                        className={`py-2.5 px-2 whitespace-nowrap font-mono font-medium text-slate-700 dark:text-slate-300 ${cellClass}`}
                      >
                        {rec.agentCode}
                      </td>
                      <td className={`py-2.5 px-2 text-center whitespace-nowrap ${cellClass}`}>
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold border ${partMeta.badgeClass}`}
                        >
                          {rec.particulars}
                        </span>
                      </td>
                      <td
                        className={`py-2.5 px-2 text-right whitespace-nowrap font-mono font-bold tabular-nums text-slate-900 dark:text-white ${cellClass}`}
                      >
                        {formatPhpCurrency(rec.amount)}
                      </td>
                      <td
                        className={`py-2.5 px-2 whitespace-nowrap font-mono text-[11px] text-slate-600 dark:text-slate-300 ${cellClass}`}
                      >
                        {rec.loadReference || <span className="text-slate-400">—</span>}
                      </td>
                      <td className={`py-2.5 px-2 max-w-[200px] ${cellClass}`}>
                        <p
                          className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2 leading-snug"
                          title={rec.remarks}
                        >
                          {rec.remarks || '—'}
                        </p>
                      </td>
                      <td
                        className={`sticky right-0 z-10 w-12 px-2 text-center align-middle transition-shadow ${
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
                              openActionMenu(e.currentTarget, rec);
                            }}
                            className={`rounded-full p-1.5 active:scale-95 transition-[transform,opacity,background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                              isMenuActive
                                ? 'text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 ring-1 ring-teal-300 dark:ring-teal-700'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                            aria-label={`Actions for ${rec.refNo}`}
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

      {/* Portal Row Action Menu */}
      <RowActionMenu
        menu={actionMenu}
        scrollContainerRef={tableScrollRef}
        onClose={() => setActionMenu(null)}
        getMenu={(menuRecord) => {
          const items: RowActionMenuItem[] = [
            {
              key: 'view',
              label: 'View Details',
              icon: Eye,
              tone: 'view',
              onClick: () => setDetailsRecord(menuRecord),
            },
          ];

          if (canInput) {
            items.push({
              key: 'edit',
              label: 'Edit',
              icon: Pencil,
              tone: 'edit',
              onClick: () => {
                setEditingRecord(menuRecord);
                setIsFormOpen(true);
              },
            });
            items.push({
              key: 'delete',
              label: 'Delete Collection',
              icon: Trash2,
              tone: 'danger',
              dividerBefore: true,
              onClick: () => setDeletingRecord(menuRecord),
            });
          }

          return {
            code: menuRecord.refNo,
            status: menuRecord.siNumber,
            items,
          };
        }}
      />

      {/* Record / Edit Popup Modal */}
      {canInput && (
        <LoadCollectionFormModal
          isOpen={isFormOpen}
          onClose={() => {
            setIsFormOpen(false);
            setEditingRecord(null);
          }}
          onSubmit={handleSaveRecord}
          initialData={editingRecord}
          existingRecords={records}
          projectBatches={projectBatches}
          barangays={barangays}
        />
      )}

      {/* View Details Popup Modal */}
      <LoadCollectionDetailsModal
        record={detailsRecord}
        onClose={() => setDetailsRecord(null)}
        canInput={canInput}
        onEdit={(rec) => {
          setEditingRecord(rec);
          setIsFormOpen(true);
        }}
        onDelete={(rec) => setDeletingRecord(rec)}
      />

      {/* Admin-Password Confirmed Delete Modal */}
      {canInput && (
        <DeleteLoadCollectionModal
          record={deletingRecord}
          onClose={() => setDeletingRecord(null)}
          onConfirmDelete={handleConfirmDelete}
        />
      )}
    </div>
  );
};
