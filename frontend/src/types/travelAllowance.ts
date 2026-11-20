import {
  FieldTravelSchedule,
  formatTimeRange12h,
  normalizeFieldTravelSchedule,
  sortItineraryChronologically,
} from './fieldTravel';

export type TravelAllowanceStatus =
  | 'Draft'
  | 'For Approval'
  | 'Returned for Revision'
  | 'Resubmitted'
  | 'Approved'
  | 'Disapproved'
  | 'Cancelled';

export const ALL_TA_STATUSES: TravelAllowanceStatus[] = [
  'Draft',
  'For Approval',
  'Returned for Revision',
  'Resubmitted',
  'Approved',
  'Disapproved',
  'Cancelled',
];

export interface LocationRateMultiplier {
  id: string;
  location_name: string;
  multiplier: number;
  notes: string;
}

export interface AllowanceRateConfig {
  base_daily_rate: number;
  overnight_multiplier: number;
  via_gensan_multiplier: number;
  location_multipliers: LocationRateMultiplier[];
  updated_at: string;
  updated_by: string;
}

export interface DailyAllowanceDetail {
  id: string;
  ta_id: string;
  visit_date: string; // YYYY-MM-DD
  barangays: string[];
  time_window: string;
  is_overnight: boolean;
  location_multiplier: number;
  policy_computed_amount: number;
  requested_amount: number;
  remarks: string;
}

export interface IncidentalFundRequest {
  has_incidental: boolean;
  purpose: string;
  requested_amount: number;
  remarks: string;
}

export interface TravelApprovalLogEntry {
  id: string;
  ta_id: string;
  version: number;
  action: string;
  from_status: string;
  to_status: string;
  actor_username: string;
  actor_name: string;
  remarks: string;
  timestamp: string;
}

export interface TravelAllowanceRequest {
  id: string; // SBU-TA-YYYY-0001
  ta_id: string;
  travel_id?: string | null; // SBU-TR-YYYY-XXXX
  coordinator_id: string;
  coordinator_username: string;
  coordinator_name: string;
  personnel: string;
  destination: string;
  departure_date: string;
  return_date: string;
  purpose: string;
  project_batch?: string | null;
  transportation?: string | null;
  remarks?: string | null;
  via_gensan: boolean;
  route_details: string;
  other_travel_details: string;
  schedule_snapshot?: FieldTravelSchedule | null;
  daily_allowances: DailyAllowanceDetail[];
  daily_allowance_total: number;
  incidental_fund: IncidentalFundRequest;
  grand_total: number;
  amount: number;
  status: TravelAllowanceStatus | string;
  version: number;
  approval_logs: TravelApprovalLogEntry[];
  created_by_id: string;
  created_by_username: string;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  submitted_at?: string | null;
  approved_at?: string | null;
  approved_by?: string | null;
  reviewed_by?: string | null;
}

export interface TravelAllowanceStatusMeta {
  label: string;
  shortLabel: string;
  badgeClass: string;
  dotClass: string;
}

export const TA_STATUS_META: Record<TravelAllowanceStatus, TravelAllowanceStatusMeta> = {
  Draft: {
    label: 'Draft',
    shortLabel: 'Draft',
    badgeClass:
      'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300/80 dark:border-slate-700',
    dotClass: 'bg-slate-400',
  },
  'For Approval': {
    label: 'For Approval',
    shortLabel: 'For Approval',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70',
    dotClass: 'bg-amber-500',
  },
  'Returned for Revision': {
    label: 'Returned for Revision',
    shortLabel: 'Returned',
    badgeClass:
      'bg-orange-50 dark:bg-orange-950/40 text-orange-800 dark:text-orange-300 border-orange-200 dark:border-orange-800/70',
    dotClass: 'bg-orange-500',
  },
  Resubmitted: {
    label: 'Resubmitted',
    shortLabel: 'Resubmitted',
    badgeClass:
      'bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800/70',
    dotClass: 'bg-sky-500',
  },
  Approved: {
    label: 'Approved',
    shortLabel: 'Approved',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70',
    dotClass: 'bg-emerald-500',
  },
  Disapproved: {
    label: 'Disapproved',
    shortLabel: 'Disapproved',
    badgeClass:
      'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800/70',
    dotClass: 'bg-rose-500',
  },
  Cancelled: {
    label: 'Cancelled',
    shortLabel: 'Cancelled',
    badgeClass:
      'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-300 dark:border-zinc-700',
    dotClass: 'bg-zinc-400',
  },
};

export function getTaStatusMeta(status: string | undefined | null): TravelAllowanceStatusMeta {
  if (status && status in TA_STATUS_META) {
    return TA_STATUS_META[status as TravelAllowanceStatus];
  }
  return {
    label: status || 'Draft',
    shortLabel: status || 'Draft',
    badgeClass:
      'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300/80 dark:border-slate-700',
    dotClass: 'bg-slate-400',
  };
}

export function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatPeso(val: number | undefined | null): string {
  const num = Number(val ?? 0);
  const safe = Number.isFinite(num) ? num : 0;
  return `₱ ${safe.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function computePolicyDailyAmount(
  config: AllowanceRateConfig,
  barangays: string[],
  isOvernight: boolean,
  viaGensan: boolean
): { locationMultiplier: number; policyAmount: number } {
  let locationMultiplier = 1.0;
  for (const bgy of barangays) {
    const lowerBgy = bgy.toLowerCase();
    for (const rule of config.location_multipliers || []) {
      const key = rule.location_name.trim().toLowerCase();
      if (key && lowerBgy.includes(key) && rule.multiplier > locationMultiplier) {
        locationMultiplier = rule.multiplier;
      }
    }
  }
  const overnightMult = isOvernight ? config.overnight_multiplier : 1.0;
  const gensanMult = viaGensan ? config.via_gensan_multiplier : 1.0;
  const policyAmount = roundCurrency(
    config.base_daily_rate * overnightMult * gensanMult * locationMultiplier
  );
  return { locationMultiplier, policyAmount };
}

export function buildDailyAllowanceDrafts(
  schedule: FieldTravelSchedule,
  config: AllowanceRateConfig,
  viaGensan: boolean,
  previousRows?: DailyAllowanceDetail[]
): DailyAllowanceDetail[] {
  const sorted = sortItineraryChronologically(schedule.itinerary_items || []);
  const dateMap = new Map<string, typeof sorted>();
  for (const item of sorted) {
    const list = dateMap.get(item.visit_date) ?? [];
    list.push(item);
    dateMap.set(item.visit_date, list);
  }
  if (dateMap.size === 0 && schedule.start_date) {
    dateMap.set(schedule.start_date, []);
  }

  const prevByDate = new Map<string, DailyAllowanceDetail>();
  for (const row of previousRows || []) {
    prevByDate.set(row.visit_date, row);
  }

  const rows: DailyAllowanceDetail[] = [];
  let idx = 0;
  for (const [visitDate, dayItems] of dateMap.entries()) {
    idx += 1;
    const barangays: string[] = [];
    for (const it of dayItems) {
      const clean = (it.barangay || '').trim();
      if (clean && !barangays.some((b) => b.toLowerCase() === clean.toLowerCase())) {
        barangays.push(clean);
      }
    }

    let timeWindow = '—';
    if (dayItems.length > 0) {
      const earliest = dayItems.reduce(
        (min, it) => (it.start_time < min ? it.start_time : min),
        dayItems[0].start_time
      );
      const latest = dayItems.reduce(
        (max, it) => (it.end_time > max ? it.end_time : max),
        dayItems[0].end_time
      );
      timeWindow = formatTimeRange12h(earliest, latest);
    }

    const isOvernight = dayItems.some((it) => it.is_overnight);
    const { locationMultiplier, policyAmount } = computePolicyDailyAmount(
      config,
      barangays,
      isOvernight,
      viaGensan
    );

    const prev = prevByDate.get(visitDate);
    // If previous requested_amount matched previous policy_computed_amount (wasn't manually overridden), sync to new policyAmount
    const wasManualOverride =
      prev !== undefined &&
      Math.abs(prev.requested_amount - prev.policy_computed_amount) > 0.009;
    const requestedAmount =
      prev !== undefined && wasManualOverride ? prev.requested_amount : policyAmount;

    rows.push({
      id: prev?.id || `DA-DRAFT-${idx}`,
      ta_id: prev?.ta_id || '',
      visit_date: visitDate,
      barangays,
      time_window: timeWindow,
      is_overnight: isOvernight,
      location_multiplier: locationMultiplier,
      policy_computed_amount: policyAmount,
      requested_amount: requestedAmount,
      remarks: prev?.remarks || '',
    });
  }

  return rows;
}

export function normalizeTravelAllowanceRequest(
  raw: Partial<TravelAllowanceRequest> & Record<string, any>
): TravelAllowanceRequest {
  const taId = String(raw.ta_id || raw.id || '');
  const dailyAllowances: DailyAllowanceDetail[] = Array.isArray(raw.daily_allowances)
    ? raw.daily_allowances.map((d: any, i: number) => ({
        id: String(d?.id || `DA-${taId}-${i + 1}`),
        ta_id: String(d?.ta_id || taId),
        visit_date: String(d?.visit_date || ''),
        barangays: Array.isArray(d?.barangays) ? d.barangays.map(String) : [],
        time_window: String(d?.time_window || '—'),
        is_overnight: Boolean(d?.is_overnight),
        location_multiplier: Number(d?.location_multiplier ?? 1.0),
        policy_computed_amount: Number(d?.policy_computed_amount ?? 0),
        requested_amount: Number(d?.requested_amount ?? 0),
        remarks: String(d?.remarks || ''),
      }))
    : [];

  const dailyTotal =
    typeof raw.daily_allowance_total === 'number' && raw.daily_allowance_total >= 0
      ? raw.daily_allowance_total
      : dailyAllowances.reduce((s, d) => s + d.requested_amount, 0);

  const incRaw: Record<string, any> = raw.incidental_fund || {};
  const incidentalFund: IncidentalFundRequest = {
    has_incidental: Boolean(incRaw.has_incidental),
    purpose: String(incRaw.purpose || ''),
    requested_amount: Number(incRaw.requested_amount ?? 0),
    remarks: String(incRaw.remarks || ''),
  };

  const grandTotal =
    typeof raw.grand_total === 'number' && raw.grand_total >= 0
      ? raw.grand_total
      : Number(raw.amount ?? dailyTotal + incidentalFund.requested_amount);

  return {
    id: taId,
    ta_id: taId,
    travel_id: raw.travel_id ?? null,
    coordinator_id: String(raw.coordinator_id || ''),
    coordinator_username: String(raw.coordinator_username || ''),
    coordinator_name: String(raw.coordinator_name || raw.personnel || 'SBU Coordinator'),
    personnel: String(raw.personnel || raw.coordinator_name || 'SBU Coordinator'),
    destination: String(raw.destination || ''),
    departure_date: String(raw.departure_date || ''),
    return_date: String(raw.return_date || ''),
    purpose: String(raw.purpose || ''),
    project_batch: raw.project_batch ?? null,
    transportation: raw.transportation ?? null,
    remarks: raw.remarks ?? null,
    via_gensan: Boolean(raw.via_gensan),
    route_details: String(raw.route_details || ''),
    other_travel_details: String(raw.other_travel_details || ''),
    schedule_snapshot: raw.schedule_snapshot
      ? normalizeFieldTravelSchedule(raw.schedule_snapshot)
      : null,
    daily_allowances: dailyAllowances,
    daily_allowance_total: dailyTotal,
    incidental_fund: incidentalFund,
    grand_total: grandTotal,
    amount: Number(raw.amount ?? grandTotal),
    status: String(raw.status || 'Draft'),
    version: Number(raw.version ?? 1),
    approval_logs: Array.isArray(raw.approval_logs) ? raw.approval_logs : [],
    created_by_id: String(raw.created_by_id || ''),
    created_by_username: String(raw.created_by_username || ''),
    created_by_name: String(raw.created_by_name || ''),
    created_at: String(raw.created_at || ''),
    updated_at: String(raw.updated_at || ''),
    submitted_at: raw.submitted_at ?? null,
    approved_at: raw.approved_at ?? null,
    approved_by: raw.approved_by ?? null,
    reviewed_by: raw.reviewed_by ?? null,
  };
}

export function isSelfOwnedRequest(
  req: TravelAllowanceRequest,
  currentUser?: { id?: string; username?: string } | null
): boolean {
  if (!currentUser) return false;
  const uname = (currentUser.username || '').trim().toLowerCase();
  const uid = (currentUser.id || '').trim();
  if (uname) {
    if (
      req.coordinator_username.trim().toLowerCase() === uname ||
      req.created_by_username.trim().toLowerCase() === uname
    ) {
      return true;
    }
  }
  if (uid) {
    if (
      (req.coordinator_id && req.coordinator_id.trim() === uid) ||
      (req.created_by_id && req.created_by_id.trim() === uid)
    ) {
      return true;
    }
  }
  return false;
}

export interface ApproverFeedbackSummary {
  action: 'Returned for Revision' | 'Disapproved' | string;
  actorName: string;
  timestamp: string;
  remarks: string;
}

export function getLatestApproverFeedback(
  req: TravelAllowanceRequest
): ApproverFeedbackSummary | null {
  if (req.status !== 'Returned for Revision' && req.status !== 'Disapproved') {
    return null;
  }
  const matchingLog = (req.approval_logs || []).find(
    (log) =>
      log.to_status === req.status ||
      log.action === req.status
  );
  if (matchingLog && matchingLog.remarks.trim()) {
    return {
      action: matchingLog.action || req.status,
      actorName: matchingLog.actor_name || req.reviewed_by || 'Approver',
      timestamp: matchingLog.timestamp || req.updated_at || '',
      remarks: matchingLog.remarks.trim(),
    };
  }
  if (req.remarks && req.remarks.trim()) {
    return {
      action: req.status,
      actorName: req.reviewed_by || 'Approver',
      timestamp: req.updated_at || '',
      remarks: req.remarks.trim(),
    };
  }
  return null;
}
