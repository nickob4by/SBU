import React from 'react';
import { ShieldAlert, X } from 'lucide-react';

interface ForgotPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ForgotPasswordModal: React.FC<ForgotPasswordModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-md bg-white rounded-xl shadow-xl border border-slate-200 overflow-hidden text-left">
        <div className="p-6">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shadow-xs">
                <ShieldAlert size={20} />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900 tracking-tight">Forgot Password?</h3>
                <p className="text-xs text-slate-500 font-medium">DASURECO SBU Security Protocol</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
            >
              <X size={18} />
            </button>
          </div>

          <div className="mt-5 p-4 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 leading-relaxed text-sm">
            Please contact your <strong className="text-teal-800 font-semibold">DASURECO SBU Administrator</strong> to reset your password.
          </div>

          <p className="mt-3 text-xs text-slate-500 text-center">
            Your administrator can generate or assign a temporary password from the Personnel Directory.
          </p>

          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-medium text-xs shadow-xs transition-colors cursor-pointer"
            >
              Understood
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
