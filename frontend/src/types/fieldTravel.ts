export type TravelScheduleStatus =
  | 'Draft'
  | 'Saved - Awaiting Travel Allowance Request'
  | 'Linked to Travel Allowance Request'
  | 'Amended'
  | 'Cancelled';

export const ALL_TRAVEL_STATUSES: TravelScheduleStatus[] = [
  'Draft',
  'Saved - Awaiting Travel Allowance Request',
  'Linked to Travel Allowance Request',
  'Amended',
  'Cancelled',
];

export interface FieldVisitItineraryItem {
  itinerary_id: string;
  travel_id: string;
  visit_date: string; // YYYY-MM-DD
  start_time: string; // HH:MM (24h)
  end_time: string; // HH:MM (24h)
  project_batch: string;
  barangay: string;
  planned_activities: string;
  is_overnight: boolean;
  remarks: string;
}

export interface TravelAmendmentLog {
  id: string;
  amended_at: string;
  amended_by: string;
  reason: string;
  changes: string[];
}

export interface FieldTravelSchedule {
  id: string;
  travel_id: string; // SBU-TR-YYYY-XXXX
  coordinator_id: string;
  coordinator_username: string;
  coordinator_name: string;
  start_date: string;
  end_date: string;
  default_project_batch: string;
  transportation: string;
  general_purpose: string;
  general_remarks: string;
  status: TravelScheduleStatus;
  linked_allowance_request_id?: string | null;
  itinerary_items: FieldVisitItineraryItem[];
  amendment_logs: TravelAmendmentLog[];
  cancellation_reason?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ItineraryRowDraft {
  itinerary_id?: string;
  visit_date: string;
  start_time: string;
  end_time: string;
  project_batch: string;
  barangay: string;
  planned_activities: string;
  is_overnight: boolean;
  remarks: string;
}

export interface FieldTravelFormPayload {
  coordinator_username?: string;
  start_date: string;
  end_date: string;
  default_project_batch: string;
  transportation: string;
  general_purpose: string;
  general_remarks: string;
  save_as_draft: boolean;
  itinerary_items: ItineraryRowDraft[];
}

export interface TravelStatusMeta {
  label: string;
  shortLabel: string;
  ledgerLabel: string;
  badgeClass: string;
  dotClass: string;
}

export const TRAVEL_STATUS_META: Record<TravelScheduleStatus, TravelStatusMeta> = {
  Draft: {
    label: 'Draft',
    shortLabel: 'Draft',
    ledgerLabel: 'Draft',
    badgeClass:
      'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300/80 dark:border-slate-700',
    dotClass: 'bg-slate-400',
  },
  'Saved - Awaiting Travel Allowance Request': {
    label: 'Saved - Awaiting Travel Allowance Request',
    shortLabel: 'Awaiting Allowance',
    ledgerLabel: 'Saved',
    badgeClass:
      'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/70',
    dotClass: 'bg-sky-500',
  },
  'Linked to Travel Allowance Request': {
    label: 'Linked to Travel Allowance Request',
    shortLabel: 'Linked to TA',
    ledgerLabel: 'Linked',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70',
    dotClass: 'bg-emerald-500',
  },
  Amended: {
    label: 'Amended',
    shortLabel: 'Amended',
    ledgerLabel: 'Amended',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/70',
    dotClass: 'bg-amber-500',
  },
  Cancelled: {
    label: 'Cancelled',
    shortLabel: 'Cancelled',
    ledgerLabel: 'Cancelled',
    badgeClass:
      'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/70',
    dotClass: 'bg-rose-500',
  },
};

export function getTravelStatusMeta(status: string | undefined | null): TravelStatusMeta {
  if (status && status in TRAVEL_STATUS_META) {
    return TRAVEL_STATUS_META[status as TravelScheduleStatus];
  }
  return {
    label: status || 'Draft',
    shortLabel: status || 'Draft',
    ledgerLabel: status || 'Draft',
    badgeClass:
      'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300/80 dark:border-slate-700',
    dotClass: 'bg-slate-400',
  };
}

export function normalizeFieldTravelSchedule(
  raw: Partial<FieldTravelSchedule> & Record<string, any>
): FieldTravelSchedule {
  const travelId = String(raw.travel_id || raw.id || '');
  const validStatus: TravelScheduleStatus =
    raw.status && raw.status in TRAVEL_STATUS_META
      ? (raw.status as TravelScheduleStatus)
      : 'Draft';

  const items: FieldVisitItineraryItem[] = Array.isArray(raw.itinerary_items)
    ? raw.itinerary_items.map((it: any, idx: number) => ({
        itinerary_id: String(it?.itinerary_id || `${travelId}-ITN-${idx + 1}`),
        travel_id: String(it?.travel_id || travelId),
        visit_date: String(it?.visit_date || raw.start_date || raw.departure_date || ''),
        start_time: String(it?.start_time || '08:00'),
        end_time: String(it?.end_time || '12:00'),
        project_batch: String(it?.project_batch || raw.default_project_batch || ''),
        barangay: String(it?.barangay || ''),
        planned_activities: String(it?.planned_activities || ''),
        is_overnight: Boolean(it?.is_overnight),
        remarks: String(it?.remarks || ''),
      }))
    : [];

  return {
    id: String(raw.id || travelId),
    travel_id: travelId,
    coordinator_id: String(raw.coordinator_id || ''),
    coordinator_username: String(raw.coordinator_username || ''),
    coordinator_name: String(
      raw.coordinator_name ||
        (Array.isArray(raw.team_members) && raw.team_members[0]) ||
        'SBU Coordinator'
    ),
    start_date: String(raw.start_date || raw.departure_date || ''),
    end_date: String(raw.end_date || raw.return_date || raw.start_date || ''),
    default_project_batch: String(raw.default_project_batch || ''),
    transportation: String(raw.transportation || ''),
    general_purpose: String(raw.general_purpose || raw.purpose || raw.title || ''),
    general_remarks: String(raw.general_remarks || ''),
    status: validStatus,
    linked_allowance_request_id: raw.linked_allowance_request_id ?? null,
    itinerary_items: items,
    amendment_logs: Array.isArray(raw.amendment_logs) ? raw.amendment_logs : [],
    cancellation_reason: raw.cancellation_reason ?? null,
    created_at: String(raw.created_at || ''),
    updated_at: String(raw.updated_at || ''),
  };
}

export const TRANSPORTATION_OPTIONS = [
  'SBU Service Vehicle',
  'Cooperative Pool Vehicle',
  'Motorcycle',
  'Public Utility / Commute',
  'Personal Vehicle',
];

const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export interface CalendarDateParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export function parseCalendarDate(iso: string): CalendarDateParts | null {
  const m = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

export function formatCalendarDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function getTodayCalendarDate(): string {
  const now = new Date();
  return formatCalendarDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  const base = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return base[month - 1] ?? 30;
}

/** Pure calendar day-of-week (0 = Sun .. 6 = Sat) using Sakamoto's algorithm (no timezone drift). */
export function getWeekdayIndex(iso: string): number {
  const p = parseCalendarDate(iso);
  if (!p) return 1;
  const t = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4];
  let y = p.year;
  if (p.month < 3) y -= 1;
  return (y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) + t[p.month - 1] + p.day) % 7;
}

export function addDaysToCalendarDate(iso: string, deltaDays: number): string {
  const p = parseCalendarDate(iso);
  if (!p) return iso;
  let { year, month, day } = p;
  day += deltaDays;
  while (day > daysInMonth(year, month)) {
    day -= daysInMonth(year, month);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  while (day < 1) {
    month -= 1;
    if (month < 1) {
      month = 12;
      year -= 1;
    }
    day += daysInMonth(year, month);
  }
  return formatCalendarDate(year, month, day);
}

export function getMondayOfWeek(iso: string): string {
  const dow = getWeekdayIndex(iso); // 0=Sun..6=Sat
  const offset = dow === 0 ? -6 : 1 - dow;
  return addDaysToCalendarDate(iso, offset);
}

export interface GanttCalendarDay {
  date: string;
  dayNum: string;
  weekdayShort: string;
  monthShort: string;
  year: number;
  isWeekend: boolean;
}

export function getCalendarDaysInRange(startIso: string, endIso: string, maxDays = 31): GanttCalendarDay[] {
  const start = parseCalendarDate(startIso);
  const end = parseCalendarDate(endIso);
  if (!start || !end || endIso < startIso) return [];
  const days: GanttCalendarDay[] = [];
  let cursor = startIso;
  while (cursor <= endIso && days.length < maxDays) {
    const p = parseCalendarDate(cursor)!;
    const dow = getWeekdayIndex(cursor);
    days.push({
      date: cursor,
      dayNum: String(p.day),
      weekdayShort: WEEKDAYS_SHORT[dow] ?? '',
      monthShort: SHORT_MONTHS[p.month - 1] ?? '',
      year: p.year,
      isWeekend: dow === 0 || dow === 6,
    });
    cursor = addDaysToCalendarDate(cursor, 1);
  }
  return days;
}

export function formatReadableDate(iso: string): string {
  const p = parseCalendarDate(iso);
  if (!p) return iso;
  const dow = WEEKDAYS_SHORT[getWeekdayIndex(iso)] ?? '';
  const m = SHORT_MONTHS[p.month - 1] ?? String(p.month);
  return `${dow}, ${m} ${p.day}, ${p.year}`;
}

export function formatCompactDateRange(startIso: string, endIso: string): string {
  const s = parseCalendarDate(startIso);
  const e = parseCalendarDate(endIso);
  if (!s || !e) return startIso && endIso ? `${startIso} – ${endIso}` : startIso || '—';
  const sm = SHORT_MONTHS[s.month - 1] ?? String(s.month);
  const em = SHORT_MONTHS[e.month - 1] ?? String(e.month);
  if (s.year === e.year && s.month === e.month) {
    if (s.day === e.day) return `${sm} ${s.day}, ${s.year}`;
    return `${sm} ${s.day}–${e.day}, ${s.year}`;
  }
  if (s.year === e.year) {
    return `${sm} ${s.day} – ${em} ${e.day}, ${s.year}`;
  }
  return `${sm} ${s.day}, ${s.year} – ${em} ${e.day}, ${e.year}`;
}

export function formatGanttHeaderRange(startIso: string, endIso: string): string {
  const s = parseCalendarDate(startIso);
  const e = parseCalendarDate(endIso);
  if (!s || !e) return 'SBU Field Visit';
  const sMonthFull = FULL_MONTHS[s.month - 1] ?? '';
  const sMonthShort = SHORT_MONTHS[s.month - 1] ?? '';
  const eMonthShort = SHORT_MONTHS[e.month - 1] ?? '';

  if (s.year === e.year && s.month === e.month) {
    if (s.day === e.day) return `SBU Field Visit – ${sMonthFull} ${s.day}, ${s.year}`;
    return `SBU Field Visit – ${sMonthFull} ${s.day}–${e.day}, ${s.year}`;
  }
  if (s.year === e.year) {
    return `SBU Field Visit – ${sMonthShort} ${s.day}–${eMonthShort} ${e.day}, ${s.year}`;
  }
  return `SBU Field Visit – ${sMonthShort} ${s.day}, ${s.year}–${eMonthShort} ${e.day}, ${e.year}`;
}

/** Formats 24h HH:MM pair into compact readable 12h time range, e.g. "8:00–10:00 AM" or "11:00 AM–2:00 PM". */
export function formatTimeRange12h(startHHMM: string, endHHMM: string): string {
  const parseT = (t: string) => {
    const m = t.trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    const h24 = Number(m[1]);
    const min = m[2];
    const period = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return { h12, min, period };
  };
  const s = parseT(startHHMM);
  const e = parseT(endHHMM);
  if (!s || !e) return `${startHHMM}–${endHHMM}`;
  if (s.period === e.period) {
    return `${s.h12}:${s.min}–${e.h12}:${e.min} ${e.period}`;
  }
  return `${s.h12}:${s.min} ${s.period}–${e.h12}:${e.min} ${e.period}`;
}

export function sortItineraryChronologically<T extends { visit_date: string; start_time: string; end_time: string }>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    const d = a.visit_date.localeCompare(b.visit_date);
    if (d !== 0) return d;
    const st = a.start_time.localeCompare(b.start_time);
    if (st !== 0) return st;
    return a.end_time.localeCompare(b.end_time);
  });
}

export function groupItineraryByDate<T extends { visit_date: string; start_time: string; end_time: string }>(
  items: T[]
): Array<{ date: string; label: string; rows: T[] }> {
  const sorted = sortItineraryChronologically(items);
  const map = new Map<string, T[]>();
  for (const item of sorted) {
    const list = map.get(item.visit_date) ?? [];
    list.push(item);
    map.set(item.visit_date, list);
  }
  return Array.from(map.entries()).map(([date, rows]) => ({
    date,
    label: formatReadableDate(date),
    rows,
  }));
}

export interface CoordinatorPalette {
  barBg: string; // solid hex per spec e.g. #2563EB
  barHoverBg: string;
  accentDot: string;
  badgeBgClass: string;
}

export const COORDINATOR_GANTT_PALETTE: CoordinatorPalette[] = [
  {
    barBg: '#2563EB', // Blue
    barHoverBg: '#1D4ED8',
    accentDot: '#2563EB',
    badgeBgClass: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30',
  },
  {
    barBg: '#16A34A', // Green
    barHoverBg: '#15803D',
    accentDot: '#16A34A',
    badgeBgClass: 'bg-green-500/15 text-green-700 dark:text-green-300 border-green-500/30',
  },
  {
    barBg: '#0D9488', // Teal
    barHoverBg: '#0F766E',
    accentDot: '#0D9488',
    badgeBgClass: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30',
  },
  {
    barBg: '#D97706', // Amber
    barHoverBg: '#B45309',
    accentDot: '#D97706',
    badgeBgClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
  {
    barBg: '#7C3AED', // Violet
    barHoverBg: '#6D28D9',
    accentDot: '#7C3AED',
    badgeBgClass: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30',
  },
  {
    barBg: '#DB2777', // Pink
    barHoverBg: '#BE185D',
    accentDot: '#DB2777',
    badgeBgClass: 'bg-pink-500/15 text-pink-700 dark:text-pink-300 border-pink-500/30',
  },
];

export function getCoordinatorPalette(coordinatorKey: string, orderedKeys: string[]): CoordinatorPalette {
  const idx = orderedKeys.indexOf(coordinatorKey);
  if (idx >= 0) {
    return COORDINATOR_GANTT_PALETTE[idx % COORDINATOR_GANTT_PALETTE.length];
  }
  let hash = 0;
  for (let i = 0; i < coordinatorKey.length; i += 1) {
    hash = (hash * 31 + coordinatorKey.charCodeAt(i)) >>> 0;
  }
  return COORDINATOR_GANTT_PALETTE[hash % COORDINATOR_GANTT_PALETTE.length];
}
