export interface ExecutiveFinancialSeriesPoint {
  period: string;
  label: string;
  revenues: number;
  expenses: number;
  net_surplus: number;
}

export interface ExecutiveLoadCategoryBreakdown {
  category: string;
  amount: number;
  count: number;
  share_pct: number;
}

export interface ExecutiveLoadTrendPoint {
  key: string;
  label: string;
  amount: number;
  count: number;
}

export interface ExecutiveLoadRemittanceSummary {
  total_amount: number;
  total_count: number;
  mtd_amount: number;
  mtd_count: number;
  ytd_amount: number;
  trend_granularity: 'day' | 'month' | string;
  categories: ExecutiveLoadCategoryBreakdown[];
  trend_points: ExecutiveLoadTrendPoint[];
}

export interface ExecutiveFinancialSummary {
  has_reports_access: boolean;
  has_load_access: boolean;
  latest_period: string | null;
  latest_label: string | null;
  latest_revenues_actual: number;
  latest_expenses_actual: number;
  latest_net_surplus_actual: number;
  ytd_revenues: number;
  ytd_expenses: number;
  ytd_net_surplus: number;
  reconciled: boolean | null;
  gl_account_count: number;
  reports_count: number;
  mtd_load_collection: number;
  mtd_load_count: number;
  ytd_load_collection: number;
  monthly_series: ExecutiveFinancialSeriesPoint[];
  load_remittance: ExecutiveLoadRemittanceSummary | null;
}

export interface ExecutiveMemosSummary {
  total: number;
  unattended: number;
  in_progress: number;
  attended: number;
  paid: number;
  closed: number;
  resolution_rate_pct: number;
  oldest_unattended_days: number | null;
  findings: {
    operational: number;
    tampered: number;
    replacement: number;
    battery_replacement: number;
    unit_replacement: number;
    fire_damaged: number;
    other: number;
  };
}

export interface ExecutiveMovementsSummary {
  total: number;
  pending: number;
  completed: number;
  verified: number;
}

export interface ExecutiveBarangayDormantItem {
  barangay: string;
  municipality: string;
  dormant_count: number;
  expired_count: number;
  active_count: number;
}

export interface ExecutiveMcoSummary {
  has_snapshot: boolean;
  latest_period: string | null;
  active: number;
  expired: number;
  dormant: number;
  never_loaded: number;
  total: number;
  active_rate_pct: number;
  dormant_mom_delta: number | null;
  top_dormant_barangays: ExecutiveBarangayDormantItem[];
}

export interface ExecutiveBarangayCoverageSummary {
  current_year: number;
  current_quarter: string;
  total_registered: number;
  visited_this_quarter: number;
  unvisited_count: number;
  coverage_pct: number;
  unvisited_sample: string[];
}

export interface ExecutiveTechnicalSummary {
  memos: ExecutiveMemosSummary | null;
  movements: ExecutiveMovementsSummary | null;
  mco_snapshot: ExecutiveMcoSummary | null;
  barangay_coverage: ExecutiveBarangayCoverageSummary | null;
}

export interface ExecutiveApprovalsSummary {
  pending_count: number;
  pending_total_amount: number;
  approved_unpaid_count: number;
  disbursed_mtd_count: number;
  is_org_wide: boolean;
}

export interface ExecutiveScheduleItem {
  id: string;
  title: string;
  category: string;
  color: string;
  date: string;
  is_all_day: boolean;
  start_time: string;
  end_time: string;
  status: string;
}

export interface ExecutiveScheduleSummary {
  upcoming_14d_count: number;
  pending_14d_count: number;
  window_start: string;
  window_end: string;
  upcoming_events: ExecutiveScheduleItem[];
}

export interface ExecutivePersonnelSummary {
  active_count: number;
  total_count: number;
}

export interface ExecutiveInstitutionalCategoryCount {
  category: string;
  label: string;
  subtab: string;
  count: number;
}

export interface ExecutiveInstitutionalPdfItem {
  id: string;
  category: string;
  category_label: string;
  subtab: string;
  title: string;
  date_issued: string;
}

export interface ExecutiveInstitutionalSummary {
  total_docs: number;
  category_counts: ExecutiveInstitutionalCategoryCount[];
  recent_pdfs: ExecutiveInstitutionalPdfItem[];
}

export interface ExecutiveSummary {
  synced_at: string;
  financial: ExecutiveFinancialSummary | null;
  technical: ExecutiveTechnicalSummary | null;
  approvals: ExecutiveApprovalsSummary | null;
  schedule: ExecutiveScheduleSummary;
  personnel: ExecutivePersonnelSummary;
  institutional: ExecutiveInstitutionalSummary | null;
}
