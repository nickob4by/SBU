import React, { useEffect, useState } from 'react';
import { X, Compass, Calendar, FileText, MapPin, Loader2 } from 'lucide-react';
import { BarangayItem } from '../../types/auth';
import { BarangayVisit } from '../../types/barangayVisit';
import { IconBox } from '../common/IconBox';
import { SearchableLocationSelect } from '../serviceMemos/SearchableLocationSelect';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';

interface EditBarangayVisitModalProps {
  visit: BarangayVisit | null;
  adminBarangays: BarangayItem[];
  onClose: () => void;
  onSave: (
    id: string,
    payload: { barangay: string; visit_date: string; remarks: string }
  ) => Promise<{ ok: boolean; error?: string }>;
}

export const EditBarangayVisitModal: React.FC<EditBarangayVisitModalProps> = ({
  visit,
  adminBarangays,
  onClose,
  onSave,
}) => {
  const [barangay, setBarangay] = useState('');
  const [visitDate, setVisitDate] = useState('');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visit) {
      setBarangay(visit.barangay);
      setVisitDate(visit.visit_date);
      setRemarks(visit.remarks);
      setError(null);
      setSaving(false);
    }
  }, [visit]);

  useBodyScrollLock(Boolean(visit));

  if (!visit) return null;

  const selectedBgyObj = adminBarangays.find(
    (b) => b.name.toLowerCase() === barangay.trim().toLowerCase()
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!barangay.trim()) {
      setError('Please select a barangay from the Admin directory.');
      return;
    }
    if (!visitDate.trim()) {
      setError('Visit date is required.');
      return;
    }
    if (!remarks.trim()) {
      setError('Remarks cannot be empty.');
      return;
    }

    setSaving(true);
    const res = await onSave(visit.id, {
      barangay: barangay.trim(),
      visit_date: visitDate.trim(),
      remarks: remarks.trim(),
    });
    setSaving(false);

    if (res.ok) {
      onClose();
    } else if (res.error) {
      setError(res.error);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 dark:bg-slate-950/70 overscroll-contain sbu-backdrop-enter">
      <div className="relative w-full max-w-lg max-h-modal bg-white dark:bg-slate-900 rounded-xl sm:rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden sbu-modal-enter">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-950/40 shrink-0">
          <div className="flex items-center gap-3">
            <IconBox variant="teal">
              <Compass className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
            <div>
              <h3 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
                Edit Visit Log ({visit.id})
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Encoded by {visit.encoded_by} · {visit.created_at}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" strokeWidth={1.85} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto scrollbar-thin">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" strokeWidth={2} />
              Barangay / Site (Admin List)
            </label>
            <SearchableLocationSelect
              value={barangay}
              onChange={setBarangay}
              memoBarangays={[]}
              allBarangays={adminBarangays}
              placeholder="Select Barangay from Admin..."
              allOptionsLabel="Admin Barangays & Sites"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Municipality:{' '}
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {selectedBgyObj?.municipality || visit.municipality || '—'}
              </span>
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" strokeWidth={2} />
              Visit Date
            </label>
            <input
              type="date"
              value={visitDate}
              onChange={(e) => setVisitDate(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" strokeWidth={2} />
              Remarks
            </label>
            <textarea
              rows={3}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Enter visit remarks and observations..."
              className="w-full px-3 py-2.5 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500 resize-y"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-dasureco-teal hover:bg-dasureco-teal-dark dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={2} />}
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
