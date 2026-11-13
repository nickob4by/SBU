export type ServiceMemoType = 'dasureco' | 'menba';

export type ServiceMemoPriority = 'low' | 'medium' | 'high' | 'critical';

export type ServiceMemoStatus = 'unattended' | 'in_progress' | 'attended' | 'billed' | 'paid';

export interface ProofPhoto {
  id: string;
  label: string; // e.g. "Site Arrival", "Damaged/Replaced Equipment", "Completed Repair", "MCO Sign-off Slip"
  photo_url: string; // base64 data URL or asset URL
  timestamp: string;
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

  // Unit breakdown findings (recorded upon attendance)
  findings_operational: number;
  findings_tampered: number;
  findings_battery_replacement: number;
  findings_unit_replacement: number;
  findings_fire_damaged: number;
  findings_other: number;
  findings_notes?: string;

  // Proof Photos uploaded during inspection
  proof_photos?: ProofPhoto[];

  // MENBA contractor payment tracking
  contractor_fee?: number; // e.g. 3500.00
  contractor_receipt_no?: string; // Voucher / OR #
  is_paid?: boolean;
}

export interface BarangaySummary {
  barangay: string;
  municipality: string;
  nature_summary: string[];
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
