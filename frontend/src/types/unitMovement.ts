export type MovementActivityType =
  | 'Installation'
  | 'Pull-Out'
  | 'Replacement'
  | 'Transfer-In'
  | 'Transfer-Out'
  | 'Relocation'
  | 'Repair and Reinstallation';

export type MovementStatus = 'Pending' | 'Completed' | 'Verified';

export interface UnitMovement {
  id: string;
  movement_number: string;
  date: string;
  project_batch: string;
  barangay: string;
  account_name: string;
  account_no: string;
  unit_serial_no: string;
  pv_serial_no: string;
  activity_type: MovementActivityType;
  previous_location: string;
  new_location: string;
  personnel: string;
  status: MovementStatus;
  remarks: string;
}

export interface MovementBarangaySummary {
  barangay: string;
  municipality: string;
  movement_count: number;
  installation: number;
  pull_out: number;
  replacement: number;
  transfer_in: number;
  transfer_out: number;
  relocation: number;
  repair_reinstallation: number;
}

export interface ActivityTypeMeta {
  value: MovementActivityType;
  shortLabel: string;
  mobileAbbr: string;
  description: string;
  badgeClass: string;
  headerTextClass: string;
  cellTextClass: string;
  pillBgClass: string;
}

export const ACTIVITY_TYPES: ActivityTypeMeta[] = [
  {
    value: 'Installation',
    shortLabel: 'Installation',
    mobileAbbr: 'Inst',
    description: 'Initial installation of a unit',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    headerTextClass: 'text-emerald-600 dark:text-emerald-400',
    cellTextClass: 'text-emerald-600 dark:text-emerald-400',
    pillBgClass: 'bg-emerald-500/15',
  },
  {
    value: 'Pull-Out',
    shortLabel: 'Pull-Out',
    mobileAbbr: 'Pull',
    description: 'Removal of an installed unit',
    badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
    headerTextClass: 'text-rose-600 dark:text-rose-400',
    cellTextClass: 'text-rose-600 dark:text-rose-400',
    pillBgClass: 'bg-rose-500/15',
  },
  {
    value: 'Replacement',
    shortLabel: 'Replacement',
    mobileAbbr: 'Repl',
    description: 'Installation of a replacement unit',
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    headerTextClass: 'text-amber-600 dark:text-amber-400',
    cellTextClass: 'text-amber-600 dark:text-amber-400',
    pillBgClass: 'bg-amber-500/15',
  },
  {
    value: 'Transfer-In',
    shortLabel: 'Transfer-In',
    mobileAbbr: 'T-In',
    description: 'Unit received from another location',
    badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
    headerTextClass: 'text-sky-600 dark:text-sky-400',
    cellTextClass: 'text-sky-600 dark:text-sky-400',
    pillBgClass: 'bg-sky-500/15',
  },
  {
    value: 'Transfer-Out',
    shortLabel: 'Transfer-Out',
    mobileAbbr: 'T-Out',
    description: 'Unit transferred to another location',
    badgeClass: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
    headerTextClass: 'text-indigo-600 dark:text-indigo-400',
    cellTextClass: 'text-indigo-600 dark:text-indigo-400',
    pillBgClass: 'bg-indigo-500/15',
  },
  {
    value: 'Relocation',
    shortLabel: 'Relocation',
    mobileAbbr: 'Reloc',
    description: 'Movement of a unit to a different location',
    badgeClass: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
    headerTextClass: 'text-purple-600 dark:text-purple-400',
    cellTextClass: 'text-purple-600 dark:text-purple-400',
    pillBgClass: 'bg-purple-500/15',
  },
  {
    value: 'Repair and Reinstallation',
    shortLabel: 'Repair & Reinstall',
    mobileAbbr: 'Repair',
    description: 'Unit pulled out for repair and reinstalled after repair',
    badgeClass: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30',
    headerTextClass: 'text-teal-600 dark:text-teal-400',
    cellTextClass: 'text-teal-600 dark:text-teal-400',
    pillBgClass: 'bg-teal-500/15',
  },
];

export const getActivityMeta = (activityType: string): ActivityTypeMeta => {
  return (
    ACTIVITY_TYPES.find((a) => a.value.toLowerCase() === activityType.trim().toLowerCase()) ||
    ACTIVITY_TYPES[0]
  );
};

export const MOVEMENT_STATUS_META: Record<
  MovementStatus,
  { label: string; badgeClass: string; pillClass: string }
> = {
  Pending: {
    label: 'Pending',
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    pillClass: 'bg-amber-600 text-white border-amber-600',
  },
  Completed: {
    label: 'Completed',
    badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
    pillClass: 'bg-sky-600 text-white border-sky-600',
  },
  Verified: {
    label: 'Verified',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    pillClass: 'bg-emerald-600 text-white border-emerald-600',
  },
};

export const canEditUnitMovements = (
  user?: { is_admin?: boolean; allowed_subtabs?: string[] } | null
): boolean => {
  if (!user) return false;
  if (user.is_admin) return true;
  const subtabs = user.allowed_subtabs || [];
  return subtabs.includes('tech-movements') && subtabs.includes('tech-movements-edit');
};
