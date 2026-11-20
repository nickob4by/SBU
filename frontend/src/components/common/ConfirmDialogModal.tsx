import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Trash2, Info, X } from 'lucide-react';
import { ConfirmOptions } from '../../context/NotificationContext';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { IconBox, IconBoxVariant } from './IconBox';

interface ConfirmDialogModalProps {
  isOpen: boolean;
  isAlertOnly: boolean;
  options: ConfirmOptions;
  onClose: () => void;
  onConfirm: () => void;
}

export const ConfirmDialogModal: React.FC<ConfirmDialogModalProps> = ({
  isOpen,
  isAlertOnly,
  options,
  onClose,
  onConfirm,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);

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
      onClose();
    };

    dialog.addEventListener('cancel', handleCancel);
    return () => {
      dialog.removeEventListener('cancel', handleCancel);
    };
  }, [onClose]);

  useBodyScrollLock(isOpen);

  if (!isOpen) return null;

  const variant = options.variant || 'danger';

  // Variant-specific styling configuration
  const config = {
    danger: {
      headerBg: 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-100 dark:border-rose-900/30',
      iconVariant: 'rose' as IconBoxVariant,
      pillText: 'Destructive Action',
      pillColor: 'text-rose-600 dark:text-rose-400',
      badgeBg: 'bg-rose-100 dark:bg-rose-900/40 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-800',
      confirmBtn: 'bg-rose-600 hover:bg-rose-700 text-white shadow-xs',
      icon: <Trash2 className="w-[18px] h-[18px]" strokeWidth={1.85} />,
    },
    warning: {
      headerBg: 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-100 dark:border-amber-900/30',
      iconVariant: 'amber' as IconBoxVariant,
      pillText: 'Attention Required',
      pillColor: 'text-amber-700 dark:text-amber-400',
      badgeBg: 'bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-800',
      confirmBtn: 'bg-amber-600 hover:bg-amber-700 text-white shadow-xs',
      icon: <AlertTriangle className="w-[18px] h-[18px]" strokeWidth={1.85} />,
    },
    info: {
      headerBg: 'bg-teal-50/70 dark:bg-teal-950/30 border-teal-100 dark:border-teal-900/30',
      iconVariant: 'teal' as IconBoxVariant,
      pillText: 'System Notice',
      pillColor: 'text-teal-700 dark:text-teal-300',
      badgeBg: 'bg-teal-100 dark:bg-teal-900/40 text-teal-900 dark:text-teal-200 border-teal-300 dark:border-teal-800',
      confirmBtn: 'bg-teal-700 hover:bg-teal-800 text-white shadow-xs',
      icon: <Info className="w-[18px] h-[18px]" strokeWidth={1.85} />,
    },
  }[variant];

  return createPortal(
    <dialog
      ref={dialogRef}
      aria-modal="true"
      aria-label={options.title}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="sbu-native-dialog w-full max-w-md z-[60]"
    >
      <div
        className="relative w-full bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden sbu-modal-enter text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className={`p-5 border-b flex items-center justify-between ${config.headerBg}`}>
          <div className="flex items-center gap-3">
            <IconBox variant={config.iconVariant}>{config.icon}</IconBox>
            <div>
              <span className={`text-xs font-medium block ${config.pillColor}`}>
                {config.pillText}
              </span>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {options.title}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.85} />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 space-y-4">
          {options.targetBadge && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 dark:text-slate-400">Target Item:</span>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-medium border ${config.badgeBg}`}
              >
                {options.targetBadge}
              </span>
            </div>
          )}

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
            {options.message}
          </p>

          {options.details && (
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-500 dark:text-slate-400">
              {options.details}
            </div>
          )}
        </div>

        {/* Modal Action Buttons */}
        <div className="p-4 bg-slate-50 dark:bg-slate-950/50 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-end gap-2.5">
          {!isAlertOnly && (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {options.cancelText || 'Cancel'}
            </button>
          )}

          <button
            type="button"
            autoFocus
            onClick={onConfirm}
            className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer ${config.confirmBtn}`}
          >
            {options.confirmText || (isAlertOnly ? 'Understood' : 'Confirm')}
          </button>
        </div>
      </div>
    </dialog>,
    document.body
  );
};
