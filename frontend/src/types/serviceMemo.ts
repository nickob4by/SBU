export type ServiceMemoType = 'dasureco' | 'menba';

export type ServiceMemoPriority = 'low' | 'medium' | 'high' | 'critical';

export type ServiceMemoStatus = 'unattended' | 'in_progress' | 'attended' | 'billed' | 'paid';

export type FindingCategory =
  | 'operational'
  | 'tampered'
  | 'battery_replacement'
  | 'unit_replacement'
  | 'fire_damaged'
  | 'other';

export type ItemInspectedType = 'PV Panel' | 'System Unit' | 'Battery' | 'Others';

export interface ProofPhoto {
  id: string;
  label: string;
  photo_url: string; // base64 data URL or asset URL
  timestamp: string;
}

export interface UnitFinding {
  id: string;
  finding_category: FindingCategory;
  owner_name: string;
  item_inspected: ItemInspectedType;
  item_other_specify?: string;
  serial_number: string;
  location: string;
  proof_photos: ProofPhoto[]; // 1 to 3 photos per unit
  remarks: string;
  recorded_by?: string;
  recorded_at: string;
  inspection_date?: string; // YYYY-MM-DD
}

export interface UnitFindingWithMemo extends UnitFinding {
  memo_id: string;
  memo_number: string;
  memo_title: string;
  memo_status: ServiceMemoStatus;
  date_created?: string;
  date_attended?: string;
  inspection_date: string; // YYYY-MM-DD
}

export interface ServiceMemo {
  id: string;
  memo_number: string; // e.g. "SM-00001"
  memo_type: ServiceMemoType; // 'dasureco' (Staff) or 'menba' (Paid Contractor)
  title: string;
  incident_description: string;
  assigned_personnel: string[]; // Multiple personnel
  project_batch: string; // e.g. "Batch 1"
  barangays: string[]; // Multiple barangays
  nature_of_request: string[]; // Categories of issues
  priority: ServiceMemoPriority;
  units_for_inspection: number;
  date_created: string; // YYYY-MM-DD
  date_attended?: string; // YYYY-MM-DD
  status: ServiceMemoStatus;

  // Unit breakdown findings (auto-tallied from unit_findings)
  findings_operational: number;
  findings_tampered: number;
  findings_battery_replacement: number;
  findings_unit_replacement: number;
  findings_fire_damaged: number;
  findings_other: number;
  findings_notes?: string;

  // Per-unit inspection records
  unit_findings?: UnitFinding[];

  // Legacy/supplemental memo-level proof photos
  proof_photos?: ProofPhoto[];

  // MENBA contractor payment tracking
  contractor_fee?: number; // e.g. 3500.00
  contractor_receipt_no?: string; // Voucher / OR #
  is_paid?: boolean;
}

export interface BarangaySummary {
  barangay: string;
  municipality: string;
  total_units_inspected: number;
  operational: number;
  tampered: number;
  battery_replacement: number;
  unit_replacement: number;
  fire_damaged: number;
  other_findings: number;
  memo_count: number;
}

export interface PersonnelUser {
  id: string;
  name: string;
  role: string;
  category: 'DASURECO Coordinator' | 'Solar Technician' | 'Lineman' | 'MENBA Service Provider';
  contact: string;
  avatar_initials: string;
}

export const ITEM_INSPECTED_OPTIONS: ItemInspectedType[] = [
  'PV Panel',
  'System Unit',
  'Battery',
  'Others',
];

export const FINDING_CATEGORIES: Array<{
  key: FindingCategory;
  label: string;
  shortLabel: string;
  badgeClass: string;
  tileClass: string;
  activeTileClass: string;
  textClass: string;
}> = [
  {
    key: 'operational',
    label: 'Operational',
    shortLabel: 'Op',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30',
    tileClass: 'bg-emerald-500/10 border-emerald-500/20 hover:border-emerald-500/50',
    activeTileClass: 'bg-emerald-500/20 border-emerald-500 ring-2 ring-emerald-500/30',
    textClass: 'text-emerald-700 dark:text-emerald-300',
  },
  {
    key: 'tampered',
    label: 'Tampered',
    shortLabel: 'Tam',
    badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30',
    tileClass: 'bg-rose-500/10 border-rose-500/20 hover:border-rose-500/50',
    activeTileClass: 'bg-rose-500/20 border-rose-500 ring-2 ring-rose-500/30',
    textClass: 'text-rose-700 dark:text-rose-300',
  },
  {
    key: 'battery_replacement',
    label: 'Battery Rep.',
    shortLabel: 'Bat',
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30',
    tileClass: 'bg-amber-500/10 border-amber-500/20 hover:border-amber-500/50',
    activeTileClass: 'bg-amber-500/20 border-amber-500 ring-2 ring-amber-500/30',
    textClass: 'text-amber-700 dark:text-amber-300',
  },
  {
    key: 'unit_replacement',
    label: 'Unit Rep.',
    shortLabel: 'Unit',
    badgeClass: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30',
    tileClass: 'bg-purple-500/10 border-purple-500/20 hover:border-purple-500/50',
    activeTileClass: 'bg-purple-500/20 border-purple-500 ring-2 ring-purple-500/30',
    textClass: 'text-purple-700 dark:text-purple-300',
  },
  {
    key: 'fire_damaged',
    label: 'Fire-Damaged',
    shortLabel: 'Fire',
    badgeClass: 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-500/30',
    tileClass: 'bg-orange-500/10 border-orange-500/20 hover:border-orange-500/50',
    activeTileClass: 'bg-orange-500/20 border-orange-500 ring-2 ring-orange-500/30',
    textClass: 'text-orange-700 dark:text-orange-300',
  },
  {
    key: 'other',
    label: 'Other Finding',
    shortLabel: 'Other',
    badgeClass: 'bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700',
    tileClass: 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-slate-400',
    activeTileClass: 'bg-slate-200/80 dark:bg-slate-700 border-slate-500 ring-2 ring-slate-400/40',
    textClass: 'text-slate-700 dark:text-slate-300',
  },
];

export const getFindingMeta = (cat: FindingCategory) =>
  FINDING_CATEGORIES.find((c) => c.key === cat) || FINDING_CATEGORIES[5];

export const formatInspectedItem = (item: ItemInspectedType | string, specify?: string) =>
  item === 'Others' && specify?.trim() ? `Others (${specify.trim()})` : item;

const extractIsoDate = (raw?: string | null): string | null => {
  if (!raw) return null;
  const trimmed = raw.trim();
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
};

export const resolveUnitInspectionDate = (
  unit: Pick<UnitFinding, 'inspection_date' | 'recorded_at'>,
  memo: Pick<ServiceMemo, 'date_attended' | 'date_created'>
): string => {
  return (
    extractIsoDate(unit.inspection_date) ??
    extractIsoDate(memo.date_attended) ??
    extractIsoDate(unit.recorded_at) ??
    extractIsoDate(memo.date_created) ??
    ''
  );
};

export const getAllMemoProofPhotos = (memo: ServiceMemo): ProofPhoto[] => {
  const unitPhotos = (memo.unit_findings || []).flatMap((u) => u.proof_photos || []);
  const legacyPhotos = memo.proof_photos || [];
  const seen = new Set<string>();
  const combined: ProofPhoto[] = [];
  for (const p of [...unitPhotos, ...legacyPhotos]) {
    if (!seen.has(p.id)) {
      seen.add(p.id);
      combined.push(p);
    }
  }
  return combined;
};
