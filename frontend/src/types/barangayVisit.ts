export interface BarangayVisit {
  id: string;
  barangay: string;
  municipality: string;
  visit_date: string;
  remarks: string;
  encoded_by: string;
  created_at: string;
}

export interface BarangayCoverageSummary {
  id: string;
  barangay: string;
  municipality: string;
  visit_count: number;
  last_visited_date: string | null;
  latest_remarks: string | null;
  latest_encoded_by: string | null;
}

export type QuarterFilter = 'ALL' | 'Q1' | 'Q2' | 'Q3' | 'Q4';

export type DatePresetFilter = 'TODAY' | 'LAST_7_DAYS' | 'THIS_MONTH' | 'CUSTOM';

export const QUARTER_OPTIONS: Array<{ value: QuarterFilter; label: string; shortLabel: string }> = [
  { value: 'ALL', label: 'All Quarters', shortLabel: 'All' },
  { value: 'Q1', label: 'Q1 (Jan–Mar)', shortLabel: 'Q1' },
  { value: 'Q2', label: 'Q2 (Apr–Jun)', shortLabel: 'Q2' },
  { value: 'Q3', label: 'Q3 (Jul–Sep)', shortLabel: 'Q3' },
  { value: 'Q4', label: 'Q4 (Oct–Dec)', shortLabel: 'Q4' },
];

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const formatLocalDateISO = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const formatDateRangeLabel = (startIso: string, endIso: string): string => {
  const parse = (iso: string) => {
    const match = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return null;
    return {
      y: Number(match[1]),
      m: Number(match[2]),
      d: Number(match[3]),
    };
  };

  const s = parse(startIso);
  const e = parse(endIso);
  if (!s || !e) return startIso && endIso ? `${startIso} – ${endIso}` : 'Custom Range';

  const sMonth = SHORT_MONTHS[s.m - 1] ?? String(s.m);
  const eMonth = SHORT_MONTHS[e.m - 1] ?? String(e.m);

  if (s.y === e.y && s.m === e.m && s.d === e.d) {
    return `${sMonth} ${s.d}, ${s.y}`;
  }
  if (s.y === e.y) {
    return `${sMonth} ${s.d} – ${eMonth} ${e.d}, ${e.y}`;
  }
  return `${sMonth} ${s.d}, ${s.y} – ${eMonth} ${e.d}, ${e.y}`;
};

export const getDatePresetBounds = (
  preset: DatePresetFilter,
  customStart = '',
  customEnd = ''
): { start: string; end: string; label: string } => {
  const now = new Date();
  const today = formatLocalDateISO(now);

  if (preset === 'TODAY') {
    return { start: today, end: today, label: 'Today' };
  }
  if (preset === 'LAST_7_DAYS') {
    const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
    return {
      start: formatLocalDateISO(startDate),
      end: today,
      label: 'Last 7 Days',
    };
  }
  if (preset === 'THIS_MONTH') {
    const startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    const endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return {
      start: formatLocalDateISO(startDate),
      end: formatLocalDateISO(endDate),
      label: 'This Month',
    };
  }

  return {
    start: customStart,
    end: customEnd,
    label: formatDateRangeLabel(customStart, customEnd),
  };
};

export const getYearFromDate = (dateStr: string): string | null => {
  const match = dateStr.trim().match(/^(\d{4})-\d{2}-\d{2}/);
  return match ? match[1] : null;
};

export const getQuarterFromDate = (dateStr: string): 'Q1' | 'Q2' | 'Q3' | 'Q4' | null => {
  const match = dateStr.trim().match(/^\d{4}-(\d{2})-\d{2}/);
  if (!match) return null;
  const month = parseInt(match[1], 10);
  if (month >= 1 && month <= 3) return 'Q1';
  if (month >= 4 && month <= 6) return 'Q2';
  if (month >= 7 && month <= 9) return 'Q3';
  if (month >= 10 && month <= 12) return 'Q4';
  return null;
};

export const getTodayLocalDate = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const canEncodeBarangayVisits = (
  user?: { is_admin?: boolean; allowed_subtabs?: string[] } | null
): boolean => {
  if (!user) return false;
  if (user.is_admin) return true;
  const subtabs = user.allowed_subtabs || [];
  return subtabs.includes('tech-barangay') && subtabs.includes('tech-barangay-edit');
};

/**
 * Defensively normalizes visit records from the backend (including legacy field names if an older server is running).
 */
export const normalizeBarangayVisit = (raw: Partial<BarangayVisit> & Record<string, any>): BarangayVisit => ({
  id: String(raw.id || ''),
  barangay: String(raw.barangay || '').trim(),
  municipality: String(raw.municipality || '').trim(),
  visit_date: String(raw.visit_date || '').trim(),
  remarks: String(raw.remarks ?? raw.key_findings ?? '').trim(),
  encoded_by: String(raw.encoded_by ?? raw.coordinator ?? 'System').trim(),
  created_at: String(raw.created_at || raw.visit_date || '').trim(),
});

/**
 * Strips common prefixes ("Brgy.", "Barangay") and normalizes whitespace/case for matching barangay names.
 */
export const normalizeBarangayKey = (name: string): string => {
  return name
    .trim()
    .toLowerCase()
    .replace(/^(brgy\.?|barangay)\s+/i, '')
    .replace(/\s+/g, ' ');
};
