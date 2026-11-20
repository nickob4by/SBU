import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  X,
  CheckCircle2,
  Calendar,
  Receipt,
  FileCheck,
  Camera,
  Trash2,
  Plus,
  Pencil,
  AlertCircle,
  Save,
  User,
  Hash,
  MapPin,
  Package,
  MessageSquare,
  ClipboardList,
} from 'lucide-react';
import { IconBox } from '../common/IconBox';
import {
  TableContainer,
  TableThead,
  TABLE_BODY_CLASS,
  getTableCellClass,
  getTableRowClass,
} from '../common/TableContainer';
import {
  ServiceMemo,
  ProofPhoto,
  UnitFinding,
  FindingCategory,
  ItemInspectedType,
  FINDING_CATEGORIES,
  ITEM_INSPECTED_OPTIONS,
  getFindingMeta,
  formatInspectedItem,
} from '../../types/serviceMemo';
import { BarangayItem } from '../../types/auth';
import { API_BASE } from '../../config/apiConfig';
import { authFetch } from '../../utils/authToken';
import { compressImageFile } from '../../utils/imageCompression';
import { SearchableLocationSelect } from './SearchableLocationSelect';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';

export interface AttendSubmissionData {
  date_attended: string;
  status: 'in_progress' | 'attended' | 'paid';
  findings_operational: number;
  findings_tampered: number;
  findings_battery_replacement: number;
  findings_unit_replacement: number;
  findings_fire_damaged: number;
  findings_other: number;
  findings_notes?: string;
  proof_photos?: ProofPhoto[];
  unit_findings: UnitFinding[];
  contractor_fee?: number;
  contractor_receipt_no?: string;
  is_paid?: boolean;
}

interface AttendServiceMemoModalProps {
  isOpen: boolean;
  onClose: () => void;
  memo: ServiceMemo | null;
  isAdmin?: boolean;
  recordedByName?: string;
  onConfirmAttend: (memoId: string, data: AttendSubmissionData) => void | Promise<void>;
}

const emptyFormErrors = {
  ownerName: '',
  itemOtherSpecify: '',
  serialNumber: '',
  location: '',
  proofPhotos: '',
  remarks: '',
};

export const AttendServiceMemoModal: React.FC<AttendServiceMemoModalProps> = ({
  isOpen,
  onClose,
  memo,
  isAdmin = true,
  recordedByName,
  onConfirmAttend,
}) => {
  const [dateAttended, setDateAttended] = useState(
    new Date().toISOString().split('T')[0]
  );
  const [findingsNotes, setFindingsNotes] = useState('');
  const [unitFindings, setUnitFindings] = useState<UnitFinding[]>([]);

  // Searchable Barangay directory from backend
  const [allBarangays, setAllBarangays] = useState<BarangayItem[]>([]);

  // Active unit editor state
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<FindingCategory>('operational');
  const [ownerName, setOwnerName] = useState('');
  const [itemInspected, setItemInspected] = useState<ItemInspectedType>('PV Panel');
  const [itemOtherSpecify, setItemOtherSpecify] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [location, setLocation] = useState('');
  const [unitPhotos, setUnitPhotos] = useState<ProofPhoto[]>([]);
  const [remarks, setRemarks] = useState('');
  const [formErrors, setFormErrors] = useState(emptyFormErrors);
  const [compressing, setCompressing] = useState(false);

  // Contractor Payment
  const [contractorFee, setContractorFee] = useState<number>(3500);
  const [receiptNo, setReceiptNo] = useState('');
  const [isPaid, setIsPaid] = useState<boolean>(false);

  // Submission / validation banner
  const [appendExtraMode, setAppendExtraMode] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync state cleanly whenever modal opens with a memo
  useEffect(() => {
    if (!isOpen || !memo) return;

    setDateAttended(memo.date_attended || new Date().toISOString().split('T')[0]);
    setFindingsNotes(memo.findings_notes || '');
    setUnitFindings(memo.unit_findings ? [...memo.unit_findings] : []);
    setContractorFee(memo.contractor_fee ?? 3500);
    setReceiptNo(memo.contractor_receipt_no || '');
    setIsPaid(Boolean(memo.is_paid));

    setEditingUnitId(null);
    setAppendExtraMode(false);
    setActiveCategory('operational');
    setOwnerName('');
    setItemInspected('PV Panel');
    setItemOtherSpecify('');
    setSerialNumber('');
    setLocation(memo.barangays.length === 1 ? memo.barangays[0] : '');
    setUnitPhotos([]);
    setRemarks('');
    setFormErrors(emptyFormErrors);
    setSubmitError(null);

    authFetch(`${API_BASE}/api/reference/barangays`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data: BarangayItem[]) => {
        if (Array.isArray(data)) setAllBarangays(data);
      })
      .catch(() => {});
  }, [isOpen, memo?.id]);

  // Auto-tallied breakdown counts
  const categoryCounts = useMemo(() => {
    const counts: Record<FindingCategory, number> = {
      operational: 0,
      tampered: 0,
      battery_replacement: 0,
      unit_replacement: 0,
      fire_damaged: 0,
      other: 0,
    };
    for (const u of unitFindings) {
      counts[u.finding_category] = (counts[u.finding_category] || 0) + 1;
    }
    return counts;
  }, [unitFindings]);

  useBodyScrollLock(isOpen && Boolean(memo));

  if (!isOpen || !memo) return null;

  const isDisbursed = memo.status === 'paid' || Boolean(memo.is_paid);
  const isEditingAttended = memo.status === 'attended' && !isDisbursed;
  const assignedTarget = Math.max(1, memo.units_for_inspection);
  const remainingUnits = Math.max(0, assignedTarget - unitFindings.length);
  const canAddMore =
    unitFindings.length < assignedTarget || (isEditingAttended && appendExtraMode);
  const isCompleteCount = isEditingAttended
    ? unitFindings.length >= assignedTarget
    : unitFindings.length === assignedTarget;
  const progressPct = Math.min(100, Math.round((unitFindings.length / assignedTarget) * 100));

  const resetUnitForm = (nextCategory?: FindingCategory) => {
    setEditingUnitId(null);
    setAppendExtraMode(false);
    if (nextCategory) setActiveCategory(nextCategory);
    setOwnerName('');
    setItemInspected('PV Panel');
    setItemOtherSpecify('');
    setSerialNumber('');
    setLocation(memo.barangays.length === 1 ? memo.barangays[0] : '');
    setUnitPhotos([]);
    setRemarks('');
    setFormErrors(emptyFormErrors);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const slotsLeft = 3 - unitPhotos.length;
    if (slotsLeft <= 0) return;

    setCompressing(true);
    try {
      const selectedFiles = Array.from(files).slice(0, slotsLeft);
      const newPhotos: ProofPhoto[] = [];

      for (const file of selectedFiles) {
        const compressedUrl = await compressImageFile(file);
        newPhotos.push({
          id: `PHOTO-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          label: `${formatInspectedItem(itemInspected, itemOtherSpecify)} Proof`,
          photo_url: compressedUrl,
          timestamp: new Date().toISOString().replace('T', ' ').substring(0, 16),
        });
      }

      setUnitPhotos((prev) => [...prev, ...newPhotos].slice(0, 3));
      setFormErrors((prev) => ({ ...prev, proofPhotos: '' }));
    } catch (err) {
      console.error('Image processing failed:', err);
    } finally {
      setCompressing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveUnit = () => {
    if (!editingUnitId && !canAddMore) {
      setSubmitError(
        `All ${assignedTarget} assigned units are already logged. Edit an existing unit to modify details.`
      );
      return;
    }

    const errors = {
      ownerName: ownerName.trim() ? '' : 'Owner name is required.',
      itemOtherSpecify:
        itemInspected === 'Others' && !itemOtherSpecify.trim()
          ? 'Please specify the inspected item.'
          : '',
      serialNumber: serialNumber.trim() ? '' : 'Serial number is required (enter N/A if unreadable).',
      location: location.trim() ? '' : 'Location / Barangay is required.',
      proofPhotos: unitPhotos.length === 0 ? 'At least 1 Proof of Picture is required.' : '',
      remarks: remarks.trim() ? '' : 'Remarks are required.',
    };

    setFormErrors(errors);
    if (Object.values(errors).some(Boolean)) {
      return;
    }

    const entry: UnitFinding = {
      id: editingUnitId || `UF-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      finding_category: activeCategory,
      owner_name: ownerName.trim(),
      item_inspected: itemInspected,
      item_other_specify: itemInspected === 'Others' ? itemOtherSpecify.trim() : undefined,
      serial_number: serialNumber.trim(),
      location: location.trim(),
      proof_photos: unitPhotos,
      remarks: remarks.trim(),
      recorded_by: recordedByName || memo.assigned_personnel[0] || 'Field Personnel',
      recorded_at: new Date().toISOString().replace('T', ' ').substring(0, 16),
    };

    if (editingUnitId) {
      setUnitFindings((prev) => prev.map((u) => (u.id === editingUnitId ? entry : u)));
    } else {
      setUnitFindings((prev) => [...prev, entry]);
    }

    setSubmitError(null);
    resetUnitForm();
  };

  const handleEditUnit = (unit: UnitFinding) => {
    setEditingUnitId(unit.id);
    setActiveCategory(unit.finding_category);
    setOwnerName(unit.owner_name);
    setItemInspected(unit.item_inspected);
    setItemOtherSpecify(unit.item_other_specify || '');
    setSerialNumber(unit.serial_number);
    setLocation(unit.location);
    setUnitPhotos([...unit.proof_photos]);
    setRemarks(unit.remarks);
    setFormErrors(emptyFormErrors);
    setSubmitError(null);
  };

  const handleDeleteUnit = (id: string) => {
    setUnitFindings((prev) => prev.filter((u) => u.id !== id));
    if (editingUnitId === id) {
      resetUnitForm();
    }
  };

  const hasUnsavedDraftText =
    Boolean(ownerName.trim()) ||
    Boolean(serialNumber.trim()) ||
    Boolean(remarks.trim()) ||
    unitPhotos.length > 0;

  const submitPayload = async (mode: 'in_progress' | 'attended') => {
    setSubmitError(null);

    if (unitFindings.length === 0) {
      setSubmitError('Please save at least 1 inspected unit finding before saving.');
      return;
    }

    if (mode === 'attended' && !isCompleteCount) {
      setSubmitError(
        `Complete all ${assignedTarget} assigned units before marking Attended (${unitFindings.length}/${assignedTarget} logged). Use "Save In Progress" for partial visits.`
      );
      return;
    }

    if (editingUnitId || (canAddMore && hasUnsavedDraftText)) {
      setSubmitError(
        'You have an unsaved unit entry in the form. Click "Save Unit" or "Cancel Edit" before submitting.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const targetStatus: 'in_progress' | 'attended' | 'paid' =
        mode === 'in_progress'
          ? 'in_progress'
          : memo.memo_type === 'menba' && isPaid
          ? 'paid'
          : 'attended';

      const allPhotos = unitFindings.flatMap((u) => u.proof_photos);

      await onConfirmAttend(memo.id, {
        date_attended: dateAttended,
        status: targetStatus,
        findings_operational: categoryCounts.operational,
        findings_tampered: categoryCounts.tampered,
        findings_battery_replacement: categoryCounts.battery_replacement,
        findings_unit_replacement: categoryCounts.unit_replacement,
        findings_fire_damaged: categoryCounts.fire_damaged,
        findings_other: categoryCounts.other,
        findings_notes: findingsNotes.trim() || undefined,
        proof_photos: allPhotos,
        unit_findings: unitFindings.map((u) => ({
          ...u,
          inspection_date: dateAttended || u.inspection_date,
        })),
        contractor_fee: memo.memo_type === 'menba' ? Number(contractorFee) || 0 : undefined,
        contractor_receipt_no: memo.memo_type === 'menba' ? receiptNo.trim() : undefined,
        is_paid: memo.memo_type === 'menba' ? isPaid : undefined,
      });
      onClose();
    } catch (err: any) {
      setSubmitError(err?.message || 'Failed to save unit inspection findings.');
    } finally {
      setSubmitting(false);
    }
  };

  const activeCategoryMeta = getFindingMeta(activeCategory);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/50 dark:bg-slate-950/70 overscroll-contain sbu-backdrop-enter">
      <div className="relative w-full h-[100dvh] sm:h-auto sm:max-h-modal-tall sm:max-w-4xl bg-white dark:bg-slate-900 rounded-none sm:rounded-xl shadow-2xl border-0 sm:border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col sbu-modal-enter">
        {/* Sticky Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/60 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <IconBox variant="teal" className="mt-0.5">
              <ClipboardList className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
            <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-semibold text-teal-600 dark:text-teal-400 tabular-nums">
                {memo.memo_number}
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-medium ${
                  memo.memo_type === 'menba'
                    ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                    : 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30'
                }`}
              >
                {memo.memo_type === 'menba' ? 'MENBA Contractor' : 'DASURECO Staff'}
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold ${
                  isCompleteCount
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                }`}
              >
                {unitFindings.length} / {assignedTarget} Units Saved
              </span>
            </div>
            <h3 className="font-display text-lg sm:text-[20px] font-semibold tracking-[-0.015em] text-slate-900 dark:text-white mt-1 truncate">
              Record Unit Findings &amp; Attendance
            </h3>
            {/* Progress Track */}
            <div className="mt-2 w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full transition-[width,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isCompleteCount ? 'bg-emerald-500' : 'bg-teal-500'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" strokeWidth={1.85} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5 min-w-0">
          {/* Memo Scope Pill & Date Attended */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 space-y-1 text-xs min-w-0">
              <div className="flex items-start justify-between gap-2">
                <span className="text-slate-500 shrink-0">Covered Barangays:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200 text-right truncate">
                  {memo.barangays.join(', ')}
                </span>
              </div>
              <div className="flex items-start justify-between gap-2">
                <span className="text-slate-500 shrink-0">Assigned Team:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200 text-right truncate">
                  {memo.assigned_personnel.join(', ')}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" strokeWidth={2} />
                Date Attended
              </label>
              <input
                type="date"
                required
                value={dateAttended}
                onChange={(e) => setDateAttended(e.target.value)}
                className="w-full min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
          </div>

          {/* 6 Interactive Category Counter Tiles */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                1. Select Finding Category to Log Unit ({remainingUnits} remaining)
              </span>
              <span className="text-[11px] font-mono text-slate-500">
                Auto-tallied from saved units below
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {FINDING_CATEGORIES.map((cat) => {
                const count = categoryCounts[cat.key] || 0;
                const isSelected = activeCategory === cat.key && (canAddMore || Boolean(editingUnitId));
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setActiveCategory(cat.key)}
                    className={`min-h-[56px] p-2.5 rounded-xl border text-left transition-[transform,opacity,background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer flex flex-col justify-between ${
                      isSelected ? cat.activeTileClass : cat.tileClass
                    }`}
                  >
                    <span className={`text-[11px] font-bold leading-tight ${cat.textClass}`}>
                      {cat.label}
                    </span>
                    <div className="flex items-center justify-between mt-1">
                      <span className="text-base font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                        {count}
                      </span>
                      {(canAddMore || editingUnitId) && (
                        <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                          {isSelected ? 'Active' : '+ Add'}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Unit Entry Form (Shown while adding remaining units OR editing an existing unit) */}
          {canAddMore || editingUnitId ? (
            <div className="p-4 sm:p-5 rounded-xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-700/70">
                <div className="flex items-center gap-2">
                  <span className={`px-2.5 py-1 rounded-md text-xs font-semibold ${activeCategoryMeta.badgeClass}`}>
                    {activeCategoryMeta.label}
                  </span>
                  <h4 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                    {editingUnitId
                      ? 'Edit Unit Inspection Entry'
                      : `Log Inspected Unit #${unitFindings.length + 1} of ${assignedTarget}`}
                  </h4>
                </div>
                {editingUnitId || appendExtraMode ? (
                  <button
                    type="button"
                    onClick={() => resetUnitForm()}
                    className="min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-200/70 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 cursor-pointer"
                  >
                    {editingUnitId ? 'Cancel Edit' : 'Cancel Append'}
                  </button>
                ) : null}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {/* Finding Category Select */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Finding Category <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={activeCategory}
                    onChange={(e) => setActiveCategory(e.target.value as FindingCategory)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                  >
                    {FINDING_CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Owner Name */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" strokeWidth={2} />
                    Name (Owner of Unit) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={ownerName}
                    onChange={(e) => {
                      setOwnerName(e.target.value);
                      if (formErrors.ownerName) setFormErrors((p) => ({ ...p, ownerName: '' }));
                    }}
                    placeholder="Enter consumer / owner full name"
                    className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500 ${
                      formErrors.ownerName
                        ? 'border-rose-500 ring-1 ring-rose-500/40'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  />
                  {formErrors.ownerName && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400">{formErrors.ownerName}</p>
                  )}
                </div>

                {/* Item Inspected */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Package className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" strokeWidth={2} />
                    Item Inspected <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={itemInspected}
                    onChange={(e) => {
                      const val = e.target.value as ItemInspectedType;
                      setItemInspected(val);
                      if (val !== 'Others') {
                        setItemOtherSpecify('');
                        setFormErrors((p) => ({ ...p, itemOtherSpecify: '' }));
                      }
                    }}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                  >
                    {ITEM_INSPECTED_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Specify Item if Others */}
                {itemInspected === 'Others' ? (
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Specify Item <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={itemOtherSpecify}
                      onChange={(e) => {
                        setItemOtherSpecify(e.target.value);
                        if (formErrors.itemOtherSpecify)
                          setFormErrors((p) => ({ ...p, itemOtherSpecify: '' }));
                      }}
                      placeholder="e.g. Charge Controller / Breaker / Drop Wire"
                      className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500 ${
                        formErrors.itemOtherSpecify
                          ? 'border-rose-500 ring-1 ring-rose-500/40'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    />
                    {formErrors.itemOtherSpecify && (
                      <p className="text-[11px] text-rose-600 dark:text-rose-400">
                        {formErrors.itemOtherSpecify}
                      </p>
                    )}
                  </div>
                ) : null}

                {/* Serial Number */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Hash className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" strokeWidth={2} />
                    Serial Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={serialNumber}
                    onChange={(e) => {
                      setSerialNumber(e.target.value);
                      if (formErrors.serialNumber)
                        setFormErrors((p) => ({ ...p, serialNumber: '' }));
                    }}
                    placeholder="Enter serial # (or N/A / Unreadable)"
                    className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-xs font-mono bg-white dark:bg-slate-900 border text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500 ${
                      formErrors.serialNumber
                        ? 'border-rose-500 ring-1 ring-rose-500/40'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  />
                  {formErrors.serialNumber && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400">
                      {formErrors.serialNumber}
                    </p>
                  )}
                </div>

                {/* Location (Searchable Dropdown) */}
                <div className={`space-y-1 ${itemInspected === 'Others' ? 'md:col-span-2' : ''}`}>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" strokeWidth={2} />
                    Location (Barangay / Sitio) <span className="text-rose-500">*</span>
                  </label>
                  <SearchableLocationSelect
                    value={location}
                    onChange={(val) => {
                      setLocation(val);
                      if (formErrors.location) setFormErrors((p) => ({ ...p, location: '' }));
                    }}
                    memoBarangays={memo.barangays}
                    allBarangays={allBarangays}
                    hasError={Boolean(formErrors.location)}
                  />
                  {formErrors.location && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400">{formErrors.location}</p>
                  )}
                </div>
              </div>

              {/* Proof of Picture (1–3 Required Photos per Unit) */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" strokeWidth={2} />
                    Proof of Picture ({unitPhotos.length}/3) <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[11px] text-slate-400">
                    Required (1–3 photos per unit, auto-compressed)
                  </span>
                </div>

                {unitPhotos.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {unitPhotos.map((photo) => (
                      <div
                        key={photo.id}
                        className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-900"
                      >
                        <img
                          src={photo.photo_url}
                          alt={photo.label}
                          className="w-full h-24 object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setUnitPhotos((prev) => prev.filter((p) => p.id !== photo.id))
                          }
                          className="absolute top-1.5 right-1.5 min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg bg-rose-600/90 hover:bg-rose-700 text-white shadow cursor-pointer"
                          title="Remove photo"
                        >
                          <Trash2 className="w-3.5 h-3.5" strokeWidth={2} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {unitPhotos.length < 3 && (
                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handlePhotoUpload}
                      className="hidden"
                      id="unit-proof-photo-input"
                    />
                    <button
                      type="button"
                      disabled={compressing}
                      onClick={() => fileInputRef.current?.click()}
                      className={`w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl border border-dashed text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                        formErrors.proofPhotos
                          ? 'border-rose-500 bg-rose-500/5 text-rose-700 dark:text-rose-300'
                          : 'border-teal-500/50 bg-teal-500/5 hover:bg-teal-500/10 text-teal-700 dark:text-teal-300'
                      }`}
                    >
                      <Camera className="w-4 h-4" strokeWidth={1.85} />
                      {compressing
                        ? 'Compressing Photo...'
                        : unitPhotos.length === 0
                        ? 'Upload or Capture Proof Photo'
                        : `Add Another Photo (${3 - unitPhotos.length} left)`}
                    </button>
                  </div>
                )}
                {formErrors.proofPhotos && (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400">
                    {formErrors.proofPhotos}
                  </p>
                )}
              </div>

              {/* Remarks */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" strokeWidth={2} />
                  Remarks <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={2}
                  value={remarks}
                  onChange={(e) => {
                    setRemarks(e.target.value);
                    if (formErrors.remarks) setFormErrors((p) => ({ ...p, remarks: '' }));
                  }}
                  placeholder="Enter exact findings, condition observed, or action taken on this unit..."
                  className={`w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500 ${
                    formErrors.remarks
                      ? 'border-rose-500 ring-1 ring-rose-500/40'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                />
                {formErrors.remarks && (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400">{formErrors.remarks}</p>
                )}
              </div>

              {/* Save Unit Button */}
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={handleSaveUnit}
                  className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
                >
                  {editingUnitId ? (
                    <Save className="w-4 h-4" strokeWidth={1.85} />
                  ) : (
                    <Plus className="w-4 h-4" strokeWidth={1.85} />
                  )}
                  {editingUnitId ? 'Update Unit Entry' : 'Save Unit Finding'}
                </button>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-emerald-800 dark:text-emerald-200">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" strokeWidth={1.85} />
                <div>
                  <p className="font-semibold">
                    All {assignedTarget} assigned units have been logged and saved.
                  </p>
                  <p className="text-[11px] opacity-85">
                    {isEditingAttended
                      ? 'Edit any saved unit below, append an additional unit finding, or save your changes.'
                      : 'Review or edit any saved unit below, then click “Complete & Mark Attended”.'}
                  </p>
                </div>
              </div>
              {isEditingAttended && (
                <button
                  type="button"
                  onClick={() => setAppendExtraMode(true)}
                  className="shrink-0 min-h-[38px] px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                  Append Additional Unit
                </button>
              )}
            </div>
          )}

          {/* Saved Units List (Mobile Card Stack + Desktop Table) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                2. Saved Unit Inspections ({unitFindings.length} / {assignedTarget})
              </h4>
            </div>

            {unitFindings.length === 0 ? (
              <div className="p-5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-400">
                No units saved yet. Fill out the required unit form above and click &ldquo;Save Unit Finding&rdquo;.
              </div>
            ) : (
              <>
                {/* Mobile Card Layout (< md) */}
                <div className="space-y-2.5 md:hidden">
                  {unitFindings.map((unit, idx) => {
                    const meta = getFindingMeta(unit.finding_category);
                    return (
                      <div
                        key={unit.id}
                        className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5 shadow-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-[11px] text-slate-400">#{idx + 1}</span>
                              <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${meta.badgeClass}`}>
                                {meta.label}
                              </span>
                            </div>
                            <p className="text-sm font-semibold text-slate-900 dark:text-white mt-1 truncate">
                              {unit.owner_name}
                            </p>
                          </div>
                          {unit.proof_photos[0] && (
                            <img
                              src={unit.proof_photos[0].photo_url}
                              alt="Proof"
                              className="w-14 h-14 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-lg">
                          <div>
                            <span className="text-slate-400 block">Item Inspected</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {formatInspectedItem(unit.item_inspected, unit.item_other_specify)}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block">Serial #</span>
                            <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                              {unit.serial_number}
                            </span>
                          </div>
                          <div className="col-span-2">
                            <span className="text-slate-400 block">Location</span>
                            <span className="font-medium text-slate-700 dark:text-slate-300">
                              {unit.location}
                            </span>
                          </div>
                        </div>

                        <p className="text-xs text-slate-600 dark:text-slate-400 italic">
                          &ldquo;{unit.remarks}&rdquo;
                        </p>

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleEditUnit(unit)}
                            className="flex-1 min-h-[44px] px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" strokeWidth={1.85} /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteUnit(unit.id)}
                            className="flex-1 min-h-[44px] px-3 py-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" strokeWidth={1.85} /> Remove
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table Layout (md+) */}
                <TableContainer wrapperClassName="hidden md:block" maxHeight="max-h-64" className="overscroll-contain">
                  <table className="w-full text-left text-xs">
                    <TableThead>
                      <tr>
                        <th className="py-2 px-3">#</th>
                        <th className="py-2 px-3">Finding</th>
                        <th className="py-2 px-3">Owner</th>
                        <th className="py-2 px-3">Item</th>
                        <th className="py-2 px-3">Serial #</th>
                        <th className="py-2 px-3">Location</th>
                        <th className="py-2 px-3">Proof</th>
                        <th className="py-2 px-3">Remarks</th>
                        <th className="py-2 px-3 text-right">Actions</th>
                      </tr>
                    </TableThead>
                    <tbody className={TABLE_BODY_CLASS}>
                      {unitFindings.map((unit, idx) => {
                        const meta = getFindingMeta(unit.finding_category);
                        const cellClass = getTableCellClass({ selected: false });
                        return (
                          <tr key={unit.id} className={getTableRowClass(false)}>
                            <td className={`py-2 px-3 font-mono text-slate-400 ${cellClass}`}>{idx + 1}</td>
                            <td className={`py-2 px-3 whitespace-nowrap ${cellClass}`}>
                              <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${meta.badgeClass}`}>
                                {meta.label}
                              </span>
                            </td>
                            <td className={`py-2 px-3 font-semibold text-slate-800 dark:text-slate-200 ${cellClass}`}>
                              {unit.owner_name}
                            </td>
                            <td className={`py-2 px-3 text-slate-700 dark:text-slate-300 ${cellClass}`}>
                              {formatInspectedItem(unit.item_inspected, unit.item_other_specify)}
                            </td>
                            <td className={`py-2 px-3 font-mono text-slate-700 dark:text-slate-300 ${cellClass}`}>
                              {unit.serial_number}
                            </td>
                            <td className={`py-2 px-3 text-slate-600 dark:text-slate-400 ${cellClass}`}>
                              {unit.location}
                            </td>
                            <td className={`py-2 px-3 ${cellClass}`}>
                              <div className="flex items-center gap-1">
                                {unit.proof_photos[0] && (
                                  <img
                                    src={unit.proof_photos[0].photo_url}
                                    alt="Proof"
                                    className="w-8 h-8 rounded object-cover border border-slate-200 dark:border-slate-700"
                                  />
                                )}
                                {unit.proof_photos.length > 1 && (
                                  <span className="text-[10px] font-mono text-slate-500">
                                    +{unit.proof_photos.length - 1}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className={`py-2 px-3 max-w-[180px] truncate text-slate-600 dark:text-slate-400 ${cellClass}`} title={unit.remarks}>
                              {unit.remarks}
                            </td>
                            <td className={`py-2 px-3 text-right whitespace-nowrap ${cellClass}`}>
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleEditUnit(unit)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-teal-600 hover:bg-teal-500/10 cursor-pointer"
                                  title="Edit unit"
                                >
                                  <Pencil className="w-3.5 h-3.5" strokeWidth={2} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteUnit(unit.id)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                                  title="Remove unit"
                                >
                                  <Trash2 className="w-3.5 h-3.5" strokeWidth={2} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </TableContainer>
              </>
            )}
          </div>

          {/* Overall Memo Notes */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Overall Summary Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={findingsNotes}
              onChange={(e) => setFindingsNotes(e.target.value)}
              placeholder="Optional overall field summary or dispatch observations..."
              className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>

          {/* MENBA Payment Settlement Section (Admin Only) */}
          {isAdmin && memo.memo_type === 'menba' && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-3">
              <h4 className="text-xs font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                <Receipt className="w-4 h-4" strokeWidth={1.85} />
                MENBA Contractor Billing Settlement
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="space-y-1">
                  <label className="font-medium text-slate-700 dark:text-slate-300">
                    Contractor Fee (₱)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    value={contractorFee}
                    onChange={(e) => setContractorFee(Number(e.target.value))}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-mono font-semibold bg-white dark:bg-slate-900 border border-amber-500/40 text-slate-900 dark:text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-medium text-slate-700 dark:text-slate-300">
                    Voucher / Official Receipt #
                  </label>
                  <input
                    type="text"
                    value={receiptNo}
                    onChange={(e) => setReceiptNo(e.target.value)}
                    placeholder="e.g. OR-884920 or CV-2026-10"
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-amber-500/40 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="text-xs font-medium text-amber-900 dark:text-amber-200 flex items-center gap-2 cursor-pointer min-h-[36px]">
                  <input
                    type="checkbox"
                    checked={isPaid}
                    onChange={(e) => setIsPaid(e.target.checked)}
                    className="w-4 h-4 rounded text-teal-600 focus:ring-teal-500"
                  />
                  Mark Contractor as Paid &amp; Disbursed
                </label>
                <span
                  className={`text-[10px] font-medium px-2 py-0.5 rounded-md ${
                    isPaid
                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {isPaid ? 'Paid' : 'Pending Billing'}
                </span>
              </div>
            </div>
          )}

          {submitError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.85} />
              <span>{submitError}</span>
            </div>
          )}
        </div>

        {/* Sticky Bottom Footer */}
        <div className="p-3.5 sm:p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/95 dark:bg-slate-950/80 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
          <div className="text-[11px] text-slate-500 dark:text-slate-400 text-center sm:text-left">
            {isCompleteCount
              ? isEditingAttended
                ? `Ready: ${unitFindings.length} unit finding${unitFindings.length === 1 ? '' : 's'} logged.`
                : `Ready: All ${assignedTarget} assigned units saved.`
              : `${remainingUnits} unit${remainingUnits === 1 ? '' : 's'} left to complete attendance.`}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            {!isCompleteCount && (
              <button
                type="button"
                disabled={submitting || unitFindings.length === 0}
                onClick={() => submitPayload('in_progress')}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-200 font-semibold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <Save className="w-4 h-4" strokeWidth={1.85} />
                Save In Progress ({unitFindings.length}/{assignedTarget})
              </button>
            )}

            <button
              type="button"
              disabled={submitting || !isCompleteCount}
              onClick={() => submitPayload('attended')}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-xs disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <FileCheck className="w-4 h-4" strokeWidth={1.85} />
              {isEditingAttended ? 'Save Updated Findings' : 'Complete & Mark Attended'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
