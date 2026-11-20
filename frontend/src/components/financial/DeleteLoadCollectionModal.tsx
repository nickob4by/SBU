import React, { useState, useEffect } from 'react';
import { AlertTriangle, Loader2, Lock, Trash2, X } from 'lucide-react';
import { IconBox } from '../common/IconBox';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { LoadCollectionRecord, formatPhpCurrency } from '../../types/loadCollection';

interface DeleteLoadCollectionModalProps {
  record: LoadCollectionRecord | null;
  onClose: () => void;
  onConfirmDelete: (record: LoadCollectionRecord, adminPassword: string) => Promise<void>;
}

export const DeleteLoadCollectionModal: React.FC<DeleteLoadCollectionModalProps> = ({
  record,
  onClose,
  onConfirmDelete,
}) => {
  const [adminPassword, setAdminPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useBodyScrollLock(Boolean(record));

  useEffect(() => {
    if (record) {
      setAdminPassword('');
      setError(null);
      setSubmitting(false);
    }
  }, [record]);

  if (!record) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await onConfirmDelete(record, adminPassword.trim());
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
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-rose-50/50 dark:bg-rose-950/20">
          <div className="flex items-center gap-2.5">
            <IconBox variant="rose">
              <AlertTriangle className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
            <div>
              <span className="text-xs font-medium text-rose-600 dark:text-rose-400 block">
                Destructive Action
              </span>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Delete Load Collection
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.85} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-mono font-bold text-teal-600 dark:text-teal-400">
                {record.refNo}
              </span>
              <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                {formatPhpCurrency(record.amount)}
              </span>
            </div>
            <div className="font-semibold text-slate-900 dark:text-white">
              {record.siNumber} · {record.particulars}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {record.barangay} ({record.projectBatch}) · {record.datePaid}
            </div>
          </div>

          {error && (
            <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 font-medium">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="delete-lc-admin-pw"
              className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5 text-slate-400" strokeWidth={2} />
              Enter Admin Authorization Password
            </label>
            <input
              id="delete-lc-admin-pw"
              type="password"
              value={adminPassword}
              onChange={(e) => {
                setAdminPassword(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Enter admin password to confirm deletion"
              autoFocus
              className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500/40 focus:border-rose-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="min-h-[38px] px-4 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={adminPassword.trim() === '' || submitting}
              className="min-h-[38px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={2} />
              ) : (
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.85} />
              )}
              <span>{submitting ? 'Deleting...' : 'Confirm Delete'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
