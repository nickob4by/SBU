import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  FileCheck2,
  Link2,
  Loader2,
  Lock,
  MapPin,
  Moon,
  RefreshCw,
  Route,
  Save,
  Send,
  Truck,
  User,
  X,
} from 'lucide-react';
import { API_BASE } from '../../config/apiConfig';
import { authFetch } from '../../utils/authToken';
import {
  FieldTravelSchedule,
  TRANSPORTATION_OPTIONS,
  formatReadableDate,
  formatTimeRange12h,
  groupItineraryByDate,
  normalizeFieldTravelSchedule,
} from '../../types/fieldTravel';
import {
  AllowanceRateConfig,
  DailyAllowanceDetail,
  IncidentalFundRequest,
  TravelAllowanceRequest,
  buildDailyAllowanceDrafts,
  computePolicyDailyAmount,
  formatPeso,
  getLatestApproverFeedback,
  roundCurrency,
} from '../../types/travelAllowance';
import { NativeModalDialog } from '../common/NativeModalDialog';
import { IconBox } from '../common/IconBox';
import { CopySerialButton } from '../common/CopySerialButton';

interface TravelAllowanceWizardModalProps {
  isOpen: boolean;
  editingRequest: TravelAllowanceRequest | null;
  initialTravelId?: string | null;
  rateConfig: AllowanceRateConfig;
  onClose: () => void;
  onSaved: (saved: TravelAllowanceRequest) => void;
}

export const TravelAllowanceWizardModal: React.FC<TravelAllowanceWizardModalProps> = ({
  isOpen,
  editingRequest,
  initialTravelId,
  rateConfig,
  onClose,
  onSaved,
}) => {
  const headingId = useId();
  const baseId = useId();
  const errorSummaryRef = useRef<HTMLDivElement>(null);

  const isEdit = Boolean(editingRequest);
  const isRevision = editingRequest?.status === 'Returned for Revision';

  // Step 1: Schedule Retrieval
  const [lookupTravelId, setLookupTravelId] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [retrievedSchedule, setRetrievedSchedule] = useState<FieldTravelSchedule | null>(null);

  // Step 2: Route & Additional Travel Details
  const [viaGensan, setViaGensan] = useState(false);
  const [transportation, setTransportation] = useState(TRANSPORTATION_OPTIONS[0]);
  const [routeDetails, setRouteDetails] = useState('');
  const [otherTravelDetails, setOtherTravelDetails] = useState('');

  // Step 3: Daily Travel Allowance Table
  const [dailyRows, setDailyRows] = useState<DailyAllowanceDetail[]>([]);

  // Step 4: Incidental Fund Request
  const [hasIncidental, setHasIncidental] = useState(false);
  const [incidentalPurpose, setIncidentalPurpose] = useState('');
  const [incidentalAmount, setIncidentalAmount] = useState('');
  const [incidentalRemarks, setIncidentalRemarks] = useState('');

  // Form Submission
  const [submitting, setSubmitting] = useState<'draft' | 'submit' | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const performLookup = async (rawTravelId: string) => {
    const trimmed = rawTravelId.trim();
    if (!trimmed) {
      setLookupError('Enter or paste a Travel Transaction Number (e.g., SBU-TR-2026-0001).');
      setRetrievedSchedule(null);
      return;
    }

    setLookingUp(true);
    setLookupError(null);
    try {
      const res = await authFetch(
        `${API_BASE}/api/technical/travels/lookup?travel_id=${encodeURIComponent(trimmed)}`
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setRetrievedSchedule(null);
        setDailyRows([]);
        setLookupError(
          body.message ||
            body.error ||
            'Schedule not found or not in Saved - Awaiting Travel Allowance Request status.'
        );
        return;
      }
      const normalized = normalizeFieldTravelSchedule(body);
      setRetrievedSchedule(normalized);
      setTransportation(normalized.transportation || TRANSPORTATION_OPTIONS[0]);
      setDailyRows(buildDailyAllowanceDrafts(normalized, rateConfig, viaGensan));
    } catch {
      setLookupError('Network error while retrieving travel schedule.');
    } finally {
      setLookingUp(false);
    }
  };

  // Initialize state when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    setLookupError(null);
    setSubmitting(null);

    if (editingRequest) {
      setLookupTravelId(editingRequest.travel_id || '');
      const snap = editingRequest.schedule_snapshot
        ? normalizeFieldTravelSchedule(editingRequest.schedule_snapshot)
        : null;
      setRetrievedSchedule(snap);
      setViaGensan(Boolean(editingRequest.via_gensan));
      setTransportation(
        editingRequest.transportation ||
          snap?.transportation ||
          TRANSPORTATION_OPTIONS[0]
      );
      setRouteDetails(editingRequest.route_details || '');
      setOtherTravelDetails(editingRequest.other_travel_details || '');

      if (snap) {
        setDailyRows(
          buildDailyAllowanceDrafts(
            snap,
            rateConfig,
            Boolean(editingRequest.via_gensan),
            editingRequest.daily_allowances
          )
        );
      } else {
        setDailyRows(
          (editingRequest.daily_allowances || []).map((row) => {
            const { locationMultiplier, policyAmount } = computePolicyDailyAmount(
              rateConfig,
              row.barangays || [],
              row.is_overnight,
              Boolean(editingRequest.via_gensan)
            );
            return {
              ...row,
              location_multiplier: locationMultiplier,
              policy_computed_amount: policyAmount,
            };
          })
        );
      }

      const inc = editingRequest.incidental_fund;
      setHasIncidental(Boolean(inc?.has_incidental));
      setIncidentalPurpose(inc?.purpose || '');
      setIncidentalAmount(
        inc?.has_incidental && inc.requested_amount > 0 ? String(inc.requested_amount) : ''
      );
      setIncidentalRemarks(inc?.remarks || '');
    } else {
      setRetrievedSchedule(null);
      setViaGensan(false);
      setTransportation(TRANSPORTATION_OPTIONS[0]);
      setRouteDetails('');
      setOtherTravelDetails('');
      setDailyRows([]);
      setHasIncidental(false);
      setIncidentalPurpose('');
      setIncidentalAmount('');
      setIncidentalRemarks('');

      const targetId = (initialTravelId || '').trim();
      setLookupTravelId(targetId);
      if (targetId) {
        void performLookup(targetId);
      }
    }
  }, [isOpen, editingRequest, initialTravelId]);

  // Recompute Policy Amount cleanly whenever Via-Gensan toggle or rateConfig changes
  const handleToggleViaGensan = (nextViaGensan: boolean) => {
    setViaGensan(nextViaGensan);
    if (retrievedSchedule) {
      setDailyRows((prev) =>
        buildDailyAllowanceDrafts(retrievedSchedule, rateConfig, nextViaGensan, prev)
      );
    } else {
      setDailyRows((prev) =>
        prev.map((row) => {
          const { locationMultiplier, policyAmount } = computePolicyDailyAmount(
            rateConfig,
            row.barangays,
            row.is_overnight,
            nextViaGensan
          );
          const wasManual =
            Math.abs(row.requested_amount - row.policy_computed_amount) > 0.009;
          return {
            ...row,
            location_multiplier: locationMultiplier,
            policy_computed_amount: policyAmount,
            requested_amount: wasManual ? row.requested_amount : policyAmount,
          };
        })
      );
    }
  };

  const handleUpdateDailyRequested = (visitDate: string, rawVal: string) => {
    const parsed = rawVal === '' ? 0 : Number(rawVal);
    setDailyRows((prev) =>
      prev.map((row) =>
        row.visit_date === visitDate
          ? {
              ...row,
              requested_amount: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
            }
          : row
      )
    );
    setFormError(null);
  };

  const handleUpdateDailyRemarks = (visitDate: string, val: string) => {
    setDailyRows((prev) =>
      prev.map((row) =>
        row.visit_date === visitDate ? { ...row, remarks: val } : row
      )
    );
  };

  const handleMatchAllToPolicy = () => {
    setDailyRows((prev) =>
      prev.map((row) => ({ ...row, requested_amount: row.policy_computed_amount }))
    );
  };

  const dailyAllowanceTotal = useMemo(
    () =>
      roundCurrency(
        dailyRows.reduce((sum, r) => sum + (Number(r.requested_amount) || 0), 0)
      ),
    [dailyRows]
  );

  const policyTotal = useMemo(
    () =>
      roundCurrency(
        dailyRows.reduce((sum, r) => sum + (Number(r.policy_computed_amount) || 0), 0)
      ),
    [dailyRows]
  );

  const parsedIncidentalAmount = useMemo(() => {
    if (!hasIncidental) return 0;
    const num = Number(incidentalAmount);
    return Number.isFinite(num) && num > 0 ? roundCurrency(num) : 0;
  }, [hasIncidental, incidentalAmount]);

  const grandTotal = useMemo(
    () => roundCurrency(dailyAllowanceTotal + parsedIncidentalAmount),
    [dailyAllowanceTotal, parsedIncidentalAmount]
  );

  const groupedItinerary = useMemo(
    () =>
      retrievedSchedule
        ? groupItineraryByDate(retrievedSchedule.itinerary_items || [])
        : [],
    [retrievedSchedule]
  );

  const revisionFeedback = useMemo(
    () => (editingRequest ? getLatestApproverFeedback(editingRequest) : null),
    [editingRequest]
  );

  const focusError = (msg: string) => {
    setFormError(msg);
    requestAnimationFrame(() => {
      errorSummaryRef.current?.focus();
    });
  };

  const handleSaveRequest = async (shouldSubmit: boolean) => {
    setFormError(null);

    if (!isEdit && !retrievedSchedule) {
      focusError('Step 1: Retrieve an eligible Saved Travel Schedule (SBU-TR-YYYY-XXXX) first.');
      return;
    }

    if (shouldSubmit) {
      if (!transportation.trim()) {
        focusError('Step 2: Mode of Transportation is required before submitting.');
        return;
      }
      if (!routeDetails.trim()) {
        focusError('Step 2: Route / Travel Details are required before submitting.');
        return;
      }
      if (hasIncidental) {
        if (!incidentalPurpose.trim()) {
          focusError('Step 4: Purpose of Incidental Fund is required when requesting an Incidental Fund.');
          return;
        }
        if (parsedIncidentalAmount <= 0) {
          focusError('Step 4: Incidental Fund Requested Amount must be greater than ₱0.00.');
          return;
        }
      }
      if (grandTotal <= 0) {
        focusError('Overall Total Requested must be greater than ₱0.00 before submitting.');
        return;
      }
    }

    const incidentalPayload: IncidentalFundRequest = hasIncidental
      ? {
          has_incidental: true,
          purpose: incidentalPurpose.trim(),
          requested_amount: parsedIncidentalAmount,
          remarks: incidentalRemarks.trim(),
        }
      : {
          has_incidental: false,
          purpose: '',
          requested_amount: 0,
          remarks: '',
        };

    const dailyPayload = dailyRows.map((row) => ({
      visit_date: row.visit_date,
      requested_amount: roundCurrency(Number(row.requested_amount) || 0),
      remarks: row.remarks.trim(),
    }));

    setSubmitting(shouldSubmit ? 'submit' : 'draft');
    try {
      const url = isEdit
        ? `${API_BASE}/api/requests/travel-allowances/${encodeURIComponent(editingRequest!.id)}`
        : `${API_BASE}/api/requests/travel-allowances`;
      const method = isEdit ? 'PUT' : 'POST';

      const bodyPayload = isEdit
        ? {
            via_gensan: viaGensan,
            transportation: transportation.trim(),
            route_details: routeDetails.trim(),
            other_travel_details: otherTravelDetails.trim(),
            daily_allowances: dailyPayload,
            incidental_fund: incidentalPayload,
            submit: shouldSubmit,
          }
        : {
            travel_id: retrievedSchedule!.travel_id,
            via_gensan: viaGensan,
            transportation: transportation.trim(),
            route_details: routeDetails.trim(),
            other_travel_details: otherTravelDetails.trim(),
            daily_allowances: dailyPayload,
            incidental_fund: incidentalPayload,
            submit: shouldSubmit,
          };

      const res = await authFetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(bodyPayload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        focusError(data.message || data.error || 'Could not save Travel Allowance Request.');
        return;
      }

      onSaved(data as TravelAllowanceRequest);
    } catch {
      focusError('Network error while saving Travel Allowance Request.');
    } finally {
      setSubmitting(null);
    }
  };

  if (!isOpen) return null;

  const canProceedForm = Boolean(retrievedSchedule || editingRequest);

  return (
    <NativeModalDialog
      isOpen={isOpen}
      onRequestClose={onClose}
      labelledBy={headingId}
      maxWidthClass="w-full sm:max-w-5xl"
    >
      {/* Modal Header */}
      <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-950/40 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <IconBox variant="teal">
            <FileCheck2 className="w-[18px] h-[18px]" strokeWidth={1.9} />
          </IconBox>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3
                id={headingId}
                className="font-display text-base sm:text-lg font-semibold tracking-[-0.015em] text-slate-900 dark:text-white"
              >
                {isRevision
                  ? `Revise & Resubmit ${editingRequest?.id}`
                  : isEdit
                  ? `Edit Draft ${editingRequest?.id}`
                  : 'New Travel Allowance Request (Module B)'}
              </h3>
              {editingRequest && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                  v{editingRequest.version}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Retrieve a saved <span className="font-mono">SBU-TR</span> schedule, configure route &amp; daily allowances, and submit for approval.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          aria-label="Close request modal"
        >
          <X className="w-5 h-5" strokeWidth={1.85} />
        </button>
      </div>

      {/* Scrollable 5-Step Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSaveRequest(true);
        }}
        className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-6 scrollbar-thin"
      >
        {formError && (
          <div
            ref={errorSummaryRef}
            tabIndex={-1}
            role="alert"
            className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-2 focus:outline-none focus:ring-2 focus:ring-rose-500"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        )}

        {revisionFeedback && (
          <div
            role="status"
            className="p-4 rounded-xl bg-orange-50 dark:bg-orange-950/30 border border-orange-300/80 dark:border-orange-700/70 text-xs space-y-1"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-orange-900 dark:text-orange-200 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
                Approver Revision Feedback ({revisionFeedback.actorName})
              </span>
              {revisionFeedback.timestamp && (
                <span className="font-mono text-[11px] text-orange-700 dark:text-orange-300">
                  {revisionFeedback.timestamp}
                </span>
              )}
            </div>
            <p className="text-orange-900 dark:text-orange-100 leading-relaxed pl-5.5">
              {revisionFeedback.remarks}
            </p>
          </div>
        )}

        {/* ============================================================
            STEP 1: SCHEDULE RETRIEVAL & READ-ONLY ITINERARY LOCK
           ============================================================ */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-teal-700 text-white text-[11px] font-bold flex items-center justify-center">
                1
              </span>
              <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Schedule Retrieval &amp; Read-Only Itinerary Lock
              </h4>
            </div>
            {retrievedSchedule && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                <Lock className="w-3 h-3" />
                Itinerary Locked (Read-Only)
              </span>
            )}
          </div>

          <div className="p-4 space-y-4">
            {!isEdit ? (
              <div className="space-y-1.5">
                <label
                  htmlFor={`${baseId}-travel-id`}
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Travel Transaction Number (SBU-TR-YYYY-XXXX) <span className="text-rose-500">*</span>
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Link2 className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      id={`${baseId}-travel-id`}
                      type="text"
                      autoFocus
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      value={lookupTravelId}
                      onChange={(e) => {
                        setLookupTravelId(e.target.value);
                        setLookupError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          void performLookup(lookupTravelId);
                        }
                      }}
                      placeholder="Paste or enter SBU-TR-2026-0001..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={lookingUp}
                    onClick={() => void performLookup(lookupTravelId)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
                  >
                    {lookingUp ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    {lookingUp ? 'Validating...' : 'Retrieve Schedule'}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Only schedules in <strong>Saved - Awaiting Travel Allowance Request</strong> status are eligible. Draft, Cancelled, and already-linked schedules are blocked.
                </p>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Linked Travel_ID:</span>
                  {editingRequest?.travel_id ? (
                    <CopySerialButton
                      value={editingRequest.travel_id}
                      alwaysVisible
                      className="text-teal-700 dark:text-teal-300 font-semibold"
                    />
                  ) : (
                    <span className="font-mono text-slate-500">Standalone Record</span>
                  )}
                </div>
                <span className="text-[11px] text-slate-400">
                  Schedule link is immutable during draft editing &amp; revision
                </span>
              </div>
            )}

            {lookupError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{lookupError}</span>
              </div>
            )}

            {/* Read-Only Schedule Header & Chronological Daily Itinerary Card */}
            {retrievedSchedule && (
              <div className="rounded-xl border border-teal-200/80 dark:border-teal-800/60 bg-teal-50/30 dark:bg-teal-950/15 p-4 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <Link2 className="w-3 h-3 text-teal-600" /> Travel_ID
                    </div>
                    <div className="mt-0.5 font-mono font-bold text-teal-700 dark:text-teal-300">
                      {retrievedSchedule.travel_id}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <User className="w-3 h-3" /> Coordinator
                    </div>
                    <div className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                      {retrievedSchedule.coordinator_name}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> Travel Dates
                    </div>
                    <div className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                      {formatReadableDate(retrievedSchedule.start_date)} –{' '}
                      {formatReadableDate(retrievedSchedule.end_date)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                      Project Batch &amp; Purpose
                    </div>
                    <div className="mt-0.5 font-medium text-slate-800 dark:text-slate-100 truncate" title={retrievedSchedule.general_purpose}>
                      {retrievedSchedule.default_project_batch} · {retrievedSchedule.general_purpose}
                    </div>
                  </div>
                </div>

                {/* Read-Only Chronological Itinerary */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    <span className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      Chronological Daily Itinerary ({retrievedSchedule.itinerary_items.length} stops — Read-Only)
                    </span>
                    <span className="text-slate-400 font-normal">
                      Amendments must be filed in Module A
                    </span>
                  </div>

                  <div className="max-h-56 overflow-y-auto space-y-2 pr-1 scrollbar-thin">
                    {groupedItinerary.map((day) => (
                      <div
                        key={day.date}
                        className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 overflow-hidden"
                      >
                        <div className="px-3 py-1.5 bg-slate-100/80 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700/70 flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                          <span>{day.label}</span>
                          <span className="text-slate-400 font-normal">
                            {day.rows.length} {day.rows.length === 1 ? 'stop' : 'stops'}
                          </span>
                        </div>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                          {day.rows.map((it) => (
                            <div
                              key={it.itinerary_id}
                              className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <div className="flex flex-wrap items-center gap-2 min-w-0">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 font-mono text-[10.5px] font-semibold">
                                  <Clock className="w-3 h-3" />
                                  {formatTimeRange12h(it.start_time, it.end_time)}
                                </span>
                                <span className="font-semibold text-slate-900 dark:text-white">
                                  {it.barangay}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10.5px]">
                                  {it.project_batch}
                                </span>
                                {it.is_overnight && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold">
                                    <Moon className="w-2.5 h-2.5 fill-current" />
                                    Overnight
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-md">
                                {it.planned_activities}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ============================================================
            STEPS 2–4 (Enabled once Schedule is Retrieved or Editing)
           ============================================================ */}
        {canProceedForm && (
          <>
            {/* STEP 2 — ROUTE & ADDITIONAL TRAVEL DETAILS */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-teal-700 text-white text-[11px] font-bold flex items-center justify-center">
                  2
                </span>
                <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Route &amp; Additional Travel Details
                </h4>
              </div>

              <div className="p-4 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Via General Santos (Gensan)? Toggle */}
                  <fieldset className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 space-y-2">
                    <legend className="text-xs font-semibold text-slate-700 dark:text-slate-200 px-1 flex items-center gap-1.5">
                      <Route className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      Via General Santos (Gensan)?
                    </legend>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-pressed={!viaGensan}
                        onClick={() => handleToggleViaGensan(false)}
                        className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                          !viaGensan
                            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        No (Direct Route)
                      </button>
                      <button
                        type="button"
                        aria-pressed={viaGensan}
                        onClick={() => handleToggleViaGensan(true)}
                        className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                          viaGensan
                            ? 'bg-teal-700 text-white border-teal-700 shadow-xs'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        Yes (Via Gensan · {rateConfig.via_gensan_multiplier.toFixed(2)}×)
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Automatically applies the Admin Via-Gensan multiplier ({rateConfig.via_gensan_multiplier.toFixed(2)}×) in Step 3 policy rates.
                    </p>
                  </fieldset>

                  {/* Mode of Transportation */}
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 space-y-2">
                    <label
                      htmlFor={`${baseId}-transport`}
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
                    >
                      <Truck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      Mode of Transportation <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id={`${baseId}-transport`}
                      value={
                        TRANSPORTATION_OPTIONS.includes(transportation)
                          ? transportation
                          : '__custom__'
                      }
                      onChange={(e) => {
                        if (e.target.value !== '__custom__') {
                          setTransportation(e.target.value);
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl text-xs font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                    >
                      {TRANSPORTATION_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                      {!TRANSPORTATION_OPTIONS.includes(transportation) && (
                        <option value="__custom__">{transportation}</option>
                      )}
                    </select>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Pre-filled from schedule; adjust if transit mode changed for allowance claim.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor={`${baseId}-route-details`}
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Route / Travel Details <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      id={`${baseId}-route-details`}
                      rows={3}
                      value={routeDetails}
                      onChange={(e) => {
                        setRouteDetails(e.target.value);
                        setFormError(null);
                      }}
                      placeholder="Specify origin, transit municipalities/waypoints, and return route (e.g. Digos Central -> Sulop -> Malita Coastal Cluster -> Return)..."
                      className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor={`${baseId}-other-details`}
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Other Travel Details
                    </label>
                    <textarea
                      id={`${baseId}-other-details`}
                      rows={3}
                      value={otherTravelDetails}
                      onChange={(e) => setOtherTravelDetails(e.target.value)}
                      placeholder="Vehicle plate no., equipment/spares carried, or coordination remarks..."
                      className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* STEP 3 — DAILY TRAVEL ALLOWANCE TABLE (14_DAILY_ALLOWANCE_DETAILS) */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-teal-700 text-white text-[11px] font-bold flex items-center justify-center">
                    3
                  </span>
                  <div>
                    <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      Daily Travel Allowance Table
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Base Rate {formatPeso(rateConfig.base_daily_rate)} · Overnight {rateConfig.overnight_multiplier.toFixed(2)}× · Via Gensan {viaGensan ? `${rateConfig.via_gensan_multiplier.toFixed(2)}×` : '1.00×'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleMatchAllToPolicy}
                  className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors cursor-pointer"
                >
                  Reset All to Policy Rates
                </button>
              </div>

              <div
                tabIndex={0}
                role="region"
                aria-label="Daily travel allowance table"
                className="overflow-x-auto"
              >
                <table className="w-full text-left text-xs border-separate border-spacing-0">
                  <thead className="bg-slate-50/90 dark:bg-slate-900/90 text-slate-500 dark:text-slate-400 font-semibold">
                    <tr>
                      <th className="py-2.5 px-3 border-b border-slate-200 dark:border-slate-800 whitespace-nowrap">
                        Visit Date
                      </th>
                      <th className="py-2.5 px-3 border-b border-slate-200 dark:border-slate-800">
                        Aggregated Barangays
                      </th>
                      <th className="py-2.5 px-3 border-b border-slate-200 dark:border-slate-800 whitespace-nowrap">
                        Time Window
                      </th>
                      <th className="py-2.5 px-3 border-b border-slate-200 dark:border-slate-800 whitespace-nowrap">
                        Overnight?
                      </th>
                      <th className="py-2.5 px-3 border-b border-slate-200 dark:border-slate-800 text-right whitespace-nowrap">
                        Policy Amount (₱)
                      </th>
                      <th className="py-2.5 px-3 border-b border-slate-200 dark:border-slate-800 text-right whitespace-nowrap">
                        Requested Allowance (₱)
                      </th>
                      <th className="py-2.5 px-3 border-b border-slate-200 dark:border-slate-800">
                        Day Notes
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-200">
                    {dailyRows.map((row) => {
                      const variance = roundCurrency(
                        row.requested_amount - row.policy_computed_amount
                      );
                      return (
                        <tr key={row.visit_date} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                          <td className="py-2.5 px-3 font-medium whitespace-nowrap">
                            <div>{formatReadableDate(row.visit_date)}</div>
                            <div className="font-mono text-[10px] text-slate-400">
                              {row.visit_date}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 max-w-[210px]">
                            <div className="flex flex-wrap gap-1">
                              {row.barangays.map((bgy) => (
                                <span
                                  key={bgy}
                                  className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-medium"
                                >
                                  {bgy}
                                </span>
                              ))}
                              {row.barangays.length === 0 && (
                                <span className="text-slate-400">—</span>
                              )}
                            </div>
                            {row.location_multiplier > 1.0 && (
                              <span className="inline-block mt-1 text-[10px] font-mono font-semibold text-teal-700 dark:text-teal-300">
                                Location Tier: {row.location_multiplier.toFixed(2)}×
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] whitespace-nowrap">
                            {row.time_window}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {row.is_overnight ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[11px] font-semibold">
                                <Moon className="w-3 h-3 fill-current" /> Yes
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 text-[11px]">
                                No
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap text-slate-600 dark:text-slate-300">
                            {formatPeso(row.policy_computed_amount)}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex flex-col items-end gap-0.5">
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                inputMode="decimal"
                                aria-label={`Requested allowance for ${row.visit_date}`}
                                value={row.requested_amount}
                                onChange={(e) =>
                                  handleUpdateDailyRequested(row.visit_date, e.target.value)
                                }
                                className="w-28 px-2.5 py-1.5 rounded-lg text-right text-xs font-mono font-bold tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                              />
                              {Math.abs(variance) >= 0.01 && (
                                <span
                                  className={`text-[10px] font-mono tabular-nums ${
                                    variance > 0
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-emerald-600 dark:text-emerald-400'
                                  }`}
                                >
                                  {variance > 0 ? '+' : ''}
                                  {formatPeso(variance)} vs policy
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 min-w-[150px]">
                            <input
                              type="text"
                              aria-label={`Notes for ${row.visit_date}`}
                              value={row.remarks}
                              onChange={(e) =>
                                handleUpdateDailyRemarks(row.visit_date, e.target.value)
                              }
                              placeholder="Optional variance note..."
                              className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-teal-500"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50 dark:bg-slate-800/70 font-semibold text-slate-900 dark:text-white">
                      <td colSpan={4} className="py-3 px-3 text-right border-t border-slate-200 dark:border-slate-700">
                        Total Daily Allowance ({dailyRows.length}{' '}
                        {dailyRows.length === 1 ? 'day' : 'days'}):
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-700">
                        {formatPeso(policyTotal)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-sm font-bold tabular-nums text-teal-700 dark:text-teal-300 border-t border-slate-200 dark:border-slate-700">
                        {formatPeso(dailyAllowanceTotal)}
                      </td>
                      <td className="py-3 px-3 border-t border-slate-200 dark:border-slate-700" />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>

            {/* STEP 4 — INCIDENTAL FUND REQUEST (15_INCIDENTAL_FUND_REQUEST) & SUMMARY */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-teal-700 text-white text-[11px] font-bold flex items-center justify-center">
                  4
                </span>
                <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Incidental Fund Request &amp; Financial Summary
                </h4>
              </div>

              <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 space-y-4">
                  <fieldset className="space-y-2">
                    <legend className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Would you like to request an Incidental Fund?
                    </legend>
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        aria-pressed={!hasIncidental}
                        onClick={() => {
                          setHasIncidental(false);
                          setFormError(null);
                        }}
                        className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          !hasIncidental
                            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        No
                      </button>
                      <button
                        type="button"
                        aria-pressed={hasIncidental}
                        aria-expanded={hasIncidental}
                        onClick={() => {
                          setHasIncidental(true);
                          setFormError(null);
                        }}
                        className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          hasIncidental
                            ? 'bg-teal-700 text-white border-teal-700 shadow-xs'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        Yes — Add Incidental Fund
                      </button>
                    </div>
                  </fieldset>

                  {hasIncidental && (
                    <div className="p-4 rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/50 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2 space-y-1">
                          <label
                            htmlFor={`${baseId}-inc-purpose`}
                            className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                          >
                            Purpose of Incidental Fund <span className="text-rose-500">*</span>
                          </label>
                          <input
                            id={`${baseId}-inc-purpose`}
                            type="text"
                            value={incidentalPurpose}
                            onChange={(e) => {
                              setIncidentalPurpose(e.target.value);
                              setFormError(null);
                            }}
                            placeholder="e.g. Emergency spare hardware, toll fees, barangay coordination"
                            className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                          />
                        </div>
                        <div className="space-y-1">
                          <label
                            htmlFor={`${baseId}-inc-amount`}
                            className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                          >
                            Requested Amount (₱) <span className="text-rose-500">*</span>
                          </label>
                          <input
                            id={`${baseId}-inc-amount`}
                            type="number"
                            min="1"
                            step="0.01"
                            inputMode="decimal"
                            value={incidentalAmount}
                            onChange={(e) => {
                              setIncidentalAmount(e.target.value);
                              setFormError(null);
                            }}
                            placeholder="0.00"
                            className="w-full px-3 py-2 rounded-xl text-right text-xs font-mono font-bold tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`${baseId}-inc-remarks`}
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                        >
                          Supporting Details / Remarks
                        </label>
                        <textarea
                          id={`${baseId}-inc-remarks`}
                          rows={2}
                          value={incidentalRemarks}
                          onChange={(e) => setIncidentalRemarks(e.target.value)}
                          placeholder="Itemized cost breakdown, official receipt expectations, or justification..."
                          className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Request Summary Card */}
                <div className="lg:col-span-5 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col justify-between space-y-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                      <span>Request Summary</span>
                      <DollarSign className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    </div>
                    <div className="flex items-center justify-between text-sm pt-1">
                      <span className="text-slate-600 dark:text-slate-300">
                        Daily Travel Allowance Total
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                        {formatPeso(dailyAllowanceTotal)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-600 dark:text-slate-300">
                        Incidental Fund Amount
                      </span>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          parsedIncidentalAmount > 0
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {formatPeso(parsedIncidentalAmount)}
                      </span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-slate-700 flex items-baseline justify-between">
                    <span className="text-sm font-semibold text-teal-700 dark:text-teal-300">
                      Overall Total Requested
                    </span>
                    <span className="font-mono text-xl font-bold tabular-nums text-teal-900 dark:text-teal-100">
                      {formatPeso(grandTotal)}
                    </span>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </form>

      {/* Step 5 Footer Action Bar */}
      <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" />
          <span>
            {isRevision
              ? 'Resubmitting increments version history in the Approval & Version History log.'
              : 'Saving locks the SBU-TR schedule against duplicate requests.'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Cancel
          </button>

          {canProceedForm && (
            <>
              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => void handleSaveRequest(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-60 text-slate-800 dark:text-slate-100 text-xs font-semibold transition-colors cursor-pointer"
              >
                {submitting === 'draft' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                Save Draft
              </button>

              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => void handleSaveRequest(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
              >
                {submitting === 'submit' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                {isRevision ? 'Save & Resubmit Request' : 'Save and Submit Request'}
              </button>
            </>
          )}
        </div>
      </div>
    </NativeModalDialog>
  );
};
