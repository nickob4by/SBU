import React, { useState, useEffect, useRef } from 'react';
import { MapPin, X, Plus, Loader2 } from 'lucide-react';
import { useNotification } from '../../context/NotificationContext';
import { BarangayItem } from '../../types/auth';
import { API_BASE } from '../../config/apiConfig';
import { authFetch } from '../../utils/authToken';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { IconBox } from '../common/IconBox';

const MUNICIPALITY_OPTIONS = [
  'Sta. Maria',
  'Don Marcelino',
  'Digos City',
  'Malita',
  'Kiblawan',
  'Matanao',
  'Sta. Cruz',
  'Magsaysay',
  'Jose Abad Santos (JAS)',
  'Load Center / Site Code',
  'Headquarters / Base',
  'General / Off-Grid',
];

interface AddBarangayModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBarangayCreated: (newBgy: BarangayItem) => void;
}

export const AddBarangayModal: React.FC<AddBarangayModalProps> = ({
  isOpen,
  onClose,
  onBarangayCreated,
}) => {
  const [name, setName] = useState('');
  const [municipality, setMunicipality] = useState(MUNICIPALITY_OPTIONS[0]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const notify = useNotification();

  useEffect(() => {
    if (isOpen) {
      setName('');
      setMunicipality(MUNICIPALITY_OPTIONS[0]);
      setError(null);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    }
  }, [isOpen]);

  // Auto-detect municipality if comma is present in name
  const handleNameChange = (val: string) => {
    setName(val);
    if (val.includes(',')) {
      const parts = val.split(',');
      if (parts.length > 1) {
        const potentialMuni = parts[1].trim();
        const matched = MUNICIPALITY_OPTIONS.find((m) =>
          potentialMuni.toLowerCase().includes(m.toLowerCase())
        );
        if (matched) {
          setMunicipality(matched);
        }
      }
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useBodyScrollLock(isOpen);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;

    setLoading(true);
    setError(null);

    try {
      const res = await authFetch(`${API_BASE}/api/admin/barangays`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmed,
          municipality: municipality.trim() || undefined,
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to create barangay / site.');
      }

      onBarangayCreated(data);
      notify.success(`Created barangay / site "${data.name}".`);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error creating barangay / site.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-slate-950/70 overscroll-contain sbu-backdrop-enter"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden sbu-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/40">
          <div className="flex items-center gap-3">
            <IconBox variant="teal">
              <MapPin className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
            <div>
              <span className="text-xs font-medium text-teal-700 dark:text-teal-400 block">
                Administration
              </span>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Add Barangay / Site
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" strokeWidth={1.85} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 text-xs font-medium">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Barangay / Site Name *
            </label>
            <input
              ref={inputRef}
              type="text"
              required
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="e.g. Brgy. Kapatagan or LC3-050_TEST"
              className="w-full px-3.5 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg focus:ring-1 focus:ring-teal-600 focus:border-teal-600 outline-none transition-colors placeholder:text-slate-400 font-medium"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Barangay name, sitio, or load center code across off-grid electrification areas.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Municipality / Area Cluster
            </label>
            <select
              value={municipality}
              onChange={(e) => setMunicipality(e.target.value)}
              className="w-full px-3.5 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg focus:ring-1 focus:ring-teal-600 focus:border-teal-600 outline-none transition-colors font-medium"
            >
              {MUNICIPALITY_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !name.trim()}
              className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-medium text-xs shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin text-white" strokeWidth={1.85} /> : <Plus className="w-4 h-4" strokeWidth={1.85} />}
              <span>Add Barangay</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
