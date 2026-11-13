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
    pub proof_photos: Vec<ProofPhoto>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TravelSchedule {
    pub id: String,
    pub title: String,
    pub destination: String,
    pub barangay: String,
    pub departure_date: String,
    pub return_date: String,
    pub team_members: Vec<String>,
    pub purpose: String,
    pub status: String, // "Scheduled", "In Progress", "Completed"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BarangayVisit {
    pub id: String,
    pub barangay: String,
    pub municipality: String,
    pub visit_date: String,
    pub coordinator: String,
    pub purpose: String,
    pub mco_count_visited: u32,
    pub key_findings: String,
    pub status: String, // "Completed", "Pending Action"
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
pub struct FinancialRecord {
    pub line_item: String,
    pub y2024: f64,
    pub y2025: f64,
    pub y2026: f64,
    pub monthly_2026: Vec<f64>, // Jan - Dec
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FinancialReport {
    pub income_statement: Vec<FinancialRecord>,
    pub balance_sheet: Vec<FinancialRecord>,
    pub cash_flows: Vec<FinancialRecord>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchEfficiency {
    pub batch_name: String,
    pub collection_rate: f64,
    pub target_rate: f64,
    pub billed_amount: f64,
    pub collected_amount: f64,
    pub active_accounts: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AreaEfficiency {
    pub area_name: String,
    pub batch_name: String,
    pub collection_rate: f64,
    pub billed_amount: f64,
    pub collected_amount: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MonthlyTrend {
    pub month: String,
    pub rate: f64,
    pub target: f64,
    pub billed: f64,
    pub collected: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct YearlyTrend {
    pub year: String,
    pub rate: f64,
    pub billed: f64,
    pub collected: f64,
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
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommitteeMember {
    pub id: String,
    pub name: String,
    pub role: String,
    pub department: String,
    pub contact: String,
    pub email: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SbuCoordinator {
    pub id: String,
    pub name: String,
    pub assigned_area: String,
    pub batches_covered: Vec<String>,
    pub contact: String,
    pub total_mcos: u32,
    pub status: String, // "Active", "On Travel", "Leave"
    pub last_visited_date: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutiveSummary {
    pub total_collection_efficiency: f64,
    pub collection_trend_12m: Vec<MonthlyTrend>,
    pub total_active_projects: u32,
    pub total_active_agents: u32,
    pub total_active_mco: u32,
    pub unattended_service_memos: u32,
    pub unvisited_agents: u32,
    pub dormant_accounts: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TravelAllowanceRequest {
    pub id: String,
    pub personnel: String,
    pub destination: String,
    pub departure_date: String,
    pub return_date: String,
    pub purpose: String,
    pub amount: f64,
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LoadRefundRequest {
    pub id: String,
    pub personnel: String,
    pub station: String,
    pub mobile_no: String,
    pub period_covered: String,
    pub receipt_no: String,
    pub amount: f64,
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PersonnelAccount {
    pub id: String,
    pub name: String,
    pub username: String,
    pub password: String,
    pub personnel_type: String,
    pub contact: String,
    pub allowed_subtabs: Vec<String>,
    pub is_admin: bool,
    pub is_active: bool,
    pub created_at: String,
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
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdatePersonnelPayload {
    pub name: Option<String>,
    pub personnel_type: Option<String>,
    pub contact: Option<String>,
    pub allowed_subtabs: Option<Vec<String>>,
    pub is_admin: Option<bool>,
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


