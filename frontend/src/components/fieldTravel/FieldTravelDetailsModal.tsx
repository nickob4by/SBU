import React, { useId } from 'react';
import {
  Calendar,
  Truck,
  User,
  Briefcase,
  MapPin,
  Clock,
  Moon,
  History,
  Lock,
  Pencil,
  FileCheck2,
  Ban,
  Trash2,
  AlertTriangle,
  X,
} from 'lucide-react';
import {
  FieldTravelSchedule,
  formatReadableDate,
  formatTimeRange12h,
  getTravelStatusMeta,
  groupItineraryByDate,
} from '../../types/fieldTravel';
import { NativeModalDialog } from '../common/NativeModalDialog';
import { IconBox } from '../common/IconBox';
import { CopySerialButton } from '../common/CopySerialButton';

interface FieldTravelDetailsModalProps {
  schedule: FieldTravelSchedule | null;
  canManage: boolean;
  onClose: () => void;
  onEdit: (schedule: FieldTravelSchedule) => void;
  onAmend: (schedule: FieldTravelSchedule) => void;
  onCreateAllowanceRequest: (schedule: FieldTravelSchedule) => void;
  onCancelSchedule: (schedule: FieldTravelSchedule) => void;
  onDeleteSchedule?: (schedule: FieldTravelSchedule) => void;
}

export const FieldTravelDetailsModal: React.FC<FieldTravelDetailsModalProps> = ({
  schedule,
  canManage,
  onClose,
  onEdit,
  onAmend,
  onCreateAllowanceRequest,
  onCancelSchedule,
  onDeleteSchedule,
}) => {
  const headingId = useId();

  if (!schedule) return null;

  const statusMeta = getTravelStatusMeta(schedule.status);
  const groupedDays = groupItineraryByDate(schedule.itinerary_items || []);
  const isDraftOrSaved =
    schedule.status === 'Draft' ||
    schedule.status === 'Saved - Awaiting Travel Allowance Request';
  const isLinkedOrAmended =
    schedule.status === 'Linked to Travel Allowance Request' ||
    schedule.status === 'Amended';
  const hasLinkedAllowance =
    schedule.status === 'Linked to Travel Allowance Request' ||
    Boolean(schedule.linked_allowance_request_id);
  const isCancelled = schedule.status === 'Cancelled';

  return (
    <NativeModalDialog
      isOpen={Boolean(schedule)}
      onRequestClose={onClose}
      labelledBy={headingId}
      maxWidthClass="w-full sm:max-w-3xl"
    >
      {/* Modal Header */}
      <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-950/40 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <IconBox variant="teal">
            <Calendar className="w-[18px] h-[18px]" strokeWidth={1.85} />
          </IconBox>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3
                id={headingId}
                className="font-display text-base sm:text-lg font-semibold tracking-[-0.015em] text-slate-900 dark:text-white"
              >
                <CopySerialButton
                  value={schedule.travel_id}
                  className="text-teal-700 dark:text-teal-300"
                />
              </h3>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusMeta.badgeClass}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                {statusMeta.label}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {schedule.coordinator_name} · Created {schedule.created_at}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          aria-label="Close details"
        >
          <X className="w-5 h-5" strokeWidth={1.85} />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-5 scrollbar-thin">
        {/* Immutability / Linked / Cancelled Notice */}
        {isLinkedOrAmended && (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
            <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">
                Immutability Rule Active
                {schedule.linked_allowance_request_id
                  ? ` (Linked to ${schedule.linked_allowance_request_id})`
                  : ''}
              </div>
              <p className="text-[11px] text-amber-800/90 dark:text-amber-300/90 mt-0.5">
                Silent edits are disabled once linked to a Travel Allowance Request. Use the explicit{' '}
                <strong>Amend Schedule</strong> action to log an audited change.
              </p>
            </div>
          </div>
        )}

        {isCancelled && (
          <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 flex items-start gap-2.5 text-xs text-rose-900 dark:text-rose-200">
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">Schedule Cancelled (Transaction Number Retired)</div>
              <p className="text-[11px] mt-0.5">
                {schedule.cancellation_reason || 'No cancellation reason recorded.'}
              </p>
            </div>
          </div>
        )}

        {/* Header Metadata (11_FIELD_TRAVEL_SCHEDULE) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 text-xs">
          <div>
            <div className="text-[10.5px] text-slate-400 flex items-center gap-1">
              <User className="w-3 h-3" /> Coordinator
            </div>
            <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
              {schedule.coordinator_name}
            </div>
          </div>
          <div>
            <div className="text-[10.5px] text-slate-400 flex items-center gap-1">
              <Calendar className="w-3 h-3" /> Travel Period
            </div>
            <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
              {formatReadableDate(schedule.start_date)} – {formatReadableDate(schedule.end_date)}
            </div>
          </div>
          <div>
            <div className="text-[10.5px] text-slate-400 flex items-center gap-1">
              <Briefcase className="w-3 h-3" /> Default Project Batch
            </div>
            <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
              {schedule.default_project_batch || '—'}
            </div>
          </div>
          <div>
            <div className="text-[10.5px] text-slate-400 flex items-center gap-1">
              <Truck className="w-3 h-3" /> Transportation
            </div>
            <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
              {schedule.transportation || '—'}
            </div>
          </div>

          <div className="sm:col-span-2 lg:col-span-4 pt-2 border-t border-slate-200/70 dark:border-slate-700/60 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="text-[10.5px] text-slate-400">General Purpose of Travel</div>
              <p className="font-medium text-slate-800 dark:text-slate-100 mt-0.5">
                {schedule.general_purpose || '—'}
              </p>
            </div>
            <div>
              <div className="text-[10.5px] text-slate-400">General Remarks</div>
              <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                {schedule.general_remarks || '—'}
              </p>
            </div>
          </div>
        </div>

        {/* Chronologically Grouped Daily Itinerary (12_FIELD_VISIT_ITINERARY) */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <MapPin className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              Daily Visit Itinerary ({schedule.itinerary_items.length}{' '}
              {schedule.itinerary_items.length === 1 ? 'stop' : 'stops'})
            </h4>
            <span className="text-[11px] text-slate-400">
              Sorted chronologically by Visit Date &amp; Start Time
            </span>
          </div>

          {groupedDays.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-400">
              No itinerary rows added yet.
            </div>
          ) : (
            <div className="space-y-3">
              {groupedDays.map((day) => (
                <div
                  key={day.date}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                >
                  <div className="px-3.5 py-2 bg-slate-100/80 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700/80 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      {day.label}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {day.rows.length} {day.rows.length === 1 ? 'barangay stop' : 'barangay stops'}
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {day.rows.map((row) => (
                      <div
                        key={row.itinerary_id}
                        className="p-3.5 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1.5 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/70 font-mono text-[11px] font-semibold">
                              <Clock className="w-3 h-3" />
                              {formatTimeRange12h(row.start_time, row.end_time)}
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {row.barangay}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10.5px] font-medium">
                              {row.project_batch}
                            </span>
                            {row.is_overnight && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[10.5px] font-semibold">
                                <Moon className="w-3 h-3 fill-current" />
                                Overnight: Yes
                              </span>
                            )}
                          </div>
                          <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                            {row.planned_activities || '—'}
                          </p>
                          {row.remarks && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Remarks: {row.remarks}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Amendment Audit Trail */}
        {schedule.amendment_logs && schedule.amendment_logs.length > 0 && (
          <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <History className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              Amendment Audit Log ({schedule.amendment_logs.length})
            </h4>
            <div className="space-y-2">
              {schedule.amendment_logs.map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/50 text-xs space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-amber-900 dark:text-amber-200">
                      {log.amended_by}
                    </span>
                    <span className="font-mono text-[11px] text-amber-700 dark:text-amber-400">
                      {log.amended_at}
                    </span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-200">
                    <span className="font-semibold">Reason:</span> {log.reason}
                  </p>
                  <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                    {log.changes.map((chg, idx) => (
                      <li key={idx}>{chg}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Footer Action Bar */}
      <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          {canManage && !isCancelled && (
            <button
              type="button"
              disabled={hasLinkedAllowance}
              title={
                hasLinkedAllowance
                  ? `Cancel or unlink ${schedule.linked_allowance_request_id || 'the linked Travel Allowance Request'} before cancelling this schedule.`
                  : 'Cancel this travel schedule'
              }
              onClick={() => {
                if (hasLinkedAllowance) return;
                onCancelSchedule(schedule);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                hasLinkedAllowance
                  ? 'text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/60 cursor-not-allowed opacity-75'
                  : 'text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border-rose-200/80 dark:border-rose-800/60 cursor-pointer'
              }`}
            >
              <Ban className="w-3.5 h-3.5" />
              Cancel Schedule
            </button>
          )}
          {canManage && onDeleteSchedule && (
            <button
              type="button"
              disabled={hasLinkedAllowance}
              title={
                hasLinkedAllowance
                  ? `Delete or cancel ${schedule.linked_allowance_request_id || 'the linked Travel Allowance Request'} before deleting this schedule.`
                  : 'Permanently delete this travel schedule'
              }
              onClick={() => {
                if (hasLinkedAllowance) return;
                onDeleteSchedule(schedule);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                hasLinkedAllowance
                  ? 'text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/60 cursor-not-allowed opacity-75'
                  : 'text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border-rose-200/80 dark:border-rose-800/60 cursor-pointer'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Schedule
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Close
          </button>

          {canManage && isDraftOrSaved && (
            <button
              type="button"
              onClick={() => onEdit(schedule)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Schedule
            </button>
          )}

          {canManage && schedule.status === 'Saved - Awaiting Travel Allowance Request' && (
            <button
              type="button"
              onClick={() => onCreateAllowanceRequest(schedule)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              Create Travel Allowance Request
            </button>
          )}

          {canManage && isLinkedOrAmended && (
            <button
              type="button"
              onClick={() => onAmend(schedule)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              Amend Schedule
            </button>
          )}
        </div>
      </div>
    </NativeModalDialog>
  );
};
