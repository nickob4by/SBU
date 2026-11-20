import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  DollarSign,
  FileCheck2,
  History,
  Link2,
  Loader2,
  Lock,
  MapPin,
  Moon,
  Pencil,
  Printer,
  RotateCcw,
  Route,
  ShieldAlert,
  Trash2,
  Truck,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { API_BASE } from '../../config/apiConfig';
import { authFetch } from '../../utils/authToken';
import {
  formatReadableDate,
  formatTimeRange12h,
  groupItineraryByDate,
} from '../../types/fieldTravel';
import {
  TravelAllowanceRequest,
  formatPeso,
  getLatestApproverFeedback,
  getTaStatusMeta,
  isSelfOwnedRequest,
  roundCurrency,
} from '../../types/travelAllowance';
import { useConfirm, useNotification } from '../../context/NotificationContext';
import { NativeModalDialog } from '../common/NativeModalDialog';
import { AdminDeleteConfirmModal } from '../common/AdminDeleteConfirmModal';
import { IconBox } from '../common/IconBox';
import { CopySerialButton } from '../common/CopySerialButton';

interface TravelAllowanceReviewModalProps {
  request: TravelAllowanceRequest | null;
  currentUser?: {
    id?: string;
    name: string;
    username: string;
    is_admin?: boolean;
    allowed_subtabs?: string[];
  } | null;
  onClose: () => void;
  onUpdated: (updated: TravelAllowanceRequest) => void;
  onDeleted?: (deletedId: string) => void;
  onEditDraftOrRevision: (req: TravelAllowanceRequest) => void;
  onOpenPrintPdf: (req: TravelAllowanceRequest) => void;
  onPreviewSchedule?: (req: TravelAllowanceRequest) => void;
}

export const TravelAllowanceReviewModal: React.FC<TravelAllowanceReviewModalProps> = ({
  request,
  currentUser,
  onClose,
  onUpdated,
  onDeleted,
  onEditDraftOrRevision,
  onOpenPrintPdf,
  onPreviewSchedule,
}) => {
  const headingId = useId();
  const tooltipId = useId();
  const remarksRef = useRef<HTMLTextAreaElement>(null);
  const notify = useNotification();
  const { confirm } = useConfirm();

  const [remarks, setRemarks] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [isItineraryExpanded, setIsItineraryExpanded] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  useEffect(() => {
    setRemarks('');
    setActionLoading(null);
    setDecisionError(null);
    setIsItineraryExpanded(false);
  }, [request?.id, request?.version, request?.status]);

  if (!request) return null;

  const statusMeta = getTaStatusMeta(request.status);
  const isApproved = request.status === 'Approved';
  const isSelfRequest = isSelfOwnedRequest(request, currentUser);
  const hasApproverRole = Boolean(
    currentUser?.is_admin ||
      currentUser?.allowed_subtabs?.includes('req-travel-allowance-approve')
  );
  const canReviewDecision =
    hasApproverRole &&
    (request.status === 'For Approval' || request.status === 'Resubmitted');
  const canEdit =
    (Boolean(currentUser?.is_admin) || isSelfRequest) &&
    (request.status === 'Draft' || request.status === 'Returned for Revision');
  const canCancel =
    (Boolean(currentUser?.is_admin) || isSelfRequest) &&
    request.status !== 'Approved' &&
    request.status !== 'Cancelled';
  const canDelete =
    Boolean(currentUser?.is_admin) || (isSelfRequest && request.status !== 'Approved');

  const groupedDays = request.schedule_snapshot
    ? groupItineraryByDate(request.schedule_snapshot.itinerary_items || [])
    : [];
  const itinerarySummary = (() => {
    const items = request.schedule_snapshot?.itinerary_items || [];
    const distinctBarangays = new Set(
      items.map((it) => it.barangay.trim()).filter(Boolean)
    ).size;
    const overnightCount = groupedDays.filter((d) =>
      d.rows.some((r) => r.is_overnight)
    ).length;
    return `${groupedDays.length} ${groupedDays.length === 1 ? 'day' : 'days'} • ${distinctBarangays} ${distinctBarangays === 1 ? 'barangay' : 'barangays'} • ${overnightCount} overnight`;
  })();
  const latestFeedback = getLatestApproverFeedback(request);

  const handleDecision = async (decision: 'approve' | 'disapprove' | 'return') => {
    setDecisionError(null);
    const trimmed = remarks.trim();
    if ((decision === 'disapprove' || decision === 'return') && !trimmed) {
      setDecisionError(
        decision === 'disapprove'
          ? 'Mandatory remarks are required when disapproving a request.'
          : 'Mandatory remarks are required when returning a request for revision.'
      );
      remarksRef.current?.focus();
      return;
    }

    setActionLoading(decision);
    try {
      const res = await authFetch(
        `${API_BASE}/api/requests/travel-allowances/${encodeURIComponent(request.id)}/decision`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ decision, remarks: trimmed }),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDecisionError(body.message || body.error || 'Could not process approval decision.');
        return;
      }
      notify.success(
        `${request.id} marked as ${(body as TravelAllowanceRequest).status}.`
      );
      onUpdated(body as TravelAllowanceRequest);
    } catch {
      setDecisionError('Network error while recording approval decision.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleCancelRequest = async () => {
    const ok = await confirm({
      title: `Cancel ${request.id}?`,
      message: request.travel_id
        ? `Cancelling ${request.id} permanently retires this SBU-TA number and releases linked schedule ${request.travel_id} back to Saved - Awaiting Travel Allowance Request.`
        : `Cancelling ${request.id} permanently marks it Cancelled and retires its SBU-TA number.`,
      confirmText: 'Cancel Request',
      cancelText: 'Keep Request',
      variant: 'danger',
      targetBadge: request.id,
    });
    if (!ok) return;

    setActionLoading('cancel');
    try {
      const res = await authFetch(
        `${API_BASE}/api/requests/travel-allowances/${encodeURIComponent(request.id)}/cancel`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            reason: remarks.trim() || 'Cancelled by requester.',
          }),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDecisionError(body.message || body.error || 'Could not cancel request.');
        return;
      }
      notify.warning(`${request.id} marked as Cancelled.`);
      onUpdated(body as TravelAllowanceRequest);
    } catch {
      setDecisionError('Network error while cancelling request.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteRequest = () => {
    setIsDeleteModalOpen(true);
  };

  const executeDeleteRequest = async (adminPassword: string) => {
    const res = await authFetch(
      `${API_BASE}/api/requests/travel-allowances/${encodeURIComponent(request.id)}`,
      {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Password': adminPassword,
        },
        body: JSON.stringify({ password: adminPassword }),
      }
    );
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(body.message || body.error || 'Could not delete request.');
    }
    notify.success(`${request.id} permanently deleted.`);
    setIsDeleteModalOpen(false);
    if (onDeleted) {
      onDeleted(request.id);
    } else {
      onClose();
    }
  };

  return (
    <NativeModalDialog
      isOpen={Boolean(request)}
      onRequestClose={onClose}
      labelledBy={headingId}
      maxWidthClass="w-full sm:max-w-4xl"
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-950/40 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <IconBox variant="teal">
            <FileCheck2 className="w-[18px] h-[18px]" strokeWidth={1.85} />
          </IconBox>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3
                id={headingId}
                className="font-display text-base sm:text-lg font-semibold tracking-[-0.015em] text-slate-900 dark:text-white"
              >
                <CopySerialButton
                  value={request.ta_id || request.id}
                  alwaysVisible
                  className="text-teal-700 dark:text-teal-300"
                />
              </h3>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusMeta.badgeClass}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                {statusMeta.label}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300">
                v{request.version}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {request.coordinator_name || request.personnel}
              {request.travel_id ? ` · Linked to ${request.travel_id}` : ''}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          aria-label="Close review modal"
        >
          <X className="w-5 h-5" strokeWidth={1.85} />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-5 scrollbar-thin">
        {/* Header Metadata + Route Details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 text-xs">
          <div>
            <div className="text-[10.5px] text-slate-400 flex items-center gap-1">
              <User className="w-3 h-3" /> Coordinator
            </div>
            <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
              {request.coordinator_name || request.personnel}
            </div>
          </div>
          <div>
            <div className="text-[10.5px] text-slate-400 flex items-center gap-1">
              <Link2 className="w-3 h-3" /> Linked Travel_ID
            </div>
            <div className="mt-0.5">
              {request.travel_id ? (
                onPreviewSchedule ? (
                  <button
                    type="button"
                    onClick={() => onPreviewSchedule(request)}
                    title={`Preview source Travel Schedule ${request.travel_id}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/40 dark:hover:bg-teal-900/50 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/70 font-mono font-semibold transition-colors cursor-pointer"
                  >
                    <Link2 className="w-3 h-3" />
                    {request.travel_id}
                  </button>
                ) : (
                  <span className="font-mono font-semibold text-teal-700 dark:text-teal-300">
                    {request.travel_id}
                  </span>
                )
              ) : (
                <span className="font-mono text-slate-400">Standalone</span>
              )}
            </div>
          </div>
          <div>
            <div className="text-[10.5px] text-slate-400 flex items-center gap-1">
              <Calendar className="w-3 h-3" /> Travel Dates
            </div>
            <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
              {formatReadableDate(request.departure_date)} –{' '}
              {formatReadableDate(request.return_date)}
            </div>
          </div>
          <div>
            <div className="text-[10.5px] text-slate-400 flex items-center gap-1">
              <Truck className="w-3 h-3" /> Transportation
            </div>
            <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
              {request.transportation || '—'}
            </div>
          </div>

          <div className="sm:col-span-2 lg:col-span-4 pt-2 border-t border-slate-200/70 dark:border-slate-700/60 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <div className="text-[10.5px] text-slate-400 flex items-center gap-1">
                <Route className="w-3 h-3" /> Via General Santos (Gensan)?
              </div>
              <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                {request.via_gensan ? 'Yes (Via Gensan)' : 'No (Direct Route)'}
              </div>
            </div>
            <div>
              <div className="text-[10.5px] text-slate-400">Route / Travel Details</div>
              <p className="text-slate-700 dark:text-slate-200 mt-0.5">
                {request.route_details || '—'}
              </p>
            </div>
            <div>
              <div className="text-[10.5px] text-slate-400">Other Travel Details</div>
              <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                {request.other_travel_details || request.remarks || '—'}
              </p>
            </div>
          </div>
        </div>

        {/* Prominent Approver Feedback Callout for Returned / Disapproved */}
        {latestFeedback && (
          <div
            role="status"
            className={`p-3.5 rounded-xl border text-xs space-y-1 ${
              request.status === 'Disapproved'
                ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60 text-rose-900 dark:text-rose-200'
                : 'bg-orange-50 dark:bg-orange-950/30 border-orange-200 dark:border-orange-800/60 text-orange-900 dark:text-orange-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
              <span className="flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                Approver Feedback ({latestFeedback.actorName})
              </span>
              {latestFeedback.timestamp && (
                <span className="font-mono text-[11px] opacity-80">
                  {latestFeedback.timestamp}
                </span>
              )}
            </div>
            <p className="pl-5.5 leading-relaxed">{latestFeedback.remarks}</p>
          </div>
        )}

        {/* Collapsible Chronological Itinerary Snapshot (Collapsed by default for above-the-fold clarity) */}
        {groupedDays.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <button
              type="button"
              aria-expanded={isItineraryExpanded}
              onClick={() => setIsItineraryExpanded((prev) => !prev)}
              className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100/80 dark:hover:bg-slate-800 flex flex-wrap items-center justify-between gap-2 text-left transition-colors cursor-pointer"
            >
              <div className="flex flex-wrap items-center gap-2">
                {isItineraryExpanded ? (
                  <ChevronDown className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                )}
                <MapPin className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                <span className="font-display text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                  Chronological Itinerary Snapshot ({request.travel_id})
                </span>
                <span className="px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/60 text-[11px] font-medium">
                  {itinerarySummary}
                </span>
              </div>
              <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                {isItineraryExpanded ? 'Collapse stops' : 'Expand stops'}
              </span>
            </button>

            {isItineraryExpanded && (
              <div className="p-3 space-y-2 border-t border-slate-200 dark:border-slate-800">
                {groupedDays.map((day) => (
                  <div
                    key={day.date}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                  >
                    <div className="px-3.5 py-1.5 bg-slate-100/80 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700/80 flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-100">
                      <span>{day.label}</span>
                      <span className="text-[11px] font-normal text-slate-500">
                        {day.rows.length} {day.rows.length === 1 ? 'stop' : 'stops'}
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {day.rows.map((it) => (
                        <div
                          key={it.itinerary_id}
                          className="px-3.5 py-2.5 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 font-mono text-[11px] font-semibold">
                              <Clock className="w-3 h-3" />
                              {formatTimeRange12h(it.start_time, it.end_time)}
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {it.barangay}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10.5px]">
                              {it.project_batch}
                            </span>
                            {it.is_overnight && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-[10.5px] font-semibold">
                                <Moon className="w-3 h-3 fill-current" /> Overnight
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {it.planned_activities}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Financial Breakdown */}
        <div className="space-y-3">
          <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            Financial Breakdown &amp; Policy Variance
          </h4>

          <div
            tabIndex={0}
            role="region"
            aria-label="Daily allowance financial breakdown"
            className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800"
          >
            <table className="w-full text-left text-xs border-separate border-spacing-0">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 font-semibold">
                <tr>
                  <th className="py-2 px-3 border-b border-slate-200 dark:border-slate-700">
                    Visit Date
                  </th>
                  <th className="py-2 px-3 border-b border-slate-200 dark:border-slate-700">
                    Barangays &amp; Window
                  </th>
                  <th className="py-2 px-3 border-b border-slate-200 dark:border-slate-700">
                    Overnight
                  </th>
                  <th className="py-2 px-3 border-b border-slate-200 dark:border-slate-700 text-right">
                    Policy Amount
                  </th>
                  <th className="py-2 px-3 border-b border-slate-200 dark:border-slate-700 text-right">
                    Requested
                  </th>
                  <th className="py-2 px-3 border-b border-slate-200 dark:border-slate-700 text-right">
                    Variance
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {request.daily_allowances.map((row) => {
                  const variance = roundCurrency(
                    row.requested_amount - row.policy_computed_amount
                  );
                  return (
                    <tr key={row.id || row.visit_date} className="bg-white dark:bg-slate-900">
                      <td className="py-2 px-3 font-medium whitespace-nowrap">
                        {formatReadableDate(row.visit_date)}
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {row.barangays.join(', ') || '—'}
                        </div>
                        <div className="text-[10.5px] font-mono text-slate-400">
                          {row.time_window}
                        </div>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        {row.is_overnight ? 'Yes' : 'No'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500">
                        {formatPeso(row.policy_computed_amount)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                        {formatPeso(row.requested_amount)}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-mono tabular-nums ${
                          Math.abs(variance) < 0.01
                            ? 'text-slate-400'
                            : variance > 0
                            ? 'text-amber-600 dark:text-amber-400 font-semibold'
                            : 'text-emerald-600 dark:text-emerald-400 font-semibold'
                        }`}
                      >
                        {Math.abs(variance) < 0.01
                          ? '—'
                          : `${variance > 0 ? '+' : ''}${formatPeso(variance)}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {(() => {
            const incidentalAmt = request.incidental_fund.has_incidental
              ? request.incidental_fund.requested_amount
              : 0;
            return (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center p-4 rounded-xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Daily Travel Allowance Total
                  </div>
                  <div className="font-mono text-lg font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {formatPeso(request.daily_allowance_total)}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Incidental Fund{' '}
                    {request.incidental_fund.has_incidental
                      ? `(${request.incidental_fund.purpose})`
                      : '(None)'}
                  </div>
                  <div
                    className={`font-mono text-lg font-semibold tabular-nums mt-0.5 ${
                      incidentalAmt > 0
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {formatPeso(incidentalAmt)}
                  </div>
                  {request.incidental_fund.has_incidental && request.incidental_fund.remarks && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {request.incidental_fund.remarks}
                    </div>
                  )}
                </div>
                <div className="sm:justify-self-end sm:text-right bg-teal-50/80 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/70 rounded-lg px-3.5 py-2">
                  <div className="text-xs font-semibold text-teal-700 dark:text-teal-300">
                    Overall Total Requested
                  </div>
                  <div className="font-mono text-xl font-bold text-teal-900 dark:text-teal-100 tabular-nums mt-0.5">
                    {formatPeso(request.grand_total)}
                  </div>
                </div>
              </div>
            );
          })()}
        </div>

        {/* Approver Decision Panel */}
        {canReviewDecision && (
          <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-600" />
                Approver Review &amp; Decision
              </h4>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Version {request.version} · {request.status}
              </span>
            </div>

            {isSelfRequest ? (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-medium text-rose-800 dark:text-rose-200 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <div>
                  <div className="font-semibold">Self-Approval Disabled</div>
                  <p className="text-[11px] mt-0.5">
                    Coordinators cannot approve, disapprove, or return their own Travel Allowance Requests. Another authorized Approver or Administrator must review this submission.
                  </p>
                </div>
              </div>
            ) : (
              <>
                {decisionError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-center gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{decisionError}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor={`${headingId}-remarks`}
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Approver Remarks{' '}
                    <span className="text-[11px] font-normal text-slate-500">
                      (Mandatory for Disapprove or Return for Revision)
                    </span>
                  </label>
                  <textarea
                    id={`${headingId}-remarks`}
                    ref={remarksRef}
                    rows={2}
                    value={remarks}
                    onChange={(e) => {
                      setRemarks(e.target.value);
                      setDecisionError(null);
                    }}
                    placeholder="Enter review notes, revision instructions, or disapproval justification..."
                    className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={actionLoading !== null}
                    onClick={() => void handleDecision('disapprove')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    {actionLoading === 'disapprove' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" />
                    )}
                    Disapprove
                  </button>

                  <button
                    type="button"
                    disabled={actionLoading !== null}
                    onClick={() => void handleDecision('return')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    {actionLoading === 'return' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="w-3.5 h-3.5" />
                    )}
                    Return for Revision
                  </button>

                  <button
                    type="button"
                    disabled={actionLoading !== null}
                    onClick={() => void handleDecision('approve')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
                  >
                    {actionLoading === 'approve' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    Approve Request
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Approval & Version Audit Log */}
        <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
          <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <History className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            Approval &amp; Version History
          </h4>
          {request.approval_logs.length === 0 ? (
            <p className="text-xs text-slate-400">No approval log entries recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {request.approval_logs.map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/60 text-xs space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 font-mono text-[10px] font-bold">
                        v{log.version}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {log.action}
                      </span>
                      <span className="text-slate-400">
                        ({log.from_status} → {log.to_status})
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {log.timestamp}
                    </span>
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">
                    <span className="font-medium">{log.actor_name}</span>
                    {log.remarks ? ` — ${log.remarks}` : ''}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Footer Action Bar */}
      <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2">
          {canCancel && (
            <button
              type="button"
              disabled={actionLoading !== null}
              onClick={() => void handleCancelRequest()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200/80 dark:border-rose-800/60 transition-colors cursor-pointer"
            >
              <Ban className="w-3.5 h-3.5" />
              Cancel Request
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              disabled={actionLoading !== null}
              onClick={handleDeleteRequest}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200/80 dark:border-rose-800/60 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Request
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

          {canEdit && (
            <button
              type="button"
              onClick={() => onEditDraftOrRevision(request)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              {request.status === 'Returned for Revision'
                ? 'Revise & Resubmit'
                : 'Edit Draft'}
            </button>
          )}

          {/* PDF Generation Lock */}
          <div className="relative group inline-flex items-center">
            <span
              title={!isApproved ? 'Available only after approval' : 'Generate official printable PDF'}
              className="inline-flex"
            >
              <button
                type="button"
                disabled={!isApproved}
                aria-describedby={!isApproved ? tooltipId : undefined}
                onClick={() => {
                  if (isApproved) onOpenPrintPdf(request);
                }}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                  isApproved
                    ? 'bg-teal-700 hover:bg-teal-800 text-white shadow-sm cursor-pointer'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-300 dark:border-slate-700 cursor-not-allowed'
                }`}
              >
                {isApproved ? (
                  <Printer className="w-3.5 h-3.5" />
                ) : (
                  <Lock className="w-3.5 h-3.5" />
                )}
                Generate Printable PDF
              </button>
            </span>
            {!isApproved && (
              <div
                id={tooltipId}
                role="tooltip"
                className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity absolute bottom-full right-0 mb-2 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-medium whitespace-nowrap shadow-lg z-30"
              >
                Available only after approval
              </div>
            )}
          </div>
        </div>
      </div>

      <AdminDeleteConfirmModal
        isOpen={isDeleteModalOpen}
        title={`Delete ${request.id}?`}
        targetBadge={request.id}
        subtitle={request.coordinator_name || request.personnel}
        warningMessage={
          request.travel_id
            ? `Permanently delete ${request.id}? Its SBU-TA number remains retired, and linked schedule ${request.travel_id} will be released back to Saved - Awaiting Travel Allowance Request.`
            : `Permanently delete Travel Allowance Request ${request.id}? Its SBU-TA number remains retired.`
        }
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirmDelete={executeDeleteRequest}
      />
    </NativeModalDialog>
  );
};
