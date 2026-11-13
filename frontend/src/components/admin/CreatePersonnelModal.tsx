import React, { useState, useEffect } from 'react';
import {
  X,
  UserPlus,
  Shield,
  KeyRound,
  Eye,
  EyeOff,
  Check,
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

interface CreatePersonnelModalProps {
  isOpen: boolean;
  onClose: () => void;
  personnelTypes: PersonnelType[];
  editingPersonnel: PersonnelAccount | null;
  onSaveSuccess: (saved: PersonnelAccount) => void;
}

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
  const [allowedSubtabs, setAllowedSubtabs] = useState<string[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (editingPersonnel) {
      setName(editingPersonnel.name);
      setUsername(editingPersonnel.username);
      setPassword('');
      setPersonnelType(editingPersonnel.personnel_type);
      setContact(editingPersonnel.contact || '');
      setIsAdmin(editingPersonnel.is_admin);
      setAllowedSubtabs(editingPersonnel.allowed_subtabs || []);
    } else {
      setName('');
      setUsername('');
      setPassword('pass123');
      setPersonnelType(personnelTypes[0]?.name || 'DASURECO Field Coordinator');
      setContact('+63 900 000 0000');
      setIsAdmin(false);
      setAllowedSubtabs(['tech-my-memos']);
    }
    setError(null);
  }, [editingPersonnel, personnelTypes, isOpen]);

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
    setAllowedSubtabs((prev) =>
      prev.includes(subtabId) ? prev.filter((id) => id !== subtabId) : [...prev, subtabId]
    );
  };

  const handleToggleModuleAll = (moduleSubtabs: string[]) => {
    const allSelected = moduleSubtabs.every((id) => allowedSubtabs.includes(id));
    if (allSelected) {
      setAllowedSubtabs((prev) => prev.filter((id) => !moduleSubtabs.includes(id)));
    } else {
      setAllowedSubtabs((prev) => Array.from(new Set([...prev, ...moduleSubtabs])));
    }
  };

  // Quick preset shortcuts
  const applyPreset = (preset: 'all' | 'technical' | 'finance' | 'contractor' | 'clear') => {
    if (preset === 'all') {
      setAllowedSubtabs(ALL_SUBTAB_IDS);
      setIsAdmin(true);
    } else if (preset === 'technical') {
      const techModule = SYSTEM_MODULES.find((m) => m.key === 'technical');
      setAllowedSubtabs(techModule ? techModule.subtabs.map((s) => s.id) : []);
      setIsAdmin(false);
    } else if (preset === 'finance') {
      const finModule = SYSTEM_MODULES.find((m) => m.key === 'financial');
      setAllowedSubtabs(finModule ? finModule.subtabs.map((s) => s.id) : []);
      setIsAdmin(false);
    } else if (preset === 'contractor') {
      setAllowedSubtabs(['tech-my-memos']);
      setIsAdmin(false);
    } else if (preset === 'clear') {
      setAllowedSubtabs([]);
      setIsAdmin(false);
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

    setLoading(true);
    setError(null);

    try {
      const url = isEdit
        ? `${API_BASE}/api/admin/personnel/${editingPersonnel.id}`
        : `${API_BASE}/api/admin/personnel`;

      const method = isEdit ? 'PUT' : 'POST';

      const bodyPayload: any = {
        name: name.trim(),
        username: username.trim(),
        personnel_type: personnelType,
        contact: contact.trim(),
        allowed_subtabs: allowedSubtabs,
        is_admin: isAdmin,
      };

      if (!isEdit) {
        bodyPayload.password = password.trim();
      } else if (password.trim()) {
        bodyPayload.password = password.trim();
      }

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error || 'Failed to save personnel account.');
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-2xl bg-white rounded-xl shadow-xl border border-slate-200 overflow-hidden text-left flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-5 pb-4 flex items-center justify-between border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 shadow-xs">
              <UserPlus size={20} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {isEdit ? 'Edit Personnel Account & Permissions' : 'Create New Personnel Account'}
              </h2>
              <p className="text-xs text-slate-500 font-medium">
                Configure role, credentials, and granular section visibility
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body Form */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Basic Account Info Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Engr. Roberto Sison"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-1 focus:ring-teal-600 focus:border-teal-600 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Personnel Type / Role *
              </label>
              <select
                value={personnelType}
                onChange={(e) => setPersonnelType(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-1 focus:ring-teal-600 focus:border-teal-600 outline-none bg-white font-medium"
              >
                {personnelTypes.map((pt) => (
                  <option key={pt.id} value={pt.name}>
                    {pt.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Username * {isEdit && <span className="text-slate-400 font-normal">(Immutable)</span>}
              </label>
              <input
                type="text"
                required
                disabled={isEdit}
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                placeholder="e.g. engr.sison"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:ring-1 focus:ring-teal-600 focus:border-teal-600 outline-none disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-slate-700">
                  {isEdit ? 'New Password (Optional)' : 'Password *'}
                </label>
                <button
                  type="button"
                  onClick={handleGeneratePassword}
                  className="text-xs text-teal-700 hover:text-teal-900 font-medium flex items-center gap-1"
                >
                  <KeyRound size={13} />
                  <span>Generate</span>
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isEdit ? 'Leave blank to keep current' : 'Enter password'}
                  className="w-full px-3 py-2 pr-10 text-sm font-mono border border-slate-300 rounded-lg focus:ring-1 focus:ring-teal-600 focus:border-teal-600 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Contact Number
              </label>
              <input
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="+63 917 000 0000"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-1 focus:ring-teal-600 focus:border-teal-600 outline-none"
              />
            </div>
          </div>

          {/* Administrator Privilege Toggle */}
          <div className="p-3.5 rounded-lg bg-amber-50/70 border border-amber-200 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Shield size={18} className="text-amber-600 shrink-0" />
              <div>
                <p className="text-xs font-semibold text-slate-900">Grant Administrator Privileges</p>
                <p className="text-[11px] text-slate-500">
                  Enables access to the Administration section and unrestricted module views.
                </p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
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
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-600"></div>
            </label>
          </div>

          {/* Granular Sub-Tab Permissions Matrix */}
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <SlidersHorizontal size={14} className="text-teal-700" />
                  <span>Sub-Tab Section Permissions</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  Select the specific sections and sub-tabs this personnel is authorized to view.
                </p>
              </div>

              {/* Quick Presets */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => applyPreset('all')}
                  className="px-2 py-1 text-[11px] rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition-colors"
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('technical')}
                  className="px-2 py-1 text-[11px] rounded bg-teal-50 hover:bg-teal-100 text-teal-800 font-medium border border-teal-200 transition-colors"
                >
                  Tech Only
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('contractor')}
                  className="px-2 py-1 text-[11px] rounded bg-sky-50 hover:bg-sky-100 text-sky-800 font-medium border border-sky-200 transition-colors"
                >
                  Contractor Lead
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('clear')}
                  className="px-2 py-1 text-[11px] rounded bg-rose-50 hover:bg-rose-100 text-rose-700 font-medium border border-rose-200 transition-colors"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="space-y-3.5 border border-slate-200 rounded-xl p-3 bg-slate-50/50">
              {SYSTEM_MODULES.map((module) => {
                const moduleSubtabIds = module.subtabs.map((s) => s.id);
                const allChecked = moduleSubtabIds.every((id) => allowedSubtabs.includes(id));
                const someChecked =
                  moduleSubtabIds.some((id) => allowedSubtabs.includes(id)) && !allChecked;

                return (
                  <div key={module.key} className="bg-white rounded-lg border border-slate-200 p-3 shadow-2xs">
                    {/* Module Title & Select All */}
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100 mb-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900">{module.name}</span>
                        <span className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                          {module.badge}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleModuleAll(moduleSubtabIds)}
                        className="text-[11px] text-teal-700 hover:text-teal-900 font-semibold"
                      >
                        {allChecked ? 'Deselect All' : 'Select All'}
                      </button>
                    </div>

                    {/* Sub-tab Checkboxes */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {module.subtabs.map((subtab) => {
                        const isChecked = allowedSubtabs.includes(subtab.id);
                        return (
                          <label
                            key={subtab.id}
                            className={`flex items-start gap-2.5 p-2 rounded-lg border text-xs cursor-pointer transition-all ${
                              isChecked
                                ? 'bg-teal-50/40 border-teal-300 text-slate-900 font-medium'
                                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => handleToggleSubtab(subtab.id)}
                              className="mt-0.5 w-3.5 h-3.5 rounded text-teal-700 focus:ring-0 focus:ring-offset-0 cursor-pointer"
                            />
                            <div>
                              <p className="font-semibold text-xs leading-tight">{subtab.name}</p>
                              <p className="text-[10px] text-slate-400 line-clamp-1">{subtab.description}</p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Action buttons */}
          <div className="pt-2 flex justify-end gap-2.5">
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
              className="px-5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-medium text-xs shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              {loading ? <Loader2 size={14} className="animate-spin text-white" /> : null}
              <span>{isEdit ? 'Save Changes' : 'Create Personnel Account'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
