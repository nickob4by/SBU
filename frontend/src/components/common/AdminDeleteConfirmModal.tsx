import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, AlertTriangle, Loader2, Lock, Trash2, X } from 'lucide-react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { IconBox } from './IconBox';

interface AdminDeleteConfirmModalProps {
  isOpen: boolean;
  title: string;
  targetBadge: string;
  subtitle?: string;
  warningMessage: string;
  confirmLabel?: string;
  onClose: () => void;
  onConfirmDelete: (adminPassword: string) => Promise<void>;
}

const AdminDeleteFormBody: React.FC<{
  headingId: string;
  title: string;
  targetBadge: string;
  subtitle?: string;
  warningMessage: string;
  confirmLabel: string;
  submitting: boolean;
  setSubmitting: (v: boolean) => void;
  onClose: () => void;
  onConfirmDelete: (adminPassword: string) => Promise<void>;
}> = ({
  headingId,
  title,
  targetBadge,
  subtitle,
  warningMessage,
  confirmLabel,
  submitting,
  setSubmitting,
  onClose,
  onConfirmDelete,
}) => {
  const pwInputId = useId();
  const [adminPassword, setAdminPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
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
      await onConfirmDelete(trimmed);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Invalid admin authorization password.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="p-5 border-b border-rose-100 dark:border-rose-900/30 flex items-center justify-between bg-rose-50/70 dark:bg-rose-950/30">
        <div className="flex items-center gap-3 min-w-0">
          <IconBox variant="rose">
            <AlertTriangle className="w-[18px] h-[18px]" strokeWidth={1.85} />
          </IconBox>
          <div className="min-w-0">
            <span className="text-xs font-medium text-rose-600 dark:text-rose-400 block">
              Admin Authorization Required
            </span>
            <h3
              id={headingId}
              className="text-sm font-semibold text-slate-900 dark:text-white truncate"
            >
              {title}
            </h3>
          </div>
        </div>
        <button
          type="button"
          disabled={submitting}
          onClick={onClose}
          aria-label="Close delete confirmation"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
        >
          <X className="w-4 h-4" strokeWidth={1.85} />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">Target Item:</span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-semibold border bg-rose-100 dark:bg-rose-900/40 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-800">
              {targetBadge}
            </span>
          </div>
          {subtitle && (
            <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {subtitle}
            </span>
          )}
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
          {warningMessage}
        </p>

        <div className="space-y-1.5">
          <label
            htmlFor={pwInputId}
            className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center justify-between gap-2"
          >
            <span className="flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-slate-400" strokeWidth={2} />
              Admin Authorization Password
            </span>
            <span className="text-[10px] text-slate-400">Required to delete</span>
          </label>
          <input
            id={pwInputId}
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
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              {error}
            </p>
          )}
        </div>

        <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800/80">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" />
            )}
            {confirmLabel}
          </button>
        </div>
      </form>
    </>
  );
};

export const AdminDeleteConfirmModal: React.FC<AdminDeleteConfirmModalProps> = ({
  isOpen,
  title,
  targetBadge,
  subtitle,
  warningMessage,
  confirmLabel = 'Delete Permanently',
  onClose,
  onConfirmDelete,
}) => {
  const headingId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleCancel = (e: Event) => {
      e.preventDefault();
      if (!submitting) onClose();
    };

    dialog.addEventListener('cancel', handleCancel);
    return () => {
      dialog.removeEventListener('cancel', handleCancel);
    };
  }, [onClose, submitting]);

  useBodyScrollLock(isOpen);

  if (!isOpen) return null;

  return createPortal(
    <dialog
      ref={dialogRef}
      aria-modal="true"
      aria-labelledby={headingId}
      onClick={(e) => {
        if (!submitting && e.target === dialogRef.current) onClose();
      }}
      className="sbu-native-dialog w-full max-w-md z-[60]"
    >
      <div
        className="relative w-full bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden sbu-modal-enter text-left"
        onClick={(e) => e.stopPropagation()}
      >
        <AdminDeleteFormBody
          key={targetBadge}
          headingId={headingId}
          title={title}
          targetBadge={targetBadge}
          subtitle={subtitle}
          warningMessage={warningMessage}
          confirmLabel={confirmLabel}
          submitting={submitting}
          setSubmitting={setSubmitting}
          onClose={onClose}
          onConfirmDelete={onConfirmDelete}
        />
      </div>
    </dialog>,
    document.body
  );
};
