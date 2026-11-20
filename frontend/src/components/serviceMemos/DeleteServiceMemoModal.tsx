import React, { useState, useEffect } from 'react';
import { AlertTriangle, Lock, X, Trash2, Building2, Briefcase, MapPin, HardHat, Calendar } from 'lucide-react';
import { ServiceMemo } from '../../types/serviceMemo';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { IconBox } from '../common/IconBox';

interface DeleteServiceMemoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmDelete: (memoId: string, adminPassword: string) => Promise<void> | void;
  memo: ServiceMemo | null;
}

export const DeleteServiceMemoModal: React.FC<DeleteServiceMemoModalProps> = ({
  isOpen,
  onClose,
  onConfirmDelete,
  memo,
}) => {
  const [adminPassword, setAdminPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      setAdminPassword('');
      setError(null);
      setSubmitting(false);
    }
  }, [isOpen]);

  useBodyScrollLock(isOpen && Boolean(memo));

  if (!isOpen || !memo) return null;

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const trimmed = adminPassword.trim();
    if (!trimmed) {
      setError('Admin authorization password is required.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onConfirmDelete(memo.id, trimmed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid admin authorization password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-slate-950/70 overscroll-contain sbu-backdrop-enter">
      <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden sbu-modal-enter">
        {/* Header */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-rose-50/50 dark:bg-rose-950/20">
          <div className="flex items-center gap-3">
            <IconBox variant="rose">
              <AlertTriangle className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
            <div>
              <span className="text-xs font-medium text-rose-600 dark:text-rose-400 block">
                Destructive Action
              </span>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Delete Service Memo
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" strokeWidth={1.85} />
          </button>
        </div>

        {/* Content Body */}
        <form onSubmit={handleDelete} className="p-6 space-y-4">
          {/* Target Ticket Details Card */}
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold text-teal-600 dark:text-teal-400">
                {memo.memo_number}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium ${
                  memo.memo_type === 'menba'
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25'
                    : 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/25'
                }`}
              >
                {memo.memo_type === 'menba' ? (
                  <>
                    <Briefcase className="w-3 h-3" strokeWidth={2} /> MENBA
                  </>
                ) : (
                  <>
                    <Building2 className="w-3 h-3" strokeWidth={2} /> DASURECO
                  </>
                )}
              </span>
            </div>

            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
              {memo.title}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-200/60 dark:border-slate-700/60">
              <div className="flex items-center gap-1">
                <HardHat className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} />
                <span className="truncate">{memo.assigned_personnel.join(', ') || 'Unassigned'}</span>
              </div>
              <div className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} />
                <span className="truncate">{memo.barangays.join(', ') || 'None'}</span>
              </div>
              <div className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} />
                <span>Created: {memo.date_created}</span>
              </div>
              <div className="text-right">
                <span className="font-mono font-medium text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 capitalize">
                  {memo.status}
                </span>
              </div>
            </div>
          </div>

          {/* Warning Notice */}
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-500/20 text-xs text-rose-700 dark:text-rose-300">
            Permanently deleting this ticket will remove it from all records, decrement unattended counters, and roll back any inspection findings from the barangay monitoring table.
          </div>

          {/* Admin Password Field */}
          <div className="space-y-1.5 pt-1">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" strokeWidth={2} /> Admin Authorization Password
              </span>
              <span className="text-[10px] text-slate-400 font-normal">Required to delete</span>
            </label>
            <input
              type="password"
              autoFocus
              value={adminPassword}
              onChange={(e) => {
                setAdminPassword(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Enter admin password to authorize"
              className="w-full px-3.5 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-rose-500"
            />
            {error && (
              <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={2} /> {error}
              </p>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={adminPassword.trim() === ''}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white shadow-xs transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" strokeWidth={1.85} /> Delete Permanently
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
