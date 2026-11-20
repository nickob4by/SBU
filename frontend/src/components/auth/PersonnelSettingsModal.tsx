import React, { useState, useRef, useLayoutEffect, useMemo } from 'react';
import {
  X,
  User,
  Shield,
  KeyRound,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Lock,
  Pencil,
  Check,
} from 'lucide-react';
import { PersonnelAccount, SYSTEM_MODULES } from '../../types/auth';
import { API_BASE } from '../../config/apiConfig';
import { authFetch } from '../../utils/authToken';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useNotification } from '../../context/NotificationContext';
import { IconBox } from '../common/IconBox';

interface PersonnelSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: PersonnelAccount;
  onPasswordChanged?: (newPassword: string) => void;
  onUserUpdated?: (updated: PersonnelAccount) => void;
}

interface PasswordStrengthInfo {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  barClass: string;
  textClass: string;
}

function getPasswordStrength(password: string): PasswordStrengthInfo {
  if (!password) {
    return { score: 0, label: '', barClass: 'bg-slate-200 dark:bg-slate-700', textClass: '' };
  }

  let score = 0;
  if (password.length >= 4) score += 1;
  if (password.length >= 8) score += 1;
  if ((/[a-z]/.test(password) && /[A-Z]/.test(password)) || (/[A-Za-z]/.test(password) && /\d/.test(password))) {
    score += 1;
  }
  if (/[^A-Za-z0-9]/.test(password) || (password.length >= 10 && /[A-Z]/.test(password) && /\d/.test(password))) {
    score += 1;
  }

  const clamped = Math.max(1, Math.min(4, score)) as 1 | 2 | 3 | 4;

  switch (clamped) {
    case 1:
      return {
        score: 1,
        label: 'Weak',
        barClass: 'bg-rose-500',
        textClass: 'text-rose-600 dark:text-rose-400',
      };
    case 2:
      return {
        score: 2,
        label: 'Fair',
        barClass: 'bg-amber-500',
        textClass: 'text-amber-600 dark:text-amber-400',
      };
    case 3:
      return {
        score: 3,
        label: 'Good',
        barClass: 'bg-teal-500',
        textClass: 'text-teal-700 dark:text-teal-400',
      };
    case 4:
      return {
        score: 4,
        label: 'Strong',
        barClass: 'bg-emerald-500',
        textClass: 'text-emerald-600 dark:text-emerald-400',
      };
  }
}

export const PersonnelSettingsModal: React.FC<PersonnelSettingsModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onPasswordChanged,
  onUserUpdated,
}) => {
  const notify = useNotification();
  const [activeTab, setActiveTab] = useState<'profile' | 'password'>('profile');

  // Inline contact editing state
  const [isEditingContact, setIsEditingContact] = useState(false);
  const [contactDraft, setContactDraft] = useState('');
  const [savingContact, setSavingContact] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);

  // Change password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Sliding underline bar measurement
  const profileTabRef = useRef<HTMLButtonElement>(null);
  const passwordTabRef = useRef<HTMLButtonElement>(null);
  const [tabIndicator, setTabIndicator] = useState({ left: 0, width: 0 });

  useBodyScrollLock(isOpen);

  useLayoutEffect(() => {
    if (!isOpen) return;
    const activeEl = activeTab === 'profile' ? profileTabRef.current : passwordTabRef.current;
    if (activeEl) {
      setTabIndicator({
        left: activeEl.offsetLeft,
        width: activeEl.offsetWidth,
      });
    }
  }, [activeTab, isOpen]);

  const strength = useMemo(() => getPasswordStrength(newPassword), [newPassword]);
  const hasConfirmInput = confirmPassword.length > 0;
  const passwordsMatch = hasConfirmInput && newPassword === confirmPassword;
  const isPasswordFormValid =
    currentPassword.length > 0 && newPassword.trim().length >= 8 && newPassword === confirmPassword;

  if (!isOpen) return null;

  const handleStartEditContact = () => {
    setContactDraft(currentUser.contact || '');
    setContactError(null);
    setIsEditingContact(true);
  };

  const handleCancelEditContact = () => {
    setIsEditingContact(false);
    setContactError(null);
  };

  const handleSaveContact = async () => {
    const trimmed = contactDraft.trim();
    if (!trimmed) {
      setContactError('Contact number cannot be empty.');
      return;
    }
    if (trimmed === (currentUser.contact || '').trim()) {
      setIsEditingContact(false);
      return;
    }

    setSavingContact(true);
    setContactError(null);
    try {
      const response = await authFetch(`${API_BASE}/api/auth/me`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contact: trimmed }),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.message || data?.error || 'Failed to update contact number.');
      }

      const updatedAccount: PersonnelAccount =
        data && data.id ? data : { ...currentUser, contact: trimmed };
      onUserUpdated?.(updatedAccount);
      setIsEditingContact(false);
      notify.success('Contact number updated.');
    } catch (err: any) {
      setContactError(err?.message || 'Unable to save contact number.');
    } finally {
      setSavingContact(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!currentPassword) {
      setError('Please enter your current password.');
      return;
    }
    if (newPassword.trim().length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setLoading(true);
    try {
      const response = await authFetch(`${API_BASE}/api/auth/change-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: currentUser.username,
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.message || data?.error || 'Failed to update password.');
      }

      setSuccess('Your password has been successfully updated!');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onPasswordChanged?.(newPassword);
    } catch (err: any) {
      setError(err.message || 'Error updating password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-slate-950/75 overscroll-contain sbu-backdrop-enter">
      <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden text-left flex flex-col max-h-modal sbu-modal-enter">
        {/* Modal Header */}
        <div className="p-5 pb-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <IconBox variant="teal">
              <User className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
            <div>
              <h2 className="font-display text-lg font-semibold tracking-[-0.015em] text-slate-900 dark:text-white">
                Personnel Account Settings
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Manage your profile credentials and security
              </p>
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

        {/* Tabs with Sliding Active Underline */}
        <div className="relative flex border-b border-slate-200 dark:border-slate-800 px-6 gap-6 bg-slate-50/70 dark:bg-slate-950/40 shrink-0">
          <button
            ref={profileTabRef}
            type="button"
            onClick={() => {
              setActiveTab('profile');
              setError(null);
              setSuccess(null);
            }}
            className={`py-3 text-sm font-medium transition-colors duration-200 flex items-center gap-2 cursor-pointer ${
              activeTab === 'profile'
                ? 'text-[#006784] dark:text-teal-400'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Shield className="w-4 h-4" strokeWidth={1.85} />
            <span>Profile &amp; Permissions</span>
          </button>
          <button
            ref={passwordTabRef}
            type="button"
            onClick={() => {
              setActiveTab('password');
              setError(null);
              setSuccess(null);
            }}
            className={`py-3 text-sm font-medium transition-colors duration-200 flex items-center gap-2 cursor-pointer ${
              activeTab === 'password'
                ? 'text-[#006784] dark:text-teal-400'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <KeyRound className="w-4 h-4" strokeWidth={1.85} />
            <span>Change Password</span>
          </button>

          {/* Animated Active Tab Underline */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-0 h-0.5 rounded-full bg-[#006784] dark:bg-teal-400 transition-[transform,width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              transform: `translateX(${tabIndicator.left}px)`,
              width: `${tabIndicator.width}px`,
            }}
          />
        </div>

        {/* Modal Body — fixed min-height keeps height steady when switching tabs */}
        <div className="p-6 overflow-y-auto overscroll-contain min-h-[385px] flex-1">
          {activeTab === 'profile' ? (
            <div className="space-y-5">
              {/* Profile Card */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Full Name
                  </span>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                    {currentUser.name}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Username
                  </span>
                  <p className="text-sm font-mono text-[#006784] dark:text-teal-400 font-semibold mt-0.5">
                    @{currentUser.username}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Personnel Type
                  </span>
                  <div className="mt-1">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-100 dark:bg-sky-900/40 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60">
                      {currentUser.personnel_type}
                    </span>
                  </div>
                </div>
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Contact Number
                  </span>
                  {isEditingContact ? (
                    <div className="mt-1 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={contactDraft}
                          onChange={(e) => setContactDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSaveContact();
                            } else if (e.key === 'Escape') {
                              handleCancelEditContact();
                            }
                          }}
                          autoFocus
                          disabled={savingContact}
                          placeholder="+63 9XX XXX XXXX"
                          className="w-full min-w-0 px-2.5 py-1 text-xs font-mono tabular-nums bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#006784]/25 focus:border-[#006784]"
                        />
                        <button
                          type="button"
                          onClick={handleSaveContact}
                          disabled={savingContact}
                          aria-label="Save contact number"
                          title="Save contact number"
                          className="p-1.5 rounded-lg bg-[#006784] hover:bg-[#004E64] text-white transition-colors shrink-0 disabled:opacity-50 cursor-pointer"
                        >
                          {savingContact ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={2} />
                          ) : (
                            <Check className="w-3.5 h-3.5" strokeWidth={2} />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelEditContact}
                          disabled={savingContact}
                          aria-label="Cancel contact edit"
                          title="Cancel"
                          className="p-1.5 rounded-lg bg-slate-200/80 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-600 dark:text-slate-200 transition-colors shrink-0 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" strokeWidth={2} />
                        </button>
                      </div>
                      {contactError && (
                        <p className="text-[11px] text-rose-600 dark:text-rose-400">{contactError}</p>
                      )}
                    </div>
                  ) : (
                    <div className="mt-0.5 flex items-center gap-1.5 group">
                      <p className="text-sm font-mono tabular-nums text-slate-700 dark:text-slate-200 truncate">
                        {currentUser.contact || 'None specified'}
                      </p>
                      <button
                        type="button"
                        onClick={handleStartEditContact}
                        aria-label="Edit contact number"
                        title="Edit contact number"
                        className="p-1 rounded-md text-slate-400 hover:text-[#006784] dark:hover:text-teal-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer shrink-0"
                      >
                        <Pencil className="w-3.5 h-3.5" strokeWidth={2} />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Authorized Sections */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-2 flex items-center justify-between gap-2">
                  <span>Authorized Sections &amp; Sub-Tabs</span>
                  <span className="text-[#006784] dark:text-teal-400 font-semibold normal-case tracking-normal tabular-nums">
                    {currentUser.is_admin
                      ? 'Full Admin Access'
                      : `${currentUser.allowed_subtabs.length} Permitted`}
                  </span>
                </h3>

                {currentUser.is_admin ? (
                  <div className="p-3.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800/50 flex items-center gap-3 text-teal-900 dark:text-teal-100 text-sm">
                    <Shield className="w-[18px] h-[18px] text-[#006784] dark:text-teal-400 shrink-0" strokeWidth={1.85} />
                    <div>
                      <p className="font-semibold">Full Cooperative Administrator Privileges</p>
                      <p className="text-xs text-teal-700 dark:text-teal-300/90 mt-0.5">
                        You have unrestricted access to all modules and the Administration panel.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {SYSTEM_MODULES.filter((m) =>
                      m.subtabs.some((s) => currentUser.allowed_subtabs.includes(s.id))
                    ).map((m) => {
                      const userSubtabs = m.subtabs.filter((s) =>
                        currentUser.allowed_subtabs.includes(s.id)
                      );
                      return (
                        <div
                          key={m.key}
                          className="p-3 rounded-lg border border-slate-200 dark:border-slate-700/70 bg-white dark:bg-slate-800/50 shadow-xs"
                        >
                          <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                            {m.name}
                          </p>
                          <div className="flex flex-wrap gap-1.5 mt-1.5">
                            {userSubtabs.map((s) => (
                              <span
                                key={s.id}
                                className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-[#006784] dark:bg-teal-400" />
                                {s.name}
                              </span>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              {error && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/50 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" strokeWidth={1.85} />
                  <span>{error}</span>
                </div>
              )}

              {success && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" strokeWidth={1.85} />
                  <span>{success}</span>
                </div>
              )}

              {/* Current Password */}
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Current Password
                </label>
                <div className="relative">
                  <input
                    type={showCurrent ? 'text' : 'password'}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                    placeholder="Enter existing password"
                    className="w-full px-3 py-2 pl-9 pr-10 text-sm bg-white dark:bg-slate-800/80 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-[#006784]/25 focus:border-[#006784] dark:focus:ring-teal-500/25 dark:focus:border-teal-400 outline-none transition-colors"
                  />
                  <Lock className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400 dark:text-slate-500" strokeWidth={2} />
                  <button
                    type="button"
                    onClick={() => setShowCurrent((prev) => !prev)}
                    aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showCurrent ? <EyeOff className="w-4 h-4" strokeWidth={1.85} /> : <Eye className="w-4 h-4" strokeWidth={1.85} />}
                  </button>
                </div>
              </div>

              {/* New Password */}
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  New Password
                </label>
                <div className="relative">
                  <input
                    type={showNew ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    placeholder="Minimum 4 characters"
                    className="w-full px-3 py-2 pl-9 pr-10 text-sm bg-white dark:bg-slate-800/80 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-[#006784]/25 focus:border-[#006784] dark:focus:ring-teal-500/25 dark:focus:border-teal-400 outline-none transition-colors"
                  />
                  <KeyRound className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400 dark:text-slate-500" strokeWidth={2} />
                  <button
                    type="button"
                    onClick={() => setShowNew((prev) => !prev)}
                    aria-label={showNew ? 'Hide new password' : 'Show new password'}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showNew ? <EyeOff className="w-4 h-4" strokeWidth={1.85} /> : <Eye className="w-4 h-4" strokeWidth={1.85} />}
                  </button>
                </div>

                {/* Slim 4-Segment Strength Bar */}
                <div className="mt-2 space-y-1">
                  <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
                    {[1, 2, 3, 4].map((level) => (
                      <div
                        key={level}
                        className={`h-1.5 rounded-full transition-colors duration-200 ${
                          strength.score >= level
                            ? strength.barClass
                            : 'bg-slate-200 dark:bg-slate-700/80'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-[11px] min-h-[16px]">
                    <span className="text-slate-400 dark:text-slate-500">
                      {newPassword.trim().length > 0 && newPassword.trim().length < 8
                        ? 'Use at least 8 characters'
                        : 'Use letters, numbers, or symbols'}
                    </span>
                    {strength.label && (
                      <span className={`font-semibold ${strength.textClass}`}>{strength.label}</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Confirm New Password */}
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Confirm New Password
                </label>
                <div className="relative">
                  <input
                    type={showConfirm ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    placeholder="Re-enter new password"
                    className={`w-full px-3 py-2 pl-9 pr-10 text-sm bg-white dark:bg-slate-800/80 text-slate-900 dark:text-white border rounded-xl focus:ring-2 outline-none transition-colors ${
                      hasConfirmInput && !passwordsMatch
                        ? 'border-rose-400 dark:border-rose-500/70 focus:ring-rose-500/20 focus:border-rose-500'
                        : 'border-slate-300 dark:border-slate-700 focus:ring-[#006784]/25 focus:border-[#006784] dark:focus:ring-teal-500/25 dark:focus:border-teal-400'
                    }`}
                  />
                  <KeyRound className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400 dark:text-slate-500" strokeWidth={2} />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((prev) => !prev)}
                    aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showConfirm ? <EyeOff className="w-4 h-4" strokeWidth={1.85} /> : <Eye className="w-4 h-4" strokeWidth={1.85} />}
                  </button>
                </div>

                {/* Live Password Match Feedback */}
                <div className="mt-1.5 min-h-[16px] text-xs font-medium">
                  {hasConfirmInput &&
                    (passwordsMatch ? (
                      <span className="inline-flex items-center gap-1 text-[#006784] dark:text-teal-400">
                        <Check className="w-3.5 h-3.5" strokeWidth={2} />
                        Passwords match
                      </span>
                    ) : (
                      <span className="text-rose-600 dark:text-rose-400">
                        Passwords do not match
                      </span>
                    ))}
                </div>
              </div>

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={!isPasswordFormValid || loading}
                  className={`w-full py-2.5 rounded-xl font-medium text-sm shadow-xs transition-[transform,opacity,background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] flex items-center justify-center gap-2 ${
                    !isPasswordFormValid || loading
                      ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                      : 'bg-[#006784] hover:bg-[#004E64] dark:bg-teal-600 dark:hover:bg-teal-500 text-white active:scale-[0.98] cursor-pointer'
                  }`}
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-current" strokeWidth={1.85} />
                      <span>Updating Password...</span>
                    </>
                  ) : (
                    'Update Password'
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
