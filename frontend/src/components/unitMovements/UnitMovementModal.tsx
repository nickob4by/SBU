import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  ArrowLeftRight,
  Calendar,
  Briefcase,
  User,
  Cpu,
  Zap,
  MapPin,
  FileText,
  CheckCircle2,
  Hash,
} from 'lucide-react';
import { IconBox } from '../common/IconBox';
import {
  ACTIVITY_TYPES,
  MovementActivityType,
  MovementStatus,
  UnitMovement,
  getActivityMeta,
} from '../../types/unitMovement';
import { BarangayItem } from '../../types/auth';
import { SearchableLocationSelect } from '../serviceMemos/SearchableLocationSelect';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';

export interface MovementFormPayload {
  movement_number: string;
  date: string;
  project_batch: string;
  barangay: string;
  account_name: string;
  account_no: string;
  unit_serial_no: string;
  pv_serial_no: string;
  activity_type: MovementActivityType;
  previous_location: string;
  new_location: string;
  personnel: string;
  status: MovementStatus;
  remarks: string;
}

interface UnitMovementModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: MovementFormPayload) => Promise<{ ok: boolean; error?: string }>;
  initialData?: UnitMovement | null;
  existingMovements: UnitMovement[];
  projectBatches: { id: string; name: string }[];
  barangays: BarangayItem[];
  personnelNames: string[];
  isAdmin: boolean;
}

const LOCATION_SUGGESTIONS = [
  'DASURECO SBU Main Warehouse',
  'DASURECO SBU Service Bay',
  'DASURECO SBU Repair Bench',
  'DASURECO Buffer Stockroom',
  'Malita Sub-Office Stockroom',
  'Matanao District Allocation',
];

export const UnitMovementModal: React.FC<UnitMovementModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  initialData,
  existingMovements,
  projectBatches,
  barangays,
  personnelNames,
  isAdmin,
}) => {
  const isEditing = !!initialData;

  const [movementNumber, setMovementNumber] = useState('');
  const [date, setDate] = useState('');
  const [projectBatch, setProjectBatch] = useState('');
  const [barangay, setBarangay] = useState('');
  const [accountName, setAccountName] = useState('');
  const [accountNo, setAccountNo] = useState('');
  const [unitSerialNo, setUnitSerialNo] = useState('');
  const [pvSerialNo, setPvSerialNo] = useState('');
  const [activityType, setActivityType] = useState<MovementActivityType>('Installation');
  const [previousLocation, setPreviousLocation] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [personnel, setPersonnel] = useState('');
  const [status, setStatus] = useState<MovementStatus>('Pending');
  const [remarks, setRemarks] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const generatedRefNumber = useMemo(() => {
    const maxNum = existingMovements.reduce((max, m) => {
      const match = m.movement_number.match(/UM-(\d+)/i);
      const parsed = match ? parseInt(match[1], 10) : 0;
      return Math.max(max, parsed);
    }, 0);
    return `UM-${String(Math.max(maxNum + 1, existingMovements.length + 1)).padStart(5, '0')}`;
  }, [existingMovements]);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setIsSaving(false);

    if (initialData) {
      setMovementNumber(initialData.movement_number);
      setDate(initialData.date);
      setProjectBatch(initialData.project_batch);
      setBarangay(initialData.barangay);
      setAccountName(initialData.account_name);
      setAccountNo(initialData.account_no);
      setUnitSerialNo(initialData.unit_serial_no);
      setPvSerialNo(initialData.pv_serial_no);
      setActivityType(initialData.activity_type);
      setPreviousLocation(initialData.previous_location);
      setNewLocation(initialData.new_location);
      setPersonnel(initialData.personnel);
      setStatus(initialData.status);
      setRemarks(initialData.remarks);
    } else {
      const today = new Date().toISOString().split('T')[0];
      setMovementNumber(generatedRefNumber);
      setDate(today);
      setProjectBatch(projectBatches[0]?.name || 'Window 1');
      setBarangay('');
      setAccountName('');
      setAccountNo('');
      setUnitSerialNo('');
      setPvSerialNo('');
      setActivityType('Installation');
      setPreviousLocation('');
      setNewLocation('');
      setPersonnel(personnelNames[0] || '');
      setStatus('Pending');
      setRemarks('');
    }
  }, [isOpen, initialData, generatedRefNumber, projectBatches, personnelNames]);

  useBodyScrollLock(isOpen);

  if (!isOpen) return null;

  const activeMeta = getActivityMeta(activityType);

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const checks: Array<[string, string]> = [
      ['Reference No.', movementNumber],
      ['Date', date],
      ['Project Batch', projectBatch],
      ['Barangay', barangay],
      ['Account Name', accountName],
      ['Account No.', accountNo],
      ['Unit Serial No.', unitSerialNo],
      ['PV Serial No.', pvSerialNo],
      ['Previous Location', previousLocation],
      ['New Location', newLocation],
      ['Personnel', personnel],
    ];

    for (const [label, val] of checks) {
      if (!val.trim()) {
        setError(`${label} is required and cannot be blank.`);
        return;
      }
    }

    const normalizedRef = movementNumber.trim().toLowerCase();
    const hasDuplicate = existingMovements.some(
      (m) =>
        m.id !== initialData?.id &&
        m.movement_number.trim().toLowerCase() === normalizedRef
    );
    if (hasDuplicate) {
      setError(`Reference No. "${movementNumber.trim()}" already exists.`);
      return;
    }

    setIsSaving(true);
    const res = await onSubmit({
      movement_number: movementNumber.trim(),
      date: date.trim(),
      project_batch: projectBatch.trim(),
      barangay: barangay.trim(),
      account_name: accountName.trim(),
      account_no: accountNo.trim(),
      unit_serial_no: unitSerialNo.trim(),
      pv_serial_no: pvSerialNo.trim(),
      activity_type: activityType,
      previous_location: previousLocation.trim(),
      new_location: newLocation.trim(),
      personnel: personnel.trim(),
      status: !isAdmin && status === 'Verified' ? 'Completed' : status,
      remarks: remarks.trim(),
    });
    setIsSaving(false);

    if (res.ok) {
      onClose();
    } else if (res.error) {
      setError(res.error);
    }
  };

  const personnelOptions = Array.from(
    new Set([...personnelNames, ...(initialData?.personnel ? [initialData.personnel] : [])])
  ).filter(Boolean);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 dark:bg-slate-950/70 overscroll-contain sbu-backdrop-enter">
      <div className="relative w-full max-h-modal sm:max-w-3xl bg-white dark:bg-slate-900 rounded-xl sm:rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden sbu-modal-enter">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-950/40 shrink-0">
          <div className="flex items-center gap-3">
            <IconBox variant="teal">
              <ArrowLeftRight className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
            <div>
              <h3 className="font-display text-lg sm:text-[20px] font-semibold tracking-[-0.015em] text-slate-900 dark:text-white">
                {isEditing ? `Edit Movement (${initialData?.movement_number})` : 'Log Unit Movement & Deployment'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Record installation, pull-out, replacement, transfer, relocation, or repair lifecycle events.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" strokeWidth={1.85} />
          </button>
        </div>

        {/* Scrollable Form */}
        <form id="unit-movement-form" onSubmit={handleFormSubmit} className="flex-1 overflow-y-auto overscroll-contain p-5 pb-6 space-y-4 scrollbar-thin">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Section 1: Movement & Classification */}
          <div className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/30 border border-slate-200/70 dark:border-slate-800 space-y-3">
            <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              1. Movement &amp; Classification
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Hash className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} />
                  Reference No. <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={movementNumber}
                  onChange={(e) => setMovementNumber(e.target.value)}
                  placeholder="UM-00001"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} />
                  Date <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} />
                  Project Batch <span className="text-rose-500">*</span>
                </label>
                <select
                  value={projectBatch}
                  onChange={(e) => setProjectBatch(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                >
                  {projectBatches.map((pb) => (
                    <option key={pb.id} value={pb.name}>
                      {pb.name}
                    </option>
                  ))}
                  {initialData?.project_batch &&
                    !projectBatches.some((p) => p.name === initialData.project_batch) && (
                      <option value={initialData.project_batch}>{initialData.project_batch}</option>
                    )}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} />
                  Barangay <span className="text-rose-500">*</span>
                </label>
                <SearchableLocationSelect
                  value={barangay}
                  onChange={setBarangay}
                  memoBarangays={[]}
                  allBarangays={barangays}
                  hasError={!barangay.trim() && !!error}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <ArrowLeftRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} />
                  Activity Type <span className="text-rose-500">*</span>
                </label>
                <select
                  value={activityType}
                  onChange={(e) => setActivityType(e.target.value as MovementActivityType)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                >
                  {ACTIVITY_TYPES.map((act) => (
                    <option key={act.value} value={act.value}>
                      {act.value}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {activeMeta.description}
                </p>
              </div>
            </div>
          </div>

          {/* Section 2: Account & Hardware Serials */}
          <div className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/30 border border-slate-200/70 dark:border-slate-800 space-y-3">
            <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              2. Account &amp; Hardware Serials
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} />
                  Account Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  placeholder="e.g. Mateo Villanueva"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Hash className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} />
                  Account No. <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={accountNo}
                  onChange={(e) => setAccountNo(e.target.value)}
                  placeholder="e.g. MCO-2025-1042"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} />
                  Unit Serial No. <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={unitSerialNo}
                  onChange={(e) => setUnitSerialNo(e.target.value)}
                  placeholder="e.g. SU-2026-8810"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} />
                  PV Serial No. <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={pvSerialNo}
                  onChange={(e) => setPvSerialNo(e.target.value)}
                  placeholder="e.g. PV-2026-4410"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Location Transfer & Assignment */}
          <div className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/30 border border-slate-200/70 dark:border-slate-800 space-y-3">
            <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              3. Location Transfer &amp; Assignment
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} />
                  Previous Location <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  list="movement-location-suggestions"
                  value={previousLocation}
                  onChange={(e) => setPreviousLocation(e.target.value)}
                  placeholder="Warehouse, barangay, or sitio"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} />
                  New Location <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  list="movement-location-suggestions"
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  placeholder="Destination barangay, purok, or bay"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                />
              </div>

              <datalist id="movement-location-suggestions">
                {LOCATION_SUGGESTIONS.map((loc) => (
                  <option key={loc} value={loc} />
                ))}
                {barangays.map((b) => (
                  <option key={b.id} value={b.name} />
                ))}
              </datalist>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} />
                  Personnel Responsible <span className="text-rose-500">*</span>
                </label>
                <select
                  value={personnel}
                  onChange={(e) => setPersonnel(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                >
                  <option value="" disabled>
                    Select personnel...
                  </option>
                  {personnelOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} />
                  Status <span className="text-rose-500">*</span>
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as MovementStatus)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                >
                  <option value="Pending">Pending</option>
                  <option value="Completed">Completed</option>
                  {isAdmin && <option value="Verified">Verified</option>}
                </select>
                {!isAdmin && (
                  <p className="text-[11px] text-slate-400">
                    Admin approval is required to mark a record as Verified.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Full-width Compact Remarks */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} />
              Remarks
            </label>
            <textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional movement context, condition notes, or reference ticket..."
              className="w-full p-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 resize-none"
            />
          </div>
        </form>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/40 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="unit-movement-form"
            disabled={isSaving}
            className={`min-h-[40px] px-5 rounded-xl text-xs font-semibold transition-colors ${
              isSaving
                ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                : 'bg-dasureco-teal hover:bg-dasureco-teal-dark dark:bg-teal-600 dark:hover:bg-teal-500 text-white shadow-xs cursor-pointer'
            }`}
          >
            {isSaving ? 'Saving...' : isEditing ? 'Save Changes' : 'Submit Entry'}
          </button>
        </div>
      </div>
    </div>
  );
};
