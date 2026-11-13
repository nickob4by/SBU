export interface Project {
  id: string;
  name: string;
  location: string;
  capacity_kwp: number;
  date_implemented: string;
  batch: string;
  status: string;
  active_mco_count: number;
  active_agents: number;
  collection_efficiency: number;
}

export interface ServiceMemo {
  id: string;
  memo_number: string;
  title: string;
  incident_description: string;
  location: string;
  reported_by: string;
  reported_date: string;
  status: 'Unattended' | 'Attended';
  severity: 'High' | 'Medium' | 'Low';
  assigned_technician: string;
  resolution_notes?: string;
}

export interface TravelSchedule {
  id: string;
  title: string;
  destination: string;
  barangay: string;
  departure_date: string;
  return_date: string;
  team_members: string[];
  purpose: string;
  status: 'Scheduled' | 'In Progress' | 'Completed';
}

export interface BarangayVisit {
  id: string;
  barangay: string;
  municipality: string;
  visit_date: string;
  coordinator: string;
  purpose: string;
  mco_count_visited: number;
  key_findings: string;
  status: 'Completed' | 'Pending Action';
}

export interface McoAccount {
  id: string;
  account_number: string;
  full_name: string;
  barangay: string;
  municipality: string;
  project_batch: string;
  project_name: string;
  system_type: string;
  status: 'Active' | 'Dormant';
  monthly_due: number;
  outstanding_balance: number;
  last_payment_date: string;
  agent_assigned: string;
}

export interface FinancialRecord {
  line_item: string;
  y2024: number;
  y2025: number;
  y2026: number;
  monthly_2026: number[];
}

export interface FinancialReport {
  income_statement: FinancialRecord[];
  balance_sheet: FinancialRecord[];
  cash_flows: FinancialRecord[];
}

export interface BatchEfficiency {
  batch_name: string;
  collection_rate: number;
  target_rate: number;
  billed_amount: number;
  collected_amount: number;
  active_accounts: number;
}

export interface AreaEfficiency {
  area_name: string;
  batch_name: string;
  collection_rate: number;
  billed_amount: number;
  collected_amount: number;
}

export interface MonthlyTrend {
  month: string;
  rate: number;
  target: number;
  billed: number;
  collected: number;
}

export interface YearlyTrend {
  year: string;
  rate: number;
  billed: number;
  collected: number;
}

export interface CollectionEfficiencyData {
  overall_efficiency: number;
  overall_target: number;
  per_batch: BatchEfficiency[];
  per_area: AreaEfficiency[];
  trend_12m: MonthlyTrend[];
  trend_3y: YearlyTrend[];
}

export interface CommitteeMember {
  id: string;
  name: string;
  role: string;
  department: string;
  contact: string;
  email: string;
}

export interface SbuCoordinator {
  id: string;
  name: string;
  assigned_area: string;
  batches_covered: string[];
  contact: string;
  total_mcos: number;
  status: string;
  last_visited_date: string;
}

export interface InstitutionalDoc {
  id: string;
  category: 'Minutes' | 'Policy' | 'Resolution' | 'NEA Approval' | 'Highlight';
  title: string;
  reference_no: string;
  date: string;
  summary: string;
  status: string;
  download_url?: string;
}

export interface ExecutiveSummary {
  total_collection_efficiency: number;
  collection_trend_12m: MonthlyTrend[];
  total_active_projects: number;
  total_active_agents: number;
  total_active_mco: number;
  unattended_service_memos: number;
  unvisited_agents: number;
  dormant_accounts: number;
}
