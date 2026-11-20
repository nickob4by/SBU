export type LoadCollectionParticulars = 'Load' | 'User Cards' | 'Loan Payment' | 'Others';

export interface LoadCollectionRecord {
  id: string;
  refNo: string;
  projectBatch: string;
  barangay: string;
  agentCode: string;
  datePaid: string; // YYYY-MM-DD
  siNumber: string;
  amount: number;
  particulars: LoadCollectionParticulars;
  remarks: string;
  loadReference: string;
  encodedBy: string;
  createdAt: string;
}

export interface LoadCollectionPayload {
  refNo?: string;
  projectBatch: string;
  barangay: string;
  agentCode: string;
  datePaid: string;
  siNumber: string;
  amount: number;
  particulars: LoadCollectionParticulars;
  remarks: string;
  loadReference: string;
}

export interface LoadCollectionBarangaySummary {
  barangay: string;
  municipality: string;
  collectionCount: number;
  totalAmount: number;
  loadAmount: number;
  userCardsAmount: number;
  loanPaymentAmount: number;
  othersAmount: number;
}

export interface SelectedBarangayFilter {
  key: string;
  barangay: string;
  municipality: string;
}

export const getBarangaySelectionKey = (barangay: string, municipality: string): string =>
  `${barangay.trim().toLowerCase()}|${municipality.trim().toLowerCase()}`;

export interface ParticularsMeta {
  value: LoadCollectionParticulars;
  shortLabel: string;
  mobileAbbr: string;
  description: string;
  badgeClass: string;
  pillClass: string;
  headerTextClass: string;
  cellTextClass: string;
  summaryPillClass: string;
}

export const PARTICULARS_LIST: ParticularsMeta[] = [
  {
    value: 'Load',
    shortLabel: 'Load',
    mobileAbbr: 'Load',
    description: 'Daily prepaid kWh / solar meter load collections',
    badgeClass: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30',
    pillClass: 'bg-teal-700 text-white border-teal-700',
    headerTextClass: 'text-teal-700 dark:text-teal-400',
    cellTextClass: 'text-teal-700 dark:text-teal-300',
    summaryPillClass: 'bg-teal-500/15',
  },
  {
    value: 'User Cards',
    shortLabel: 'User Cards',
    mobileAbbr: 'Cards',
    description: 'Prepaid RFID / smart meter user card issuances and replacements',
    badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
    pillClass: 'bg-sky-600 text-white border-sky-600',
    headerTextClass: 'text-sky-600 dark:text-sky-400',
    cellTextClass: 'text-sky-600 dark:text-sky-400',
    summaryPillClass: 'bg-sky-500/15',
  },
  {
    value: 'Loan Payment',
    shortLabel: 'Loan Payment',
    mobileAbbr: 'Loan',
    description: 'SHS unit amortization and consumer loan installment remittances',
    badgeClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
    pillClass: 'bg-amber-600 text-white border-amber-600',
    headerTextClass: 'text-amber-600 dark:text-amber-400',
    cellTextClass: 'text-amber-700 dark:text-amber-300',
    summaryPillClass: 'bg-amber-500/15',
  },
  {
    value: 'Others',
    shortLabel: 'Others',
    mobileAbbr: 'Other',
    description: 'Reconnection, meter seal, or miscellaneous collection fees',
    badgeClass: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
    pillClass: 'bg-indigo-600 text-white border-indigo-600',
    headerTextClass: 'text-indigo-600 dark:text-indigo-400',
    cellTextClass: 'text-indigo-600 dark:text-indigo-300',
    summaryPillClass: 'bg-indigo-500/15',
  },
];

export const getParticularsMeta = (value: string): ParticularsMeta => {
  return (
    PARTICULARS_LIST.find((p) => p.value.toLowerCase() === value.trim().toLowerCase()) ||
    PARTICULARS_LIST[0]
  );
};

export const formatPhpCurrency = (amount: number): string => {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `₱${safe.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

export const getLocalDateISO = (date: Date = new Date()): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const canViewLoadCollection = (
  user?: { is_admin?: boolean; allowed_subtabs?: string[] } | null
): boolean => {
  if (!user) return false;
  if (user.is_admin) return true;
  return (user.allowed_subtabs || []).includes('fin-load-collection');
};

export const canInputLoadCollection = (
  user?: { is_admin?: boolean; allowed_subtabs?: string[] } | null
): boolean => {
  if (!user) return false;
  if (user.is_admin) return true;
  const subtabs = user.allowed_subtabs || [];
  return subtabs.includes('fin-load-collection') && subtabs.includes('fin-load-collection-edit');
};
