import React from 'react';
import { ShieldAlert, X } from 'lucide-react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { IconBox } from '../common/IconBox';

interface ForgotPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ForgotPasswordModal: React.FC<ForgotPasswordModalProps> = ({ isOpen, onClose }) => {
  useBodyScrollLock(isOpen);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-slate-950/75 overscroll-contain sbu-backdrop-enter">
      <div className="relative w-full max-w-md max-h-modal overflow-y-auto overscroll-contain bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 text-left transition-colors sbu-modal-enter">
        <div className="p-6">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <IconBox variant="amber">
                <ShieldAlert className="w-[18px] h-[18px]" strokeWidth={1.85} />
              </IconBox>
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white tracking-tight">Forgot Password?</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">DASURECO SBU Security Protocol</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.85} />
            </button>
          </div>

          <div className="mt-5 p-4 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 leading-relaxed text-sm">
            Please contact your <strong className="text-teal-800 dark:text-teal-400 font-semibold">DASURECO SBU Administrator</strong> to reset your password.
          </div>

          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400 text-center">
            Your administrator can generate or assign a temporary password from the Personnel Directory.
          </p>

          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-dasureco-teal dark:hover:bg-dasureco-teal-dark text-white font-medium text-xs shadow-xs transition-colors cursor-pointer"
            >
              Understood
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
