import React, { useState } from 'react';
import { X, KeyRound, Copy, Check, RefreshCw, Loader2, AlertCircle } from 'lucide-react';
import { PersonnelAccount } from '../../types/auth';
import { API_BASE } from '../../config/apiConfig';

interface AdminResetPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  personnel: PersonnelAccount | null;
  onPasswordResetSuccess: (id: string, newPass: string) => void;
}

export const AdminResetPasswordModal: React.FC<AdminResetPasswordModalProps> = ({
  isOpen,
  onClose,
  personnel,
  onPasswordResetSuccess,
}) => {
  const [newPassword, setNewPassword] = useState('Dasureco2026!');
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !personnel) return null;

  const generateRandomPassword = () => {
    const words = ['Sol', 'Grid', 'Power', 'Dasureco', 'Volt', 'Amp'];
    const word = words[Math.floor(Math.random() * words.length)];
    const num = Math.floor(1000 + Math.random() * 9000);
    setNewPassword(`${word}${num}!`);
    setCopied(false);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(newPassword);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword.trim()) {
      setError('Please provide a new password.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `${API_BASE}/api/admin/personnel/${personnel.id}/reset-password`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ new_password: newPassword.trim() }),
        }
      );

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error || 'Failed to reset password.');
      }

      onPasswordResetSuccess(personnel.id, newPassword.trim());
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error occurred while resetting password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-md bg-white rounded-xl shadow-xl border border-slate-200 overflow-hidden text-left">
        <div className="p-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shadow-xs">
                <KeyRound size={20} />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900">Reset Personnel Password</h3>
                <p className="text-xs text-slate-500 font-medium">Administrator Credential Override</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
            >
              <X size={18} />
            </button>
          </div>

          <div className="my-4 p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <p className="text-xs text-slate-500 font-medium">Target Personnel:</p>
            <p className="text-sm font-semibold text-slate-800">{personnel.name}</p>
            <p className="text-xs font-mono text-teal-700">@{personnel.username} ({personnel.personnel_type})</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle size={16} className="shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-slate-700">
                  New Assigned Password
                </label>
                <button
                  type="button"
                  onClick={generateRandomPassword}
                  className="text-xs text-teal-700 hover:text-teal-900 font-medium flex items-center gap-1"
                >
                  <RefreshCw size={12} />
                  <span>Generate</span>
                </button>
              </div>
              <div className="relative flex items-center">
                <input
                  type="text"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  className="w-full px-3 py-2 pr-20 font-mono text-sm border border-slate-300 rounded-lg focus:ring-1 focus:ring-amber-500 focus:border-amber-500 outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopy}
                  className="absolute right-1.5 px-2.5 py-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium flex items-center gap-1 transition-colors"
                  title="Copy password to clipboard"
                >
                  {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Copy and communicate this temporary password directly to the personnel.
              </p>
            </div>

            <div className="pt-3 flex gap-2 justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-medium text-xs shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
              >
                {loading ? <Loader2 size={14} className="animate-spin text-white" /> : null}
                <span>Confirm & Reset Password</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
