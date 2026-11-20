import React, { useEffect } from 'react';
import { CheckCircle2, XCircle, AlertTriangle, Info, X } from 'lucide-react';
import { ToastItem, ToastType } from '../../context/NotificationContext';

interface ToastContainerProps {
  toasts: ToastItem[];
  onRemove: (id: string) => void;
}

const ToastCard: React.FC<{
  toast: ToastItem;
  onClose: () => void;
}> = ({ toast, onClose }) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      onClose();
    }, toast.duration || 3500);

    return () => clearTimeout(timer);
  }, [toast, onClose]);

  const config: Record<
    ToastType,
    {
      cardBg: string;
      border: string;
      icon: React.ReactNode;
      titleColor: string;
    }
  > = {
    success: {
      cardBg: 'bg-white dark:bg-slate-900',
      border: 'border-emerald-500/30 dark:border-emerald-500/20',
      icon: <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" strokeWidth={1.85} />,
      titleColor: 'text-emerald-800 dark:text-emerald-300',
    },
    error: {
      cardBg: 'bg-white dark:bg-slate-900',
      border: 'border-rose-500/30 dark:border-rose-500/20',
      icon: <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" strokeWidth={1.85} />,
      titleColor: 'text-rose-800 dark:text-rose-300',
    },
    warning: {
      cardBg: 'bg-white dark:bg-slate-900',
      border: 'border-amber-500/30 dark:border-amber-500/20',
      icon: <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" strokeWidth={1.85} />,
      titleColor: 'text-amber-800 dark:text-amber-300',
    },
    info: {
      cardBg: 'bg-white dark:bg-slate-900',
      border: 'border-teal-500/30 dark:border-teal-500/20',
      icon: <Info className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" strokeWidth={1.85} />,
      titleColor: 'text-teal-800 dark:text-teal-300',
    },
  };

  const current = config[toast.type];

  return (
    <div
      role="status"
      className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-xl border shadow-lg transition-opacity duration-150 ${current.cardBg} ${current.border}`}
    >
      <div className="pt-0.5">{current.icon}</div>
      <div className="flex-1 min-w-0 pr-1">
        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 leading-snug">
          {toast.message}
        </p>
      </div>
      <button
        onClick={onClose}
        className="p-1 -mr-1 -mt-0.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
      >
        <X className="w-3.5 h-3.5" strokeWidth={2} />
      </button>
    </div>
  );
};

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onRemove }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-5 right-5 z-[100] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none">
      {toasts.map((toast) => (
        <ToastCard key={toast.id} toast={toast} onClose={() => onRemove(toast.id)} />
      ))}
    </div>
  );
};
