import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell,
  CalendarCheck,
  Check,
  Clock,
  Loader2,
  MapPin,
  Repeat,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { PersonnelAccount } from '../../types/auth';
import {
  DEFAULT_RECURRENCE_RULE,
  CALENDAR_CATEGORIES,
  CALENDAR_COLOR_PALETTE,
  CALENDAR_REMINDER_OPTIONS,
  CalendarEventCategory,
  CalendarEvent,
  CalendarOccurrence,
  CalendarEventPayload,
  CalendarEventReminder,
  CalendarEventStatus,
  RecurrenceEndType,
  RecurrenceFrequency,
} from '../../types/calendar';
import {
  MONTH_NAMES,
  WEEKDAY_FULL,
  WEEKDAY_SINGLE,
  getTodayYmd,
  parseYmd,
} from '../../utils/calendarRecurrence';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { PersonnelMultiSelect } from './PersonnelMultiSelect';

interface EventModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingOccurrence: CalendarOccurrence | null;
  preselectedEditScope?: 'single' | 'series' | null;
  prefillDate?: string | null;
  prefillStartTime?: string | null;
  personnelList: PersonnelAccount[];
  currentUserName: string;
  onSave: (
    payload: CalendarEventPayload,
    existingId?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onDelete: (
    id: string,
    scope: 'single' | 'series',
    occurrenceDate?: string
  ) => Promise<{ ok: boolean; error?: string }>;
}

const STATUS_OPTIONS: CalendarEventStatus[] = ['Pending', 'In Progress', 'Completed'];

export const EventModal: React.FC<EventModalProps> = ({
  isOpen,
  onClose,
  editingOccurrence,
  preselectedEditScope = null,
  prefillDate,
  prefillStartTime,
  personnelList,
  currentUserName,
  onSave,
  onDelete,
}) => {
  const headingId = useId();
  const titleId = useId();
  const startDateId = useId();
  const endDateId = useId();
  const allDayId = useId();
  const startTimeId = useId();
  const endTimeId = useId();
  const repeatId = useId();
  const locationId = useId();
  const reminderId = useId();
  const descriptionId = useId();

  const titleInputRef = useRef<HTMLInputElement>(null);
  const bodyScrollRef = useRef<HTMLDivElement>(null);

  useBodyScrollLock(isOpen);

  const isEditing = Boolean(editingOccurrence);
  const isEditingRecurring = Boolean(editingOccurrence?.isRecurring);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<CalendarEventCategory>('Field Activity');
  const [color, setColor] = useState('#006784');
  const [colorCustomized, setColorCustomized] = useState(false);

  const [startDate, setStartDate] = useState(getTodayYmd);
  const [endDate, setEndDate] = useState(getTodayYmd);
  const [isAllDay, setIsAllDay] = useState(false);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');

  const [frequency, setFrequency] = useState<RecurrenceFrequency>('none');
  const [interval, setInterval] = useState(1);
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([]);
  const [endType, setEndType] = useState<RecurrenceEndType>('never');
  const [recurrenceEndDate, setRecurrenceEndDate] = useState('');
  const [recurrenceCount, setRecurrenceCount] = useState(10);

  const [location, setLocation] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [status, setStatus] = useState<CalendarEventStatus>('Pending');
  const [reminder, setReminder] = useState<CalendarEventReminder>('none');
  const [description, setDescription] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [titleTouched, setTitleTouched] = useState(false);

  const [recurringPrompt, setRecurringPrompt] = useState<'edit' | 'delete' | null>(null);
  const [recurringScope, setRecurringScope] = useState<'single' | 'series'>('single');
  const [confirmSingleDelete, setConfirmSingleDelete] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    setError(null);
    setTitleTouched(false);
    setRecurringPrompt(null);
    setRecurringScope('single');
    setConfirmSingleDelete(false);
    setSubmitting(false);

    if (editingOccurrence) {
      const ev: CalendarEvent = editingOccurrence.event;
      setTitle(ev.title || '');
      setCategory(ev.category || 'Field Activity');
      setColor(ev.color || '#006784');
      const catMeta = CALENDAR_CATEGORIES.find((c) => c.value === ev.category);
      setColorCustomized(
        Boolean(
          catMeta && ev.color && ev.color.toLowerCase() !== catMeta.defaultColor.toLowerCase()
        )
      );

      const rec = ev.recurrence || DEFAULT_RECURRENCE_RULE;
      if (preselectedEditScope === 'single') {
        const occDate = editingOccurrence.occurrenceDate || ev.start_date || getTodayYmd();
        setStartDate(occDate);
        setEndDate(occDate);
        setFrequency('none');
      } else {
        setStartDate(ev.start_date || getTodayYmd());
        setEndDate(ev.end_date || ev.start_date || getTodayYmd());
        setFrequency(rec.frequency || 'none');
      }
      setIsAllDay(Boolean(ev.is_all_day));
      setStartTime(ev.start_time || '09:00');
      setEndTime(ev.end_time || '10:00');

      setInterval(Math.max(1, rec.interval || 1));
      setDaysOfWeek(
        rec.days_of_week && rec.days_of_week.length > 0
          ? rec.days_of_week
          : [parseYmd(ev.start_date || getTodayYmd()).getDay()]
      );
      setEndType(rec.end_type || 'never');
      setRecurrenceEndDate(rec.end_date || ev.start_date || getTodayYmd());
      setRecurrenceCount(rec.count || 10);

      setLocation(ev.location || '');
      setAssignedTo(ev.assigned_to || '');
      setStatus(editingOccurrence.effectiveStatus || ev.status || 'Pending');
      setReminder(ev.reminder || 'none');
      setDescription(ev.description || '');
    } else {
      const baseDate = prefillDate || getTodayYmd();
      const baseWd = parseYmd(baseDate).getDay();
      const st = prefillStartTime || '09:00';
      const [hStr, mStr] = st.split(':');
      const h = Math.min(22, Math.max(0, parseInt(hStr || '9', 10) || 9));
      const et = `${String(h + 1).padStart(2, '0')}:${mStr || '00'}`;

      setTitle('');
      setCategory('Field Activity');
      setColor('#006784');
      setColorCustomized(false);
      setStartDate(baseDate);
      setEndDate(baseDate);
      setIsAllDay(false);
      setStartTime(st);
      setEndTime(et);

      setFrequency('none');
      setInterval(1);
      setDaysOfWeek([baseWd]);
      setEndType('never');
      setRecurrenceEndDate(baseDate);
      setRecurrenceCount(10);

      setLocation('');
      setAssignedTo(currentUserName || '');
      setStatus('Pending');
      setReminder('none');
      setDescription('');
    }
  }, [isOpen, editingOccurrence, prefillDate, prefillStartTime, currentUserName]);

  useEffect(() => {
    if (!isOpen) return;

    const resetScroll = () => {
      if (bodyScrollRef.current) {
        bodyScrollRef.current.scrollTop = 0;
      }
    };
    resetScroll();

    const rafId = window.requestAnimationFrame(() => {
      resetScroll();
      titleInputRef.current?.focus({ preventScroll: true });
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose, submitting]);

  const startDt = parseYmd(startDate);
  const weekdayLabel = WEEKDAY_FULL[startDt.getDay()];
  const dayNumber = startDt.getDate();
  const monthShort = MONTH_NAMES[startDt.getMonth()].slice(0, 3);

  const handleSelectCategory = (nextCat: CalendarEventCategory) => {
    setCategory(nextCat);
    if (!colorCustomized) {
      const meta = CALENDAR_CATEGORIES.find((c) => c.value === nextCat);
      if (meta) setColor(meta.defaultColor);
    }
  };

  const handleToggleWeekday = (dayIdx: number) => {
    setDaysOfWeek((prev) => {
      if (prev.includes(dayIdx)) {
        if (prev.length === 1) return prev;
        return prev.filter((d) => d !== dayIdx);
      }
      return [...prev, dayIdx].sort((a, b) => a - b);
    });
  };

  const buildValidatedPayload = (
    editScope?: 'single' | 'series'
  ): { payload?: CalendarEventPayload; validationError?: string } => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      return { validationError: 'Please enter an event title.' };
    }
    if (!startDate) {
      return { validationError: 'Start date is required.' };
    }
    const effectiveEnd = endDate && endDate >= startDate ? endDate : startDate;
    if (endDate && endDate < startDate) {
      return { validationError: 'End date cannot be earlier than start date.' };
    }
    if (!isAllDay) {
      if (!startTime || !endTime) {
        return {
          validationError: 'Start time and end time are required unless All-day is enabled.',
        };
      }
      if (startDate === effectiveEnd && endTime <= startTime) {
        return { validationError: 'End time must be after start time on the same day.' };
      }
    }
    if (
      frequency === 'custom' &&
      endType === 'on_date' &&
      (!recurrenceEndDate || recurrenceEndDate < startDate)
    ) {
      return { validationError: 'Recurrence end date must be on or after the start date.' };
    }
    if (
      frequency === 'custom' &&
      endType === 'after_count' &&
      (!recurrenceCount || recurrenceCount < 1)
    ) {
      return { validationError: 'Recurrence occurrence count must be at least 1.' };
    }

    const activeOccurrenceDate = editingOccurrence?.occurrenceDate || startDate;
    const isSingleSplit = editScope === 'single' && isEditingRecurring;

    const recurrencePayload = isSingleSplit
      ? { ...DEFAULT_RECURRENCE_RULE }
      : {
          frequency,
          interval: Math.max(1, interval || 1),
          days_of_week:
            frequency === 'custom'
              ? daysOfWeek
              : frequency === 'weekly'
                ? [parseYmd(startDate).getDay()]
                : [],
          end_type: frequency === 'custom' ? endType : ('never' as const),
          end_date: frequency === 'custom' && endType === 'on_date' ? recurrenceEndDate : null,
          count: frequency === 'custom' && endType === 'after_count' ? recurrenceCount : null,
        };

    const effectiveStartForSave =
      isSingleSplit && startDate === editingOccurrence?.event.start_date
        ? activeOccurrenceDate
        : startDate;
    const effectiveEndForSave =
      isSingleSplit && effectiveEnd < effectiveStartForSave
        ? effectiveStartForSave
        : isSingleSplit && endDate === editingOccurrence?.event.end_date
          ? activeOccurrenceDate
          : effectiveEnd;

    return {
      payload: {
        title: trimmedTitle,
        category,
        color,
        start_date: effectiveStartForSave,
        end_date: effectiveEndForSave,
        is_all_day: isAllDay,
        start_time: isAllDay ? '' : startTime,
        end_time: isAllDay ? '' : endTime,
        location: location.trim(),
        assigned_to: assignedTo.trim(),
        status,
        reminder,
        description: description.trim(),
        recurrence: recurrencePayload,
        ...(editScope ? { edit_scope: editScope } : {}),
        ...(isSingleSplit ? { occurrence_date: activeOccurrenceDate } : {}),
      },
    };
  };

  const executeSave = async (editScope?: 'single' | 'series') => {
    const { payload, validationError } = buildValidatedPayload(editScope);
    if (validationError || !payload) {
      setError(validationError || 'Please review the form fields.');
      if (!title.trim()) {
        setTitleTouched(true);
        titleInputRef.current?.focus();
      }
      return;
    }

    setSubmitting(true);
    setError(null);
    const res = await onSave(payload, editingOccurrence?.event.id);
    setSubmitting(false);
    if (res.ok) {
      onClose();
    } else {
      setError(res.error || 'Failed to save event.');
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { validationError } = buildValidatedPayload();
    if (validationError) {
      setError(validationError);
      if (!title.trim()) {
        setTitleTouched(true);
        titleInputRef.current?.focus();
      }
      return;
    }

    if (isEditingRecurring) {
      if (preselectedEditScope === 'single' || preselectedEditScope === 'series') {
        await executeSave(preselectedEditScope);
        return;
      }
      setRecurringPrompt('edit');
      setRecurringScope('single');
      return;
    }

    await executeSave();
  };

  const handleDeleteClick = () => {
    if (!editingOccurrence) return;
    if (isEditingRecurring) {
      setRecurringPrompt('delete');
      setRecurringScope('single');
    } else {
      setConfirmSingleDelete(true);
    }
  };

  const executeDelete = async (scope: 'single' | 'series') => {
    if (!editingOccurrence) return;
    setSubmitting(true);
    setError(null);
    const res = await onDelete(
      editingOccurrence.event.id,
      scope,
      editingOccurrence.occurrenceDate
    );
    setSubmitting(false);
    if (res.ok) {
      onClose();
    } else {
      setError(res.error || 'Failed to delete event.');
    }
  };

  const activePersonnel = personnelList.filter((p) => p.is_active !== false);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/50 dark:bg-slate-950/70 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        style={{ maxHeight: 'min(88vh, calc(88dvh / var(--app-zoom, 1)))' }}
        className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden text-left"
      >
        {/* Modal Header */}
        <div className="shrink-0 px-6 py-4 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 select-none">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-xs shrink-0"
            style={{ backgroundColor: color || '#006784' }}
          >
            <CalendarCheck className="w-[18px] h-[18px]" strokeWidth={2} />
          </div>
          <div className="min-w-0">
            <h2
              id={headingId}
              className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 truncate"
            >
              {isEditing ? 'Edit Event' : 'New Event'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {isEditing && editingOccurrence
                ? `${editingOccurrence.event.id}${
                    isEditingRecurring
                      ? ` · Occurrence ${editingOccurrence.occurrenceDate}`
                      : ''
                  }`
                : 'Schedule an SBU event, deadline, or recurring schedule'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" strokeWidth={2} />
        </button>
      </div>

      {/* Recurring Scope Prompt OR Delete Confirmation OR Form */}
      {recurringPrompt ? (
        <div className="p-6 space-y-5 bg-white dark:bg-slate-900">
          <div className="space-y-1">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {recurringPrompt === 'edit'
                ? 'Edit recurring event'
                : 'Delete recurring event'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {recurringPrompt === 'edit'
                ? `Choose how changes to "${title.trim() || editingOccurrence?.event.title}" should be applied.`
                : `Choose whether to remove only the ${editingOccurrence?.occurrenceDate} occurrence or the entire recurring series.`}
            </p>
          </div>

          <fieldset className="space-y-2.5">
            <legend className="sr-only">Recurrence action scope</legend>
            <label
              className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                recurringScope === 'single'
                  ? 'border-[#006784] dark:border-teal-500 bg-teal-50/50 dark:bg-teal-950/40'
                  : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <input
                type="radio"
                name="recurring_scope"
                value="single"
                checked={recurringScope === 'single'}
                onChange={() => setRecurringScope('single')}
                className="mt-0.5 accent-[#006784] dark:accent-teal-400"
              />
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  This event only
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {recurringPrompt === 'edit'
                    ? `Detaches ${editingOccurrence?.occurrenceDate} as a standalone event while keeping the rest of the series intact.`
                    : `Excludes only ${editingOccurrence?.occurrenceDate} from the calendar.`}
                </div>
              </div>
            </label>

            <label
              className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                recurringScope === 'series'
                  ? 'border-[#006784] dark:border-teal-500 bg-teal-50/50 dark:bg-teal-950/40'
                  : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <input
                type="radio"
                name="recurring_scope"
                value="series"
                checked={recurringScope === 'series'}
                onChange={() => setRecurringScope('series')}
                className="mt-0.5 accent-[#006784] dark:accent-teal-400"
              />
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  All events in the series
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {recurringPrompt === 'edit'
                    ? 'Applies your updates and recurrence settings across every scheduled occurrence.'
                    : 'Permanently removes this event series and all its occurrences.'}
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
              onClick={() => setRecurringPrompt(null)}
              disabled={submitting}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Back
            </button>
            {recurringPrompt === 'edit' ? (
              <button
                type="button"
                disabled={submitting}
                onClick={() => executeSave(recurringScope)}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#006784] hover:bg-[#004E64] text-white transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Apply Changes
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => executeDelete(recurringScope)}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Delete
              </button>
            )}
          </div>
        </div>
      ) : confirmSingleDelete ? (
        <div className="p-6 space-y-5 bg-white dark:bg-slate-900">
          <div className="space-y-1">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Delete event?
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Are you sure you want to delete{' '}
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {editingOccurrence?.event.title}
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
              onClick={() => setConfirmSingleDelete(false)}
              disabled={submitting}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => executeDelete('series')}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Delete Event
            </button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleFormSubmit}
          noValidate
          className="flex flex-col min-h-0 flex-1 bg-white dark:bg-slate-900"
        >
          <div
            ref={bodyScrollRef}
            className="flex-1 overflow-y-auto overscroll-contain min-h-0 px-6 py-4 space-y-4"
          >
            {error && (
              <div
                role="alert"
                aria-live="polite"
                className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 font-medium"
              >
                {error}
              </div>
            )}

            {/* Title Input */}
            <div className="space-y-1.5">
              <label
                htmlFor={titleId}
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200 select-none"
              >
                Event Title <span className="text-rose-500">*</span>
              </label>
              <input
                ref={titleInputRef}
                id={titleId}
                name="title"
                type="text"
                required
                value={title}
                aria-invalid={titleTouched && !title.trim() ? 'true' : undefined}
                onBlur={() => setTitleTouched(true)}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="e.g., Monthly NEA Compliance Report Submission"
                className={`w-full px-3.5 py-2 rounded-xl border text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 bg-white dark:bg-slate-950 transition-colors focus:outline-none focus:ring-2 ${
                  titleTouched && !title.trim()
                    ? 'border-rose-400 dark:border-rose-500 focus:ring-rose-500/20 focus:border-rose-500'
                    : 'border-slate-200 dark:border-slate-700 focus:border-teal-500 focus:ring-teal-500/20'
                }`}
              />
            </div>

            {/* Category & Color Selector Pills */}
            <div className="space-y-1.5 select-none">
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 select-none">
                Category &amp; Color
              </span>
              <div className="flex flex-wrap gap-1.5">
                {CALENDAR_CATEGORIES.map((cat) => {
                  const active = category === cat.value;
                  return (
                    <button
                      key={cat.value}
                      type="button"
                      onClick={() => handleSelectCategory(cat.value)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium border transition-[transform,opacity,background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                        active
                          ? `${cat.pillBg} ${cat.pillText} ${cat.pillBorder} ring-2 ring-offset-1 ring-slate-300 dark:ring-slate-600 dark:ring-offset-slate-900 font-semibold`
                          : 'bg-white dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${cat.dotClass}`} />
                      {cat.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 pt-0.5">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Color tag:
                </span>
                <div className="flex items-center gap-1.5">
                  {CALENDAR_COLOR_PALETTE.map((swatch) => {
                    const selected = color.toLowerCase() === swatch.hex.toLowerCase();
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        aria-label={`Select color ${swatch.name}`}
                        aria-pressed={selected}
                        title={swatch.name}
                        onClick={() => {
                          setColor(swatch.hex);
                          setColorCustomized(true);
                        }}
                        className={`w-5 h-5 rounded-full flex items-center justify-center transition-transform cursor-pointer ${
                          selected
                            ? 'scale-110 ring-2 ring-offset-2 ring-slate-400 dark:ring-slate-500 dark:ring-offset-slate-900'
                            : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      >
                        {selected && <Check className="w-3 h-3 text-white" strokeWidth={2.5} />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Date & Time Row + All-Day Toggle */}
            <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <Clock className="w-3.5 h-3.5 text-[#006784] dark:text-teal-400" />
                  Date &amp; Time
                </span>

                <label
                  htmlFor={allDayId}
                  className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer select-none"
                >
                  <input
                    id={allDayId}
                    name="is_all_day"
                    type="checkbox"
                    checked={isAllDay}
                    onChange={(e) => setIsAllDay(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-[#006784] dark:accent-teal-500 cursor-pointer"
                  />
                  All-day
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor={startDateId}
                    className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 select-none"
                  >
                    Start Date
                  </label>
                  <input
                    id={startDateId}
                    name="start_date"
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => {
                      const next = e.target.value;
                      setStartDate(next);
                      if (endDate < next) setEndDate(next);
                      if (error) setError(null);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 tabular-nums transition-colors focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor={endDateId}
                    className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 select-none"
                  >
                    End Date
                  </label>
                  <input
                    id={endDateId}
                    name="end_date"
                    type="date"
                    required
                    min={startDate}
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      if (error) setError(null);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 tabular-nums transition-colors focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
              </div>

              {!isAllDay && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor={startTimeId}
                      className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 select-none"
                    >
                      Start Time
                    </label>
                    <input
                      id={startTimeId}
                      name="start_time"
                      type="time"
                      value={startTime}
                      onChange={(e) => {
                        setStartTime(e.target.value);
                        if (error) setError(null);
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 tabular-nums transition-colors focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor={endTimeId}
                      className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 select-none"
                    >
                      End Time
                    </label>
                    <input
                      id={endTimeId}
                      name="end_time"
                      type="time"
                      value={endTime}
                      onChange={(e) => {
                        setEndTime(e.target.value);
                        if (error) setError(null);
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 tabular-nums transition-colors focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>
                </div>
              )}

              {/* Repeat Dropdown (or Single-Occurrence Notice) */}
              {preselectedEditScope === 'single' && isEditingRecurring ? (
                <div className="px-3 py-2 rounded-lg bg-teal-50/80 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/70 text-[11px] font-medium text-teal-800 dark:text-teal-200 flex items-center gap-2">
                  <Repeat className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Editing occurrence <strong>{editingOccurrence?.occurrenceDate}</strong> only — saving will detach it as a standalone event.
                  </span>
                </div>
              ) : (
              <div className="space-y-1.5 pt-1">
                <label
                  htmlFor={repeatId}
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 select-none"
                >
                  <Repeat className="w-3 h-3 text-slate-400" />
                  Repeat
                </label>
                <select
                  id={repeatId}
                  name="recurrence_frequency"
                  value={frequency}
                  onChange={(e) => {
                    const next = e.target.value as RecurrenceFrequency;
                    setFrequency(next);
                    if (next === 'custom' && daysOfWeek.length === 0) {
                      setDaysOfWeek([startDt.getDay()]);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 transition-colors focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                >
                  <option value="none">Does not repeat</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly on {weekdayLabel}</option>
                  <option value="monthly_day">Monthly on day {dayNumber}</option>
                  <option value="monthly_last_weekday">Monthly on last {weekdayLabel}</option>
                  <option value="yearly">
                    Annually on {monthShort} {dayNumber}
                  </option>
                  <option value="custom">Custom...</option>
                </select>
              </div>
              )}

              {/* Custom Recurrence Sub-Panel */}
              {frequency === 'custom' && (
                <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 space-y-3.5">
                  <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
                    <span className="font-medium">Repeat every</span>
                    <input
                      type="number"
                      min={1}
                      max={52}
                      aria-label="Repeat interval in weeks"
                      value={interval}
                      onChange={(e) =>
                        setInterval(Math.max(1, parseInt(e.target.value || '1', 10)))
                      }
                      className="w-16 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-center tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#006784]/20 dark:focus:ring-teal-500/20 focus:border-[#006784] dark:focus:border-teal-500"
                    />
                    <span className="font-medium">{interval === 1 ? 'week' : 'weeks'}</span>
                  </div>

                  <fieldset className="space-y-1.5">
                    <legend className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Repeat on
                    </legend>
                    <div className="flex items-center gap-1.5">
                      {WEEKDAY_SINGLE.map((label, idx) => {
                        const selected = daysOfWeek.includes(idx);
                        return (
                          <button
                            key={idx}
                            type="button"
                            aria-label={WEEKDAY_FULL[idx]}
                            aria-pressed={selected}
                            onClick={() => handleToggleWeekday(idx)}
                            className={`w-7 h-7 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                              selected
                                ? 'bg-[#006784] dark:bg-teal-600 text-white shadow-xs'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>

                  <fieldset className="space-y-2">
                    <legend className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Ends
                    </legend>
                    <div className="space-y-2 text-xs text-slate-700 dark:text-slate-200">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="recurrence_end_type"
                          value="never"
                          checked={endType === 'never'}
                          onChange={() => setEndType('never')}
                          className="accent-[#006784] dark:accent-teal-400"
                        />
                        <span>Never</span>
                      </label>

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="recurrence_end_type"
                            value="on_date"
                            checked={endType === 'on_date'}
                            onChange={() => setEndType('on_date')}
                            className="accent-[#006784] dark:accent-teal-400"
                          />
                          <span>On date</span>
                        </label>
                        {endType === 'on_date' && (
                          <input
                            type="date"
                            aria-label="Recurrence end date"
                            min={startDate}
                            value={recurrenceEndDate}
                            onChange={(e) => setRecurrenceEndDate(e.target.value)}
                            className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums text-slate-900 dark:text-slate-100"
                          />
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="recurrence_end_type"
                            value="after_count"
                            checked={endType === 'after_count'}
                            onChange={() => setEndType('after_count')}
                            className="accent-[#006784] dark:accent-teal-400"
                          />
                          <span>After</span>
                        </label>
                        {endType === 'after_count' && (
                          <>
                            <input
                              type="number"
                              min={1}
                              max={365}
                              aria-label="Number of occurrences"
                              value={recurrenceCount}
                              onChange={(e) =>
                                setRecurrenceCount(
                                  Math.max(1, parseInt(e.target.value || '1', 10))
                                )
                              }
                              className="w-16 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-center tabular-nums text-slate-900 dark:text-slate-100"
                            />
                            <span>occurrences</span>
                          </>
                        )}
                      </div>
                    </div>
                  </fieldset>
                </div>
              )}
            </div>

            {/* Location & Assigned Personnel */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-transparent">
              <div className="space-y-1 bg-transparent">
                <label
                  htmlFor={locationId}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 select-none"
                >
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  Location / Venue
                </label>
                <input
                  id={locationId}
                  name="location"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g., SBU Conference Room / Brgy. Kapatagan"
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-colors focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <div className="space-y-1 bg-transparent">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 select-none">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  Assigned Personnel
                </span>
                <PersonnelMultiSelect
                  options={activePersonnel}
                  selectedValues={assignedTo
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean)}
                  onChange={(names) => setAssignedTo(names.join(', '))}
                  valueKey="name"
                  multiple
                  placeholder="Unassigned"
                  searchPlaceholder="Search by name or role..."
                  ariaLabel="Assigned Personnel"
                />
              </div>
            </div>

            {/* Status & Reminder */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-transparent">
              <div className="space-y-1 select-none bg-transparent">
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 select-none">
                  Status
                </span>
                <div className="inline-flex w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-1 gap-1">
                  {STATUS_OPTIONS.map((opt) => {
                    const active = status === opt;
                    const activeStyle =
                      opt === 'Completed'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : opt === 'In Progress'
                          ? 'bg-amber-500 text-white shadow-xs'
                          : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 shadow-xs';
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setStatus(opt)}
                        className={`flex-1 px-2 py-1 rounded-lg text-[11px] font-semibold transition-[transform,opacity,background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer select-none ${
                          active
                            ? activeStyle
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1 bg-transparent">
                <label
                  htmlFor={reminderId}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 select-none"
                >
                  <Bell className="w-3.5 h-3.5 text-slate-400" />
                  Reminder
                </label>
                <select
                  id={reminderId}
                  name="reminder"
                  value={reminder}
                  onChange={(e) => setReminder(e.target.value as CalendarEventReminder)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 transition-colors focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                >
                  {CALENDAR_REMINDER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Description / Notes (Compact 2-row textarea) */}
            <div className="space-y-1 pb-1 bg-transparent">
              <label
                htmlFor={descriptionId}
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200 select-none"
              >
                Description / Notes
              </label>
              <textarea
                id={descriptionId}
                name="description"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Attach agenda items, submission instructions, or remarks..."
                className="w-full px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-colors focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 resize-y"
              />
            </div>
          </div>

          {/* Modal Footer */}
          <div className="shrink-0 px-6 py-3.5 bg-slate-50 dark:bg-slate-950/50 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 select-none">
            <div>
              {isEditing && (
                <button
                  type="button"
                  onClick={handleDeleteClick}
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-transparent hover:border-rose-200 dark:hover:border-rose-800/70 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#006784] hover:bg-[#004E64] text-white shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {isEditing ? 'Save Changes' : 'Create Event'}
              </button>
            </div>
          </div>
        </form>
      )}
      </div>
    </div>,
    document.body
  );
};
