import React, { useState, useEffect } from 'react';
import { AlertTriangle, Lock, X, Trash2, Building2, Briefcase, MapPin, Users, Calendar } from 'lucide-react';
import { ServiceMemo } from '../../types/serviceMemo';

interface DeleteServiceMemoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmDelete: (memoId: string) => void;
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

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      setAdminPassword('');
      setError(null);
    }
  }, [isOpen]);

  if (!isOpen || !memo) return null;

  const handleDelete = (e: React.FormEvent) => {
    e.preventDefault();
    // Validate password (accepts "admin" for now, establishing the architecture for future admin auth)
    if (adminPassword.trim() === 'admin') {
      onConfirmDelete(memo.id);
      onClose();
    } else {
      setError('Invalid admin password. Enter "admin" to authorize deletion.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
      <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-rose-50/50 dark:bg-rose-950/20">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
              <AlertTriangle size={18} />
            </div>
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
            <X size={16} />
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
                    <Briefcase size={10} /> MENBA
                  </>
                ) : (
                  <>
                    <Building2 size={10} /> DASURECO
                  </>
                )}
              </span>
            </div>

            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
              {memo.title}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-200/60 dark:border-slate-700/60">
              <div className="flex items-center gap-1">
                <Users size={12} className="text-slate-400" />
                <span className="truncate">{memo.assigned_personnel.join(', ') || 'Unassigned'}</span>
              </div>
              <div className="flex items-center gap-1">
                <MapPin size={12} className="text-amber-500 shrink-0" />
                <span className="truncate">{memo.barangays.join(', ') || 'None'}</span>
              </div>
              <div className="flex items-center gap-1">
                <Calendar size={12} className="text-slate-400" />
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
                <Lock size={12} className="text-slate-400" /> Admin Authorization Password
              </span>
              <span className="text-[10px] text-slate-400 font-normal">Default: <code className="font-mono">admin</code></span>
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
                <AlertTriangle size={12} /> {error}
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
              <Trash2 size={13} /> Delete Permanently
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
