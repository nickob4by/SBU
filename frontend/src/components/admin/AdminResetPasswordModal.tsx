import React, { useState } from 'react';
import { X, KeyRound, Copy, Check, RefreshCw, Loader2, AlertCircle } from 'lucide-react';
import { PersonnelAccount } from '../../types/auth';
import { API_BASE } from '../../config/apiConfig';
import { authFetch } from '../../utils/authToken';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { IconBox } from '../common/IconBox';

interface AdminResetPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  personnel: PersonnelAccount | null;
  onPasswordResetSuccess: (id: string) => void;
}

export const AdminResetPasswordModal: React.FC<AdminResetPasswordModalProps> = ({
  isOpen,
  onClose,
  personnel,
  onPasswordResetSuccess,
}) => {
  const [newPassword, setNewPassword] = useState('');
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useBodyScrollLock(isOpen && Boolean(personnel));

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
    const trimmed = newPassword.trim();
    if (!trimmed) {
      setError('Please provide a new password.');
      return;
    }
    if (trimmed.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await authFetch(
        `${API_BASE}/api/admin/personnel/${personnel.id}/reset-password`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ new_password: trimmed }),
        }
      );

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.message || data?.error || 'Failed to reset password.');
      }

      onPasswordResetSuccess(personnel.id);
      setNewPassword('');
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error occurred while resetting password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-slate-950/75 overscroll-contain sbu-backdrop-enter">
      <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden text-left sbu-modal-enter">
        <div className="p-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <IconBox variant="amber">
                <KeyRound className="w-[18px] h-[18px]" strokeWidth={1.85} />
              </IconBox>
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">Reset Personnel Password</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Administrator Credential Override</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.85} />
            </button>
          </div>

          <div className="my-4 p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80">
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Target Personnel:</p>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{personnel.name}</p>
            <p className="text-xs font-mono text-teal-700 dark:text-teal-400">@{personnel.username} ({personnel.personnel_type})</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" strokeWidth={1.85} />
                <span>{error}</span>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  New Assigned Password
                </label>
                <button
                  type="button"
                  onClick={generateRandomPassword}
                  className="text-xs text-teal-700 dark:text-teal-400 hover:text-teal-900 dark:hover:text-teal-300 font-medium flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" strokeWidth={2} />
                  <span>Generate</span>
                </button>
              </div>
              <div className="relative flex items-center">
                <input
                  type="text"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  className="w-full px-3 py-2 pr-20 font-mono text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg focus:ring-1 focus:ring-amber-500 focus:border-amber-500 outline-none transition-colors"
                />
                <button
                  type="button"
                  onClick={handleCopy}
                  className="absolute right-1.5 px-2.5 py-1.5 rounded-md bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer"
                  title="Copy password to clipboard"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={2} />
                  ) : (
                    <Copy className="w-3.5 h-3.5" strokeWidth={2} />
                  )}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Copy and communicate this temporary password directly to the personnel.
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex gap-2 justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 dark:bg-amber-600 dark:hover:bg-amber-500 text-white font-medium text-xs shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin text-white" strokeWidth={1.85} /> : null}
                <span>Confirm & Reset Password</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
