use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Project {
    pub id: String,
    pub name: String,
    pub location: String,
    pub capacity_kwp: f64,
    pub date_implemented: String,
    pub batch: String,
    pub status: String,
    pub active_mco_count: u32,
    pub active_agents: u32,
    pub collection_efficiency: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProofPhoto {
    pub id: String,
    pub label: String, // e.g. "Site Arrival", "Damaged/Replaced Equipment", "Completed Repair", "MCO Sign-off"
    pub photo_url: String, // base64 data URL or asset URL
    pub timestamp: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UnitFinding {
    pub id: String,
    pub finding_category: String, // "operational" | "tampered" | "battery_replacement" | "unit_replacement" | "fire_damaged" | "other"
    pub owner_name: String,
    pub item_inspected: String,   // "PV Panel" | "System Unit" | "Battery" | "Others"
    #[serde(default)]
    pub item_other_specify: Option<String>,
    pub serial_number: String,
    pub location: String,
    #[serde(default)]
    pub proof_photos: Vec<ProofPhoto>,
    pub remarks: String,
    #[serde(default)]
    pub recorded_by: Option<String>,
    pub recorded_at: String,
    #[serde(default)]
    pub inspection_date: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UnitInspectionLog {
    pub id: String,
    pub finding_category: String,
    pub owner_name: String,
    pub item_inspected: String,
    #[serde(default)]
    pub item_other_specify: Option<String>,
    pub serial_number: String,
    pub location: String,
    #[serde(default)]
    pub proof_photos: Vec<ProofPhoto>,
    pub remarks: String,
    #[serde(default)]
    pub recorded_by: Option<String>,
    pub recorded_at: String,
    pub inspection_date: String,
    pub memo_id: String,
    pub memo_number: String,
    pub memo_title: String,
    pub memo_status: String,
    pub date_created: String,
    pub date_attended: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServiceMemo {
    pub id: String,
    pub memo_number: String,
    pub memo_type: String, // "dasureco" or "menba"
    pub title: String,
    pub incident_description: String,
    pub assigned_personnel: Vec<String>,
    pub project_batch: String,
    pub barangays: Vec<String>,
    pub nature_of_request: Vec<String>,
    pub priority: String,
    pub units_for_inspection: u32,
    pub date_created: String,
    pub date_attended: Option<String>,
    pub status: String,
    pub findings_operational: u32,
    pub findings_tampered: u32,
    pub findings_battery_replacement: u32,
    pub findings_unit_replacement: u32,
    pub findings_fire_damaged: u32,
    pub findings_other: u32,
    pub findings_notes: Option<String>,
    pub contractor_fee: Option<f64>,
    pub contractor_receipt_no: Option<String>,
    pub is_paid: Option<bool>,
    #[serde(default)]
    pub proof_photos: Vec<ProofPhoto>,
    #[serde(default)]
    pub unit_findings: Vec<UnitFinding>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UnitMovement {
    pub id: String,
    pub movement_number: String,
    pub date: String,
    pub project_batch: String,
    pub barangay: String,
    pub account_name: String,
    pub account_no: String,
    pub unit_serial_no: String,
    pub pv_serial_no: String,
    pub activity_type: String, // Installation | Pull-Out | Replacement | Transfer-In | Transfer-Out | Relocation | Repair and Reinstallation
    pub previous_location: String,
    pub new_location: String,
    pub personnel: String,
    pub status: String, // Pending | Completed | Verified
    pub remarks: String,
}

/// Row in `12_FIELD_VISIT_ITINERARY` linked via `travel_id` to `11_FIELD_TRAVEL_SCHEDULE`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FieldVisitItineraryItem {
    pub itinerary_id: String,
    pub travel_id: String,
    pub visit_date: String,
    pub start_time: String,
    pub end_time: String,
    pub project_batch: String,
    pub barangay: String,
    pub planned_activities: String,
    pub is_overnight: bool,
    #[serde(default)]
    pub remarks: String,
}

/// Audit log entry recorded whenever a linked travel schedule is explicitly amended.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TravelAmendmentLog {
    pub id: String,
    pub amended_at: String,
    pub amended_by: String,
    pub reason: String,
    pub changes: Vec<String>,
}

/// Header record in `11_FIELD_TRAVEL_SCHEDULE`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FieldTravelSchedule {
    pub id: String,
    pub travel_id: String, // Unique, non-reusable SBU-TR-YYYY-XXXX
    pub coordinator_id: String,
    pub coordinator_username: String,
    pub coordinator_name: String,
    pub start_date: String,
    pub end_date: String,
    pub default_project_batch: String,
    pub transportation: String,
    pub general_purpose: String,
    #[serde(default)]
    pub general_remarks: String,
    pub status: String, // "Draft" | "Saved - Awaiting Travel Allowance Request" | "Linked to Travel Allowance Request" | "Amended" | "Cancelled"
    #[serde(default)]
    pub linked_allowance_request_id: Option<String>,
    #[serde(default)]
    pub itinerary_items: Vec<FieldVisitItineraryItem>,
    #[serde(default)]
    pub amendment_logs: Vec<TravelAmendmentLog>,
    #[serde(default)]
    pub cancellation_reason: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocationRateMultiplier {
    pub id: String,
    pub location_name: String,
    pub multiplier: f64,
    #[serde(default)]
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AllowanceRateConfig {
    pub base_daily_rate: f64,
    pub overnight_multiplier: f64,
    pub via_gensan_multiplier: f64,
    #[serde(default)]
    pub location_multipliers: Vec<LocationRateMultiplier>,
    #[serde(default)]
    pub updated_at: String,
    #[serde(default)]
    pub updated_by: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct FieldTravelStoreSnapshot {
    #[serde(default)]
    pub travel_schedules: Vec<FieldTravelSchedule>,
    #[serde(default)]
    pub travel_sequence_counters: std::collections::HashMap<u32, u32>,
    #[serde(default)]
    pub travel_requests: Vec<TravelAllowanceRequest>,
    #[serde(default)]
    pub ta_sequence_counters: std::collections::HashMap<u32, u32>,
    #[serde(default)]
    pub allowance_rate_config: Option<AllowanceRateConfig>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BarangayVisit {
    pub id: String,
    pub barangay: String,
    pub municipality: String,
    pub visit_date: String,
    pub remarks: String,
    pub encoded_by: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct McoAccount {
    pub id: String,
    pub account_number: String,
    pub full_name: String,
    pub barangay: String,
    pub municipality: String,
    pub project_batch: String,
    pub project_name: String,
    pub system_type: String, // e.g. "50W SHS", "100W SHS", "Microgrid 1kW"
    pub status: String, // "Active" or "Dormant"
    pub monthly_due: f64,
    pub outstanding_balance: f64,
    pub last_payment_date: String,
    pub agent_assigned: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InstitutionalDoc {
    pub id: String,
    pub category: String, // "Minutes", "Policy", "Resolution", "NEA Approval", "Highlight"
    pub title: String,
    pub reference_no: String,
    pub date: String,
    pub summary: String,
    pub status: String,
    pub download_url: Option<String>,
    #[serde(default)]
    pub source_label: Option<String>,
    #[serde(default)]
    pub source_report_id: Option<String>,
    #[serde(default)]
    pub venue: Option<String>,
    #[serde(default)]
    pub attendees: Vec<String>,
    #[serde(default)]
    pub highlights: Vec<String>,
    #[serde(default)]
    pub action_items: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InstitutionalPdfDocument {
    pub id: String,
    pub category: String, // "highlights" | "minutes" | "policies" | "resolutions" | "nea"
    pub title: String,
    #[serde(default)]
    pub reference_no: String,
    pub date_issued: String, // YYYY-MM-DD
    pub original_filename: String,
    pub stored_filename: String,
    pub file_size_bytes: u64,
    pub content_type: String,
    pub uploaded_by_name: String,
    pub uploaded_by_username: String,
    pub uploaded_at: String, // RFC3339 UTC timestamp
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutiveFinancialSeriesPoint {
    pub period: String,
    pub label: String,
    pub revenues: f64,
    pub expenses: f64,
    pub net_surplus: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutiveLoadCategoryBreakdown {
    pub category: String,
    pub amount: f64,
    pub count: u32,
    pub share_pct: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutiveLoadTrendPoint {
    pub key: String,
    pub label: String,
    pub amount: f64,
    pub count: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ExecutiveLoadRemittanceSummary {
    pub total_amount: f64,
    pub total_count: u32,
    pub mtd_amount: f64,
    pub mtd_count: u32,
    pub ytd_amount: f64,
    pub trend_granularity: String, // "day" | "month"
    pub categories: Vec<ExecutiveLoadCategoryBreakdown>,
    pub trend_points: Vec<ExecutiveLoadTrendPoint>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ExecutiveFinancialSummary {
    pub has_reports_access: bool,
    pub has_load_access: bool,
    pub latest_period: Option<String>,
    pub latest_label: Option<String>,
    pub latest_revenues_actual: f64,
    pub latest_expenses_actual: f64,
    pub latest_net_surplus_actual: f64,
    pub ytd_revenues: f64,
    pub ytd_expenses: f64,
    pub ytd_net_surplus: f64,
    pub reconciled: Option<bool>,
    pub gl_account_count: usize,
    pub reports_count: usize,
    pub mtd_load_collection: f64,
    pub mtd_load_count: u32,
    pub ytd_load_collection: f64,
    pub monthly_series: Vec<ExecutiveFinancialSeriesPoint>,
    pub load_remittance: Option<ExecutiveLoadRemittanceSummary>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ExecutiveMemosSummary {
    pub total: u32,
    pub unattended: u32,
    pub in_progress: u32,
    pub attended: u32,
    pub paid: u32,
    pub closed: u32,
    pub resolution_rate_pct: f64,
    pub oldest_unattended_days: Option<u32>,
    pub findings: TechnicalFindingsSummary,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ExecutiveMovementsSummary {
    pub total: u32,
    pub pending: u32,
    pub completed: u32,
    pub verified: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutiveBarangayDormantItem {
    pub barangay: String,
    pub municipality: String,
    pub dormant_count: u32,
    pub expired_count: u32,
    pub active_count: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ExecutiveMcoSummary {
    pub has_snapshot: bool,
    pub latest_period: Option<String>,
    pub active: u32,
    pub expired: u32,
    pub dormant: u32,
    pub never_loaded: u32,
    pub total: u32,
    pub active_rate_pct: f64,
    pub dormant_mom_delta: Option<i64>,
    pub top_dormant_barangays: Vec<ExecutiveBarangayDormantItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ExecutiveBarangayCoverageSummary {
    pub current_year: i32,
    pub current_quarter: String,
    pub total_registered: u32,
    pub visited_this_quarter: u32,
    pub unvisited_count: u32,
    pub coverage_pct: f64,
    pub unvisited_sample: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ExecutiveTechnicalSummary {
    pub memos: Option<ExecutiveMemosSummary>,
    pub movements: Option<ExecutiveMovementsSummary>,
    pub mco_snapshot: Option<ExecutiveMcoSummary>,
    pub barangay_coverage: Option<ExecutiveBarangayCoverageSummary>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ExecutiveApprovalsSummary {
    pub pending_count: u32,
    pub pending_total_amount: f64,
    pub approved_unpaid_count: u32,
    pub disbursed_mtd_count: u32,
    pub is_org_wide: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutiveScheduleItem {
    pub id: String,
    pub title: String,
    pub category: String,
    pub color: String,
    pub date: String,
    pub is_all_day: bool,
    pub start_time: String,
    pub end_time: String,
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ExecutiveScheduleSummary {
    pub upcoming_14d_count: u32,
    pub pending_14d_count: u32,
    pub window_start: String,
    pub window_end: String,
    pub upcoming_events: Vec<ExecutiveScheduleItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ExecutivePersonnelSummary {
    pub active_count: u32,
    pub total_count: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutiveInstitutionalCategoryCount {
    pub category: String,
    pub label: String,
    pub subtab: String,
    pub count: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutiveInstitutionalPdfItem {
    pub id: String,
    pub category: String,
    pub category_label: String,
    pub subtab: String,
    pub title: String,
    pub date_issued: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ExecutiveInstitutionalSummary {
    pub total_docs: u32,
    pub category_counts: Vec<ExecutiveInstitutionalCategoryCount>,
    pub recent_pdfs: Vec<ExecutiveInstitutionalPdfItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutiveSummary {
    pub synced_at: String,
    pub financial: Option<ExecutiveFinancialSummary>,
    pub technical: Option<ExecutiveTechnicalSummary>,
    pub approvals: Option<ExecutiveApprovalsSummary>,
    pub schedule: ExecutiveScheduleSummary,
    pub personnel: ExecutivePersonnelSummary,
    pub institutional: Option<ExecutiveInstitutionalSummary>,
}

/// Row in `14_DAILY_ALLOWANCE_DETAILS` linked via `ta_id` to `13_TRAVEL_ALLOWANCE_REQUEST`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DailyAllowanceDetail {
    pub id: String,
    #[serde(default)]
    pub ta_id: String,
    pub visit_date: String,
    #[serde(default)]
    pub barangays: Vec<String>,
    #[serde(default)]
    pub time_window: String,
    #[serde(default)]
    pub is_overnight: bool,
    #[serde(default)]
    pub location_multiplier: f64,
    #[serde(default)]
    pub policy_computed_amount: f64,
    pub requested_amount: f64,
    #[serde(default)]
    pub remarks: String,
}

/// Optional section in `15_INCIDENTAL_FUND_REQUEST`.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct IncidentalFundRequest {
    #[serde(default)]
    pub has_incidental: bool,
    #[serde(default)]
    pub purpose: String,
    #[serde(default)]
    pub requested_amount: f64,
    #[serde(default)]
    pub remarks: String,
}

/// Audit log entry in `16_TRAVEL_APPROVAL_LOG`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TravelApprovalLogEntry {
    pub id: String,
    #[serde(default)]
    pub ta_id: String,
    #[serde(default = "default_report_version")]
    pub version: u32,
    pub action: String,
    pub from_status: String,
    pub to_status: String,
    pub actor_username: String,
    pub actor_name: String,
    #[serde(default)]
    pub remarks: String,
    pub timestamp: String,
}

/// Header record in `13_TRAVEL_ALLOWANCE_REQUEST`.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct TravelAllowanceRequest {
    pub id: String,
    #[serde(default)]
    pub ta_id: String,
    #[serde(default)]
    pub travel_id: Option<String>,
    #[serde(default)]
    pub coordinator_id: String,
    #[serde(default)]
    pub coordinator_username: String,
    #[serde(default)]
    pub coordinator_name: String,
    pub personnel: String,
    pub destination: String,
    pub departure_date: String,
    pub return_date: String,
    pub purpose: String,
    #[serde(default)]
    pub project_batch: Option<String>,
    #[serde(default)]
    pub transportation: Option<String>,
    #[serde(default)]
    pub remarks: Option<String>,
    #[serde(default)]
    pub via_gensan: bool,
    #[serde(default)]
    pub route_details: String,
    #[serde(default)]
    pub other_travel_details: String,
    #[serde(default)]
    pub schedule_snapshot: Option<FieldTravelSchedule>,
    #[serde(default)]
    pub daily_allowances: Vec<DailyAllowanceDetail>,
    #[serde(default)]
    pub daily_allowance_total: f64,
    #[serde(default)]
    pub incidental_fund: IncidentalFundRequest,
    #[serde(default)]
    pub grand_total: f64,
    pub amount: f64,
    pub status: String,
    #[serde(default = "default_report_version")]
    pub version: u32,
    #[serde(default)]
    pub approval_logs: Vec<TravelApprovalLogEntry>,
    #[serde(default)]
    pub created_by_id: String,
    #[serde(default)]
    pub created_by_username: String,
    #[serde(default)]
    pub created_by_name: String,
    #[serde(default)]
    pub created_at: String,
    #[serde(default)]
    pub updated_at: String,
    #[serde(default)]
    pub submitted_at: Option<String>,
    #[serde(default)]
    pub approved_at: Option<String>,
    #[serde(default)]
    pub approved_by: Option<String>,
    #[serde(default)]
    pub reviewed_by: Option<String>,
}

fn default_has_password() -> bool {
    true
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PersonnelAccount {
    pub id: String,
    pub name: String,
    pub username: String,
    #[serde(skip_serializing, default)]
    pub password: String,
    pub personnel_type: String,
    pub contact: String,
    pub allowed_subtabs: Vec<String>,
    pub is_admin: bool,
    #[serde(default)]
    pub is_secretary: bool,
    #[serde(default = "default_true")]
    pub is_active: bool,
    #[serde(default = "default_has_password")]
    pub has_password: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoredPersonnelRecord {
    pub id: String,
    pub name: String,
    pub username: String,
    #[serde(alias = "password")]
    pub password_hash: String,
    pub personnel_type: String,
    pub contact: String,
    pub allowed_subtabs: Vec<String>,
    pub is_admin: bool,
    #[serde(default)]
    pub is_secretary: bool,
    #[serde(default = "default_true")]
    pub is_active: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct PersonnelStoreSnapshot {
    #[serde(default)]
    pub personnel_accounts: Vec<StoredPersonnelRecord>,
}

#[derive(Debug, Clone, Serialize)]
pub struct AuthMeResponse {
    pub id: String,
    pub username: String,
    pub name: String,
    pub role: String,
    pub personnel_type: String,
    pub contact: String,
    pub is_admin: bool,
    pub is_secretary: bool,
    pub is_active: bool,
    pub has_password: bool,
    pub created_at: String,
    pub allowed_subtabs: Vec<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateOwnProfilePayload {
    pub contact: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct PersonnelDirectoryEntry {
    pub id: String,
    pub name: String,
    pub username: String,
    pub personnel_type: String,
    pub contact: String,
    pub is_admin: bool,
    pub is_secretary: bool,
    pub is_active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PersonnelType {
    pub id: String,
    pub name: String,
    pub category: String, // "Internal" | "Contractor" | "Admin"
    pub is_system_default: bool,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LoginPayload {
    pub username: String,
    pub password: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct AuthSessionResponse {
    pub user: PersonnelAccount,
    pub token: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ChangePasswordPayload {
    #[serde(default)]
    #[allow(dead_code)]
    pub username: String,
    pub current_password: String,
    pub new_password: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct AdminResetPasswordPayload {
    pub new_password: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreatePersonnelPayload {
    pub name: String,
    pub username: String,
    pub password: String,
    pub personnel_type: String,
    pub contact: Option<String>,
    pub allowed_subtabs: Vec<String>,
    pub is_admin: Option<bool>,
    pub is_secretary: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdatePersonnelPayload {
    pub name: Option<String>,
    pub personnel_type: Option<String>,
    pub contact: Option<String>,
    pub allowed_subtabs: Option<Vec<String>>,
    pub is_admin: Option<bool>,
    pub is_secretary: Option<bool>,
    pub is_active: Option<bool>,
    pub password: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreatePersonnelTypePayload {
    pub name: String,
    pub category: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectBatch {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateProjectBatchPayload {
    pub name: String,
    pub description: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateProjectBatchPayload {
    pub name: String,
    pub description: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BarangayItem {
    pub id: String,
    pub name: String,
    pub municipality: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateBarangayPayload {
    pub name: String,
    pub municipality: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateBarangayPayload {
    pub name: String,
    pub municipality: Option<String>,
}

// ==========================================
// Monthly Financial & Institutional Reports
// ==========================================

fn default_report_version() -> u32 {
    1
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct Signatories {
    #[serde(default)]
    pub prepared_by: String,
    #[serde(default)]
    pub noted_by: String,
    #[serde(default)]
    pub approved_by: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct PerformanceFigure {
    #[serde(default)]
    pub actual: f64,
    #[serde(default)]
    pub to_date: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct FinancialPerformance {
    #[serde(default)]
    pub load_income: PerformanceFigure,
    #[serde(default)]
    pub processing_fees: PerformanceFigure,
    #[serde(default)]
    pub nea_batch1_grant: PerformanceFigure,
    #[serde(default)]
    pub nea_batch2_grant: PerformanceFigure,
    #[serde(default)]
    pub total_revenues: PerformanceFigure,
    #[serde(default)]
    pub depreciation: PerformanceFigure,
    #[serde(default)]
    pub maintenance: PerformanceFigure,
    #[serde(default)]
    pub salaries: PerformanceFigure,
    #[serde(default)]
    pub travel: PerformanceFigure,
    #[serde(default)]
    pub nea_batch1_expense: PerformanceFigure,
    #[serde(default)]
    pub nea_batch2_expense: PerformanceFigure,
    #[serde(default)]
    pub total_operating_expenses: PerformanceFigure,
    #[serde(default)]
    pub gross_margin: PerformanceFigure,
    #[serde(default)]
    pub misc_expense: PerformanceFigure,
    #[serde(default)]
    pub committee_honorarium: PerformanceFigure,
    #[serde(default)]
    pub bonuses_incentives: PerformanceFigure,
    #[serde(default)]
    pub office_supplies: PerformanceFigure,
    #[serde(default)]
    pub total_gen_admin_expenses: PerformanceFigure,
    #[serde(default)]
    pub net_margin: PerformanceFigure,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct FinancialPosition {
    #[serde(default)]
    pub cash_and_equivalents: f64,
    #[serde(default)]
    pub trade_receivables: f64,
    #[serde(default)]
    pub advances_to_officers: f64,
    #[serde(default)]
    pub other_receivables: f64,
    #[serde(default)]
    pub inventory: f64,
    #[serde(default)]
    pub net_ppe: f64,
    #[serde(default)]
    pub other_current_assets: f64,
    #[serde(default)]
    pub total_assets: f64,
    #[serde(default)]
    pub accounts_payable: f64,
    #[serde(default)]
    pub sbu_capital: f64,
    #[serde(default)]
    pub membership_equities: f64,
    #[serde(default)]
    pub donated_capital: f64,
    #[serde(default)]
    pub total_equity_and_liabilities: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct CashFlowLine {
    #[serde(default)]
    pub category: String,
    #[serde(default)]
    pub section: Option<String>, // "INFLOWS" | "OUTFLOWS" | "SUMMARY"
    #[serde(default)]
    pub label: String,
    #[serde(default)]
    pub cob_budget: f64,
    #[serde(default)]
    pub actual: f64,
    #[serde(default)]
    pub to_date: f64,
    #[serde(default)]
    pub excess: f64,
    #[serde(default)]
    pub utilization_rate: f64,
    #[serde(default)]
    pub prior_to_date: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SubsidiaryAccount {
    #[serde(default)]
    pub code: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub group: String, // "Barangay AR" | "Coordinator Advances" | "Other"
    #[serde(default)]
    pub parent_code: Option<String>,
    #[serde(default)]
    pub current_balance: f64,
    #[serde(default)]
    pub previous_balance: f64,
    #[serde(default)]
    pub delta: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct MeetingRecord {
    #[serde(default)]
    pub date: String,
    #[serde(default)]
    pub venue: String,
    #[serde(default)]
    pub attendees: Vec<String>,
    #[serde(default)]
    pub highlights: Vec<String>,
    #[serde(default)]
    pub action_items: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MonthlyReport {
    #[serde(default)]
    pub id: String,
    pub period: String, // "2025-10", "2025-11", "2025-12"
    pub label: String,  // "October 2025"
    #[serde(default)]
    pub uploaded_at: String,
    #[serde(default = "default_report_version")]
    pub version: u32,
    #[serde(default)]
    pub signatories: Signatories,
    #[serde(default)]
    pub performance: FinancialPerformance,
    #[serde(default)]
    pub position: FinancialPosition,
    #[serde(default)]
    pub cash_flow_items: Vec<CashFlowLine>,
    #[serde(default)]
    pub subsidiary_ledgers: Vec<SubsidiaryAccount>,
    #[serde(default)]
    pub meeting_minutes: Option<MeetingRecord>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AccountingCheckItem {
    pub key: String,
    pub label: String,
    pub passed: bool,
    pub expected: f64,
    pub actual: f64,
    pub difference: f64,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AccountingValidation {
    pub all_passed: bool,
    pub assets_balanced: bool,
    pub performance_balanced: bool,
    pub checks: Vec<AccountingCheckItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SheetExtractionBadge {
    pub sheet: String,
    pub found: bool,
    pub rows_parsed: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct ExtractMonthlyReportResponse {
    pub report: MonthlyReport,
    pub validation: AccountingValidation,
    pub extraction_mode: String, // "excel_calamine"
    pub sheets_parsed: Vec<String>,
    pub sheet_badges: Vec<SheetExtractionBadge>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct SaveMonthlyReportRequest {
    pub report: MonthlyReport,
    #[serde(default)]
    pub save_mode: Option<String>, // "overwrite" (default) | "version"
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct DeleteMonthlyReportRequest {
    #[serde(default)]
    pub password: String,
}

// ==========================================
// Daily Load Collection Ledger
// ==========================================

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LoadCollectionRecord {
    pub id: String,
    pub ref_no: String,
    pub project_batch: String,
    pub barangay: String,
    pub agent_code: String,
    pub date_paid: String,
    pub si_number: String,
    pub amount: f64,
    pub particulars: String,
    #[serde(default)]
    pub remarks: String,
    #[serde(default)]
    pub load_reference: String,
    pub encoded_by: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LoadCollectionPayload {
    #[serde(default)]
    pub ref_no: Option<String>,
    pub project_batch: String,
    pub barangay: String,
    pub agent_code: String,
    pub date_paid: String,
    pub si_number: String,
    pub amount: f64,
    pub particulars: String,
    #[serde(default)]
    pub remarks: String,
    #[serde(default)]
    pub load_reference: String,
}

// ==========================================
// General / Deliverables Calendar & Tracker
// ==========================================

fn default_recurrence_frequency() -> String {
    "none".to_string()
}

fn default_recurrence_interval() -> u32 {
    1
}

fn default_recurrence_end_type() -> String {
    "never".to_string()
}

fn default_deliverable_status() -> String {
    "Pending".to_string()
}

fn default_deliverable_reminder() -> String {
    "none".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecurrenceRule {
    #[serde(default = "default_recurrence_frequency")]
    pub frequency: String, // "none" | "daily" | "weekly" | "monthly_day" | "monthly_last_weekday" | "yearly" | "custom"
    #[serde(default = "default_recurrence_interval")]
    pub interval: u32,
    #[serde(default)]
    pub days_of_week: Vec<u8>, // 0 (Sun) .. 6 (Sat)
    #[serde(default = "default_recurrence_end_type")]
    pub end_type: String, // "never" | "on_date" | "after_count"
    #[serde(default)]
    pub end_date: Option<String>,
    #[serde(default)]
    pub count: Option<u32>,
}

impl Default for RecurrenceRule {
    fn default() -> Self {
        Self {
            frequency: default_recurrence_frequency(),
            interval: default_recurrence_interval(),
            days_of_week: Vec::new(),
            end_type: default_recurrence_end_type(),
            end_date: None,
            count: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct DeliverableEvent {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub category: String,
    #[serde(default)]
    pub color: String,
    #[serde(default)]
    pub start_date: String,
    #[serde(default)]
    pub end_date: String,
    #[serde(default)]
    pub is_all_day: bool,
    #[serde(default)]
    pub start_time: String,
    #[serde(default)]
    pub end_time: String,
    #[serde(default)]
    pub location: String,
    #[serde(default)]
    pub assigned_to: String,
    #[serde(default = "default_deliverable_status")]
    pub status: String,
    #[serde(default = "default_deliverable_reminder")]
    pub reminder: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub recurrence: RecurrenceRule,
    #[serde(default)]
    pub excluded_dates: Vec<String>,
    #[serde(default)]
    pub completed_dates: Vec<String>,
    #[serde(default)]
    pub created_by: String,
    #[serde(default)]
    pub created_at: String,
    #[serde(default)]
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct DeliverablesStoreSnapshot {
    #[serde(default)]
    pub deliverables: Vec<DeliverableEvent>,
    #[serde(default)]
    pub sequence_counters: std::collections::HashMap<u32, u32>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct DeliverablePayload {
    pub title: String,
    pub category: String,
    #[serde(default)]
    pub color: String,
    pub start_date: String,
    pub end_date: String,
    #[serde(default)]
    pub is_all_day: bool,
    #[serde(default)]
    pub start_time: String,
    #[serde(default)]
    pub end_time: String,
    #[serde(default)]
    pub location: String,
    #[serde(default)]
    pub assigned_to: String,
    #[serde(default = "default_deliverable_status")]
    pub status: String,
    #[serde(default = "default_deliverable_reminder")]
    pub reminder: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub recurrence: RecurrenceRule,
    #[serde(default)]
    pub edit_scope: Option<String>, // "single" | "series"
    #[serde(default)]
    pub occurrence_date: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateDeliverableStatusPayload {
    pub status: String,
    #[serde(default)]
    pub occurrence_date: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct DeleteDeliverableQuery {
    #[serde(default)]
    pub scope: Option<String>, // "single" | "series"
    #[serde(default)]
    pub date: Option<String>,
}

// ==========================================
// Account Status Tagging (vw_account_status)
// ==========================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AccountStatusRecord {
    #[serde(rename = "UserCode", alias = "userCode", alias = "user_code")]
    pub user_code: String,
    #[serde(rename = "UserName", alias = "userName", alias = "user_name", default)]
    pub user_name: Option<String>,
    #[serde(rename = "ADDRESS", alias = "address", alias = "Address", default)]
    pub address: Option<String>,
    #[serde(rename = "AccountStatus", alias = "accountStatus", alias = "account_status", alias = "status")]
    pub account_status: String,
    #[serde(rename = "LastPaymentDate", alias = "lastPaymentDate", alias = "last_payment_date", default)]
    pub last_payment_date: Option<String>,
    #[serde(rename = "ExpirationDate", alias = "expirationDate", alias = "expiration_date", default)]
    pub expiration_date: Option<String>,
    #[serde(rename = "TotalLoadDays", alias = "totalLoadDays", alias = "total_load_days", default)]
    pub total_load_days: Option<f64>,
    #[serde(rename = "PaymentCount", alias = "paymentCount", alias = "payment_count", default)]
    pub payment_count: Option<f64>,
    #[serde(rename = "DaysSinceLastPayment", alias = "daysSinceLastPayment", alias = "days_since_last_payment", default)]
    pub days_since_last_payment: Option<f64>,
    #[serde(rename = "isManualOverride", alias = "is_manual_override", default)]
    pub is_manual_override: bool,
    #[serde(rename = "tagRemarks", alias = "tag_remarks", default)]
    pub tag_remarks: Option<String>,
    #[serde(rename = "taggedBy", alias = "tagged_by", default)]
    pub tagged_by: Option<String>,
    #[serde(rename = "taggedAt", alias = "tagged_at", default)]
    pub tagged_at: Option<String>,
    #[serde(rename = "sheetStatus", alias = "sheet_status", default)]
    pub sheet_status: Option<String>,
    #[serde(rename = "updatedAt", alias = "updated_at", default)]
    pub updated_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct AccountStatusSummaryCounts {
    pub total: usize,
    pub active: usize,
    pub expired: usize,
    pub dormant: usize,
    pub never_loaded: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct LegacyAccountStatusStoreSnapshot {
    #[serde(default)]
    pub records: Vec<AccountStatusRecord>,
    #[serde(default)]
    pub last_uploaded_at: Option<String>,
    #[serde(default)]
    #[allow(dead_code)]
    pub uploaded_by: Option<String>,
    #[serde(default)]
    pub last_filename: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountStatusSnapshot {
    pub period: String,
    #[serde(default, alias = "filename", alias = "lastFilename", alias = "file_name")]
    pub file_name: Option<String>,
    #[serde(default, alias = "lastUploadedAt", alias = "uploaded_at")]
    pub uploaded_at: Option<String>,
    #[serde(default, alias = "uploaded_by")]
    #[allow(dead_code)]
    pub uploaded_by: Option<String>,
    #[serde(default)]
    pub records: Vec<AccountStatusRecord>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountStatusSnapshotsStore {
    pub snapshots: std::collections::HashMap<String, AccountStatusSnapshot>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountStatusSnapshotView {
    pub period: String,
    pub file_name: Option<String>,
    pub uploaded_at: Option<String>,
    pub uploaded_by: Option<String>,
    pub summary_counts: AccountStatusSummaryCounts,
    pub records: Vec<AccountStatusRecord>,
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct AccountStatusQuery {
    #[serde(default)]
    pub period: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountStatusSnapshotSummaryItem {
    pub period: String,
    pub file_name: Option<String>,
    pub uploaded_at: Option<String>,
    pub uploaded_by: Option<String>,
    pub total_accounts: usize,
    pub active_count: usize,
    pub expired_count: usize,
    pub dormant_count: usize,
    pub never_loaded_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountStatusListResponse {
    pub periods: Vec<String>,
    pub selected_period: Option<String>,
    pub snapshot: Option<AccountStatusSnapshotView>,
    pub previous_snapshot: Option<AccountStatusSnapshotView>,
    #[serde(default)]
    pub snapshots_summary: Vec<AccountStatusSnapshotSummaryItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountStatusDeleteResponse {
    pub deleted_period: String,
    pub periods: Vec<String>,
    pub snapshots_summary: Vec<AccountStatusSnapshotSummaryItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AccountStatusImportRow {
    #[serde(rename = "UserCode", alias = "userCode", alias = "user_code")]
    pub user_code: String,
    #[serde(rename = "UserName", alias = "userName", alias = "user_name", default)]
    pub user_name: Option<String>,
    #[serde(rename = "ADDRESS", alias = "address", alias = "Address", default)]
    pub address: Option<String>,
    #[serde(rename = "AccountStatus", alias = "accountStatus", alias = "account_status", alias = "status")]
    pub account_status: String,
    #[serde(rename = "LastPaymentDate", alias = "lastPaymentDate", alias = "last_payment_date", default)]
    pub last_payment_date: Option<String>,
    #[serde(rename = "ExpirationDate", alias = "expirationDate", alias = "expiration_date", default)]
    pub expiration_date: Option<String>,
    #[serde(rename = "TotalLoadDays", alias = "totalLoadDays", alias = "total_load_days", default)]
    pub total_load_days: Option<f64>,
    #[serde(rename = "PaymentCount", alias = "paymentCount", alias = "payment_count", default)]
    pub payment_count: Option<f64>,
    #[serde(rename = "DaysSinceLastPayment", alias = "daysSinceLastPayment", alias = "days_since_last_payment", default)]
    pub days_since_last_payment: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountStatusParseResponse {
    pub filename: String,
    pub sheet_name: String,
    pub total_rows: usize,
    pub summary_counts: AccountStatusSummaryCounts,
    pub override_conflicts_by_period: std::collections::HashMap<String, usize>,
    pub warnings: Vec<String>,
    pub rows: Vec<AccountStatusImportRow>,
}

fn default_preserve_manual_overrides() -> bool {
    true
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountStatusImportPayload {
    #[serde(default)]
    pub period: Option<String>,
    #[serde(alias = "rows")]
    pub records: Vec<AccountStatusImportRow>,
    #[serde(default = "default_preserve_manual_overrides", alias = "preserve_manual_overrides")]
    pub preserve_manual_overrides: bool,
    #[serde(default, alias = "uploaded_by")]
    #[allow(dead_code)]
    pub uploaded_by: Option<String>,
    #[serde(default, alias = "filename", alias = "file_name")]
    pub file_name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountStatusImportResponse {
    pub period: String,
    pub file_name: Option<String>,
    pub uploaded_at: String,
    pub uploaded_by: String,
    pub imported_count: usize,
    pub preserved_override_count: usize,
    pub summary_counts: AccountStatusSummaryCounts,
    pub periods: Vec<String>,
    pub snapshot: AccountStatusSnapshotView,
    pub previous_snapshot: Option<AccountStatusSnapshotView>,
    #[serde(default)]
    pub snapshots_summary: Vec<AccountStatusSnapshotSummaryItem>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateAccountStatusPayload {
    #[serde(alias = "AccountStatus", alias = "account_status", alias = "status")]
    pub account_status: String,
    #[serde(default, alias = "tag_remarks", alias = "remarks")]
    pub tag_remarks: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountStatusExportPayload {
    pub period: String,
    #[serde(default)]
    pub status_filter: String,
    #[serde(default)]
    pub movement_filter: String,
    #[serde(default)]
    pub location_filter_label: String,
    #[serde(default)]
    pub search_query: String,
    #[serde(default)]
    pub rows: Vec<(String, String, String, String)>,
}

// ==========================================
// Technical Operations Command Center Summary
// ==========================================

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct TechnicalTeamStatusCounts {
    pub unattended: u32,
    pub in_progress: u32,
    pub attended: u32,
    pub paid: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct TechnicalFindingsSummary {
    pub operational: u32,
    pub tampered: u32,
    pub replacement: u32,
    pub battery_replacement: u32,
    pub unit_replacement: u32,
    pub fire_damaged: u32,
    pub other: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TechnicalAlertMemoItem {
    pub id: String,
    pub memo_number: String,
    pub memo_type: String,
    pub title: String,
    pub barangays: Vec<String>,
    pub assigned_personnel: Vec<String>,
    pub priority: String,
    pub date_created: String,
    pub days_pending: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct TechnicalMemoSummary {
    pub unattended: u32,
    pub in_progress: u32,
    pub attended: u32,
    pub paid: u32,
    pub dasureco: TechnicalTeamStatusCounts,
    pub menba: TechnicalTeamStatusCounts,
    pub oldest_unattended_days: Option<u32>,
    pub findings: TechnicalFindingsSummary,
    pub overdue_memos: Vec<TechnicalAlertMemoItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UnvisitedBarangayAlertItem {
    pub id: String,
    pub barangay: String,
    pub municipality: String,
    pub dormant_count: u32,
    pub expired_count: u32,
    pub active_count: u32,
    pub last_visited_date: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct TechnicalBarangayCoverageSummary {
    pub current_year: i32,
    pub current_quarter: String,
    pub total_registered: u32,
    pub visited_this_quarter: u32,
    pub unvisited_count: u32,
    pub unvisited_barangays: Vec<UnvisitedBarangayAlertItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PendingMovementAlertItem {
    pub id: String,
    pub movement_number: String,
    pub date: String,
    pub barangay: String,
    pub project_batch: String,
    pub activity_type: String,
    pub account_name: String,
    pub unit_serial_no: String,
    pub personnel: String,
    pub days_age: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct TechnicalMovementSummary {
    pub pending_count: u32,
    pub completed_count: u32,
    pub verified_count: u32,
    pub total_count: u32,
    pub recent_pending: Vec<PendingMovementAlertItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TechnicalTravelAlertItem {
    pub id: String,
    pub travel_id: String,
    pub coordinator_name: String,
    pub coordinator_username: String,
    pub start_date: String,
    pub end_date: String,
    pub status: String,
    pub barangays: Vec<String>,
    pub has_overnight: bool,
    pub is_active_today: bool,
    pub general_purpose: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct TechnicalTravelSummary {
    pub active_count: u32,
    pub upcoming_count: u32,
    pub window_start: String,
    pub window_end: String,
    pub schedules: Vec<TechnicalTravelAlertItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct TechnicalAccountSnapshotSummary {
    pub has_snapshot: bool,
    pub latest_period: Option<String>,
    pub previous_period: Option<String>,
    pub active: u32,
    pub expired: u32,
    pub dormant: u32,
    pub never_loaded: u32,
    pub total: u32,
    pub dormant_mom_delta: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TechnicalSummaryResponse {
    pub unattended_service_memos: u32,
    pub unvisited_agents: u32,
    pub dormant_accounts: u32,
    pub total_service_memos: usize,
    pub total_travels: usize,
    pub total_barangay_visits: usize,
    pub total_mco_accounts: usize,
    pub memo_summary: TechnicalMemoSummary,
    pub barangay_coverage: TechnicalBarangayCoverageSummary,
    pub unit_movements: TechnicalMovementSummary,
    pub field_travels: TechnicalTravelSummary,
    pub account_snapshot: TechnicalAccountSnapshotSummary,
}

// ==========================================
// General / Secretary Assigned Personnel Tasks
// ==========================================

fn default_task_priority() -> String {
    "Medium".to_string()
}

fn default_task_status() -> String {
    "Pending".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct AssignedTask {
    #[serde(default)]
    pub id: String, // SBU-TSK-YYYY-0001
    #[serde(default)]
    pub group_id: Option<String>,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub assigned_to_user_id: String,
    #[serde(default)]
    pub assigned_to_name: String,
    #[serde(default)]
    pub assigned_by_user_id: String,
    #[serde(default)]
    pub assigned_by_name: String,
    #[serde(default)]
    pub due_date: String, // YYYY-MM-DD
    #[serde(default = "default_task_priority")]
    pub priority: String, // "Low" | "Medium" | "High"
    #[serde(default = "default_task_status")]
    pub status: String, // "Pending" | "Completed"
    #[serde(default)]
    pub personnel_remarks: String,
    #[serde(default)]
    pub created_at: String,
    #[serde(default)]
    pub updated_at: String,
    #[serde(default)]
    pub completed_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct AssignedTasksStoreSnapshot {
    #[serde(default)]
    pub tasks: Vec<AssignedTask>,
    #[serde(default)]
    pub sequence_counters: std::collections::HashMap<u32, u32>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateAssignedTaskPayload {
    pub title: String,
    #[serde(default)]
    pub description: String,
    pub assigned_to_user_id: String,
    pub due_date: String,
    #[serde(default = "default_task_priority")]
    pub priority: String,
    #[serde(default = "default_task_status")]
    pub status: String,
    #[serde(default)]
    pub group_id: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateAssignedTaskPayload {
    pub title: String,
    #[serde(default)]
    pub description: String,
    pub assigned_to_user_id: String,
    pub due_date: String,
    #[serde(default = "default_task_priority")]
    pub priority: String,
    #[serde(default = "default_task_status")]
    pub status: String,
    #[serde(default)]
    pub group_id: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateAssignedTaskStatusPayload {
    #[serde(default)]
    pub status: Option<String>,
    #[serde(default)]
    pub personnel_remarks: Option<String>,
}
