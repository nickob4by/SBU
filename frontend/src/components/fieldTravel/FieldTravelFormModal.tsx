import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  Calendar,
  Plus,
  Trash2,
  ArrowUpDown,
  Lock,
  Moon,
  Sun,
  User,
  Truck,
  Briefcase,
  Clock,
  Loader2,
  X,
  CopyPlus,
} from 'lucide-react';
import { BarangayItem, PersonnelAccount } from '../../types/auth';
import {
  FieldTravelFormPayload,
  FieldTravelSchedule,
  ItineraryRowDraft,
  TRANSPORTATION_OPTIONS,
  getTodayCalendarDate,
  sortItineraryChronologically,
} from '../../types/fieldTravel';
import { NativeModalDialog } from '../common/NativeModalDialog';
import { IconBox } from '../common/IconBox';
import { SearchableLocationSelect } from '../serviceMemos/SearchableLocationSelect';
import { ProjectBatchMultiSelect } from './ProjectBatchMultiSelect';

export type TravelFormMode = 'create' | 'edit' | 'amend';

export interface TravelFormPrefill {
  coordinatorUsername?: string;
  coordinatorName?: string;
  visitDate?: string;
  barangay?: string;
}

interface InternalRow extends ItineraryRowDraft {
  _localKey: string;
}

interface FieldTravelFormModalProps {
  isOpen: boolean;
  mode: TravelFormMode;
  initialSchedule?: FieldTravelSchedule | null;
  prefill?: TravelFormPrefill | null;
  currentUser: {
    name: string;
    username: string;
    is_admin?: boolean;
  };
  coordinators?: PersonnelAccount[];
  projectBatches: { id: string; name: string }[];
  adminBarangays: BarangayItem[];
  onClose: () => void;
  onSaveCreate: (
    payload: FieldTravelFormPayload
  ) => Promise<{ ok: boolean; schedule?: FieldTravelSchedule; error?: string }>;
  onSaveEdit: (
    travelId: string,
    payload: FieldTravelFormPayload
  ) => Promise<{ ok: boolean; schedule?: FieldTravelSchedule; error?: string }>;
  onSaveAmend: (
    travelId: string,
    reason: string,
    payload: FieldTravelFormPayload
  ) => Promise<{ ok: boolean; schedule?: FieldTravelSchedule; error?: string }>;
}

let rowCounter = 1;
const makeLocalKey = () => `row-${Date.now()}-${rowCounter++}`;

export const FieldTravelFormModal: React.FC<FieldTravelFormModalProps> = ({
  isOpen,
  mode,
  initialSchedule,
  prefill,
  currentUser,
  coordinators = [],
  projectBatches,
  adminBarangays,
  onClose,
  onSaveCreate,
  onSaveEdit,
  onSaveAmend,
}) => {
  const headingId = useId();
  const isAdmin = Boolean(currentUser.is_admin);
  const defaultBatchOption = projectBatches[0]?.name || 'Window 1';

  const [coordinatorUsername, setCoordinatorUsername] = useState(currentUser.username);
  const [coordinatorName, setCoordinatorName] = useState(currentUser.name);
  const [startDate, setStartDate] = useState(getTodayCalendarDate);
  const [endDate, setEndDate] = useState(getTodayCalendarDate);
  const [defaultProjectBatch, setDefaultProjectBatch] = useState(defaultBatchOption);
  const [transportationSelect, setTransportationSelect] = useState(TRANSPORTATION_OPTIONS[0]);
  const [transportationCustom, setTransportationCustom] = useState('');
  const [generalPurpose, setGeneralPurpose] = useState('');
  const [generalRemarks, setGeneralRemarks] = useState('');
  const [amendmentReason, setAmendmentReason] = useState('');
  const [rows, setRows] = useState<InternalRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setSaving(false);
    setAmendmentReason('');

    if ((mode === 'edit' || mode === 'amend') && initialSchedule) {
      setCoordinatorUsername(initialSchedule.coordinator_username);
      setCoordinatorName(initialSchedule.coordinator_name);
      setStartDate(initialSchedule.start_date);
      setEndDate(initialSchedule.end_date);
      setDefaultProjectBatch(initialSchedule.default_project_batch || defaultBatchOption);

      if (TRANSPORTATION_OPTIONS.includes(initialSchedule.transportation)) {
        setTransportationSelect(initialSchedule.transportation);
        setTransportationCustom('');
      } else {
        setTransportationSelect('Other');
        setTransportationCustom(initialSchedule.transportation || '');
      }

      setGeneralPurpose(initialSchedule.general_purpose);
      setGeneralRemarks(initialSchedule.general_remarks || '');
      const sorted = sortItineraryChronologically(initialSchedule.itinerary_items);
      setRows(
        sorted.map((it) => ({
          _localKey: makeLocalKey(),
          itinerary_id: it.itinerary_id,
          visit_date: it.visit_date,
          start_time: it.start_time,
          end_time: it.end_time,
          project_batch: it.project_batch,
          barangay: it.barangay,
          planned_activities: it.planned_activities,
          is_overnight: it.is_overnight,
          remarks: it.remarks || '',
        }))
      );
      return;
    }

    // Create mode
    const today = getTodayCalendarDate();
    const initialDate = prefill?.visitDate || today;
    const usePrefillCoord = isAdmin && prefill?.coordinatorUsername;

    setCoordinatorUsername(
      usePrefillCoord ? prefill!.coordinatorUsername! : currentUser.username
    );
    setCoordinatorName(usePrefillCoord ? prefill!.coordinatorName || currentUser.name : currentUser.name);
    setStartDate(initialDate);
    setEndDate(initialDate);
    setDefaultProjectBatch(defaultBatchOption);
    setTransportationSelect(TRANSPORTATION_OPTIONS[0]);
    setTransportationCustom('');
    setGeneralPurpose('');
    setGeneralRemarks('');
    setRows([
      {
        _localKey: makeLocalKey(),
        visit_date: initialDate,
        start_time: '08:00',
        end_time: '12:00',
        project_batch: defaultBatchOption,
        barangay: prefill?.barangay || '',
        planned_activities: '',
        is_overnight: false,
        remarks: '',
      },
    ]);
  }, [isOpen, mode, initialSchedule, prefill, currentUser.name, currentUser.username, isAdmin, defaultBatchOption]);

  const effectiveTransportation =
    transportationSelect === 'Other' ? transportationCustom.trim() : transportationSelect;

  const outOfRangeRowCount = useMemo(
    () =>
      rows.filter(
        (r) => r.visit_date && (r.visit_date < startDate || r.visit_date > endDate)
      ).length,
    [rows, startDate, endDate]
  );

  const handleAddRow = (template?: Partial<InternalRow>) => {
    const lastRow = rows[rows.length - 1];
    const suggestedDate =
      template?.visit_date ||
      (lastRow && lastRow.visit_date >= startDate && lastRow.visit_date <= endDate
        ? lastRow.visit_date
        : startDate);

    setRows((prev) => [
      ...prev,
      {
        _localKey: makeLocalKey(),
        visit_date: suggestedDate,
        start_time: template?.start_time || '08:00',
        end_time: template?.end_time || '12:00',
        project_batch: template?.project_batch || defaultProjectBatch,
        barangay: template?.barangay || '',
        planned_activities: template?.planned_activities || '',
        is_overnight: template?.is_overnight ?? false,
        remarks: template?.remarks || '',
      },
    ]);
  };

  const handleAddSameDayAfternoon = (sourceRow: InternalRow) => {
    handleAddRow({
      visit_date: sourceRow.visit_date,
      start_time: '13:30',
      end_time: '16:30',
      project_batch: sourceRow.project_batch || defaultProjectBatch,
      barangay: '',
      planned_activities: '',
      is_overnight: false,
      remarks: '',
    });
  };

  const handleUpdateRow = (key: string, patch: Partial<InternalRow>) => {
    setRows((prev) => prev.map((r) => (r._localKey === key ? { ...r, ...patch } : r)));
  };

  const handleRemoveRow = (key: string) => {
    setRows((prev) => prev.filter((r) => r._localKey !== key));
  };

  const handleSortRows = () => {
    setRows((prev) => sortItineraryChronologically(prev));
  };

  const handleDefaultBatchChange = (nextBatch: string) => {
    const prevBatch = defaultProjectBatch;
    setDefaultProjectBatch(nextBatch);
    // Cascade to rows that still match the previous header default
    setRows((prev) =>
      prev.map((r) =>
        !r.project_batch || r.project_batch === prevBatch
          ? { ...r, project_batch: nextBatch }
          : r
      )
    );
  };

  const validateBeforeSubmit = (saveAsDraft: boolean): string | null => {
    if (!startDate || !endDate) return 'Start Date and End Date are required.';
    if (endDate < startDate) return 'End Date cannot be earlier than Start Date.';

    if (mode === 'amend' && !amendmentReason.trim()) {
      return 'An Amendment Reason is required to log changes to a linked schedule.';
    }

    if (!saveAsDraft) {
      if (!defaultProjectBatch.trim()) return 'Default Project Batch is required.';
      if (!effectiveTransportation) return 'Transportation mode is required.';
      if (!generalPurpose.trim()) return 'General Purpose of Travel is required.';
      if (rows.length === 0) return 'Please add at least one daily itinerary row.';
    }

    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i];
      const rowNum = i + 1;
      if (!r.visit_date) return `Itinerary row #${rowNum}: Visit Date is required.`;
      if (r.visit_date < startDate || r.visit_date > endDate) {
        return `Itinerary row #${rowNum}: Visit Date (${r.visit_date}) must be between ${startDate} and ${endDate}.`;
      }
      if (!r.start_time || !r.end_time) {
        return `Itinerary row #${rowNum}: Start Time and End Time are required.`;
      }
      if (r.end_time <= r.start_time) {
        return `Itinerary row #${rowNum}: End Time must be later than Start Time.`;
      }
      if (!r.barangay.trim()) {
        return `Itinerary row #${rowNum}: Barangay / Destination is required.`;
      }
      if (!saveAsDraft && !r.planned_activities.trim()) {
        return `Itinerary row #${rowNum}: Planned Activities are required.`;
      }
    }

    return null;
  };

  const handleSubmit = async (saveAsDraft: boolean) => {
    setError(null);
    const validationErr = validateBeforeSubmit(saveAsDraft);
    if (validationErr) {
      setError(validationErr);
      return;
    }

    const sortedRows = sortItineraryChronologically(rows);
    setRows(sortedRows);

    const payload: FieldTravelFormPayload = {
      coordinator_username: isAdmin ? coordinatorUsername : currentUser.username,
      start_date: startDate,
      end_date: endDate,
      default_project_batch: defaultProjectBatch,
      transportation: effectiveTransportation || 'SBU Service Vehicle',
      general_purpose: generalPurpose.trim(),
      general_remarks: generalRemarks.trim(),
      save_as_draft: saveAsDraft,
      itinerary_items: sortedRows.map(({ _localKey, ...rest }) => ({
        ...rest,
        project_batch: rest.project_batch.trim() || defaultProjectBatch,
      })),
    };

    setSaving(true);
    let res: { ok: boolean; error?: string };
    if (mode === 'create') {
      res = await onSaveCreate(payload);
    } else if (mode === 'edit' && initialSchedule) {
      res = await onSaveEdit(initialSchedule.travel_id, payload);
    } else if (mode === 'amend' && initialSchedule) {
      res = await onSaveAmend(initialSchedule.travel_id, amendmentReason.trim(), payload);
    } else {
      res = { ok: false, error: 'Invalid form state.' };
    }
    setSaving(false);

    if (res.ok) {
      onClose();
    } else if (res.error) {
      setError(res.error);
    }
  };

  if (!isOpen) return null;

  const titleText =
    mode === 'amend'
      ? `Amend Schedule (${initialSchedule?.travel_id})`
      : mode === 'edit'
      ? `Edit Travel Schedule (${initialSchedule?.travel_id})`
      : 'New Field Travel Schedule';

  return (
    <NativeModalDialog
      isOpen={isOpen}
      onRequestClose={onClose}
      labelledBy={headingId}
      maxWidthClass="w-full sm:max-w-4xl"
    >
      {/* Modal Header */}
      <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-950/40 shrink-0">
        <div className="flex items-center gap-3">
          <IconBox variant={mode === 'amend' ? 'amber' : 'teal'}>
            <Calendar className="w-[18px] h-[18px]" strokeWidth={1.85} />
          </IconBox>
          <div>
            <h3
              id={headingId}
              className="font-display text-base sm:text-lg font-semibold tracking-[-0.015em] text-slate-900 dark:text-white"
            >
              {titleText}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {mode === 'amend'
                ? 'Explicit amendment mode — changes and reason will be permanently logged.'
                : 'Define travel window (11_FIELD_TRAVEL_SCHEDULE) and daily barangay itinerary (12_FIELD_VISIT_ITINERARY).'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          aria-label="Close form"
        >
          <X className="w-5 h-5" strokeWidth={1.85} />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-5 scrollbar-thin">
        {error && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-medium text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {/* Amend Mode Warning & Required Reason */}
        {mode === 'amend' && (
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
              <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              Linked Schedule Amendment Audit
              {initialSchedule?.linked_allowance_request_id
                ? ` (${initialSchedule.linked_allowance_request_id})`
                : ''}
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-amber-900 dark:text-amber-200 block">
                Amendment Reason <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                autoFocus
                value={amendmentReason}
                onChange={(e) => setAmendmentReason(e.target.value)}
                placeholder="Explain why the dates, transportation, or barangay itinerary are being amended..."
                className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
            </div>
          </div>
        )}

        {/* SECTION 1: 11_FIELD_TRAVEL_SCHEDULE Header */}
        <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/30 border border-slate-200/80 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Travel Schedule Header (11_FIELD_TRAVEL_SCHEDULE)
            </h4>
            {initialSchedule?.travel_id && (
              <span className="font-mono text-xs font-bold text-teal-700 dark:text-teal-300">
                {initialSchedule.travel_id}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {/* Coordinator (Auto-populated from active user session) */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                SBU Coordinator
              </label>
              {isAdmin && mode === 'create' && coordinators.length > 0 ? (
                <select
                  value={coordinatorUsername}
                  onChange={(e) => {
                    const selected = coordinators.find((c) => c.username === e.target.value);
                    setCoordinatorUsername(e.target.value);
                    if (selected) setCoordinatorName(selected.name);
                  }}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                >
                  {coordinators
                    .filter((c) => c.is_active)
                    .map((c) => (
                      <option key={c.id} value={c.username}>
                        {c.name} ({c.personnel_type})
                      </option>
                    ))}
                </select>
              ) : (
                <div className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 flex items-center justify-between">
                  <span className="truncate">{coordinatorName}</span>
                  <span className="text-[10px] font-normal text-slate-400 ml-2 shrink-0">
                    Session
                  </span>
                </div>
              )}
            </div>

            {/* Start Date */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                Start Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setStartDate(val);
                  if (val && endDate < val) setEndDate(val);
                }}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>

            {/* End Date */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                End Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={endDate}
                min={startDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>

            {/* Default Project Batch (Multi-Select) */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                Default Project Batch <span className="text-rose-500">*</span>
              </label>
              <ProjectBatchMultiSelect
                value={defaultProjectBatch}
                options={projectBatches}
                onChange={handleDefaultBatchChange}
                placeholder="Select project batch(es)..."
                ariaLabel="Default Project Batch"
              />
            </div>

            {/* Transportation */}
            <div className="space-y-1.5 sm:col-span-2 lg:col-span-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                Transportation <span className="text-rose-500">*</span>
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  value={transportationSelect}
                  onChange={(e) => setTransportationSelect(e.target.value)}
                  className="flex-1 min-h-[40px] px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                >
                  {TRANSPORTATION_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                  <option value="Other">Other (Specify)</option>
                </select>
                {transportationSelect === 'Other' && (
                  <input
                    type="text"
                    value={transportationCustom}
                    onChange={(e) => setTransportationCustom(e.target.value)}
                    placeholder="Specify vehicle or transport..."
                    className="flex-1 min-h-[40px] px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                )}
              </div>
            </div>

            {/* General Purpose */}
            <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                General Purpose of Travel <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={generalPurpose}
                onChange={(e) => setGeneralPurpose(e.target.value)}
                placeholder="e.g., Quarterly Preventive Maintenance, Inverter Audit & Barangay Coordination"
                className="w-full min-h-[40px] px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>

            {/* General Remarks */}
            <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                General Remarks
              </label>
              <textarea
                rows={2}
                value={generalRemarks}
                onChange={(e) => setGeneralRemarks(e.target.value)}
                placeholder="Optional coordination notes, equipment checklist, or special travel instructions..."
                className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500 resize-none"
              />
            </div>
          </div>
        </div>

        {/* SECTION 2: 12_FIELD_VISIT_ITINERARY Dynamic Multi-Row Builder */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Daily Visit Itinerary (12_FIELD_VISIT_ITINERARY) — {rows.length}{' '}
                {rows.length === 1 ? 'Row' : 'Rows'}
              </h4>
              <p className="text-[11px] text-slate-400">
                Add multiple barangay stops per day (e.g., morning &amp; afternoon). Visit Dates are constrained between {startDate} and {endDate}.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {rows.length > 1 && (
                <button
                  type="button"
                  onClick={handleSortRows}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                  title="Sort rows chronologically by Visit Date and Start Time"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  Sort Chronologically
                </button>
              )}
              <button
                type="button"
                onClick={() => handleAddRow()}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Itinerary Row
              </button>
            </div>
          </div>

          {outOfRangeRowCount > 0 && (
            <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-[11px] font-medium text-amber-800 dark:text-amber-200">
              {outOfRangeRowCount} itinerary {outOfRangeRowCount === 1 ? 'row has' : 'rows have'} a Visit Date outside {startDate} – {endDate}. Adjust them before saving.
            </div>
          )}

          {rows.length === 0 ? (
            <div className="p-6 rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-800 text-center space-y-2">
              <p className="text-xs text-slate-400">
                No itinerary rows yet. Drafts can be saved empty or with partial rows; finalized schedules require at least one visit row.
              </p>
              <button
                type="button"
                onClick={() => handleAddRow()}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add First Visit Row
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {rows.map((row, idx) => {
                const isDateOutOfRange =
                  Boolean(row.visit_date) && (row.visit_date < startDate || row.visit_date > endDate);
                const isTimeInvalid =
                  Boolean(row.start_time && row.end_time) && row.end_time <= row.start_time;

                return (
                  <div
                    key={row._localKey}
                    className={`p-3.5 rounded-xl border transition-colors space-y-3 ${
                      isDateOutOfRange || isTimeInvalid
                        ? 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-300 dark:border-rose-800'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {/* Row Header Strip */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800/80">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                        <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-teal-500/15 text-teal-700 dark:text-teal-300 font-mono text-[11px] font-bold">
                          {idx + 1}
                        </span>
                        <span>Visit Stop</span>
                        {row.visit_date && (
                          <span className="font-mono text-[11px] font-normal text-slate-400">
                            ({row.visit_date} · {row.start_time || '--:--'}–{row.end_time || '--:--'})
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleAddSameDayAfternoon(row)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors cursor-pointer"
                          title="Add another barangay stop on the same Visit Date"
                        >
                          <CopyPlus className="w-3.5 h-3.5" />
                          + Same-Day Stop
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(row._localKey)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                          aria-label={`Remove itinerary row ${idx + 1}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove
                        </button>
                      </div>
                    </div>

                    {/* Row Fields Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                      {/* Visit Date */}
                      <div className="sm:col-span-3 space-y-1">
                        <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          Visit Date <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="date"
                          value={row.visit_date}
                          min={startDate}
                          max={endDate}
                          onChange={(e) =>
                            handleUpdateRow(row._localKey, { visit_date: e.target.value })
                          }
                          className={`w-full min-h-[42px] px-2.5 py-1.5 rounded-xl text-xs bg-white dark:bg-slate-900 border text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500 ${
                            isDateOutOfRange
                              ? 'border-rose-500'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                        />
                      </div>

                      {/* Start & End Time */}
                      <div className="sm:col-span-4 space-y-1">
                        <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                          <Clock className="w-3 h-3 text-teal-600" />
                          Time / Schedule <span className="text-rose-500">*</span>
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="time"
                            aria-label={`Row ${idx + 1} start time`}
                            value={row.start_time}
                            onChange={(e) =>
                              handleUpdateRow(row._localKey, { start_time: e.target.value })
                            }
                            className="w-full min-h-[42px] px-2 py-1.5 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                          />
                          <span className="text-slate-400 text-xs">–</span>
                          <input
                            type="time"
                            aria-label={`Row ${idx + 1} end time`}
                            value={row.end_time}
                            onChange={(e) =>
                              handleUpdateRow(row._localKey, { end_time: e.target.value })
                            }
                            className={`w-full min-h-[42px] px-2 py-1.5 rounded-xl text-xs bg-white dark:bg-slate-900 border text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500 ${
                              isTimeInvalid
                                ? 'border-rose-500'
                                : 'border-slate-300 dark:border-slate-700'
                            }`}
                          />
                        </div>
                      </div>

                      {/* Barangay / Destination */}
                      <div className="sm:col-span-5 space-y-1">
                        <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          Barangay / Destination <span className="text-rose-500">*</span>
                        </label>
                        <SearchableLocationSelect
                          value={row.barangay}
                          onChange={(val) => handleUpdateRow(row._localKey, { barangay: val })}
                          memoBarangays={[]}
                          allBarangays={adminBarangays}
                          placeholder="Select Barangay..."
                        />
                      </div>

                      {/* Per-Row Project Batch (Multi-Select) */}
                      <div className="sm:col-span-4 space-y-1">
                        <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          Project Batch (Row)
                        </label>
                        <ProjectBatchMultiSelect
                          value={row.project_batch}
                          options={projectBatches}
                          compact
                          onChange={(nextBatch) =>
                            handleUpdateRow(row._localKey, { project_batch: nextBatch })
                          }
                          placeholder="Inherit default..."
                          ariaLabel={`Row ${idx + 1} project batches`}
                        />
                      </div>

                      {/* Overnight? Yes/No Toggle */}
                      <div className="sm:col-span-3 space-y-1">
                        <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block">
                          Overnight?
                        </label>
                        <div
                          role="group"
                          aria-label={`Row ${idx + 1} overnight stay`}
                          className="grid grid-cols-2 rounded-xl border border-slate-300 dark:border-slate-700 overflow-hidden min-h-[40px]"
                        >
                          <button
                            type="button"
                            onClick={() => handleUpdateRow(row._localKey, { is_overnight: false })}
                            className={`flex items-center justify-center gap-1 text-xs font-semibold transition-colors cursor-pointer ${
                              !row.is_overnight
                                ? 'bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900'
                                : 'bg-white dark:bg-slate-900 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            <Sun className="w-3 h-3" />
                            No
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateRow(row._localKey, { is_overnight: true })}
                            className={`flex items-center justify-center gap-1 text-xs font-semibold transition-colors cursor-pointer ${
                              row.is_overnight
                                ? 'bg-indigo-600 text-white'
                                : 'bg-white dark:bg-slate-900 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            <Moon className="w-3 h-3" />
                            Yes
                          </button>
                        </div>
                      </div>

                      {/* Row Remarks */}
                      <div className="sm:col-span-5 space-y-1">
                        <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          Remarks
                        </label>
                        <input
                          type="text"
                          value={row.remarks}
                          onChange={(e) =>
                            handleUpdateRow(row._localKey, { remarks: e.target.value })
                          }
                          placeholder="Optional stop notes or contact person..."
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                        />
                      </div>

                      {/* Planned Activities */}
                      <div className="sm:col-span-12 space-y-1">
                        <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          Planned Activities <span className="text-rose-500">*</span>
                        </label>
                        <textarea
                          rows={2}
                          value={row.planned_activities}
                          onChange={(e) =>
                            handleUpdateRow(row._localKey, { planned_activities: e.target.value })
                          }
                          placeholder="Describe inspection, maintenance, collection audit, or MCO coordination tasks..."
                          className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500 resize-none"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Footer Actions */}
      <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          Cancel
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {mode !== 'amend' &&
            (mode === 'create' || initialSchedule?.status === 'Draft') && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSubmit(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save as Draft
              </button>
            )}

          {mode === 'amend' ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSubmit(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Confirm &amp; Log Amendment
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSubmit(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {mode === 'edit' && initialSchedule?.status !== 'Draft'
                ? 'Save Changes'
                : 'Save Travel Schedule'}
            </button>
          )}
        </div>
      </div>
    </NativeModalDialog>
  );
};
