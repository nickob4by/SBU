import React, { useState, useEffect } from 'react';
import {
  X,
  UserPlus,
  Shield,
  KeyRound,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  SlidersHorizontal,
} from 'lucide-react';
import {
  PersonnelAccount,
  PersonnelType,
  SYSTEM_MODULES,
  ALL_SUBTAB_IDS,
} from '../../types/auth';
import { API_BASE } from '../../config/apiConfig';
import { authFetch } from '../../utils/authToken';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { IconBox } from '../common/IconBox';

interface CreatePersonnelModalProps {
  isOpen: boolean;
  onClose: () => void;
  personnelTypes: PersonnelType[];
  editingPersonnel: PersonnelAccount | null;
  onSaveSuccess: (saved: PersonnelAccount) => void;
}

const ACCOUNT_INPUT_CLASS =
  'w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:ring-1 focus:ring-teal-600 focus:border-teal-600 dark:focus:ring-teal-500 dark:focus:border-teal-500 outline-none transition-colors';

export const CreatePersonnelModal: React.FC<CreatePersonnelModalProps> = ({
  isOpen,
  onClose,
  personnelTypes,
  editingPersonnel,
  onSaveSuccess,
}) => {
  const isEdit = !!editingPersonnel;

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [personnelType, setPersonnelType] = useState('');
  const [contact, setContact] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSecretary, setIsSecretary] = useState(false);
  const [allowedSubtabs, setAllowedSubtabs] = useState<string[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (editingPersonnel) {
      const subtabs = editingPersonnel.allowed_subtabs || [];
      setName(editingPersonnel.name);
      setUsername(editingPersonnel.username);
      setPassword('');
      setPersonnelType(editingPersonnel.personnel_type);
      setContact(editingPersonnel.contact || '');
      setIsAdmin(editingPersonnel.is_admin);
      setIsSecretary(
        Boolean(editingPersonnel.is_secretary) || subtabs.includes('general-calendar-secretary')
      );
      setAllowedSubtabs(subtabs);
    } else {
      setName('');
      setUsername('');
      setPassword('');
      setPersonnelType(personnelTypes[0]?.name || 'DASURECO Field Coordinator');
      setContact('');
      setIsAdmin(false);
      setIsSecretary(false);
      setAllowedSubtabs(['tech-my-memos', 'general-calendar', 'general-my-tasks']);
    }
    setError(null);
  }, [editingPersonnel, personnelTypes, isOpen]);

  useBodyScrollLock(isOpen);

  if (!isOpen) return null;

  const handleGeneratePassword = () => {
    const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789!#';
    let res = '';
    for (let i = 0; i < 8; i++) {
      res += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setPassword(res);
  };

  const handleToggleSubtab = (subtabId: string) => {
    setAllowedSubtabs((prev) => {
      if (prev.includes(subtabId)) {
        return prev.filter(
          (id) =>
            id !== subtabId &&
            !(subtabId === 'tech-movements' && id === 'tech-movements-edit') &&
            !(subtabId === 'tech-barangay' && id === 'tech-barangay-edit') &&
            !(subtabId === 'tech-tagging' && id === 'tech-tagging-edit') &&
            !(subtabId === 'fin-load-collection' && id === 'fin-load-collection-edit') &&
            !(subtabId === 'req-travel-allowance' && id === 'req-travel-allowance-approve') &&
            !(
              subtabId === 'general-calendar' &&
              (id === 'general-calendar-edit' ||
                id === 'general-deliverables-edit' ||
                id === 'general-calendar-secretary')
            )
        );
      }
      return [...prev, subtabId];
    });
  };

  const handleToggleSecretary = () => {
    setIsSecretary((prevSec) => {
      const next = !prevSec;
      setAllowedSubtabs((prev) => {
        const cleaned = prev.filter((id) => id !== 'general-calendar-secretary');
        return next ? [...cleaned, 'general-calendar-secretary'] : cleaned;
      });
      return next;
    });
  };

  const handleSetSubtabEditPermission = (
    baseSubtab:
      | 'tech-movements'
      | 'tech-barangay'
      | 'tech-tagging'
      | 'fin-load-collection'
      | 'req-travel-allowance'
      | 'general-calendar',
    editFlag:
      | 'tech-movements-edit'
      | 'tech-barangay-edit'
      | 'tech-tagging-edit'
      | 'fin-load-collection-edit'
      | 'req-travel-allowance-approve'
      | 'general-calendar-edit',
    mode: 'view' | 'edit'
  ) => {
    setAllowedSubtabs((prev) => {
      const base = prev.includes(baseSubtab) ? prev : [...prev, baseSubtab];
      if (mode === 'edit') {
        return base.includes(editFlag) ? base : [...base, editFlag];
      }
      return base.filter(
        (id) =>
          id !== editFlag &&
          !(editFlag === 'general-calendar-edit' && id === 'general-deliverables-edit')
      );
    });
  };

  const handleToggleModuleAll = (moduleSubtabs: string[]) => {
    const allSelected = moduleSubtabs.every((id) => allowedSubtabs.includes(id));
    if (allSelected) {
      setAllowedSubtabs((prev) =>
        prev.filter(
          (id) =>
            !moduleSubtabs.includes(id) &&
            !(moduleSubtabs.includes('tech-movements') && id === 'tech-movements-edit') &&
            !(moduleSubtabs.includes('tech-barangay') && id === 'tech-barangay-edit') &&
            !(moduleSubtabs.includes('tech-tagging') && id === 'tech-tagging-edit') &&
            !(moduleSubtabs.includes('fin-load-collection') && id === 'fin-load-collection-edit') &&
            !(moduleSubtabs.includes('req-travel-allowance') && id === 'req-travel-allowance-approve') &&
            !(
              moduleSubtabs.includes('general-calendar') &&
              (id === 'general-calendar-edit' || id === 'general-deliverables-edit')
            )
        )
      );
    } else {
      setAllowedSubtabs((prev) => Array.from(new Set([...prev, ...moduleSubtabs])));
    }
  };

  // Quick preset shortcuts
  const applyPreset = (preset: 'all' | 'technical' | 'finance' | 'contractor' | 'clear') => {
    if (preset === 'all') {
      setAllowedSubtabs([
        ...ALL_SUBTAB_IDS,
        'tech-movements-edit',
        'tech-barangay-edit',
        'tech-tagging-edit',
        'fin-load-collection-edit',
        'req-travel-allowance-approve',
        'general-calendar-edit',
        'general-calendar-secretary',
      ]);
      setIsAdmin(true);
      setIsSecretary(true);
    } else if (preset === 'technical') {
      const techModule = SYSTEM_MODULES.find((m) => m.key === 'technical');
      setAllowedSubtabs(
        techModule
          ? [
              ...techModule.subtabs.map((s) => s.id),
              'tech-movements-edit',
              'tech-barangay-edit',
              'tech-tagging-edit',
              'general-calendar',
              'general-my-tasks',
            ]
          : []
      );
      setIsAdmin(false);
      setIsSecretary(false);
    } else if (preset === 'finance') {
      const finModule = SYSTEM_MODULES.find((m) => m.key === 'financial');
      setAllowedSubtabs(
        finModule
          ? [
              ...finModule.subtabs.map((s) => s.id),
              'fin-load-collection-edit',
              'general-calendar',
              'general-my-tasks',
            ]
          : []
      );
      setIsAdmin(false);
      setIsSecretary(false);
    } else if (preset === 'contractor') {
      setAllowedSubtabs(['tech-my-memos', 'general-calendar', 'general-my-tasks']);
      setIsAdmin(false);
      setIsSecretary(false);
    } else if (preset === 'clear') {
      setAllowedSubtabs([]);
      setIsAdmin(false);
      setIsSecretary(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !username.trim()) {
      setError('Name and username are required.');
      return;
    }
    if (!isEdit && !password.trim()) {
      setError('Password is required for new personnel accounts.');
      return;
    }
    if (password.trim() && password.trim().length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const url = isEdit
        ? `${API_BASE}/api/admin/personnel/${editingPersonnel.id}`
        : `${API_BASE}/api/admin/personnel`;

      const method = isEdit ? 'PUT' : 'POST';

      const normalizedSubtabs = Array.from(
        new Set(
          isSecretary
            ? [...allowedSubtabs, 'general-calendar-secretary']
            : allowedSubtabs.filter((id) => id !== 'general-calendar-secretary')
        )
      );

      const bodyPayload: any = {
        name: name.trim(),
        username: username.trim(),
        personnel_type: personnelType,
        contact: contact.trim(),
        allowed_subtabs: normalizedSubtabs,
        is_admin: isAdmin,
        is_secretary: isSecretary,
      };

      if (!isEdit) {
        bodyPayload.password = password.trim();
      } else if (password.trim()) {
        bodyPayload.password = password.trim();
      }

      const response = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.message || data?.error || 'Failed to save personnel account.');
      }

      onSaveSuccess(data);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error occurred while saving account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-slate-950/75 overscroll-contain sbu-backdrop-enter">
      <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden text-left flex flex-col max-h-modal sbu-modal-enter">
        {/* Header */}
        <div className="p-5 pb-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 shrink-0">
          <div className="flex items-center gap-3">
            <IconBox variant="teal">
              <UserPlus className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {isEdit ? 'Edit Personnel Account & Permissions' : 'Create New Personnel Account'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Configure role, credentials, and granular section visibility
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

        {/* Body Form */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto overscroll-contain space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" strokeWidth={1.85} />
              <span>{error}</span>
            </div>
          )}

          {/* Basic Account Info Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Engr. Roberto Sison"
                className={ACCOUNT_INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Personnel Type / Role *
              </label>
              <select
                value={personnelType}
                onChange={(e) => setPersonnelType(e.target.value)}
                className={`${ACCOUNT_INPUT_CLASS} font-medium`}
              >
                {personnelTypes.map((pt) => (
                  <option
                    key={pt.id}
                    value={pt.name}
                    className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  >
                    {pt.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Username *{' '}
                {isEdit && (
                  <span className="text-slate-400 dark:text-slate-500 font-normal">
                    (Immutable)
                  </span>
                )}
              </label>
              <input
                type="text"
                required
                disabled={isEdit}
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                placeholder="e.g. engr.sison"
                className={`${ACCOUNT_INPUT_CLASS} font-mono disabled:bg-slate-100 dark:disabled:bg-slate-800/60 disabled:text-slate-500 dark:disabled:text-slate-400 disabled:cursor-not-allowed`}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {isEdit ? 'New Password (Optional)' : 'Password *'}
                </label>
                <button
                  type="button"
                  onClick={handleGeneratePassword}
                  className="text-xs text-teal-700 dark:text-teal-400 hover:text-teal-900 dark:hover:text-teal-300 font-medium flex items-center gap-1 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" strokeWidth={2} />
                  <span>Generate</span>
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isEdit ? 'Leave blank to keep current' : 'Enter password'}
                  className={`${ACCOUNT_INPUT_CLASS} pr-10 font-mono`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" strokeWidth={1.85} /> : <Eye className="w-4 h-4" strokeWidth={1.85} />}
                </button>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Contact Number
              </label>
              <input
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="Contact number (optional)"
                className={ACCOUNT_INPUT_CLASS}
              />
            </div>
          </div>

          {/* Administrator Privilege Toggle */}
          <div className="p-3.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/50 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Shield className="w-[18px] h-[18px] text-amber-600 dark:text-amber-400 shrink-0" strokeWidth={1.85} />
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">Grant Administrator Privileges</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Enables access to the Administration section and unrestricted module views.
                </p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={isAdmin}
                onChange={(e) => {
                  setIsAdmin(e.target.checked);
                  if (e.target.checked) {
                    setAllowedSubtabs(ALL_SUBTAB_IDS);
                  }
                }}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 dark:after:border-slate-600 after:border after:rounded-full after:h-5 after:w-5 after:transition-transform after:duration-200 after:ease-[cubic-bezier(0.22,1,0.36,1)] transition-colors duration-200 peer-checked:bg-amber-600 dark:peer-checked:bg-amber-500"></div>
            </label>
          </div>

          {/* Granular Sub-Tab Permissions Matrix */}
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" strokeWidth={2} />
                  <span>Sub-Tab Section Permissions</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Select the specific sections and sub-tabs this personnel is authorized to view.
                </p>
              </div>

              {/* Quick Presets */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => applyPreset('all')}
                  className="px-2 py-1 text-[11px] rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium border border-slate-200/70 dark:border-slate-700 transition-colors cursor-pointer"
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('technical')}
                  className="px-2 py-1 text-[11px] rounded bg-teal-50 dark:bg-teal-950/40 hover:bg-teal-100 dark:hover:bg-teal-900/50 text-teal-800 dark:text-teal-300 font-medium border border-teal-200 dark:border-teal-800/70 transition-colors cursor-pointer"
                >
                  Tech Only
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('contractor')}
                  className="px-2 py-1 text-[11px] rounded bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/50 text-sky-800 dark:text-sky-300 font-medium border border-sky-200 dark:border-sky-800/70 transition-colors cursor-pointer"
                >
                  Contractor Lead
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('clear')}
                  className="px-2 py-1 text-[11px] rounded bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 font-medium border border-rose-200 dark:border-rose-800/70 transition-colors cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="space-y-3.5 border border-slate-200 dark:border-slate-800 rounded-xl p-3 bg-slate-50/50 dark:bg-slate-950/40">
              {SYSTEM_MODULES.map((module) => {
                const moduleSubtabIds = module.subtabs.map((s) => s.id);
                const allChecked = moduleSubtabIds.every((id) => allowedSubtabs.includes(id));

                return (
                  <div key={module.key} className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-3 shadow-2xs">
                    {/* Module Title & Select All */}
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800 mb-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">{module.name}</span>
                        <span className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                          {module.badge}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleModuleAll(moduleSubtabIds)}
                        className="text-[11px] text-teal-700 dark:text-teal-400 hover:text-teal-900 dark:hover:text-teal-300 font-semibold cursor-pointer"
                      >
                        {allChecked ? 'Deselect All' : 'Select All'}
                      </button>
                    </div>

                    {/* Sub-tab Checkboxes */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {module.subtabs.map((subtab) => {
                        const isChecked = allowedSubtabs.includes(subtab.id);
                        const isMovementsCard = subtab.id === 'tech-movements';
                        const isVisitsCard = subtab.id === 'tech-barangay';
                        const isTaggingCard = subtab.id === 'tech-tagging';
                        const isLoadCollectionCard = subtab.id === 'fin-load-collection';
                        const isTravelAllowanceCard = subtab.id === 'req-travel-allowance';
                        const isCalendarCard = subtab.id === 'general-calendar';
                        const isMyTasksCard = subtab.id === 'general-my-tasks';
                        const isAlwaysAllPersonnel = isCalendarCard || isMyTasksCard;
                        const hasRoleToggle =
                          isMovementsCard ||
                          isVisitsCard ||
                          isTaggingCard ||
                          isLoadCollectionCard ||
                          isTravelAllowanceCard ||
                          isCalendarCard;
                        const editFlag = isMovementsCard
                          ? 'tech-movements-edit'
                          : isVisitsCard
                          ? 'tech-barangay-edit'
                          : isTaggingCard
                          ? 'tech-tagging-edit'
                          : isLoadCollectionCard
                          ? 'fin-load-collection-edit'
                          : isCalendarCard
                          ? 'general-calendar-edit'
                          : 'req-travel-allowance-approve';
                        const baseSubtab = isMovementsCard
                          ? 'tech-movements'
                          : isVisitsCard
                          ? 'tech-barangay'
                          : isTaggingCard
                          ? 'tech-tagging'
                          : isLoadCollectionCard
                          ? 'fin-load-collection'
                          : isCalendarCard
                          ? 'general-calendar'
                          : 'req-travel-allowance';
                        const canEditSubtab =
                          allowedSubtabs.includes(editFlag) ||
                          (isCalendarCard && allowedSubtabs.includes('general-deliverables-edit'));
                        const cardChecked = isChecked || isAlwaysAllPersonnel;

                        return (
                          <div
                            key={subtab.id}
                            className={`p-2 rounded-lg border text-xs transition-[background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                              cardChecked
                                ? 'bg-teal-50/40 dark:bg-teal-950/35 border-teal-300 dark:border-teal-700/80 text-slate-900 dark:text-white font-medium'
                                : 'bg-white dark:bg-slate-900/70 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                            }`}
                          >
                            <label className="flex items-start gap-2.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={cardChecked}
                                disabled={isAlwaysAllPersonnel}
                                onChange={() => handleToggleSubtab(subtab.id)}
                                className="mt-0.5 w-3.5 h-3.5 rounded text-teal-700 accent-teal-600 dark:accent-teal-500 focus:ring-0 focus:ring-offset-0 cursor-pointer disabled:opacity-70"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="font-semibold text-xs leading-tight">
                                  {subtab.name}
                                  {isAlwaysAllPersonnel && (
                                    <span className="ml-1.5 text-[10px] font-medium text-teal-700 dark:text-teal-400">
                                      (All Personnel)
                                    </span>
                                  )}
                                </p>
                                <p className="text-[10px] text-slate-400 dark:text-slate-400 line-clamp-1">{subtab.description}</p>
                              </div>
                            </label>

                            {hasRoleToggle && cardChecked && !isAdmin && (
                              <div className="mt-2 pt-2 border-t border-teal-200/70 dark:border-teal-800/50 pl-6 space-y-1.5">
                                <div className="flex flex-wrap items-center justify-between gap-1.5">
                                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                    Role Access:
                                  </span>
                                  <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSetSubtabEditPermission(baseSubtab, editFlag, 'view')
                                      }
                                      className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-colors cursor-pointer ${
                                        !canEditSubtab
                                          ? 'bg-slate-800 dark:bg-slate-700 text-white'
                                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                                      }`}
                                    >
                                      {isTravelAllowanceCard ? 'Requester' : 'View Only'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSetSubtabEditPermission(baseSubtab, editFlag, 'edit')
                                      }
                                      className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-colors cursor-pointer ${
                                        canEditSubtab
                                          ? 'bg-teal-700 dark:bg-teal-600 text-white'
                                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                                      }`}
                                    >
                                      {isMovementsCard
                                        ? 'Can Input & Update'
                                        : isVisitsCard
                                        ? 'Can Encode'
                                        : isTaggingCard
                                        ? 'Can Upload & Tag'
                                        : isLoadCollectionCard
                                        ? 'Can Input'
                                        : isCalendarCard
                                        ? 'Create & Edit Events'
                                        : 'Approver'}
                                    </button>
                                  </div>
                                </div>

                                {isCalendarCard && (
                                  <label className="flex items-center justify-between gap-2 pt-1.5 border-t border-teal-200/50 dark:border-teal-800/40 cursor-pointer">
                                    <span className="text-[10px] font-semibold text-teal-900 dark:text-teal-300">
                                      Secretary Role (Assign Personnel Tasks)
                                    </span>
                                    <input
                                      type="checkbox"
                                      checked={isSecretary}
                                      onChange={handleToggleSecretary}
                                      className="w-3.5 h-3.5 rounded text-teal-700 accent-teal-600 dark:accent-teal-500 focus:ring-0 focus:ring-offset-0 cursor-pointer"
                                    />
                                  </label>
                                )}
                              </div>
                            )}

                            {hasRoleToggle && cardChecked && isAdmin && (
                              <div className="mt-1.5 pl-6 text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                                {isMovementsCard
                                  ? 'Admin Full Access (Input, Verify & Delete)'
                                  : isVisitsCard
                                  ? 'Admin Full Access (Encode, Edit & Delete)'
                                  : isTaggingCard
                                  ? 'Admin Full Access (Upload & Re-Tag)'
                                  : isLoadCollectionCard
                                  ? 'Admin Full Access (Input, Edit & Delete)'
                                  : isCalendarCard
                                  ? 'Admin Full Access (Calendar Events & Task Assignments)'
                                  : 'Admin Approver (Others’ Requests Only)'}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Action buttons */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2.5">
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
              className="px-5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-medium text-xs shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin text-white" strokeWidth={1.85} /> : null}
              <span>{isEdit ? 'Save Changes' : 'Create Personnel Account'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
