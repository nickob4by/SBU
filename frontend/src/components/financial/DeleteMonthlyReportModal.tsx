import React, { useState, useEffect, useRef } from 'react';
import { AlertTriangle, Lock, X, Trash2, Calendar, FileText } from 'lucide-react';
import { MonthlyReport, formatPhp } from '../../types/monthlyReport';
import { IconBox } from '../common/IconBox';

interface DeleteMonthlyReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmDelete: (reportId: string, adminPassword: string) => Promise<void>;
  report: MonthlyReport | null;
}

export const DeleteMonthlyReportModal: React.FC<DeleteMonthlyReportModalProps> = ({
  isOpen,
  onClose,
  onConfirmDelete,
  report,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [adminPassword, setAdminPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && report) {
      setAdminPassword('');
      setError(null);
      setSubmitting(false);
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen, report]);

  const handleDialogClose = () => {
    if (!submitting) {
      onClose();
    }
  };

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!report || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await onConfirmDelete(report.id, adminPassword.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid admin password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="delete-monthly-report-title"
      onCancel={(e) => {
        if (submitting) e.preventDefault();
      }}
      onClose={handleDialogClose}
      className="m-auto w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-0 text-slate-900 dark:text-slate-100 sbu-modal-enter"
    >
      {report && (
        <>
          <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-rose-50/60 dark:bg-rose-950/20">
            <div className="flex items-center gap-3">
              <IconBox variant="rose">
                <AlertTriangle className="w-[18px] h-[18px]" strokeWidth={1.85} />
              </IconBox>
              <div>
                <span className="text-xs font-medium text-rose-600 dark:text-rose-400 block">
                  Destructive Action
                </span>
                <h3
                  id="delete-monthly-report-title"
                  className="text-sm font-semibold text-slate-900 dark:text-white"
                >
                  Delete Monthly Financial Report
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.85} />
            </button>
          </div>

          <form onSubmit={handleDelete} className="p-6 space-y-4">
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-[#006784] dark:text-teal-400">
                  {report.id}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                  <Calendar className="w-3 h-3" /> {report.period}
                </span>
              </div>
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                {report.label}
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1.5 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-200/70 dark:border-slate-700/70">
                <div>
                  Net Margin:{' '}
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {formatPhp(report.performance.net_margin.actual)}
                  </span>
                </div>
                <div className="text-right">
                  Assets:{' '}
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {formatPhp(report.position.total_assets, false)}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-500/20 text-xs text-rose-700 dark:text-rose-300">
              Deleting this monthly report permanently removes its statements, subsidiary ledgers, and any synced Institutional Meeting Minutes for {report.label}.
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="delete-report-admin-pw"
                className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center justify-between"
              >
                <span className="flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-slate-400" strokeWidth={2} />
                  Admin Authorization Password
                </span>
                <span className="text-[10px] text-slate-400">Required to delete</span>
              </label>
              <input
                id="delete-report-admin-pw"
                type="password"
                autoFocus
                value={adminPassword}
                onChange={(e) => {
                  setAdminPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Enter admin password to authorize deletion"
                className="w-full px-3.5 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-rose-500"
              />
              {error && (
                <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {error}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={adminPassword.trim() === '' || submitting}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white shadow-xs transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" strokeWidth={1.85} />
                {submitting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </form>
        </>
      )}
    </dialog>
  );
};
