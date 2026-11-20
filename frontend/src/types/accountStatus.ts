import type { PersonnelAccount } from './auth';
import type { ParsedAccountLocation, AccountLocationSummary } from '../utils/accountStatusLocation';

export type { ParsedAccountLocation, AccountLocationSummary };

export type AccountStatusType = 'ACTIVE' | 'EXPIRED' | 'DORMANT' | 'NEVER LOADED';

export type AccountStatusMovement =
  | 'Newly Dormant'
  | 'Newly Expired'
  | 'Reactivated'
  | 'New Account'
  | 'Unchanged';

export interface AccountStatusRecord {
  UserCode: string;
  UserName: string | null;
  ADDRESS: string | null;
  AccountStatus: AccountStatusType;
  LastPaymentDate?: string | null;
  ExpirationDate?: string | null;
  TotalLoadDays?: number | null;
  PaymentCount?: number | null;
  DaysSinceLastPayment?: number | null;
  isManualOverride?: boolean;
  tagRemarks?: string | null;
  taggedBy?: string | null;
  taggedAt?: string | null;
  sheetStatus?: AccountStatusType | null;
  updatedAt?: string | null;
}

export interface AccountStatusEnrichedRecord {
  record: AccountStatusRecord;
  movement: AccountStatusMovement;
  previousStatus: AccountStatusType | null;
  location: ParsedAccountLocation;
}

export interface AccountStatusSummaryCounts {
  total: number;
  active: number;
  expired: number;
  dormant: number;
  neverLoaded: number;
}

export interface AccountStatusSnapshot {
  period: string; // "YYYY-MM"
  fileName: string | null;
  uploadedAt: string | null;
  uploadedBy: string | null;
  summaryCounts: AccountStatusSummaryCounts;
  records: AccountStatusRecord[];
}

export interface AccountStatusSnapshotSummaryItem {
  period: string;
  fileName: string | null;
  uploadedAt: string | null;
  uploadedBy: string | null;
  totalAccounts: number;
  activeCount: number;
  expiredCount: number;
  dormantCount: number;
  neverLoadedCount: number;
}

export interface AccountStatusStoreResponse {
  periods: string[];
  selectedPeriod: string | null;
  snapshot: AccountStatusSnapshot | null;
  previousSnapshot: AccountStatusSnapshot | null;
  snapshotsSummary?: AccountStatusSnapshotSummaryItem[];
}

export interface AccountStatusDeleteResponse {
  deletedPeriod: string;
  periods: string[];
  snapshotsSummary: AccountStatusSnapshotSummaryItem[];
}

export interface AccountStatusImportRow {
  UserCode: string;
  UserName: string | null;
  ADDRESS: string | null;
  AccountStatus: AccountStatusType;
  LastPaymentDate?: string | null;
  ExpirationDate?: string | null;
  TotalLoadDays?: number | null;
  PaymentCount?: number | null;
  DaysSinceLastPayment?: number | null;
}

export interface AccountStatusParsePreview {
  filename: string;
  sheetName: string;
  totalRows: number;
  summaryCounts: AccountStatusSummaryCounts;
  overrideConflictsByPeriod: Record<string, number>;
  warnings: string[];
  rows: AccountStatusImportRow[];
}

export interface AccountStatusImportPayload {
  period: string;
  fileName?: string;
  records: AccountStatusImportRow[];
  preserveManualOverrides?: boolean;
  uploadedBy?: string;
}

export interface AccountStatusImportResponse {
  period: string;
  fileName: string | null;
  uploadedAt: string;
  uploadedBy: string;
  importedCount: number;
  preservedOverrideCount: number;
  summaryCounts: AccountStatusSummaryCounts;
  periods: string[];
  snapshot: AccountStatusSnapshot;
  previousSnapshot: AccountStatusSnapshot | null;
  snapshotsSummary?: AccountStatusSnapshotSummaryItem[];
}

export interface UpdateAccountStatusPayload {
  accountStatus: AccountStatusType;
  tagRemarks?: string | null;
}

export interface UpdateAccountStatusResponse {
  period: string;
  record: AccountStatusRecord;
  summaryCounts: AccountStatusSummaryCounts;
}

export const ACCOUNT_STATUS_OPTIONS: AccountStatusType[] = [
  'ACTIVE',
  'EXPIRED',
  'DORMANT',
  'NEVER LOADED',
];

export const ACCOUNT_MOVEMENT_OPTIONS: AccountStatusMovement[] = [
  'Newly Dormant',
  'Newly Expired',
  'Reactivated',
  'New Account',
  'Unchanged',
];

export const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export const LONG_MONTHS = [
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
] as const;

export interface AccountStatusMeta {
  value: AccountStatusType;
  label: string;
  shortLabel: string;
  badgeClass: string;
  dotClass: string;
  cardBorderActive: string;
  cardRingActive: string;
}

export const ACCOUNT_STATUS_META: Record<AccountStatusType, AccountStatusMeta> = {
  ACTIVE: {
    value: 'ACTIVE',
    label: 'Active',
    shortLabel: 'ACTIVE',
    badgeClass:
      'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border-teal-200/90 dark:border-teal-800/70',
    dotClass: 'bg-teal-500',
    cardBorderActive: 'border-teal-500 dark:border-teal-400',
    cardRingActive: 'ring-2 ring-teal-500/20',
  },
  EXPIRED: {
    value: 'EXPIRED',
    label: 'Expired',
    shortLabel: 'EXPIRED',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200/90 dark:border-amber-800/70',
    dotClass: 'bg-amber-500',
    cardBorderActive: 'border-amber-500 dark:border-amber-400',
    cardRingActive: 'ring-2 ring-amber-500/20',
  },
  DORMANT: {
    value: 'DORMANT',
    label: 'Dormant',
    shortLabel: 'DORMANT',
    badgeClass:
      'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200/90 dark:border-rose-800/70',
    dotClass: 'bg-rose-500',
    cardBorderActive: 'border-rose-500 dark:border-rose-400',
    cardRingActive: 'ring-2 ring-rose-500/20',
  },
  'NEVER LOADED': {
    value: 'NEVER LOADED',
    label: 'Never Loaded',
    shortLabel: 'NEVER LOADED',
    badgeClass:
      'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200/90 dark:border-slate-700',
    dotClass: 'bg-slate-400',
    cardBorderActive: 'border-slate-500 dark:border-slate-400',
    cardRingActive: 'ring-2 ring-slate-500/20',
  },
};

export function canEditAccountStatus(
  user?: Partial<Pick<PersonnelAccount, 'is_admin' | 'allowed_subtabs'>> | null
): boolean {
  if (!user) return false;
  if (user.is_admin) return true;
  const subtabs = Array.isArray(user.allowed_subtabs) ? user.allowed_subtabs : [];
  return subtabs.includes('tech-tagging') && subtabs.includes('tech-tagging-edit');
}

export function formatDisplayText(val?: string | null): string {
  const trimmed = val?.trim();
  return trimmed ? trimmed : '—';
}

export function computeSummaryFromRecords(
  records: AccountStatusRecord[]
): AccountStatusSummaryCounts {
  let active = 0;
  let expired = 0;
  let dormant = 0;
  let neverLoaded = 0;
  for (const r of records) {
    if (r.AccountStatus === 'ACTIVE') active++;
    else if (r.AccountStatus === 'EXPIRED') expired++;
    else if (r.AccountStatus === 'DORMANT') dormant++;
    else if (r.AccountStatus === 'NEVER LOADED') neverLoaded++;
  }
  return {
    total: records.length,
    active,
    expired,
    dormant,
    neverLoaded,
  };
}

export function formatShortPeriod(period: string, includeYear = false): string {
  const [year, mm] = period.split('-');
  const idx = Number(mm) - 1;
  const monthLabel = SHORT_MONTHS[idx] ?? mm;
  return includeYear ? `${monthLabel} ${year}` : monthLabel;
}

export function formatLongPeriod(period: string): string {
  const [year, mm] = period.split('-');
  const idx = Number(mm) - 1;
  const monthLabel = LONG_MONTHS[idx] ?? mm;
  return `${monthLabel} ${year}`;
}

export function computeAccountMovement(
  currentStatus: AccountStatusType,
  prevStatus: AccountStatusType | undefined,
  hasPreviousSnapshot: boolean
): { movement: AccountStatusMovement; previousStatus: AccountStatusType | null } {
  if (!hasPreviousSnapshot) {
    return { movement: 'Unchanged', previousStatus: null };
  }
  if (!prevStatus) {
    return { movement: 'New Account', previousStatus: null };
  }
  if (prevStatus === currentStatus) {
    return { movement: 'Unchanged', previousStatus: prevStatus };
  }
  if ((prevStatus === 'ACTIVE' || prevStatus === 'EXPIRED') && currentStatus === 'DORMANT') {
    return { movement: 'Newly Dormant', previousStatus: prevStatus };
  }
  if (prevStatus === 'ACTIVE' && currentStatus === 'EXPIRED') {
    return { movement: 'Newly Expired', previousStatus: prevStatus };
  }
  if (
    (prevStatus === 'DORMANT' || prevStatus === 'EXPIRED' || prevStatus === 'NEVER LOADED') &&
    currentStatus === 'ACTIVE'
  ) {
    return { movement: 'Reactivated', previousStatus: prevStatus };
  }
  return { movement: 'Unchanged', previousStatus: prevStatus };
}
