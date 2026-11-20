import React, { useEffect, useId, useState } from 'react';
import { DollarSign, FileCheck2, Loader2, MapPin, X } from 'lucide-react';
import { FieldTravelSchedule, formatReadableDate } from '../../types/fieldTravel';
import { NativeModalDialog } from '../common/NativeModalDialog';
import { IconBox } from '../common/IconBox';

interface CreateAllowanceRequestModalProps {
  schedule: FieldTravelSchedule | null;
  onClose: () => void;
  onSubmit: (scheduleId: string, amount: number, remarks: string) => Promise<{ ok: boolean; error?: string }>;
}

export const CreateAllowanceRequestModal: React.FC<CreateAllowanceRequestModalProps> = ({
  schedule,
  onClose,
  onSubmit,
}) => {
  const headingId = useId();
  const [amount, setAmount] = useState('2500');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!schedule) return;
    const days = Math.max(
      1,
      schedule.itinerary_items.reduce((acc, it) => acc.add(it.visit_date), new Set<string>()).size
    );
    const hasOvernight = schedule.itinerary_items.some((it) => it.is_overnight);
    const suggested = days * 950 + (hasOvernight ? 800 : 0);
    setAmount(String(suggested));
    setRemarks('');
    setSubmitting(false);
    setError(null);
  }, [schedule]);

  if (!schedule) return null;

  const uniqueBarangays = Array.from(new Set(schedule.itinerary_items.map((it) => it.barangay)));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError('Please enter a valid allowance amount greater than ₱0.00.');
      return;
    }

    setSubmitting(true);
    const res = await onSubmit(schedule.travel_id, parsed, remarks.trim());
    setSubmitting(false);
    if (res.ok) {
      onClose();
    } else if (res.error) {
      setError(res.error);
    }
  };

  return (
    <NativeModalDialog
      isOpen={Boolean(schedule)}
      onRequestClose={onClose}
      labelledBy={headingId}
      maxWidthClass="w-full sm:max-w-lg"
    >
      <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-950/40 shrink-0">
        <div className="flex items-center gap-3">
          <IconBox variant="teal">
            <FileCheck2 className="w-[18px] h-[18px]" strokeWidth={1.9} />
          </IconBox>
          <div>
            <h3
              id={headingId}
              className="font-display text-base sm:text-lg font-semibold tracking-[-0.015em] text-slate-900 dark:text-white"
            >
              Create Travel Allowance Request
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Links <span className="font-mono font-semibold text-teal-700 dark:text-teal-300">{schedule.travel_id}</span> and locks schedule against silent edits
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          aria-label="Close dialog"
        >
          <X className="w-4 h-4" strokeWidth={2} />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
        {error && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-medium text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono font-bold text-teal-700 dark:text-teal-300">
              {schedule.travel_id}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {formatReadableDate(schedule.start_date)} – {formatReadableDate(schedule.end_date)}
            </span>
          </div>
          <div className="text-slate-700 dark:text-slate-200 font-medium">
            {schedule.coordinator_name} · {schedule.transportation}
          </div>
          <div className="text-slate-500 dark:text-slate-400 flex items-start gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
            <span>{uniqueBarangays.join(', ') || 'Field Coverage'}</span>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <DollarSign className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            Requested Allowance Amount (₱) <span className="text-rose-500">*</span>
          </label>
          <input
            type="number"
            min="1"
            step="0.01"
            required
            autoFocus
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full px-3 py-2 rounded-xl text-sm font-mono font-semibold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
          />
          <p className="text-[11px] text-slate-400">
            Includes field per-diem, fuel/transportation, and overnight accommodation if applicable.
          </p>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            Allowance Breakdown / Notes
          </label>
          <textarea
            rows={2}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Optional fuel, meal per-diem, or lodging breakdown..."
            className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 resize-none"
          />
        </div>

        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-800 dark:text-amber-300">
          Once linked to a Travel Allowance Request, silent edits are blocked. Any future changes will require an explicit <strong>Amend</strong> action with an audit reason.
        </div>

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Submit &amp; Link Allowance Request
          </button>
        </div>
      </form>
    </NativeModalDialog>
  );
};
