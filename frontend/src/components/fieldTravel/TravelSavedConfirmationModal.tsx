import React, { useEffect, useId, useState } from 'react';
import { CheckCircle2, Copy, Check, FileCheck2, ArrowRight, X, Calendar } from 'lucide-react';
import {
  FieldTravelSchedule,
  formatReadableDate,
  getTravelStatusMeta,
} from '../../types/fieldTravel';
import { NativeModalDialog } from '../common/NativeModalDialog';
import { IconBox } from '../common/IconBox';

interface TravelSavedConfirmationModalProps {
  schedule: FieldTravelSchedule | null;
  onClose: () => void;
  onCreateAllowanceRequest: (schedule: FieldTravelSchedule) => void;
}

export const TravelSavedConfirmationModal: React.FC<TravelSavedConfirmationModalProps> = ({
  schedule,
  onClose,
  onCreateAllowanceRequest,
}) => {
  const headingId = useId();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copied = Boolean(schedule && copiedId === schedule.travel_id);

  useEffect(() => {
    if (!copiedId) return;
    const t = window.setTimeout(() => setCopiedId(null), 1800);
    return () => window.clearTimeout(t);
  }, [copiedId]);

  if (!schedule) return null;

  const isSavedAwaiting = schedule.status === 'Saved - Awaiting Travel Allowance Request';
  const statusMeta = getTravelStatusMeta(schedule.status);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(schedule.travel_id);
      setCopiedId(schedule.travel_id);
    } catch {
      const el = document.createElement('textarea');
      el.value = schedule.travel_id;
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      try {
        document.execCommand('copy');
        setCopiedId(schedule.travel_id);
      } finally {
        document.body.removeChild(el);
      }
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
          <IconBox variant="emerald">
            <CheckCircle2 className="w-[18px] h-[18px]" strokeWidth={2} />
          </IconBox>
          <div>
            <h3
              id={headingId}
              className="font-display text-base sm:text-lg font-semibold tracking-[-0.015em] text-slate-900 dark:text-white"
            >
              {schedule.status === 'Draft'
                ? 'Travel Schedule Draft Saved'
                : 'Travel Schedule Saved'}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Unique non-reusable Travel Transaction Number assigned
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          aria-label="Close confirmation"
        >
          <X className="w-4 h-4" strokeWidth={2} />
        </button>
      </div>

      <div className="p-5 space-y-5 overflow-y-auto">
        {/* Prominent SBU-TR-YYYY-XXXX Banner with One-Click Copy */}
        <div className="p-4 rounded-xl bg-teal-50/60 dark:bg-slate-800/80 border border-teal-200/80 dark:border-teal-800/60 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Travel Transaction Number (Travel_ID)
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold border ${
                schedule.status === 'Saved - Awaiting Travel Allowance Request'
                  ? 'bg-white dark:bg-slate-900 border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300'
                  : statusMeta.badgeClass
              }`}
            >
              {statusMeta.shortLabel}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="font-mono text-2xl font-bold tracking-tight text-teal-800 dark:text-teal-300 tabular-nums">
              {schedule.travel_id}
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-[transform,opacity,background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer shrink-0 ${
                copied
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-teal-600 hover:bg-teal-700 text-white shadow-sm'
              }`}
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5" strokeWidth={2.2} />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" strokeWidth={2} />
                  Copy Reference
                </>
              )}
            </button>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300">
            Reference this <span className="font-mono font-semibold text-teal-800 dark:text-teal-200">{schedule.travel_id}</span> number when filing your Travel Allowance Request.
          </p>
        </div>

        {/* Summary Details */}
        <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 text-xs">
          <div>
            <div className="text-[10.5px] text-slate-400">Coordinator</div>
            <div className="font-semibold text-slate-800 dark:text-slate-100 mt-0.5">
              {schedule.coordinator_name}
            </div>
          </div>
          <div>
            <div className="text-[10.5px] text-slate-400">Travel Window</div>
            <div className="font-semibold text-slate-800 dark:text-slate-100 mt-0.5 flex items-center gap-1">
              <Calendar className="w-3 h-3 text-teal-600 dark:text-teal-400 shrink-0" />
              <span className="truncate">
                {formatReadableDate(schedule.start_date)} – {formatReadableDate(schedule.end_date)}
              </span>
            </div>
          </div>
          <div>
            <div className="text-[10.5px] text-slate-400">Default Batch</div>
            <div className="font-medium text-slate-700 dark:text-slate-200 mt-0.5">
              {schedule.default_project_batch || '—'}
            </div>
          </div>
          <div>
            <div className="text-[10.5px] text-slate-400">Itinerary Stops</div>
            <div className="font-medium text-slate-700 dark:text-slate-200 mt-0.5">
              {schedule.itinerary_items.length}{' '}
              {schedule.itinerary_items.length === 1 ? 'visit row' : 'visit rows'}
            </div>
          </div>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          Done
        </button>

        {isSavedAwaiting && (
          <button
            type="button"
            onClick={() => onCreateAllowanceRequest(schedule)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
          >
            <FileCheck2 className="w-4 h-4" strokeWidth={1.9} />
            Create Travel Allowance Request
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} />
          </button>
        )}
      </div>
    </NativeModalDialog>
  );
};
