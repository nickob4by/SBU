import type { AccountStatusType } from './accountStatus';
import type { QuarterFilter } from './barangayVisit';
import type { MovementStatus } from './unitMovement';

export interface TechnicalTeamStatusCounts {
  unattended: number;
  in_progress: number;
  attended: number;
  paid: number;
}

export interface TechnicalFindingsSummary {
  operational: number;
  tampered: number;
  replacement: number;
  battery_replacement: number;
  unit_replacement: number;
  fire_damaged: number;
  other: number;
}

export interface TechnicalAlertMemoItem {
  id: string;
  memo_number: string;
  memo_type: string;
  title: string;
  barangays: string[];
  assigned_personnel: string[];
  priority: string;
  date_created: string;
  days_pending: number;
}

export interface TechnicalMemoSummary {
  unattended: number;
  in_progress: number;
  attended: number;
  paid: number;
  dasureco: TechnicalTeamStatusCounts;
  menba: TechnicalTeamStatusCounts;
  oldest_unattended_days: number | null;
  findings: TechnicalFindingsSummary;
  overdue_memos: TechnicalAlertMemoItem[];
}

export interface UnvisitedBarangayAlertItem {
  id: string;
  barangay: string;
  municipality: string;
  dormant_count: number;
  expired_count: number;
  active_count: number;
  last_visited_date: string | null;
}

export interface TechnicalBarangayCoverageSummary {
  current_year: number;
  current_quarter: string;
  total_registered: number;
  visited_this_quarter: number;
  unvisited_count: number;
  unvisited_barangays: UnvisitedBarangayAlertItem[];
}

export interface PendingMovementAlertItem {
  id: string;
  movement_number: string;
  date: string;
  barangay: string;
  project_batch: string;
  activity_type: string;
  account_name: string;
  unit_serial_no: string;
  personnel: string;
  days_age: number;
}

export interface TechnicalMovementSummary {
  pending_count: number;
  completed_count: number;
  verified_count: number;
  total_count: number;
  recent_pending: PendingMovementAlertItem[];
}

export interface TechnicalTravelAlertItem {
  id: string;
  travel_id: string;
  coordinator_name: string;
  coordinator_username: string;
  start_date: string;
  end_date: string;
  status: string;
  barangays: string[];
  has_overnight: boolean;
  is_active_today: boolean;
  general_purpose: string;
}

export interface TechnicalTravelSummary {
  active_count: number;
  upcoming_count: number;
  window_start: string;
  window_end: string;
  schedules: TechnicalTravelAlertItem[];
}

export interface TechnicalAccountSnapshotSummary {
  has_snapshot: boolean;
  latest_period: string | null;
  previous_period: string | null;
  active: number;
  expired: number;
  dormant: number;
  never_loaded: number;
  total: number;
  dormant_mom_delta: number | null;
}

export interface TechnicalSummaryResponse {
  unattended_service_memos: number;
  unvisited_agents: number;
  dormant_accounts: number;
  total_service_memos: number;
  total_travels: number;
  total_barangay_visits: number;
  total_mco_accounts: number;
  memo_summary: TechnicalMemoSummary;
  barangay_coverage: TechnicalBarangayCoverageSummary;
  unit_movements: TechnicalMovementSummary;
  field_travels: TechnicalTravelSummary;
  account_snapshot: TechnicalAccountSnapshotSummary;
}

export type PriorityAlertFilter =
  | 'all'
  | 'overdue_memos'
  | 'unverified_movements'
  | 'dormant_hotspots';

export interface MovementFilterPreset {
  status?: 'ALL' | MovementStatus;
  searchQuery?: string;
  nonce: number;
}

export interface BarangayVisitFilterPreset {
  coverageFilter?: 'ALL' | 'VISITED' | 'UNVISITED';
  barangay?: string | null;
  quarter?: QuarterFilter;
  year?: string;
  nonce: number;
}

export interface AccountTaggingFilterPreset {
  status?: 'ALL' | AccountStatusType;
  searchQuery?: string;
  nonce: number;
}
