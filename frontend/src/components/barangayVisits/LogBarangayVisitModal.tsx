import React, { useEffect, useRef, useState } from 'react';
import { X, MapPin, Calendar, FileText, Plus, Loader2 } from 'lucide-react';
import { BarangayItem } from '../../types/auth';
import { getTodayLocalDate } from '../../types/barangayVisit';
import { IconBox } from '../common/IconBox';
import { SearchableLocationSelect } from '../serviceMemos/SearchableLocationSelect';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';

interface LogBarangayVisitModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    barangay: string;
    visit_date: string;
    remarks: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  adminBarangays: BarangayItem[];
  visitedBarangays: Set<string>;
  encoderName: string;
  preselectedBarangay?: string;
  focusRemarksOnOpen?: boolean;
}

export const LogBarangayVisitModal: React.FC<LogBarangayVisitModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  adminBarangays,
  visitedBarangays,
  encoderName,
  preselectedBarangay = '',
  focusRemarksOnOpen = false,
}) => {
  const [barangay, setBarangay] = useState('');
  const [visitDate, setVisitDate] = useState(getTodayLocalDate);
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remarksTextareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setBarangay(preselectedBarangay || '');
    setVisitDate(getTodayLocalDate());
    setRemarks('');
    setSubmitting(false);
    setError(null);

    if (focusRemarksOnOpen) {
      const timer = window.setTimeout(() => {
        remarksTextareaRef.current?.focus();
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, preselectedBarangay, focusRemarksOnOpen]);

  useBodyScrollLock(isOpen);

  if (!isOpen) return null;

  const isFormReady =
    Boolean(barangay.trim() && visitDate.trim() && remarks.trim()) &&
    adminBarangays.length > 0;

  const handleFormSubmit = async (e: React.FormEvent) => {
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
      setError('Please enter visit remarks.');
      return;
    }

    setSubmitting(true);
    const res = await onSubmit({
      barangay: barangay.trim(),
      visit_date: visitDate.trim(),
      remarks: remarks.trim(),
    });
    setSubmitting(false);

    if (res.ok) {
      onClose();
    } else if (res.error) {
      setError(res.error);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 dark:bg-slate-950/70 overscroll-contain sbu-backdrop-enter">
      <div className="relative w-full max-h-modal sm:max-w-xl bg-white dark:bg-slate-900 rounded-xl sm:rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden sbu-modal-enter">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-950/40 shrink-0">
          <div className="flex items-center gap-3">
            <IconBox variant="teal">
              <MapPin className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
            <div>
              <h3 className="font-display text-lg sm:text-[20px] font-semibold tracking-[-0.015em] text-slate-900 dark:text-white">
                Log Barangay Visit
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Record a quarterly field visit and remarks for an Admin Barangay.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" strokeWidth={1.85} />
          </button>
        </div>

        {/* Scrollable Form */}
        <form
          id="log-barangay-visit-form"
          onSubmit={handleFormSubmit}
          className="flex-1 overflow-y-auto overscroll-contain p-5 pb-6 space-y-4 scrollbar-thin"
        >
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Top Row: Barangay Visited + Visit Date */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-start">
            <div className="sm:col-span-8 space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" strokeWidth={2} />
                  Barangay Visited <span className="text-rose-500">*</span>
                </span>
                <span className="text-[10.5px] font-normal text-slate-400">
                  {adminBarangays.length} Admin sites connected
                </span>
              </label>
              <SearchableLocationSelect
                value={barangay}
                onChange={(val) => {
                  setBarangay(val);
                  if (error) setError(null);
                }}
                memoBarangays={[]}
                allBarangays={adminBarangays}
                visitedBarangays={visitedBarangays}
                prioritizeUnvisited
                hasError={Boolean(error && !barangay.trim())}
                placeholder="Search & select Admin Barangay..."
                allOptionsLabel="Admin Barangays & Sites"
              />
            </div>

            <div className="sm:col-span-4 space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" strokeWidth={2} />
                Visit Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={visitDate}
                onChange={(e) => {
                  setVisitDate(e.target.value);
                  if (error) setError(null);
                }}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-mono tabular-nums text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
              />
            </div>
          </div>

          {/* Visit Remarks */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" strokeWidth={2} />
              Visit Remarks <span className="text-rose-500">*</span>
            </label>
            <textarea
              ref={remarksTextareaRef}
              rows={3}
              value={remarks}
              onChange={(e) => {
                setRemarks(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Record site checks, MCO follow-ups, or observed issues..."
              className="w-full p-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 resize-y"
            />
          </div>
        </form>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <p className="text-xs text-slate-400 truncate">
            Logging as <span className="font-medium text-slate-500 dark:text-slate-300">{encoderName}</span>
          </p>

          <div className="flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="log-barangay-visit-form"
              disabled={!isFormReady || submitting}
              className={`min-h-[40px] px-5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                !isFormReady || submitting
                  ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                  : 'bg-[#006784] hover:bg-[#00556e] text-white shadow-xs cursor-pointer'
              }`}
            >
              {submitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={2} />
              ) : (
                <Plus className="w-3.5 h-3.5" strokeWidth={2.2} />
              )}
              <span>{submitting ? 'Saving...' : 'Log Visit'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
