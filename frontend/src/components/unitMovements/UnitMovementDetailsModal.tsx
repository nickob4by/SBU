import React from 'react';
import {
  X,
  ArrowLeftRight,
  ArrowRight,
  Calendar,
  MapPin,
  Briefcase,
  User,
  Cpu,
  Zap,
  Pencil,
  CheckCircle2,
  ShieldCheck,
  Trash2,
  Lock,
  Printer,
} from 'lucide-react';
import { CopySerialButton } from '../common/CopySerialButton';
import { IconBox } from '../common/IconBox';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import {
  UnitMovement,
  getActivityMeta,
  MOVEMENT_STATUS_META,
} from '../../types/unitMovement';

interface UnitMovementDetailsModalProps {
  movement: UnitMovement | null;
  onClose: () => void;
  canEditRecord: boolean;
  isAdmin: boolean;
  onEdit: (m: UnitMovement) => void;
  onChangeStatus: (m: UnitMovement, status: 'Pending' | 'Completed' | 'Verified') => void;
  onDelete: (m: UnitMovement) => void;
  onPrint?: (m: UnitMovement) => void;
}

export const UnitMovementDetailsModal: React.FC<UnitMovementDetailsModalProps> = ({
  movement,
  onClose,
  canEditRecord,
  isAdmin,
  onEdit,
  onChangeStatus,
  onDelete,
  onPrint,
}) => {
  useBodyScrollLock(Boolean(movement));

  if (!movement) return null;

  const actMeta = getActivityMeta(movement.activity_type);
  const statusMeta = MOVEMENT_STATUS_META[movement.status] || MOVEMENT_STATUS_META.Pending;
  const isLockedForNonAdmin = !isAdmin && movement.status === 'Verified';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 dark:bg-slate-950/70 overscroll-contain sbu-backdrop-enter">
      <div className="relative w-full max-h-modal sm:max-w-2xl bg-white dark:bg-slate-900 rounded-xl sm:rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden sbu-modal-enter">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-950/40 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <IconBox variant="teal">
              <ArrowLeftRight className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm sm:text-base font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
                  {movement.movement_number}
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${actMeta.badgeClass}`}>
                  {movement.activity_type}
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusMeta.badgeClass}`}>
                  {statusMeta.label}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {actMeta.description}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" strokeWidth={1.85} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-4 scrollbar-thin text-xs">
          {isLockedForNonAdmin && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-medium">
              <Lock className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
              This movement is Verified and locked for non-admin editing.
            </div>
          )}

          {/* Location Transfer Card */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Location Transfer Path
            </span>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="flex-1 p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] font-semibold uppercase text-slate-400 block">
                  Previous Location
                </span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {movement.previous_location}
                </span>
              </div>
              <ArrowRight className="w-4 h-4 text-teal-500 shrink-0 hidden sm:block" strokeWidth={1.85} />
              <div className="flex-1 p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-teal-500/30">
                <span className="text-[10px] font-semibold uppercase text-teal-600 dark:text-teal-400 block">
                  New Location
                </span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {movement.new_location}
                </span>
              </div>
            </div>
          </div>

          {/* Account & Hardware Serial Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
              <span className="text-[10px] font-semibold uppercase text-slate-400 flex items-center gap-1">
                <User className="w-3.5 h-3.5" strokeWidth={2} /> Account Holder
              </span>
              <p className="font-bold text-slate-900 dark:text-white text-sm">
                {movement.account_name}
              </p>
              <p className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {movement.account_no}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
              <span className="text-[10px] font-semibold uppercase text-slate-400 flex items-center gap-1">
                <Cpu className="w-3.5 h-3.5" strokeWidth={2} /> Hardware Serial Numbers
              </span>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 inline-flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} />
                  Unit Serial:
                </span>
                <CopySerialButton
                  value={movement.unit_serial_no}
                  className="font-semibold text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 inline-flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} />
                  PV Serial:
                </span>
                <CopySerialButton
                  value={movement.pv_serial_no}
                  className="font-semibold text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* Dispatch Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
            <div>
              <span className="text-[10px] font-semibold uppercase text-slate-400 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} /> Date
              </span>
              <p className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200 mt-0.5">
                {movement.date}
              </p>
            </div>
            <div>
              <span className="text-[10px] font-semibold uppercase text-slate-400 flex items-center gap-1">
                <Briefcase className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} /> Batch
              </span>
              <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                {movement.project_batch}
              </p>
            </div>
            <div>
              <span className="text-[10px] font-semibold uppercase text-slate-400 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} /> Barangay
              </span>
              <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                {movement.barangay}
              </p>
            </div>
            <div>
              <span className="text-[10px] font-semibold uppercase text-slate-400 flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} /> Personnel
              </span>
              <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                {movement.personnel}
              </p>
            </div>
          </div>

          {/* Remarks */}
          <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
            <span className="text-[10px] font-semibold uppercase text-slate-400 block">
              Remarks / Field Notes
            </span>
            <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
              {movement.remarks || 'No remarks provided.'}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            {canEditRecord && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(movement);
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Pencil className="w-4 h-4" strokeWidth={1.85} /> Edit
              </button>
            )}
            <button
              type="button"
              onClick={() => (onPrint ? onPrint(movement) : window.print())}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/70 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" strokeWidth={1.85} /> Print Slip
            </button>
            {canEditRecord && movement.status === 'Pending' && (
              <button
                type="button"
                onClick={() => {
                  onChangeStatus(movement, 'Completed');
                  onClose();
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" strokeWidth={1.85} /> Mark Completed
              </button>
            )}
            {isAdmin && movement.status !== 'Verified' && (
              <button
                type="button"
                onClick={() => {
                  onChangeStatus(movement, 'Verified');
                  onClose();
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" strokeWidth={1.85} /> Mark Verified
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onDelete(movement);
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" strokeWidth={1.85} /> Delete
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
  );
};
