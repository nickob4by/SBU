import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Calendar,
  Clock,
  MapPin,
  HardHat,
  FileCheck2,
  CheckCircle2,
  Receipt,
  Camera,
  Printer,
  Pencil,
  Trash2,
  ZoomIn,
  ClipboardList,
  Lock,
} from 'lucide-react';
import { CopySerialButton } from '../common/CopySerialButton';
import { IconBox } from '../common/IconBox';
import {
  TableContainer,
  TableThead,
  TABLE_BODY_CLASS,
  getTableCellClass,
  getTableRowClass,
} from '../common/TableContainer';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import {
  ServiceMemo,
  ProofPhoto,
  FindingCategory,
  FINDING_CATEGORIES,
  getFindingMeta,
  formatInspectedItem,
  getAllMemoProofPhotos,
} from '../../types/serviceMemo';

interface ServiceMemoDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  memo: ServiceMemo | null;
  isAdmin?: boolean;
  onEditMemo?: (memo: ServiceMemo) => void;
  onAttendMemo?: (memo: ServiceMemo) => void;
  onDeleteMemo?: (memo: ServiceMemo) => void;
  onPrintMemo?: (memo: ServiceMemo) => void;
}

interface LightboxPhotoState {
  photo: ProofPhoto;
  ownerName: string;
  itemInspected: string;
  serialNumber: string;
  barangay: string;
}

export const ServiceMemoDetailsModal: React.FC<ServiceMemoDetailsModalProps> = ({
  isOpen,
  onClose,
  memo,
  isAdmin = false,
  onEditMemo,
  onAttendMemo,
  onDeleteMemo,
  onPrintMemo,
}) => {
  const [lightboxPhoto, setLightboxPhoto] = useState<LightboxPhotoState | null>(null);
  const [unitCategoryFilter, setUnitCategoryFilter] = useState<'all' | FindingCategory>('all');

  const unitFindings = useMemo(() => memo?.unit_findings ?? [], [memo]);

  const filteredUnits = useMemo(() => {
    if (unitCategoryFilter === 'all') return unitFindings;
    return unitFindings.filter((u) => u.finding_category === unitCategoryFilter);
  }, [unitFindings, unitCategoryFilter]);

  const photoMetaMap = useMemo(() => {
    const map = new Map<string, Omit<LightboxPhotoState, 'photo'>>();
    const fallbackBarangay = memo?.barangays?.join(', ') || '—';
    for (const u of unitFindings) {
      const meta: Omit<LightboxPhotoState, 'photo'> = {
        ownerName: u.owner_name || '—',
        itemInspected: formatInspectedItem(u.item_inspected, u.item_other_specify),
        serialNumber: u.serial_number || '—',
        barangay: u.location || fallbackBarangay,
      };
      for (const p of u.proof_photos || []) {
        map.set(p.id, meta);
      }
    }
    return map;
  }, [unitFindings, memo]);

  useEffect(() => {
    if (!lightboxPhoto) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxPhoto(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxPhoto]);

  useBodyScrollLock(isOpen && Boolean(memo));

  if (!isOpen || !memo) return null;

  const openLightbox = (photo: ProofPhoto, unitOverride?: {
    ownerName: string;
    itemInspected: string;
    serialNumber: string;
    barangay: string;
  }) => {
    const mapped = unitOverride ?? photoMetaMap.get(photo.id);
    setLightboxPhoto({
      photo,
      ownerName: mapped?.ownerName || 'Memo-Level Proof',
      itemInspected: mapped?.itemInspected || photo.label || 'Inspection Photo',
      serialNumber: mapped?.serialNumber || '—',
      barangay: mapped?.barangay || memo.barangays.join(', ') || '—',
    });
  };

  let turnaroundDays: number | null = null;
  if (memo.date_attended && memo.date_created) {
    const created = new Date(memo.date_created).getTime();
    const attended = new Date(memo.date_attended).getTime();
    turnaroundDays = Math.max(0, Math.round((attended - created) / (1000 * 60 * 60 * 24)));
  }

  const totalAccountedUnits =
    unitFindings.length > 0
      ? unitFindings.length
      : (memo.findings_operational || 0) +
        (memo.findings_tampered || 0) +
        (memo.findings_battery_replacement || 0) +
        (memo.findings_unit_replacement || 0) +
        (memo.findings_fire_damaged || 0) +
        (memo.findings_other || 0);

  const allPhotos = getAllMemoProofPhotos(memo);
  const isCompleted = memo.status === 'attended' || memo.status === 'paid';
  const isPaidAndDisbursed = memo.status === 'paid' || Boolean(memo.is_paid);
  const canOpenAttend =
    Boolean(onAttendMemo) && (isAdmin || !isCompleted || !isPaidAndDisbursed);

  const breakdownCounts: Record<FindingCategory, number> = {
    operational: memo.findings_operational || 0,
    tampered: memo.findings_tampered || 0,
    battery_replacement: memo.findings_battery_replacement || 0,
    unit_replacement: memo.findings_unit_replacement || 0,
    fire_damaged: memo.findings_fire_damaged || 0,
    other: memo.findings_other || 0,
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 dark:bg-slate-950/70 overscroll-contain sbu-backdrop-enter">
        <div className="relative w-full max-h-modal sm:max-w-4xl bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col sbu-modal-enter">
          {/* Header */}
          <div className="px-4 py-3.5 sm:px-5 sm:py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 flex items-start justify-between gap-3 shrink-0">
            <div className="flex items-start gap-3 min-w-0">
              <IconBox variant="teal" className="mt-0.5">
                <FileCheck2 className="w-[18px] h-[18px]" strokeWidth={1.85} />
              </IconBox>
              <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm sm:text-base font-semibold text-teal-600 dark:text-teal-400 tabular-nums">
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
                  className={`px-2 py-0.5 rounded-md text-[10px] font-medium capitalize ${
                    isCompleted
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                      : memo.status === 'in_progress'
                      ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {memo.status.replace('_', ' ')}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-medium capitalize ${
                    memo.priority === 'critical'
                      ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                      : memo.priority === 'high'
                      ? 'bg-orange-500/20 text-orange-700 dark:text-orange-300'
                      : memo.priority === 'medium'
                      ? 'bg-blue-500/20 text-blue-700 dark:text-blue-300'
                      : 'bg-slate-500/20 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {memo.priority} priority
                </span>
              </div>
              <h2 className="font-display text-lg sm:text-[20px] font-semibold tracking-[-0.015em] text-slate-900 dark:text-white mt-1.5 leading-snug">
                {memo.title}
              </h2>
              </div>
            </div>
            <button
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              aria-label="Close details"
            >
              <X className="w-5 h-5" strokeWidth={1.85} />
            </button>
          </div>

          {/* Content Body */}
          <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-3.5 min-w-0 scrollbar-thin">
            {/* Incident Narrative */}
            <div className="p-3 sm:p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 space-y-1.5">
              <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <FileCheck2 className="w-4 h-4 text-teal-600 dark:text-teal-400" strokeWidth={1.85} />
                Incident Narrative &amp; Context
              </h4>
              <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                {memo.incident_description || 'No detailed narrative provided.'}
              </p>
              {memo.nature_of_request && memo.nature_of_request.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {memo.nature_of_request.map((nature, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 rounded-md bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/20 text-[10px] font-semibold"
                    >
                      {nature}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Scope & Assignees Info Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3 sm:p-3.5 rounded-xl bg-white dark:bg-slate-800/30 border border-slate-200 dark:border-slate-800 space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-teal-600 dark:text-teal-400" strokeWidth={1.85} />
                  Target Project &amp; Barangays
                </h4>
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-slate-500">Project Batch:</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {memo.project_batch}
                    </span>
                  </div>
                  <div className="flex justify-between items-start gap-2">
                    <span className="text-slate-500 shrink-0">Barangays:</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200 text-right">
                      {memo.barangays.join(', ')}
                    </span>
                  </div>
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-slate-500">Units for Inspection:</span>
                    <span className="font-mono font-bold text-teal-600 dark:text-teal-400">
                      {memo.units_for_inspection} Units
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-3 sm:p-3.5 rounded-xl bg-white dark:bg-slate-800/30 border border-slate-200 dark:border-slate-800 space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <HardHat className="w-4 h-4 text-teal-600 dark:text-teal-400" strokeWidth={1.85} />
                  Assigned Team &amp; Timeline
                </h4>
                <div className="space-y-1.5 text-xs">
                  <div>
                    <span className="text-slate-500 block mb-1">Assigned Personnel:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {memo.assigned_personnel.map((person, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700/80 text-slate-800 dark:text-slate-200 text-[11px] font-bold border border-slate-200 dark:border-slate-600"
                        >
                          {person}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex justify-between items-center pt-1.5 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-slate-500 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" strokeWidth={2} /> Date Issued:
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                      {memo.date_created}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" strokeWidth={2} /> Date Attended:
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                      {memo.date_attended || 'Pending Completion'}
                    </span>
                  </div>
                  {turnaroundDays !== null && (
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">Turnaround Duration:</span>
                      <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {turnaroundDays} {turnaroundDays === 1 ? 'day' : 'days'}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Inspection Findings Breakdown */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-teal-400" strokeWidth={1.85} />
                  Recorded Unit Breakdown Findings
                </h4>
                <span className="text-xs font-mono font-medium text-slate-500 tabular-nums">
                  Accounted: {totalAccountedUnits} / {memo.units_for_inspection}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 text-center">
                {FINDING_CATEGORIES.map((cat) => {
                  const count = breakdownCounts[cat.key];
                  const isZero = count === 0;
                  return (
                    <div
                      key={cat.key}
                      className={`p-2.5 rounded-lg border transition-colors ${
                        isZero
                          ? 'bg-slate-50 dark:bg-slate-900/60 border-slate-200/60 dark:border-slate-800/70 text-slate-400 dark:text-slate-500'
                          : cat.tileClass
                      }`}
                    >
                      <p
                        className={`text-[10px] font-semibold ${
                          isZero ? 'text-slate-400 dark:text-slate-500' : cat.textClass
                        }`}
                      >
                        {cat.label}
                      </p>
                      <p
                        className={`text-lg font-semibold font-mono tabular-nums mt-0.5 ${
                          isZero
                            ? 'text-slate-400 dark:text-slate-500'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {count}
                      </p>
                    </div>
                  );
                })}
              </div>

              {memo.findings_notes && (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300 block mb-0.5">
                    Overall Summary Notes:
                  </span>
                  <p className="text-slate-600 dark:text-slate-400 italic">
                    &ldquo;{memo.findings_notes}&rdquo;
                  </p>
                </div>
              )}
            </div>

            {/* Logged Unit Inspections Table (Per-Unit Details) */}
            <div className="space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <ClipboardList className="w-4 h-4 text-teal-600 dark:text-teal-400" strokeWidth={1.85} />
                  Inspected Units Audit Log ({unitFindings.length} / {memo.units_for_inspection})
                </h4>

                {unitFindings.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => setUnitCategoryFilter('all')}
                      className={`px-2.5 py-1 rounded-md text-[10px] font-semibold cursor-pointer ${
                        unitCategoryFilter === 'all'
                          ? 'bg-teal-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      All ({unitFindings.length})
                    </button>
                    {FINDING_CATEGORIES.filter((c) => breakdownCounts[c.key] > 0).map((c) => (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => setUnitCategoryFilter(c.key)}
                        className={`px-2.5 py-1 rounded-md text-[10px] font-semibold cursor-pointer ${
                          unitCategoryFilter === c.key
                            ? 'bg-teal-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {c.shortLabel} ({breakdownCounts[c.key]})
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {unitFindings.length === 0 ? (
                <div className="p-5 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-400">
                  No per-unit inspection entries logged yet.
                </div>
              ) : (
                <>
                  {/* Mobile Cards (< md) */}
                  <div className="md:hidden space-y-2.5">
                    {filteredUnits.map((u, idx) => {
                      const meta = getFindingMeta(u.finding_category);
                      return (
                        <div
                          key={u.id}
                          className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 space-y-2 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-mono text-slate-400">#{idx + 1}</span>
                                <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${meta.badgeClass}`}>
                                  {meta.label}
                                </span>
                              </div>
                              <p className="font-semibold text-slate-900 dark:text-white mt-1">
                                {u.owner_name}
                              </p>
                            </div>
                            {u.proof_photos[0] && (
                              <button
                                type="button"
                                onClick={() =>
                                  openLightbox(u.proof_photos[0], {
                                    ownerName: u.owner_name,
                                    itemInspected: formatInspectedItem(
                                      u.item_inspected,
                                      u.item_other_specify
                                    ),
                                    serialNumber: u.serial_number,
                                    barangay: u.location || memo.barangays.join(', '),
                                  })
                                }
                                className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0 cursor-pointer"
                              >
                                <img
                                  src={u.proof_photos[0].photo_url}
                                  alt="Unit proof"
                                  className="w-12 h-12 object-cover"
                                />
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                            <div>
                              <span className="text-slate-400">Item: </span>
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                {formatInspectedItem(u.item_inspected, u.item_other_specify)}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400">SN: </span>
                              <CopySerialButton
                                value={u.serial_number}
                                className="font-semibold text-slate-800 dark:text-slate-200"
                              />
                            </div>
                            <div className="col-span-2 text-slate-600 dark:text-slate-300">
                              Location: {u.location}
                            </div>
                          </div>
                          <p className="italic text-slate-600 dark:text-slate-400">
                            &ldquo;{u.remarks}&rdquo;
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Table (md+) */}
                  <TableContainer wrapperClassName="hidden md:block" noVerticalScroll>
                    <table className="w-full text-left text-xs">
                      <TableThead>
                        <tr>
                          <th className="py-2 px-3">Finding</th>
                          <th className="py-2 px-3">Owner</th>
                          <th className="py-2 px-3">Item Inspected</th>
                          <th className="py-2 px-3">Serial #</th>
                          <th className="py-2 px-3">Location</th>
                          <th className="py-2 px-3">Proof</th>
                          <th className="py-2 px-3">Remarks</th>
                        </tr>
                      </TableThead>
                      <tbody className={TABLE_BODY_CLASS}>
                        {filteredUnits.map((u) => {
                          const meta = getFindingMeta(u.finding_category);
                          const cellClass = getTableCellClass({ selected: false });
                          return (
                            <tr key={u.id} className={getTableRowClass(false)}>
                              <td className={`py-2 px-3 whitespace-nowrap ${cellClass}`}>
                                <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${meta.badgeClass}`}>
                                  {meta.label}
                                </span>
                              </td>
                              <td className={`py-2 px-3 font-semibold text-slate-800 dark:text-slate-200 ${cellClass}`}>
                                {u.owner_name}
                              </td>
                              <td className={`py-2 px-3 ${cellClass}`}>
                                {formatInspectedItem(u.item_inspected, u.item_other_specify)}
                              </td>
                              <td className={`py-2 px-3 whitespace-nowrap ${cellClass}`}>
                                <CopySerialButton value={u.serial_number} />
                              </td>
                              <td className={`py-2 px-3 ${cellClass}`}>{u.location}</td>
                              <td className={`py-2 px-3 ${cellClass}`}>
                                <div className="flex items-center gap-1">
                                  {u.proof_photos.map((p) => (
                                    <button
                                      key={p.id}
                                      type="button"
                                      onClick={() =>
                                        openLightbox(p, {
                                          ownerName: u.owner_name,
                                          itemInspected: formatInspectedItem(
                                            u.item_inspected,
                                            u.item_other_specify
                                          ),
                                          serialNumber: u.serial_number,
                                          barangay: u.location || memo.barangays.join(', '),
                                        })
                                      }
                                      className="relative group rounded overflow-hidden border border-slate-200 dark:border-slate-700 cursor-pointer"
                                      title="View full photo"
                                    >
                                      <img
                                        src={p.photo_url}
                                        alt={p.label}
                                        className="w-8 h-8 object-cover"
                                      />
                                      <span className="absolute inset-0 bg-slate-950/35 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white">
                                        <ZoomIn className="w-3 h-3" strokeWidth={2} />
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              </td>
                              <td className={`py-2 px-3 max-w-xs text-slate-600 dark:text-slate-400 ${cellClass}`}>
                                {u.remarks}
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

            {/* Proof Photos Gallery */}
            {allPhotos.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-teal-600 dark:text-teal-400" strokeWidth={1.85} />
                  All Proof of Inspection Photos ({allPhotos.length})
                </h4>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                  {allPhotos.map((photo) => (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => openLightbox(photo)}
                      className="text-left group relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 cursor-pointer shadow-xs hover:shadow-md transition-[transform,opacity,background-color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    >
                      <div className="aspect-[4/3] w-full overflow-hidden bg-slate-900 flex items-center justify-center relative">
                        <img
                          src={photo.photo_url}
                          alt={photo.label}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-slate-950/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <span className="p-1.5 rounded-full bg-white/90 text-slate-900 shadow">
                            <ZoomIn className="w-3.5 h-3.5" strokeWidth={2} />
                          </span>
                        </div>
                      </div>
                      <div className="p-1.5 bg-white dark:bg-slate-900">
                        <p className="text-[10.5px] font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {photo.label}
                        </p>
                        <p className="text-[9.5px] text-slate-400 font-mono truncate">{photo.timestamp}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* MENBA Payment Details (if applicable) */}
            {memo.memo_type === 'menba' && (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                  <Receipt className="w-4 h-4" strokeWidth={1.85} />
                  MENBA Contractor Billing Settlement
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
                  <div>
                    <span className="text-slate-500 block">Contractor Fee:</span>
                    <span className="font-mono font-bold text-amber-700 dark:text-amber-300 text-sm">
                      ₱
                      {(memo.contractor_fee || 0).toLocaleString('en-US', {
                        minimumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Voucher / OR #:</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      {memo.contractor_receipt_no || 'Unassigned'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Payment Status:</span>
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase mt-0.5 ${
                        memo.is_paid
                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {memo.is_paid ? 'Paid & Disbursed' : 'Pending Billing'}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="px-4 py-3 sm:px-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && onEditMemo && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEditMemo(memo);
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Pencil className="w-4 h-4" strokeWidth={1.85} />
                  Edit
                </button>
              )}

              <button
                type="button"
                onClick={() => (onPrintMemo ? onPrintMemo(memo) : window.print())}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/70 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" strokeWidth={1.85} />
                Print Slip
              </button>

              {canOpenAttend && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onAttendMemo?.(memo);
                  }}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                >
                  {isCompleted ? (
                    <Pencil className="w-3.5 h-3.5" strokeWidth={1.85} />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" strokeWidth={1.85} />
                  )}
                  {isCompleted
                    ? 'Edit Findings'
                    : memo.status === 'in_progress'
                    ? 'Continue Inspection'
                    : 'Record Attendance'}
                </button>
              )}

              {!isAdmin && isCompleted && isPaidAndDisbursed && (
                <span className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-slate-500" strokeWidth={2} />
                  Locked — Disbursed
                </span>
              )}

              {isAdmin && onDeleteMemo && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onDeleteMemo(memo);
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" strokeWidth={1.85} />
                  Delete
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] px-4 rounded-xl bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300/80 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer ml-auto"
            >
              Close
            </button>
          </div>
        </div>
      </div>

      {/* Full-Screen Photo Lightbox Portal */}
      {lightboxPhoto &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Inspection photo proof lightbox"
            className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6 bg-slate-900/50 dark:bg-slate-950/80 backdrop-blur-xs overscroll-contain sbu-backdrop-enter"
            onClick={() => setLightboxPhoto(null)}
          >
            <div
              className="relative max-w-4xl w-full max-h-[92dvh] bg-white dark:bg-slate-900 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col sbu-modal-enter"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900 flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-semibold text-teal-600 dark:text-teal-400">
                      {memo.memo_number}
                    </span>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {lightboxPhoto.ownerName}
                    </h4>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {lightboxPhoto.itemInspected} • SN:{' '}
                    <span className="font-mono text-slate-700 dark:text-slate-200">
                      {lightboxPhoto.serialNumber}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLightboxPhoto(null)}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  aria-label="Close photo lightbox"
                >
                  <X className="w-5 h-5" strokeWidth={1.85} />
                </button>
              </div>

              <div className="p-3 sm:p-5 flex-1 flex items-center justify-center overflow-auto overscroll-contain bg-slate-100 dark:bg-slate-950 min-h-[240px]">
                <img
                  src={lightboxPhoto.photo.photo_url}
                  alt={`${lightboxPhoto.ownerName} — ${lightboxPhoto.itemInspected}`}
                  className="max-h-[68dvh] max-w-full w-auto object-contain rounded-lg shadow-sm"
                />
              </div>

              <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/95 grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs shrink-0">
                <div className="min-w-0">
                  <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                    Owner
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white truncate block">
                    {lightboxPhoto.ownerName}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                    Item Inspected
                  </span>
                  <span className="font-semibold text-slate-700 dark:text-slate-200 truncate block">
                    {lightboxPhoto.itemInspected}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                    Serial #
                  </span>
                  <span className="font-mono font-semibold text-teal-700 dark:text-teal-300 truncate block">
                    {lightboxPhoto.serialNumber}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                    Barangay
                  </span>
                  <span className="font-semibold text-slate-700 dark:text-slate-200 truncate block">
                    {lightboxPhoto.barangay}
                  </span>
                </div>
                <div className="min-w-0 col-span-2 sm:col-span-1">
                  <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                    Captured
                  </span>
                  <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums truncate block">
                    {lightboxPhoto.photo.timestamp}
                  </span>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
