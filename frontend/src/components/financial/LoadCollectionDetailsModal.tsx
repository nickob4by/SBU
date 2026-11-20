import React from 'react';
import {
  X,
  Wallet,
  Calendar,
  MapPin,
  Briefcase,
  UserCheck,
  Receipt,
  FileText,
  User,
  Clock,
  Pencil,
  Trash2,
} from 'lucide-react';
import { IconBox } from '../common/IconBox';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import {
  LoadCollectionRecord,
  formatPhpCurrency,
  getParticularsMeta,
} from '../../types/loadCollection';

interface LoadCollectionDetailsModalProps {
  record: LoadCollectionRecord | null;
  onClose: () => void;
  canInput: boolean;
  onEdit: (rec: LoadCollectionRecord) => void;
  onDelete: (rec: LoadCollectionRecord) => void;
}

export const LoadCollectionDetailsModal: React.FC<LoadCollectionDetailsModalProps> = ({
  record,
  onClose,
  canInput,
  onEdit,
  onDelete,
}) => {
  useBodyScrollLock(Boolean(record));

  if (!record) return null;

  const partMeta = getParticularsMeta(record.particulars);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 dark:bg-slate-950/70 overscroll-contain sbu-backdrop-enter">
      <div className="relative w-full max-h-modal sm:max-w-2xl bg-white dark:bg-slate-900 rounded-xl sm:rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden sbu-modal-enter">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-950/40 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <IconBox variant="teal">
              <Wallet className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm sm:text-base font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
                  {record.refNo}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${partMeta.badgeClass}`}
                >
                  {record.particulars}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {partMeta.description}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" strokeWidth={1.85} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-4 scrollbar-thin text-xs">
          {/* Amount & Receipt Summary Card */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                Collected Amount
              </span>
              <p className="font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {formatPhpCurrency(record.amount)}
              </p>
            </div>
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Receipt className="w-3 h-3" strokeWidth={2} /> SI Number
              </span>
              <p className="font-mono text-sm font-bold text-teal-700 dark:text-teal-300 tabular-nums mt-0.5">
                {record.siNumber}
              </p>
            </div>
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <FileText className="w-3 h-3" strokeWidth={2} /> Load Reference
              </span>
              <p className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                {record.loadReference || '—'}
              </p>
            </div>
          </div>

          {/* Batch, Barangay, Agent & Date Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div>
              <span className="text-[10px] font-semibold uppercase text-slate-400 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={2} /> Date Paid
              </span>
              <p className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200 mt-0.5">
                {record.datePaid}
              </p>
            </div>
            <div>
              <span className="text-[10px] font-semibold uppercase text-slate-400 flex items-center gap-1">
                <Briefcase className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={2} /> Batch
              </span>
              <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                {record.projectBatch}
              </p>
            </div>
            <div>
              <span className="text-[10px] font-semibold uppercase text-slate-400 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={2} /> Barangay
              </span>
              <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                {record.barangay}
              </p>
            </div>
            <div>
              <span className="text-[10px] font-semibold uppercase text-slate-400 flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={2} /> Agent Code
              </span>
              <p className="font-mono font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                {record.agentCode}
              </p>
            </div>
          </div>

          {/* Remarks */}
          <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
            <span className="text-[10px] font-semibold uppercase text-slate-400 block">
              Remarks / Notes
            </span>
            <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
              {record.remarks || 'No remarks provided.'}
            </p>
          </div>

          {/* Audit / Encoding Attribution */}
          <div className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-slate-400" strokeWidth={2} />
              Encoded by{' '}
              <strong className="text-slate-800 dark:text-slate-200">{record.encodedBy}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
              <Clock className="w-3.5 h-3.5 text-slate-400" strokeWidth={2} />
              {record.createdAt}
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            {canInput && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEdit(record);
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Pencil className="w-4 h-4" strokeWidth={1.85} /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onDelete(record);
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" strokeWidth={1.85} /> Delete
                </button>
              </>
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
