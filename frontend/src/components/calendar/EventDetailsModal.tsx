import React, { useEffect, useId, useState } from 'react';
import {
  Bell,
  Calendar,
  CalendarCheck,
  Clock,
  Loader2,
  Lock,
  MapPin,
  Pencil,
  RefreshCw,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  CALENDAR_REMINDER_OPTIONS,
  CalendarOccurrence,
  CalendarEventStatus,
} from '../../types/calendar';
import {
  MONTH_NAMES,
  WEEKDAY_FULL,
  formatTime12h,
  getEventColorClasses,
  getRecurrenceSummaryLabel,
  parseYmd,
} from '../../utils/calendarRecurrence';
import { NativeModalDialog } from '../common/NativeModalDialog';

interface EventDetailsModalProps {
  isOpen: boolean;
  occurrence: CalendarOccurrence | null;
  canEdit: boolean;
  onClose: () => void;
  onEdit: (occ: CalendarOccurrence, scope?: 'single' | 'series') => void;
  onDelete: (
    id: string,
    scope: 'single' | 'series',
    occurrenceDate?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onStatusChange: (
    occ: CalendarOccurrence,
    nextStatus: CalendarEventStatus
  ) => Promise<void>;
}

const STATUS_OPTIONS: CalendarEventStatus[] = ['Pending', 'In Progress', 'Completed'];

const STATUS_BADGE_STYLES: Record<CalendarEventStatus, string> = {
  Pending:
    'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  'In Progress':
    'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  Completed:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
};

function formatHumanDate(ymd: string): string {
  const dt = parseYmd(ymd);
  return `${WEEKDAY_FULL[dt.getDay()]}, ${MONTH_NAMES[dt.getMonth()]} ${dt.getDate()}, ${dt.getFullYear()}`;
}

export const EventDetailsModal: React.FC<EventDetailsModalProps> = ({
  isOpen,
  occurrence,
  canEdit,
  onClose,
  onEdit,
  onDelete,
  onStatusChange,
}) => {
  const headingId = useId();

  const [promptMode, setPromptMode] = useState<'edit' | 'delete' | 'confirm-delete' | null>(null);
  const [selectedScope, setSelectedScope] = useState<'single' | 'series'>('single');
  const [submitting, setSubmitting] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setPromptMode(null);
    setSelectedScope('single');
    setSubmitting(false);
    setUpdatingStatus(false);
    setError(null);
  }, [isOpen, occurrence?.occurrenceKey]);

  if (!occurrence) return null;

  const { event } = occurrence;
  const colorCls = getEventColorClasses(event.color);
  const reminderLabel =
    CALENDAR_REMINDER_OPTIONS.find((r) => r.value === event.reminder)?.label || 'None';

  const dateDisplay = occurrence.isRecurring
    ? formatHumanDate(occurrence.occurrenceDate)
    : event.end_date && event.end_date !== event.start_date
      ? `${formatHumanDate(event.start_date)} – ${formatHumanDate(event.end_date)}`
      : formatHumanDate(event.start_date);

  const timeDisplay = event.is_all_day
    ? 'All day'
    : `${formatTime12h(event.start_time)} – ${formatTime12h(event.end_time)}`;

  const handleEditTrigger = () => {
    if (!canEdit) return;
    if (occurrence.isRecurring) {
      setSelectedScope('single');
      setError(null);
      setPromptMode('edit');
    } else {
      onEdit(occurrence);
    }
  };

  const handleDeleteTrigger = () => {
    if (!canEdit) return;
    setError(null);
    if (occurrence.isRecurring) {
      setSelectedScope('single');
      setPromptMode('delete');
    } else {
      setPromptMode('confirm-delete');
    }
  };

  const handleConfirmDelete = async (scope: 'single' | 'series') => {
    setSubmitting(true);
    setError(null);
    const res = await onDelete(event.id, scope, occurrence.occurrenceDate);
    setSubmitting(false);
    if (res.ok) {
      onClose();
    } else {
      setError(res.error || 'Failed to delete event.');
    }
  };

  const handleQuickStatus = async (nextStatus: CalendarEventStatus) => {
    if (!canEdit || updatingStatus || nextStatus === occurrence.effectiveStatus) return;
    setUpdatingStatus(true);
    try {
      await onStatusChange(occurrence, nextStatus);
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <NativeModalDialog
      isOpen={isOpen}
      onRequestClose={onClose}
      labelledBy={headingId}
      maxWidthClass="w-full sm:max-w-xl"
      lightDismiss
    >
      {/* Modal Header */}
      <div className="px-6 py-4 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center text-white shadow-xs shrink-0"
            style={{ backgroundColor: colorCls.dotHex }}
          >
            <CalendarCheck className="w-4 h-4" strokeWidth={2} />
          </div>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${colorCls.pillClass}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${colorCls.dotClass}`} />
            {event.category}
          </span>
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {event.id}
          </span>
        </div>

        {/* Top-Right Header Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {canEdit ? (
            <>
              <button
                type="button"
                onClick={handleEditTrigger}
                aria-label="Edit event"
                title="Edit event"
                className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-teal-700 dark:hover:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/50 transition-colors cursor-pointer"
              >
                <Pencil className="w-4 h-4" strokeWidth={2} />
              </button>
              <button
                type="button"
                onClick={handleDeleteTrigger}
                aria-label="Delete event"
                title="Delete event"
                className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" strokeWidth={2} />
              </button>
            </>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <Lock className="w-3 h-3 text-slate-400 dark:text-slate-500" />
              View Only
            </span>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={2} />
          </button>
        </div>
      </div>

      {/* Prompt Views vs Read-Only Details */}
      {promptMode === 'edit' || promptMode === 'delete' ? (
        <div className="p-6 space-y-5 bg-white dark:bg-slate-900">
          <div className="space-y-1">
            <h3
              id={headingId}
              className="font-display text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              {promptMode === 'edit'
                ? 'Edit recurring event'
                : 'Delete recurring event'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {promptMode === 'edit'
                ? `Choose whether to edit only ${occurrence.occurrenceDate} or all events in the series.`
                : `Choose whether to remove only ${occurrence.occurrenceDate} or the entire recurring series.`}
            </p>
          </div>

          <fieldset className="space-y-2.5">
            <legend className="sr-only">Recurrence action scope</legend>
            <label
              className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                selectedScope === 'single'
                  ? 'border-[#006784] dark:border-teal-500 bg-teal-50/50 dark:bg-teal-950/40'
                  : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <input
                type="radio"
                name="details_recurring_scope"
                value="single"
                checked={selectedScope === 'single'}
                onChange={() => setSelectedScope('single')}
                className="mt-0.5 accent-[#006784] dark:accent-teal-400"
              />
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  This event only
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {promptMode === 'edit'
                    ? `Detaches ${occurrence.occurrenceDate} as a standalone event while keeping the series intact.`
                    : `Excludes only ${occurrence.occurrenceDate} from the series.`}
                </div>
              </div>
            </label>

            <label
              className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                selectedScope === 'series'
                  ? 'border-[#006784] dark:border-teal-500 bg-teal-50/50 dark:bg-teal-950/40'
                  : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <input
                type="radio"
                name="details_recurring_scope"
                value="series"
                checked={selectedScope === 'series'}
                onChange={() => setSelectedScope('series')}
                className="mt-0.5 accent-[#006784] dark:accent-teal-400"
              />
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  All events in the series
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {promptMode === 'edit'
                    ? 'Updates the entire recurring event series.'
                    : 'Permanently deletes this recurring series and all occurrences.'}
                </div>
              </div>
            </label>
          </fieldset>

          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 font-medium"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setPromptMode(null)}
              disabled={submitting}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Back
            </button>
            {promptMode === 'edit' ? (
              <button
                type="button"
                onClick={() => onEdit(occurrence, selectedScope)}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white transition-colors cursor-pointer"
              >
                Continue to Edit
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleConfirmDelete(selectedScope)}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Delete
              </button>
            )}
          </div>
        </div>
      ) : promptMode === 'confirm-delete' ? (
        <div className="p-6 space-y-5 bg-white dark:bg-slate-900">
          <div className="space-y-1">
            <h3
              id={headingId}
              className="font-display text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Delete event?
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Are you sure you want to delete{' '}
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {event.title}
              </span>
              ? This action cannot be undone.
            </p>
          </div>
          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 font-medium"
            >
              {error}
            </div>
          )}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              autoFocus
              onClick={() => setPromptMode(null)}
              disabled={submitting}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleConfirmDelete('series')}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Delete Event
            </button>
          </div>
        </div>
      ) : (
        <div className="p-6 space-y-5 overflow-y-auto bg-white dark:bg-slate-900">
          {/* Title & Recurrence Badge */}
          <div className="space-y-2">
            <h2
              id={headingId}
              className={`font-display text-lg font-bold leading-snug text-slate-900 dark:text-white ${
                occurrence.isCompleted ? 'line-through opacity-65' : ''
              }`}
            >
              {event.title}
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-semibold ${
                  STATUS_BADGE_STYLES[occurrence.effectiveStatus]
                }`}
              >
                {occurrence.effectiveStatus}
              </span>

              {occurrence.isRecurring && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  <RefreshCw className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                  {getRecurrenceSummaryLabel(event.recurrence, event.start_date)}
                </span>
              )}
            </div>
          </div>

          {/* Quick Status Toggle (Only for Authorized Users) */}
          {canEdit && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                Quick Status Update
                {updatingStatus && <Loader2 className="w-3 h-3 animate-spin text-teal-600" />}
              </span>
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-0.5 gap-0.5">
                {STATUS_OPTIONS.map((opt) => {
                  const active = occurrence.effectiveStatus === opt;
                  const activeCls =
                    opt === 'Completed'
                      ? 'bg-emerald-600 text-white'
                      : opt === 'In Progress'
                        ? 'bg-amber-500 text-white'
                        : 'bg-slate-800 dark:bg-slate-700 text-white';
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={updatingStatus}
                      onClick={() => handleQuickStatus(opt)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                        active
                          ? activeCls
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Structured Details Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <Calendar className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                Date
              </div>
              <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                {dateDisplay}
              </p>
            </div>

            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <Clock className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                Time
              </div>
              <p className="text-xs font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                {timeDisplay}
              </p>
            </div>

            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                Location / Venue
              </div>
              <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                {event.location || 'No location specified'}
              </p>
            </div>

            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <User className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                Assigned Personnel
              </div>
              <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                {event.assigned_to || 'Unassigned'}
              </p>
            </div>

            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 space-y-1 sm:col-span-2">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <Bell className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                Reminder
              </div>
              <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                {reminderLabel}
              </p>
            </div>
          </div>

          {/* Description / Notes */}
          <div className="space-y-1.5">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Description / Notes
            </h4>
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
              {event.description ? (
                event.description
              ) : (
                <span className="text-slate-400 dark:text-slate-500 italic">
                  No description or notes provided.
                </span>
              )}
            </div>
          </div>

          {/* Created Metadata */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 dark:text-slate-500">
            <span>
              Created by <strong className="text-slate-600 dark:text-slate-300">{event.created_by || 'System'}</strong>
            </span>
            <span className="tabular-nums">
              {event.updated_at ? `Updated ${event.updated_at}` : event.created_at}
            </span>
          </div>
        </div>
      )}
    </NativeModalDialog>
  );
};
