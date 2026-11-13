mod models;
mod seed_barangays;

use axum::{
    extract::{Path, Query, State},
    http::{Method, StatusCode},
    response::IntoResponse,
    routing::{delete, get, patch, post, put},
    Json, Router,
};
use models::*;
use serde::Deserialize;
use std::{
    net::SocketAddr,
    sync::{Arc, RwLock},
};
use tower_http::cors::{Any, CorsLayer};

#[derive(Clone)]
pub struct AppState {
    pub projects: Vec<Project>,
    pub service_memos: Vec<ServiceMemo>,
    pub travel_schedules: Vec<TravelSchedule>,
    pub barangay_visits: Vec<BarangayVisit>,
    pub mco_accounts: Vec<McoAccount>,
    pub committee_members: Vec<CommitteeMember>,
    pub coordinators: Vec<SbuCoordinator>,
    pub institutional_docs: Vec<InstitutionalDoc>,
    pub travel_requests: Vec<TravelAllowanceRequest>,
    pub load_refunds: Vec<LoadRefundRequest>,
    pub personnel_accounts: Vec<PersonnelAccount>,
    pub personnel_types: Vec<PersonnelType>,
    pub project_batches: Vec<ProjectBatch>,
    pub barangays_list: Vec<BarangayItem>,
}

fn seed_data() -> AppState {
    let projects = vec![
        Project {
            id: "PRJ-001".to_string(),
            name: "Solar Grid Phase 1 (Digos City Mini-Grid)".to_string(),
            location: "Digos City, Davao del Sur".to_string(),
            capacity_kwp: 50.0,
            date_implemented: "2025-01-15".to_string(),
            batch: "Batch 1".to_string(),
            status: "Fully Operational".to_string(),
            active_mco_count: 245,
            active_agents: 4,
            collection_efficiency: 94.8,
        },
        Project {
            id: "PRJ-002".to_string(),
            name: "Solar Home System (SHS) Rollout Matanao".to_string(),
            location: "Matanao, Davao del Sur".to_string(),
            capacity_kwp: 15.0,
            date_implemented: "2025-06-20".to_string(),
            batch: "Batch 2".to_string(),
            status: "Monitoring Phase".to_string(),
            active_mco_count: 180,
            active_agents: 3,
            collection_efficiency: 89.2,
        },
        Project {
            id: "PRJ-003".to_string(),
            name: "Bansalan Highland Solar Off-Grid Cluster".to_string(),
            location: "Bansalan, Davao del Sur".to_string(),
            capacity_kwp: 35.0,
            date_implemented: "2025-09-10".to_string(),
            batch: "Batch 1".to_string(),
            status: "Fully Operational".to_string(),
            active_mco_count: 165,
            active_agents: 3,
            collection_efficiency: 91.5,
        },
        Project {
            id: "PRJ-004".to_string(),
            name: "Malalag Coastal Solar Island Project".to_string(),
            location: "Malalag, Davao del Sur".to_string(),
            capacity_kwp: 25.0,
            date_implemented: "2025-11-04".to_string(),
            batch: "Batch 2".to_string(),
            status: "Monitoring Phase".to_string(),
            active_mco_count: 120,
            active_agents: 2,
            collection_efficiency: 88.0,
        },
        Project {
            id: "PRJ-005".to_string(),
            name: "Kiblawan Agri-Solar Micro-Grid Phase 2".to_string(),
            location: "Kiblawan, Davao del Sur".to_string(),
            capacity_kwp: 40.0,
            date_implemented: "2026-02-18".to_string(),
            batch: "Batch 3".to_string(),
            status: "Under Expansion".to_string(),
            active_mco_count: 95,
            active_agents: 2,
            collection_efficiency: 93.1,
        },
    ];

    let service_memos = vec![
        ServiceMemo {
            id: "SM-00001".to_string(),
            memo_number: "SM-2026-001".to_string(),
            memo_type: "dasureco".to_string(),
            title: "Inverter Fault & Voltage Surge Troubleshooting".to_string(),
            incident_description: "Solar inverter triggering E-04 overvoltage warning during peak solar irradiance. Inverter auto-tripped.".to_string(),
            assigned_personnel: vec!["Engr. Jerry Dela Cruz".to_string()],
            project_batch: "Batch 1".to_string(),
            barangays: vec!["Brgy. Kapatagan".to_string()],
            nature_of_request: vec!["No Power / Blackout".to_string(), "Inverter / System Fault".to_string()],
            priority: "high".to_string(),
            units_for_inspection: 4,
            date_created: "2026-11-10".to_string(),
            date_attended: None,
            status: "unattended".to_string(),
            findings_operational: 0,
            findings_tampered: 0,
            findings_battery_replacement: 0,
            findings_unit_replacement: 0,
            findings_fire_damaged: 0,
            findings_other: 0,
            findings_notes: None,
            contractor_fee: None,
            contractor_receipt_no: None,
            is_paid: None,
            proof_photos: vec![],
        },
        ServiceMemo {
            id: "SM-00002".to_string(),
            memo_number: "SM-2026-002".to_string(),
            memo_type: "dasureco".to_string(),
            title: "Routine Semi-Annual Inverter Calibration & Panel Cleaning".to_string(),
            incident_description: "Scheduled biannual calibration of solar charge controllers and string voltage audit.".to_string(),
            assigned_personnel: vec!["Engr. Jerry Dela Cruz".to_string(), "Reynaldo Santos".to_string()],
            project_batch: "Batch 2".to_string(),
            barangays: vec!["Brgy. Bolton".to_string()],
            nature_of_request: vec!["Maintenance & Calibration".to_string()],
            priority: "medium".to_string(),
            units_for_inspection: 4,
            date_created: "2026-11-05".to_string(),
            date_attended: Some("2026-11-08".to_string()),
            status: "attended".to_string(),
            findings_operational: 4,
            findings_tampered: 0,
            findings_battery_replacement: 0,
            findings_unit_replacement: 0,
            findings_fire_damaged: 0,
            findings_other: 0,
            findings_notes: Some("Calibrated 4 MPPT controllers to nominal 48V. All operational.".to_string()),
            contractor_fee: None,
            contractor_receipt_no: None,
            is_paid: None,
            proof_photos: vec![
                ProofPhoto {
                    id: "PHOTO-001".to_string(),
                    label: "Completed Repair".to_string(),
                    photo_url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='600' height='360' viewBox='0 0 600 360'><rect width='600' height='360' fill='%230f172a' rx='12'/><rect x='20' y='20' width='560' height='320' fill='%231e293b' stroke='%2338bdf8' stroke-width='2' stroke-dasharray='4,4' rx='8'/><circle cx='300' cy='150' r='45' fill='%230284c7'/><path d='M285 150 L295 160 L318 135' stroke='white' stroke-width='6' fill='none' stroke-linecap='round' stroke-linejoin='round'/><text x='300' y='230' fill='%23f8fafc' font-family='sans-serif' font-size='16' font-weight='bold' text-anchor='middle'>ON-SITE INSPECTION PROOF</text><text x='300' y='255' fill='%2394a3b8' font-family='sans-serif' font-size='12' text-anchor='middle'>SM-2026-002 | Brgy. Bolton | Engr. Jerry Dela Cruz</text></svg>".to_string(),
                    timestamp: "2026-11-08 14:30".to_string(),
                }
            ],
        },
        ServiceMemo {
            id: "SM-00003".to_string(),
            memo_number: "SM-2026-003".to_string(),
            memo_type: "dasureco".to_string(),
            title: "Solar Home System Battery Low-Voltage Discharge".to_string(),
            incident_description: "MCO reported battery dropping below 44V within 2 hours of sundown. Probable cell degradation.".to_string(),
            assigned_personnel: vec!["Reynaldo Santos".to_string()],
            project_batch: "Batch 1".to_string(),
            barangays: vec!["Brgy. Asbang".to_string()],
            nature_of_request: vec!["Battery Degraded / Drained".to_string()],
            priority: "medium".to_string(),
            units_for_inspection: 2,
            date_created: "2026-11-11".to_string(),
            date_attended: None,
            status: "unattended".to_string(),
            findings_operational: 0,
            findings_tampered: 0,
            findings_battery_replacement: 0,
            findings_unit_replacement: 0,
            findings_fire_damaged: 0,
            findings_other: 0,
            findings_notes: None,
            contractor_fee: None,
            contractor_receipt_no: None,
            is_paid: None,
            proof_photos: vec![],
        },
        ServiceMemo {
            id: "SM-00004".to_string(),
            memo_number: "SM-2026-004".to_string(),
            memo_type: "menba".to_string(),
            title: "Emergency Drop Wire Restringing after Fallen Acacia Branch".to_string(),
            incident_description: "Contractor dispatched to re-tension service drop and re-splice severed line.".to_string(),
            assigned_personnel: vec!["Eduardo Morales".to_string()],
            project_batch: "Batch 2".to_string(),
            barangays: vec!["Brgy. Manga".to_string()],
            nature_of_request: vec!["Line Breakdown / Physical Damage".to_string()],
            priority: "high".to_string(),
            units_for_inspection: 1,
            date_created: "2026-11-02".to_string(),
            date_attended: Some("2026-11-04".to_string()),
            status: "paid".to_string(),
            findings_operational: 1,
            findings_tampered: 0,
            findings_battery_replacement: 0,
            findings_unit_replacement: 0,
            findings_fire_damaged: 0,
            findings_other: 0,
            findings_notes: Some("Restrung 80m aluminum conductor. Restored service connection.".to_string()),
            contractor_fee: Some(3500.0),
            contractor_receipt_no: Some("OR-77491".to_string()),
            is_paid: Some(true),
            proof_photos: vec![],
        },
    ];

    let travel_schedules = vec![
        TravelSchedule {
            id: "TRV-01".to_string(),
            title: "Quarterly Preventive Maintenance & Inverter Audit".to_string(),
            destination: "Matanao Solar Sub-clusters".to_string(),
            barangay: "Brgy. Asbang, Manga, and Towak".to_string(),
            departure_date: "2026-11-14".to_string(),
            return_date: "2026-11-16".to_string(),
            team_members: vec!["Engr. M. Ramos".to_string(), "Tech. L. Santos".to_string(), "Coord. S. Dael".to_string()],
            purpose: "Physical inspection of battery banks, calibration of solar charge controllers, and MCO service memos.".to_string(),
            status: "Scheduled".to_string(),
        },
        TravelSchedule {
            id: "TRV-02".to_string(),
            title: "MCO Account Verification & Re-orientation".to_string(),
            destination: "Bansalan Upland Project".to_string(),
            barangay: "Brgy. Union & Brgy. Altavista".to_string(),
            departure_date: "2026-11-18".to_string(),
            return_date: "2026-11-19".to_string(),
            team_members: vec!["Coord. J. Alcantara".to_string(), "Agent M. Tolentino".to_string()],
            purpose: "Follow up on dormant accounts, collection reconciliation, and institutional updates.".to_string(),
            status: "Scheduled".to_string(),
        },
        TravelSchedule {
            id: "TRV-03".to_string(),
            title: "Barangay Electrification Inspection & Assembly".to_string(),
            destination: "Digos City Rural Electrification Zone".to_string(),
            barangay: "Brgy. Goma & Brgy. Kapatagan".to_string(),
            departure_date: "2026-11-05".to_string(),
            return_date: "2026-11-06".to_string(),
            team_members: vec!["Engr. M. Ramos".to_string(), "Coord. R. Sison".to_string()],
            purpose: "Site visit and joint inspection with Barangay Council regarding microgrid expansion.".to_string(),
            status: "Completed".to_string(),
        },
    ];

    let barangay_visits = vec![
        BarangayVisit {
            id: "VISIT-001".to_string(),
            barangay: "Brgy. Kapatagan".to_string(),
            municipality: "Digos City".to_string(),
            visit_date: "2026-11-05".to_string(),
            coordinator: "Engr. Roberto Sison".to_string(),
            purpose: "Monitoring of mini-grid distribution lines and checking MCO prepaid meters".to_string(),
            mco_count_visited: 42,
            key_findings: "Good load distribution; 2 MCO meters flagged for zero balance alert.".to_string(),
            status: "Completed".to_string(),
        },
        BarangayVisit {
            id: "VISIT-002".to_string(),
            barangay: "Brgy. Asbang".to_string(),
            municipality: "Matanao".to_string(),
            visit_date: "2026-10-28".to_string(),
            coordinator: "Sheila Mae Dael".to_string(),
            purpose: "Field audit of Batch 2 Solar Home System units and checking dormant accounts".to_string(),
            mco_count_visited: 35,
            key_findings: "5 households requested relocation of solar panels due to growing tree shades.".to_string(),
            status: "Pending Action".to_string(),
        },
        BarangayVisit {
            id: "VISIT-003".to_string(),
            barangay: "Brgy. Union".to_string(),
            municipality: "Bansalan".to_string(),
            visit_date: "2026-10-18".to_string(),
            coordinator: "Joel Alcantara".to_string(),
            purpose: "Coordination with Barangay Captain regarding proposed 20kW extension".to_string(),
            mco_count_visited: 28,
            key_findings: "Barangay endorsed resolution approving right-of-way for solar pole mounts.".to_string(),
            status: "Completed".to_string(),
        },
        BarangayVisit {
            id: "VISIT-004".to_string(),
            barangay: "Brgy. Bolton".to_string(),
            municipality: "Malalag".to_string(),
            visit_date: "2026-10-12".to_string(),
            coordinator: "Sheila Mae Dael".to_string(),
            purpose: "Post-storm recovery check on solar array brackets and battery storage room".to_string(),
            mco_count_visited: 50,
            key_findings: "Structural integrity intact. Routine cleaning of panels recommended.".to_string(),
            status: "Completed".to_string(),
        },
    ];

    let mco_accounts = vec![
        McoAccount {
            id: "MCO-1001".to_string(),
            account_number: "DAS-SBU-00101".to_string(),
            full_name: "Juanito Dela Cruz".to_string(),
            barangay: "Brgy. Kapatagan".to_string(),
            municipality: "Digos City".to_string(),
            project_batch: "Batch 1".to_string(),
            project_name: "Solar Grid Phase 1".to_string(),
            system_type: "Mini-Grid 1kW Feed".to_string(),
            status: "Active".to_string(),
            monthly_due: 450.00,
            outstanding_balance: 0.00,
            last_payment_date: "2026-11-02".to_string(),
            agent_assigned: "Agent R. Villamor".to_string(),
        },
        McoAccount {
            id: "MCO-1002".to_string(),
            account_number: "DAS-SBU-00102".to_string(),
            full_name: "Maria Consolacion Santos".to_string(),
            barangay: "Brgy. Kapatagan".to_string(),
            municipality: "Digos City".to_string(),
            project_batch: "Batch 1".to_string(),
            project_name: "Solar Grid Phase 1".to_string(),
            system_type: "Mini-Grid 1kW Feed".to_string(),
            status: "Active".to_string(),
            monthly_due: 450.00,
            outstanding_balance: 0.00,
            last_payment_date: "2026-11-04".to_string(),
            agent_assigned: "Agent R. Villamor".to_string(),
        },
        McoAccount {
            id: "MCO-1003".to_string(),
            account_number: "DAS-SBU-00215".to_string(),
            full_name: "Diosdado Macaraeg".to_string(),
            barangay: "Brgy. Asbang".to_string(),
            municipality: "Matanao".to_string(),
            project_batch: "Batch 2".to_string(),
            project_name: "SHS Rollout Matanao".to_string(),
            system_type: "100W Solar Home System".to_string(),
            status: "Dormant".to_string(),
            monthly_due: 280.00,
            outstanding_balance: 840.00,
            last_payment_date: "2026-08-15".to_string(),
            agent_assigned: "Agent G. Fernandez".to_string(),
        },
        McoAccount {
            id: "MCO-1004".to_string(),
            account_number: "DAS-SBU-00216".to_string(),
            full_name: "Elena Bautista".to_string(),
            barangay: "Brgy. Asbang".to_string(),
            municipality: "Matanao".to_string(),
            project_batch: "Batch 2".to_string(),
            project_name: "SHS Rollout Matanao".to_string(),
            system_type: "100W Solar Home System".to_string(),
            status: "Dormant".to_string(),
            monthly_due: 280.00,
            outstanding_balance: 1120.00,
            last_payment_date: "2026-07-20".to_string(),
            agent_assigned: "Agent G. Fernandez".to_string(),
        },
        McoAccount {
            id: "MCO-1005".to_string(),
            account_number: "DAS-SBU-00301".to_string(),
            full_name: "Armando Quijano".to_string(),
            barangay: "Brgy. Union".to_string(),
            municipality: "Bansalan".to_string(),
            project_batch: "Batch 1".to_string(),
            project_name: "Bansalan Solar Off-Grid".to_string(),
            system_type: "Mini-Grid 500W Feed".to_string(),
            status: "Active".to_string(),
            monthly_due: 380.00,
            outstanding_balance: 0.00,
            last_payment_date: "2026-11-01".to_string(),
            agent_assigned: "Agent M. Tolentino".to_string(),
        },
        McoAccount {
            id: "MCO-1006".to_string(),
            account_number: "DAS-SBU-00405".to_string(),
            full_name: "Rolando Teves".to_string(),
            barangay: "Brgy. Bolton".to_string(),
            municipality: "Malalag".to_string(),
            project_batch: "Batch 2".to_string(),
            project_name: "Malalag Coastal Solar".to_string(),
            system_type: "100W Solar Home System".to_string(),
            status: "Active".to_string(),
            monthly_due: 280.00,
            outstanding_balance: 0.00,
            last_payment_date: "2026-10-28".to_string(),
            agent_assigned: "Agent D. Morales".to_string(),
        },
        McoAccount {
            id: "MCO-1007".to_string(),
            account_number: "DAS-SBU-00512".to_string(),
            full_name: "Corazon Villanueva".to_string(),
            barangay: "Brgy. Poblacion".to_string(),
            municipality: "Kiblawan".to_string(),
            project_batch: "Batch 3".to_string(),
            project_name: "Kiblawan Agri-Solar".to_string(),
            system_type: "Mini-Grid 1kW Feed".to_string(),
            status: "Active".to_string(),
            monthly_due: 420.00,
            outstanding_balance: 0.00,
            last_payment_date: "2026-11-03".to_string(),
            agent_assigned: "Agent P. Almonte".to_string(),
        },
        McoAccount {
            id: "MCO-1008".to_string(),
            account_number: "DAS-SBU-00220".to_string(),
            full_name: "Teodoro Magbanua".to_string(),
            barangay: "Brgy. Manga".to_string(),
            municipality: "Matanao".to_string(),
            project_batch: "Batch 2".to_string(),
            project_name: "SHS Rollout Matanao".to_string(),
            system_type: "50W Solar Home System".to_string(),
            status: "Dormant".to_string(),
            monthly_due: 200.00,
            outstanding_balance: 600.00,
            last_payment_date: "2026-08-05".to_string(),
            agent_assigned: "Agent G. Fernandez".to_string(),
        },
    ];

    let committee_members = vec![
        CommitteeMember {
            id: "COMM-1".to_string(),
            name: "Dir. Godofredo N. Guinocor".to_string(),
            role: "Chairman, SBU Steering Committee".to_string(),
            department: "Board of Directors, DASURECO".to_string(),
            contact: "+63 917 554 1201".to_string(),
            email: "bod.guinocor@dasureco.com.ph".to_string(),
        },
        CommitteeMember {
            id: "COMM-2".to_string(),
            name: "Engr. Jerry D. Alvarez, PEE".to_string(),
            role: "General Manager / Ex-Officio Head".to_string(),
            department: "Office of the General Manager".to_string(),
            contact: "+63 919 443 8900".to_string(),
            email: "gm.alvarez@dasureco.com.ph".to_string(),
        },
        CommitteeMember {
            id: "COMM-3".to_string(),
            name: "Engr. Ferdinand P. Catulong".to_string(),
            role: "Technical Operations Manager".to_string(),
            department: "Technical Services Department".to_string(),
            contact: "+63 928 332 1198".to_string(),
            email: "tech.catulong@dasureco.com.ph".to_string(),
        },
        CommitteeMember {
            id: "COMM-4".to_string(),
            name: "CPA Lorna S. Balanquit".to_string(),
            role: "Finance & Accounts Head".to_string(),
            department: "Finance Services Department".to_string(),
            contact: "+63 920 882 7711".to_string(),
            email: "finance.balanquit@dasureco.com.ph".to_string(),
        },
        CommitteeMember {
            id: "COMM-5".to_string(),
            name: "Atty. Renato M. Camoro".to_string(),
            role: "Institutional & Legal Services Head".to_string(),
            department: "Institutional Services Department (ISD)".to_string(),
            contact: "+63 917 334 9022".to_string(),
            email: "isd.camoro@dasureco.com.ph".to_string(),
        },
    ];

    let coordinators = vec![
        SbuCoordinator {
            id: "COORD-1".to_string(),
            name: "Engr. Roberto Sison".to_string(),
            assigned_area: "Digos City & Santa Cruz District".to_string(),
            batches_covered: vec!["Batch 1".to_string(), "Batch 3".to_string()],
            contact: "+63 918 200 4511".to_string(),
            total_mcos: 295,
            status: "Active".to_string(),
            last_visited_date: "2026-11-05".to_string(),
        },
        SbuCoordinator {
            id: "COORD-2".to_string(),
            name: "Sheila Mae Dael".to_string(),
            assigned_area: "Matanao & Malalag District".to_string(),
            batches_covered: vec!["Batch 2".to_string()],
            contact: "+63 927 881 3320".to_string(),
            total_mcos: 300,
            status: "Active".to_string(),
            last_visited_date: "2026-10-28".to_string(),
        },
        SbuCoordinator {
            id: "COORD-3".to_string(),
            name: "Joel Alcantara".to_string(),
            assigned_area: "Bansalan & Magsaysay District".to_string(),
            batches_covered: vec!["Batch 1".to_string()],
            contact: "+63 930 119 5543".to_string(),
            total_mcos: 165,
            status: "Active".to_string(),
            last_visited_date: "2026-10-18".to_string(),
        },
        SbuCoordinator {
            id: "COORD-4".to_string(),
            name: "Patrick Almonte".to_string(),
            assigned_area: "Kiblawan & Padada District".to_string(),
            batches_covered: vec!["Batch 3".to_string()],
            contact: "+63 917 662 0199".to_string(),
            total_mcos: 95,
            status: "Active".to_string(),
            last_visited_date: "2026-10-15".to_string(),
        },
    ];

    let institutional_docs = vec![
        InstitutionalDoc {
            id: "DOC-001".to_string(),
            category: "NEA Approval".to_string(),
            title: "NEA Board Approval for SBU Microgrid Subsidy Program Phase 1 & 2".to_string(),
            reference_no: "NEA-RES-2024-089".to_string(),
            date: "2024-11-18".to_string(),
            summary: "Official endorsement and capital expenditure allocation from the National Electrification Administration for off-grid solar development.".to_string(),
            status: "Approved & Enacted".to_string(),
            download_url: Some("#".to_string()),
        },
        InstitutionalDoc {
            id: "DOC-002".to_string(),
            category: "Board Resolution".to_string(),
            title: "DASURECO Board Resolution No. 45 - Creation of Solar Business Unit (SBU)".to_string(),
            reference_no: "BOD-RES-2024-045".to_string(),
            date: "2024-08-12".to_string(),
            summary: "Charter resolution establishing the Solar Business Unit as a specialized operational unit under Technical and ISD divisions.".to_string(),
            status: "Active Policy".to_string(),
            download_url: Some("#".to_string()),
        },
        InstitutionalDoc {
            id: "DOC-003".to_string(),
            category: "Minutes".to_string(),
            title: "Minutes of the 3rd Quarter SBU Committee Review & Performance Assessment".to_string(),
            reference_no: "MOM-SBU-2026-Q3".to_string(),
            date: "2026-09-24".to_string(),
            summary: "Reviewed collection efficiency milestones, travel schedules, replacement battery procurement, and MCO community re-orientation.".to_string(),
            status: "Signed & Filed".to_string(),
            download_url: Some("#".to_string()),
        },
        InstitutionalDoc {
            id: "DOC-004".to_string(),
            category: "Policy".to_string(),
            title: "Operating Manual & Standard Operating Procedures for Solar Home System (SHS) Maintenance".to_string(),
            reference_no: "SOP-SBU-TECH-01".to_string(),
            date: "2025-02-10".to_string(),
            summary: "Standardized protocols for incident reporting, travel dispatching, warranty handling, and battery disposal guidelines.".to_string(),
            status: "Effective".to_string(),
            download_url: Some("#".to_string()),
        },
        InstitutionalDoc {
            id: "DOC-005".to_string(),
            category: "Highlight".to_string(),
            title: "100% Electrification Milestone Reached in Sitio Upper Asbang, Matanao".to_string(),
            reference_no: "HL-2026-04".to_string(),
            date: "2026-10-15".to_string(),
            summary: "120 off-grid indigenous households energized with solar microgrid, lowering kerosene reliance to zero.".to_string(),
            status: "Published".to_string(),
            download_url: Some("#".to_string()),
        },
    ];

    let travel_requests = vec![
        TravelAllowanceRequest {
            id: "TA-2026-001".to_string(),
            personnel: "Engr. J. Dela Cruz".to_string(),
            destination: "Brgy. Kapatagan, Digos City".to_string(),
            departure_date: "2026-11-14".to_string(),
            return_date: "2026-11-15".to_string(),
            purpose: "SHS Solar Battery & Inverter Troubleshooting".to_string(),
            amount: 2850.0,
            status: "pending".to_string(),
        },
        TravelAllowanceRequest {
            id: "TA-2026-002".to_string(),
            personnel: "R. Alcantara (Lineman)".to_string(),
            destination: "Brgy. Asbang, Matanao".to_string(),
            departure_date: "2026-11-12".to_string(),
            return_date: "2026-11-13".to_string(),
            purpose: "Barangay Microgrid Visit & Meter Inspection".to_string(),
            amount: 1950.0,
            status: "approved".to_string(),
        },
        TravelAllowanceRequest {
            id: "TA-2026-003".to_string(),
            personnel: "M. Santos (Solar Tech)".to_string(),
            destination: "Brgy. Tacub, Kiblawan".to_string(),
            departure_date: "2026-11-08".to_string(),
            return_date: "2026-11-09".to_string(),
            purpose: "Batch 2 Site Survey & Ground Mounting Audit".to_string(),
            amount: 3200.0,
            status: "disbursed".to_string(),
        },
    ];

    let load_refunds = vec![
        LoadRefundRequest {
            id: "LR-2026-014".to_string(),
            personnel: "M. Santos (Solar Tech)".to_string(),
            station: "Kiblawan District".to_string(),
            mobile_no: "0917-555-8921".to_string(),
            period_covered: "Oct 01 - 31, 2026".to_string(),
            receipt_no: "OR# 8849201".to_string(),
            amount: 800.0,
            status: "pending".to_string(),
        },
        LoadRefundRequest {
            id: "LR-2026-015".to_string(),
            personnel: "R. Alcantara (Lineman)".to_string(),
            station: "Matanao District".to_string(),
            mobile_no: "0918-442-1920".to_string(),
            period_covered: "Oct 01 - 31, 2026".to_string(),
            receipt_no: "OR# 9928104".to_string(),
            amount: 600.0,
            status: "approved".to_string(),
        },
        LoadRefundRequest {
            id: "LR-2026-016".to_string(),
            personnel: "Engr. J. Dela Cruz".to_string(),
            station: "Digos Central SBU".to_string(),
            mobile_no: "0920-911-3847".to_string(),
            period_covered: "Oct 01 - 31, 2026".to_string(),
            receipt_no: "OR# 7748192".to_string(),
            amount: 1200.0,
            status: "disbursed".to_string(),
        },
    ];

    let personnel_types = vec![
        PersonnelType {
            id: "PT-01".to_string(),
            name: "DASURECO Field Coordinator".to_string(),
            category: "Internal".to_string(),
            is_system_default: true,
        },
        PersonnelType {
            id: "PT-02".to_string(),
            name: "Lead Engineer".to_string(),
            category: "Internal".to_string(),
            is_system_default: true,
        },
        PersonnelType {
            id: "PT-03".to_string(),
            name: "Lineman & Field Inspector".to_string(),
            category: "Internal".to_string(),
            is_system_default: true,
        },
        PersonnelType {
            id: "PT-04".to_string(),
            name: "Solar Field Technician".to_string(),
            category: "Internal".to_string(),
            is_system_default: true,
        },
        PersonnelType {
            id: "PT-05".to_string(),
            name: "MENBA Service Provider (Contractor Lead)".to_string(),
            category: "Contractor".to_string(),
            is_system_default: true,
        },
        PersonnelType {
            id: "PT-06".to_string(),
            name: "Institutional / ISD Officer".to_string(),
            category: "Internal".to_string(),
            is_system_default: true,
        },
        PersonnelType {
            id: "PT-07".to_string(),
            name: "Finance & Billing Officer".to_string(),
            category: "Internal".to_string(),
            is_system_default: true,
        },
        PersonnelType {
            id: "PT-08".to_string(),
            name: "System Administrator".to_string(),
            category: "Admin".to_string(),
            is_system_default: true,
        },
    ];

    let all_subtabs = vec![
        "overview".to_string(),
        "tech-alerts".to_string(),
        "tech-my-memos".to_string(),
        "tech-memos".to_string(),
        "tech-travels".to_string(),
        "tech-barangay".to_string(),
        "tech-tagging".to_string(),
        "fin-reports".to_string(),
        "fin-efficiency".to_string(),
        "inst-committee".to_string(),
        "inst-org".to_string(),
        "inst-policies".to_string(),
        "inst-resolutions".to_string(),
        "req-travel-allowance".to_string(),
        "req-load-refunds".to_string(),
        "gen-projects".to_string(),
    ];

    let personnel_accounts = vec![
        PersonnelAccount {
            id: "PERS-001".to_string(),
            name: "DASURECO SBU Administrator".to_string(),
            username: "admin".to_string(),
            password: "admin123".to_string(),
            personnel_type: "System Administrator".to_string(),
            contact: "+63 917 554 9901".to_string(),
            allowed_subtabs: all_subtabs,
            is_admin: true,
            is_active: true,
            created_at: "2026-01-01".to_string(),
        },
        PersonnelAccount {
            id: "PERS-002".to_string(),
            name: "Engr. Jerry Dela Cruz".to_string(),
            username: "engr.delacruz".to_string(),
            password: "pass123".to_string(),
            personnel_type: "Lead Engineer".to_string(),
            contact: "+63 919 443 8900".to_string(),
            allowed_subtabs: vec![
                "overview".to_string(),
                "tech-alerts".to_string(),
                "tech-my-memos".to_string(),
                "tech-memos".to_string(),
                "tech-travels".to_string(),
                "req-travel-allowance".to_string(),
            ],
            is_admin: false,
            is_active: true,
            created_at: "2026-02-15".to_string(),
        },
        PersonnelAccount {
            id: "PERS-003".to_string(),
            name: "Reynaldo Santos".to_string(),
            username: "tech.santos".to_string(),
            password: "pass123".to_string(),
            personnel_type: "Solar Field Technician".to_string(),
            contact: "+63 928 331 4455".to_string(),
            allowed_subtabs: vec![
                "tech-my-memos".to_string(),
                "tech-barangay".to_string(),
            ],
            is_admin: false,
            is_active: true,
            created_at: "2026-03-10".to_string(),
        },
        PersonnelAccount {
            id: "PERS-004".to_string(),
            name: "Eduardo Morales".to_string(),
            username: "menba.lead".to_string(),
            password: "pass123".to_string(),
            personnel_type: "MENBA Service Provider (Contractor Lead)".to_string(),
            contact: "+63 945 882 1029".to_string(),
            allowed_subtabs: vec![
                "tech-my-memos".to_string(),
            ],
            is_admin: false,
            is_active: true,
            created_at: "2026-04-05".to_string(),
        },
    ];

    let project_batches = vec![
        ProjectBatch {
            id: "PB-001".to_string(),
            name: "Window 1".to_string(),
            description: Some("Solar PV Mini-grid Electrification Phase 1".to_string()),
        },
        ProjectBatch {
            id: "PB-002".to_string(),
            name: "Window 2 - Yamog".to_string(),
            description: Some("Yamog Renewable Energy Off-Grid Rollout".to_string()),
        },
        ProjectBatch {
            id: "PB-003".to_string(),
            name: "Window 2 - NPC".to_string(),
            description: Some("National Power Corporation Partnership Allocation".to_string()),
        },
        ProjectBatch {
            id: "PB-004".to_string(),
            name: "NEA-PVM".to_string(),
            description: Some("National Electrification Administration Photovoltaic Mainstream".to_string()),
        },
    ];

    let barangays_list = seed_barangays::get_seed_barangays();

    AppState {
        projects,
        service_memos,
        travel_schedules,
        barangay_visits,
        mco_accounts,
        committee_members,
        coordinators,
        institutional_docs,
        travel_requests,
        load_refunds,
        personnel_accounts,
        personnel_types,
        project_batches,
        barangays_list,
    }
}

// ==========================================
// Handlers
// ==========================================

async fn health_check() -> impl IntoResponse {
    Json(serde_json::json!({
        "status": "online",
        "engine": "Rust Axum 0.8 / Tokio",
        "system": "DASURECO SBU Operations & Monitoring Engine",
        "version": "1.0.0"
    }))
}

async fn get_executive_summary(State(state): State<Arc<RwLock<AppState>>>) -> impl IntoResponse {
    let app = state.read().unwrap();
    let total_active_projects = app.projects.iter().filter(|p| p.status != "Decommissioned").count() as u32;
    let total_active_agents: u32 = 14;
    let total_active_mco = app.mco_accounts.iter().filter(|a| a.status == "Active").count() as u32;
    let unattended_service_memos = app.service_memos.iter().filter(|m| m.status.eq_ignore_ascii_case("unattended")).count() as u32;
    
    // Unvisited agents: coordinators with visit older than 14 days or unvisited in November
    let unvisited_agents = 4;
    let dormant_accounts = app.mco_accounts.iter().filter(|a| a.status == "Dormant").count() as u32;

    // Calculate overall collection efficiency
    let total_efficiency = if !app.projects.is_empty() {
        let sum: f64 = app.projects.iter().map(|p| p.collection_efficiency).sum();
        (sum / app.projects.len() as f64 * 10.0).round() / 10.0
    } else {
        91.2
    };

    let collection_trend_12m = vec![
        MonthlyTrend { month: "Nov 25".to_string(), rate: 88.5, target: 90.0, billed: 320000.0, collected: 283200.0 },
        MonthlyTrend { month: "Dec 25".to_string(), rate: 89.2, target: 90.0, billed: 335000.0, collected: 298820.0 },
        MonthlyTrend { month: "Jan 26".to_string(), rate: 90.1, target: 90.0, billed: 340000.0, collected: 306340.0 },
        MonthlyTrend { month: "Feb 26".to_string(), rate: 90.8, target: 90.0, billed: 342000.0, collected: 310536.0 },
        MonthlyTrend { month: "Mar 26".to_string(), rate: 91.4, target: 90.0, billed: 350000.0, collected: 319900.0 },
        MonthlyTrend { month: "Apr 26".to_string(), rate: 92.0, target: 90.0, billed: 355000.0, collected: 326600.0 },
        MonthlyTrend { month: "May 26".to_string(), rate: 92.6, target: 90.0, billed: 360000.0, collected: 333360.0 },
        MonthlyTrend { month: "Jun 26".to_string(), rate: 91.9, target: 90.0, billed: 365000.0, collected: 335435.0 },
        MonthlyTrend { month: "Jul 26".to_string(), rate: 93.1, target: 90.0, billed: 370000.0, collected: 344470.0 },
        MonthlyTrend { month: "Aug 26".to_string(), rate: 92.8, target: 90.0, billed: 372000.0, collected: 345216.0 },
        MonthlyTrend { month: "Sep 26".to_string(), rate: 93.5, target: 90.0, billed: 378000.0, collected: 353430.0 },
        MonthlyTrend { month: "Oct 26".to_string(), rate: 94.2, target: 90.0, billed: 382000.0, collected: 359844.0 },
    ];

    let summary = ExecutiveSummary {
        total_collection_efficiency: total_efficiency,
        collection_trend_12m,
        total_active_projects,
        total_active_agents,
        total_active_mco,
        unattended_service_memos,
        unvisited_agents,
        dormant_accounts,
    };

    Json(summary)
}

// Technical Endpoints
async fn get_technical_summary(State(state): State<Arc<RwLock<AppState>>>) -> impl IntoResponse {
    let app = state.read().unwrap();
    let unattended_service_memos = app.service_memos.iter().filter(|m| m.status.eq_ignore_ascii_case("unattended")).count() as u32;
    let unvisited_agents = 4;
    let dormant_accounts = app.mco_accounts.iter().filter(|a| a.status == "Dormant").count() as u32;

    Json(serde_json::json!({
        "unattended_service_memos": unattended_service_memos,
        "unvisited_agents": unvisited_agents,
        "dormant_accounts": dormant_accounts,
        "total_service_memos": app.service_memos.len(),
        "total_travels": app.travel_schedules.len(),
        "total_barangay_visits": app.barangay_visits.len(),
        "total_mco_accounts": app.mco_accounts.len()
    }))
}

#[derive(Deserialize)]
struct MemoFilterParams {
    assigned_to: Option<String>,
}

async fn list_service_memos(
    State(state): State<Arc<RwLock<AppState>>>,
    Query(params): Query<MemoFilterParams>,
) -> impl IntoResponse {
    let app = state.read().unwrap();
    if let Some(assignee) = params.assigned_to {
        let assignee_lower = assignee.to_lowercase();
        let filtered: Vec<ServiceMemo> = app
            .service_memos
            .iter()
            .filter(|m| {
                m.assigned_personnel
                    .iter()
                    .any(|p| p.to_lowercase().contains(&assignee_lower))
            })
            .cloned()
            .collect();
        return Json(filtered);
    }
    Json(app.service_memos.clone())
}

#[derive(Deserialize)]
struct CreateMemoPayload {
    memo_number: String,
    memo_type: String,
    title: String,
    incident_description: String,
    assigned_personnel: Vec<String>,
    project_batch: String,
    barangays: Vec<String>,
    nature_of_request: Vec<String>,
    priority: String,
    units_for_inspection: u32,
    contractor_fee: Option<f64>,
}

async fn create_service_memo(
    State(state): State<Arc<RwLock<AppState>>>,
    Json(payload): Json<CreateMemoPayload>,
) -> impl IntoResponse {
    let mut app = state.write().unwrap();

    // Enforce uniqueness of reference memo_number
    if app.service_memos.iter().any(|m| m.memo_number.eq_ignore_ascii_case(&payload.memo_number)) {
        return (
            StatusCode::CONFLICT,
            Json(serde_json::json!({
                "error": "DUPLICATE_REFERENCE_NUMBER",
                "message": format!("Reference number '{}' already exists", payload.memo_number)
            }))
        ).into_response();
    }

    let id = format!("MEMO-2026-{:03}", app.service_memos.len() + 1);
    let today = chrono::Local::now().format("%Y-%m-%d").to_string();

    let new_memo = ServiceMemo {
        id,
        memo_number: payload.memo_number,
        memo_type: payload.memo_type,
        title: payload.title,
        incident_description: payload.incident_description,
        assigned_personnel: payload.assigned_personnel,
        project_batch: payload.project_batch,
        barangays: payload.barangays,
        nature_of_request: payload.nature_of_request,
        priority: payload.priority,
        units_for_inspection: payload.units_for_inspection,
        date_created: today,
        date_attended: None,
        status: "unattended".to_string(),
        findings_operational: 0,
        findings_tampered: 0,
        findings_battery_replacement: 0,
        findings_unit_replacement: 0,
        findings_fire_damaged: 0,
        findings_other: 0,
        findings_notes: None,
        contractor_fee: payload.contractor_fee,
        contractor_receipt_no: None,
        is_paid: Some(false),
        proof_photos: vec![],
    };

    app.service_memos.insert(0, new_memo.clone());
    (StatusCode::CREATED, Json(new_memo)).into_response()
}

#[derive(Deserialize)]
struct UpdateMemoStatusPayload {
    status: String,
    resolution_notes: Option<String>,
}

async fn update_service_memo_status(
    State(state): State<Arc<RwLock<AppState>>>,
    Path(id): Path<String>,
    Json(payload): Json<UpdateMemoStatusPayload>,
) -> impl IntoResponse {
    let mut app = state.write().unwrap();
    if let Some(memo) = app.service_memos.iter_mut().find(|m| m.id == id || m.memo_number == id) {
        memo.status = payload.status;
        if let Some(notes) = payload.resolution_notes {
            memo.findings_notes = Some(notes);
        }
        return (StatusCode::OK, Json(memo.clone())).into_response();
    }
    (StatusCode::NOT_FOUND, "Memo not found").into_response()
}

#[derive(Deserialize)]
struct AttendMemoPayload {
    date_attended: String,
    findings_operational: u32,
    findings_tampered: u32,
    findings_battery_replacement: u32,
    findings_unit_replacement: u32,
    findings_fire_damaged: u32,
    findings_other: u32,
    findings_notes: Option<String>,
    contractor_fee: Option<f64>,
    contractor_receipt_no: Option<String>,
    is_paid: Option<bool>,
    proof_photos: Option<Vec<ProofPhoto>>,
}

async fn attend_service_memo(
    State(state): State<Arc<RwLock<AppState>>>,
    Path(id): Path<String>,
    Json(payload): Json<AttendMemoPayload>,
) -> impl IntoResponse {
    let mut app = state.write().unwrap();
    if let Some(memo) = app.service_memos.iter_mut().find(|m| m.id == id || m.memo_number == id) {
        memo.date_attended = Some(payload.date_attended);
        memo.findings_operational = payload.findings_operational;
        memo.findings_tampered = payload.findings_tampered;
        memo.findings_battery_replacement = payload.findings_battery_replacement;
        memo.findings_unit_replacement = payload.findings_unit_replacement;
        memo.findings_fire_damaged = payload.findings_fire_damaged;
        memo.findings_other = payload.findings_other;
        if let Some(notes) = payload.findings_notes {
            memo.findings_notes = Some(notes);
        }
        if let Some(photos) = payload.proof_photos {
            memo.proof_photos = photos;
        }
        if let Some(fee) = payload.contractor_fee {
            memo.contractor_fee = Some(fee);
        }
        if let Some(receipt) = payload.contractor_receipt_no {
            memo.contractor_receipt_no = Some(receipt);
        }
        if let Some(paid) = payload.is_paid {
            memo.is_paid = Some(paid);
            if memo.memo_type == "menba" && paid {
                memo.status = "paid".to_string();
            } else {
                memo.status = "attended".to_string();
            }
        } else {
            memo.status = "attended".to_string();
        }
        return (StatusCode::OK, Json(memo.clone())).into_response();
    }
    (StatusCode::NOT_FOUND, "Memo not found").into_response()
}

#[derive(Deserialize)]
struct UpdateServiceMemoPayload {
    memo_number: String,
    memo_type: String,
    title: String,
    incident_description: String,
    assigned_personnel: Vec<String>,
    project_batch: String,
    barangays: Vec<String>,
    nature_of_request: Vec<String>,
    priority: String,
    units_for_inspection: u32,
    contractor_fee: Option<f64>,
    date_created: Option<String>,
}

async fn update_service_memo(
    State(state): State<Arc<RwLock<AppState>>>,
    Path(id): Path<String>,
    Json(payload): Json<UpdateServiceMemoPayload>,
) -> impl IntoResponse {
    let mut app = state.write().unwrap();

    // Check if new memo_number is used by another memo
    if app.service_memos.iter().any(|m| m.id != id && m.memo_number != id && m.memo_number.eq_ignore_ascii_case(&payload.memo_number)) {
        return (
            StatusCode::CONFLICT,
            Json(serde_json::json!({
                "error": "DUPLICATE_REFERENCE_NUMBER",
                "message": format!("Reference number '{}' already exists", payload.memo_number)
            }))
        ).into_response();
    }

    if let Some(memo) = app.service_memos.iter_mut().find(|m| m.id == id || m.memo_number == id) {
        memo.memo_number = payload.memo_number;
        memo.memo_type = payload.memo_type;
        memo.title = payload.title;
        memo.incident_description = payload.incident_description;
        memo.assigned_personnel = payload.assigned_personnel;
        memo.project_batch = payload.project_batch;
        memo.barangays = payload.barangays;
        memo.nature_of_request = payload.nature_of_request;
        memo.priority = payload.priority;
        memo.units_for_inspection = payload.units_for_inspection;
        memo.contractor_fee = payload.contractor_fee;
        if let Some(dc) = payload.date_created {
            memo.date_created = dc;
        }
        return (StatusCode::OK, Json(memo.clone())).into_response();
    }
    (StatusCode::NOT_FOUND, "Memo not found").into_response()
}

async fn delete_service_memo(
    State(state): State<Arc<RwLock<AppState>>>,
    Path(id): Path<String>,
) -> impl IntoResponse {
    let mut app = state.write().unwrap();
    let initial_len = app.service_memos.len();
    app.service_memos.retain(|m| m.id != id && m.memo_number != id);
    if app.service_memos.len() < initial_len {
        (StatusCode::OK, Json(serde_json::json!({
            "status": "deleted",
            "id": id
        }))).into_response()
    } else {
        (StatusCode::NOT_FOUND, "Service memo not found").into_response()
    }
}

async fn list_travel_schedules(State(state): State<Arc<RwLock<AppState>>>) -> impl IntoResponse {
    let app = state.read().unwrap();
    Json(app.travel_schedules.clone())
}

#[derive(Deserialize)]
struct CreateTravelPayload {
    title: String,
    destination: String,
    barangay: String,
    departure_date: String,
    return_date: String,
    team_members: Vec<String>,
    purpose: String,
}

async fn create_travel_schedule(
    State(state): State<Arc<RwLock<AppState>>>,
    Json(payload): Json<CreateTravelPayload>,
) -> impl IntoResponse {
    let mut app = state.write().unwrap();
    let id = format!("TRV-{:02}", app.travel_schedules.len() + 1);

    let new_travel = TravelSchedule {
        id,
        title: payload.title,
        destination: payload.destination,
        barangay: payload.barangay,
        departure_date: payload.departure_date,
        return_date: payload.return_date,
        team_members: payload.team_members,
        purpose: payload.purpose,
        status: "Scheduled".to_string(),
    };

    app.travel_schedules.insert(0, new_travel.clone());
    (StatusCode::CREATED, Json(new_travel))
}

async fn list_barangay_visits(State(state): State<Arc<RwLock<AppState>>>) -> impl IntoResponse {
    let app = state.read().unwrap();
    Json(app.barangay_visits.clone())
}

#[derive(Deserialize)]
struct CreateBarangayVisitPayload {
    barangay: String,
    municipality: String,
    coordinator: String,
    purpose: String,
    mco_count_visited: u32,
    key_findings: String,
}

async fn create_barangay_visit(
    State(state): State<Arc<RwLock<AppState>>>,
    Json(payload): Json<CreateBarangayVisitPayload>,
) -> impl IntoResponse {
    let mut app = state.write().unwrap();
    let id = format!("VISIT-{:03}", app.barangay_visits.len() + 1);
    let today = chrono::Local::now().format("%Y-%m-%d").to_string();

    let new_visit = BarangayVisit {
        id,
        barangay: payload.barangay,
        municipality: payload.municipality,
        visit_date: today,
        coordinator: payload.coordinator,
        purpose: payload.purpose,
        mco_count_visited: payload.mco_count_visited,
        key_findings: payload.key_findings,
        status: "Completed".to_string(),
    };

    app.barangay_visits.insert(0, new_visit.clone());
    (StatusCode::CREATED, Json(new_visit))
}

async fn list_mco_accounts(State(state): State<Arc<RwLock<AppState>>>) -> impl IntoResponse {
    let app = state.read().unwrap();
    Json(app.mco_accounts.clone())
}

#[derive(Deserialize)]
struct ToggleAccountTagPayload {
    status: String, // "Active" or "Dormant"
}

async fn toggle_mco_account_tag(
    State(state): State<Arc<RwLock<AppState>>>,
    Path(id): Path<String>,
    Json(payload): Json<ToggleAccountTagPayload>,
) -> impl IntoResponse {
    let mut app = state.write().unwrap();
    if let Some(acc) = app.mco_accounts.iter_mut().find(|a| a.id == id) {
        acc.status = payload.status;
        return (StatusCode::OK, Json(acc.clone())).into_response();
    }
    (StatusCode::NOT_FOUND, "Account not found").into_response()
}

// Financial Endpoints
async fn get_financial_reports() -> impl IntoResponse {
    let income_statement = vec![
        FinancialRecord {
            line_item: "Solar Power Generation & Tariff Revenue".to_string(),
            y2024: 3120000.0,
            y2025: 4250000.0,
            y2026: 4890000.0,
            monthly_2026: vec![390000.0, 395000.0, 405000.0, 410000.0, 415000.0, 408000.0, 420000.0, 425000.0, 432000.0, 438000.0, 376000.0, 380000.0],
        },
        FinancialRecord {
            line_item: "MCO Maintenance & Service Fees".to_string(),
            y2024: 480000.0,
            y2025: 640000.0,
            y2026: 720000.0,
            monthly_2026: vec![58000.0, 59000.0, 60000.0, 61000.0, 62000.0, 61000.0, 63000.0, 62000.0, 64000.0, 65000.0, 52000.0, 53000.0],
        },
        FinancialRecord {
            line_item: "Operations & Preventive Maintenance Expenses (OpEx)".to_string(),
            y2024: 1450000.0,
            y2025: 1820000.0,
            y2026: 1980000.0,
            monthly_2026: vec![160000.0, 162000.0, 165000.0, 168000.0, 170000.0, 166000.0, 172000.0, 170000.0, 175000.0, 176000.0, 146000.0, 150000.0],
        },
        FinancialRecord {
            line_item: "Battery Replacement & Spare Provision".to_string(),
            y2024: 380000.0,
            y2025: 490000.0,
            y2026: 540000.0,
            monthly_2026: vec![45000.0, 45000.0, 46000.0, 46000.0, 47000.0, 46000.0, 47000.0, 47000.0, 48000.0, 48000.0, 38000.0, 39000.0],
        },
        FinancialRecord {
            line_item: "Net SBU Operating Surplus / Margin".to_string(),
            y2024: 1770000.0,
            y2025: 2580000.0,
            y2026: 3090000.0,
            monthly_2026: vec![243000.0, 247000.0, 254000.0, 257000.0, 260000.0, 257000.0, 264000.0, 270000.0, 273000.0, 279000.0, 244000.0, 244000.0],
        },
    ];

    let balance_sheet = vec![
        FinancialRecord {
            line_item: "Current Assets (Cash, Solar Receivables & Parts Inventory)".to_string(),
            y2024: 4200000.0,
            y2025: 5800000.0,
            y2026: 7150000.0,
            monthly_2026: vec![6100000.0, 6200000.0, 6350000.0, 6500000.0, 6650000.0, 6720000.0, 6850000.0, 6950000.0, 7050000.0, 7150000.0, 7150000.0, 7150000.0],
        },
        FinancialRecord {
            line_item: "Property, Plant & Solar Assets (Panels, Inverters, Microgrids)".to_string(),
            y2024: 18500000.0,
            y2025: 24300000.0,
            y2026: 28900000.0,
            monthly_2026: vec![25000000.0, 25200000.0, 25500000.0, 26000000.0, 26500000.0, 27000000.0, 27500000.0, 28000000.0, 28500000.0, 28900000.0, 28900000.0, 28900000.0],
        },
        FinancialRecord {
            line_item: "Current Liabilities (Vendor Payables & Deferred Solar Dues)".to_string(),
            y2024: 1250000.0,
            y2025: 1680000.0,
            y2026: 1820000.0,
            monthly_2026: vec![1690000.0, 1710000.0, 1730000.0, 1750000.0, 1760000.0, 1780000.0, 1800000.0, 1810000.0, 1820000.0, 1820000.0, 1820000.0, 1820000.0],
        },
        FinancialRecord {
            line_item: "Cooperative Equity & Capital Retained for Renewable Expansion".to_string(),
            y2024: 21450000.0,
            y2025: 28420000.0,
            y2026: 34230000.0,
            monthly_2026: vec![29410000.0, 29690000.0, 30120000.0, 30750000.0, 31390000.0, 31940000.0, 32550000.0, 33140000.0, 33730000.0, 34230000.0, 34230000.0, 34230000.0],
        },
    ];

    let cash_flows = vec![
        FinancialRecord {
            line_item: "Net Cash from Operating Activities".to_string(),
            y2024: 1950000.0,
            y2025: 2720000.0,
            y2026: 3180000.0,
            monthly_2026: vec![250000.0, 255000.0, 260000.0, 265000.0, 270000.0, 268000.0, 275000.0, 280000.0, 282000.0, 285000.0, 245000.0, 245000.0],
        },
        FinancialRecord {
            line_item: "Capital Investments in Solar Equipment & Microgrid Infrastructure".to_string(),
            y2024: -1400000.0,
            y2025: -1900000.0,
            y2026: -1650000.0,
            monthly_2026: vec![-120000.0, -130000.0, -140000.0, -150000.0, -140000.0, -160000.0, -150000.0, -140000.0, -160000.0, -150000.0, -110000.0, -100000.0],
        },
        FinancialRecord {
            line_item: "NEA Grant / Subsidy Inflows & Financing".to_string(),
            y2024: 800000.0,
            y2025: 1100000.0,
            y2026: 950000.0,
            monthly_2026: vec![80000.0, 80000.0, 85000.0, 85000.0, 90000.0, 85000.0, 90000.0, 95000.0, 90000.0, 95000.0, 75000.0, 80000.0],
        },
    ];

    Json(FinancialReport {
        income_statement,
        balance_sheet,
        cash_flows,
    })
}

async fn get_collection_efficiency_analytics() -> impl IntoResponse {
    let per_batch = vec![
        BatchEfficiency {
            batch_name: "Batch 1 (Grid Phase 1 & Bansalan Cluster)".to_string(),
            collection_rate: 94.2,
            target_rate: 90.0,
            billed_amount: 195000.0,
            collected_amount: 183690.0,
            active_accounts: 410,
        },
        BatchEfficiency {
            batch_name: "Batch 2 (SHS Rollout Matanao & Malalag Coastal)".to_string(),
            collection_rate: 88.8,
            target_rate: 90.0,
            billed_amount: 142000.0,
            collected_amount: 126096.0,
            active_accounts: 300,
        },
        BatchEfficiency {
            batch_name: "Batch 3 (Kiblawan Agri-Solar Micro-Grid)".to_string(),
            collection_rate: 93.1,
            target_rate: 90.0,
            billed_amount: 45000.0,
            collected_amount: 41895.0,
            active_accounts: 95,
        },
    ];

    let per_area = vec![
        AreaEfficiency { area_name: "Digos City (Kapatagan / San Jose)".to_string(), batch_name: "Batch 1".to_string(), collection_rate: 95.4, billed_amount: 110250.0, collected_amount: 105178.0 },
        AreaEfficiency { area_name: "Bansalan (Union / Altavista)".to_string(), batch_name: "Batch 1".to_string(), collection_rate: 92.7, billed_amount: 84750.0, collected_amount: 78512.0 },
        AreaEfficiency { area_name: "Matanao (Asbang / Manga / Towak)".to_string(), batch_name: "Batch 2".to_string(), collection_rate: 87.5, billed_amount: 84000.0, collected_amount: 73500.0 },
        AreaEfficiency { area_name: "Malalag (Bolton / Baybay)".to_string(), batch_name: "Batch 2".to_string(), collection_rate: 90.6, billed_amount: 58000.0, collected_amount: 52548.0 },
        AreaEfficiency { area_name: "Kiblawan (Poblacion / Tacub)".to_string(), batch_name: "Batch 3".to_string(), collection_rate: 93.1, billed_amount: 45000.0, collected_amount: 41895.0 },
    ];

    let trend_12m = vec![
        MonthlyTrend { month: "Nov 25".to_string(), rate: 88.5, target: 90.0, billed: 320000.0, collected: 283200.0 },
        MonthlyTrend { month: "Dec 25".to_string(), rate: 89.2, target: 90.0, billed: 335000.0, collected: 298820.0 },
        MonthlyTrend { month: "Jan 26".to_string(), rate: 90.1, target: 90.0, billed: 340000.0, collected: 306340.0 },
        MonthlyTrend { month: "Feb 26".to_string(), rate: 90.8, target: 90.0, billed: 342000.0, collected: 310536.0 },
        MonthlyTrend { month: "Mar 26".to_string(), rate: 91.4, target: 90.0, billed: 350000.0, collected: 319900.0 },
        MonthlyTrend { month: "Apr 26".to_string(), rate: 92.0, target: 90.0, billed: 355000.0, collected: 326600.0 },
        MonthlyTrend { month: "May 26".to_string(), rate: 92.6, target: 90.0, billed: 360000.0, collected: 333360.0 },
        MonthlyTrend { month: "Jun 26".to_string(), rate: 91.9, target: 90.0, billed: 365000.0, collected: 335435.0 },
        MonthlyTrend { month: "Jul 26".to_string(), rate: 93.1, target: 90.0, billed: 370000.0, collected: 344470.0 },
        MonthlyTrend { month: "Aug 26".to_string(), rate: 92.8, target: 90.0, billed: 372000.0, collected: 345216.0 },
        MonthlyTrend { month: "Sep 26".to_string(), rate: 93.5, target: 90.0, billed: 378000.0, collected: 353430.0 },
        MonthlyTrend { month: "Oct 26".to_string(), rate: 94.2, target: 90.0, billed: 382000.0, collected: 359844.0 },
    ];

    let trend_3y = vec![
        YearlyTrend { year: "2024".to_string(), rate: 86.4, billed: 3120000.0, collected: 2695680.0 },
        YearlyTrend { year: "2025".to_string(), rate: 89.8, billed: 4250000.0, collected: 3816500.0 },
        YearlyTrend { year: "2026 (YTD)".to_string(), rate: 92.4, billed: 3820000.0, collected: 3529680.0 },
    ];

    Json(serde_json::json!({
        "overall_efficiency": 92.4,
        "overall_target": 90.0,
        "per_batch": per_batch,
        "per_area": per_area,
        "trend_12m": trend_12m,
        "trend_3y": trend_3y
    }))
}

// Institutional Endpoints
async fn get_institutional_all(State(state): State<Arc<RwLock<AppState>>>) -> impl IntoResponse {
    let app = state.read().unwrap();
    Json(serde_json::json!({
        "committee_members": app.committee_members,
        "coordinators": app.coordinators,
        "documents": app.institutional_docs
    }))
}

// General Endpoints
async fn list_projects(State(state): State<Arc<RwLock<AppState>>>) -> impl IntoResponse {
    let app = state.read().unwrap();
    Json(app.projects.clone())
}

#[derive(Deserialize)]
struct CreateProjectPayload {
    name: String,
    location: String,
    capacity_kwp: f64,
    date_implemented: String,
    batch: String,
    status: String,
}

async fn create_project(
    State(state): State<Arc<RwLock<AppState>>>,
    Json(payload): Json<CreateProjectPayload>,
) -> impl IntoResponse {
    let mut app = state.write().unwrap();
    let id = format!("PRJ-{:03}", app.projects.len() + 1);

    let new_project = Project {
        id,
        name: payload.name,
        location: payload.location,
        capacity_kwp: payload.capacity_kwp,
        date_implemented: payload.date_implemented,
        batch: payload.batch,
        status: payload.status,
        active_mco_count: 0,
        active_agents: 1,
        collection_efficiency: 100.0,
    };

    app.projects.push(new_project.clone());
    (StatusCode::CREATED, Json(new_project))
}

// ==========================================
// Requests & Approvals Handlers
// ==========================================

async fn list_travel_requests(
    State(state): State<Arc<RwLock<AppState>>>,
) -> Json<Vec<TravelAllowanceRequest>> {
    let app = state.read().unwrap();
    Json(app.travel_requests.clone())
}

async fn list_load_refunds(
    State(state): State<Arc<RwLock<AppState>>>,
) -> Json<Vec<LoadRefundRequest>> {
    let app = state.read().unwrap();
    Json(app.load_refunds.clone())
}

// ==========================================
// Authentication & Personnel Handlers
// ==========================================

async fn login(
    State(state): State<Arc<RwLock<AppState>>>,
    Json(payload): Json<LoginPayload>,
) -> Result<Json<AuthSessionResponse>, (StatusCode, Json<serde_json::Value>)> {
    let app = state.read().unwrap();
    let username_lower = payload.username.trim().to_lowercase();

    if let Some(user) = app
        .personnel_accounts
        .iter()
        .find(|u| u.username.to_lowercase() == username_lower)
    {
        if user.password == payload.password {
            if !user.is_active {
                return Err((
                    StatusCode::FORBIDDEN,
                    Json(serde_json::json!({ "error": "This account is currently deactivated. Please contact the administrator." })),
                ));
            }
            let token = format!("sess-dasureco-{}", &user.id);
            return Ok(Json(AuthSessionResponse {
                user: user.clone(),
                token,
            }));
        }
    }

    Err((
        StatusCode::UNAUTHORIZED,
        Json(serde_json::json!({ "error": "Invalid username or password. Please try again." })),
    ))
}

async fn change_password(
    State(state): State<Arc<RwLock<AppState>>>,
    Json(payload): Json<ChangePasswordPayload>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let mut app = state.write().unwrap();
    let username_lower = payload.username.trim().to_lowercase();

    if let Some(user) = app
        .personnel_accounts
        .iter_mut()
        .find(|u| u.username.to_lowercase() == username_lower)
    {
        if user.password != payload.current_password {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": "Current password does not match." })),
            ));
        }
        if payload.new_password.trim().len() < 4 {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": "New password must be at least 4 characters long." })),
            ));
        }
        user.password = payload.new_password.trim().to_string();
        return Ok(Json(serde_json::json!({
            "success": true,
            "message": "Password changed successfully."
        })));
    }

    Err((
        StatusCode::NOT_FOUND,
        Json(serde_json::json!({ "error": "User account not found." })),
    ))
}

async fn list_personnel(
    State(state): State<Arc<RwLock<AppState>>>,
) -> Json<Vec<PersonnelAccount>> {
    let app = state.read().unwrap();
    Json(app.personnel_accounts.clone())
}

async fn create_personnel(
    State(state): State<Arc<RwLock<AppState>>>,
    Json(payload): Json<CreatePersonnelPayload>,
) -> Result<(StatusCode, Json<PersonnelAccount>), (StatusCode, Json<serde_json::Value>)> {
    let mut app = state.write().unwrap();
    let username_lower = payload.username.trim().to_lowercase();

    if app
        .personnel_accounts
        .iter()
        .any(|u| u.username.to_lowercase() == username_lower)
    {
        return Err((
            StatusCode::CONFLICT,
            Json(serde_json::json!({ "error": "Username is already taken. Please choose another." })),
        ));
    }

    let id = format!("PERS-{:03}", app.personnel_accounts.len() + 1);
    let new_personnel = PersonnelAccount {
        id,
        name: payload.name.trim().to_string(),
        username: payload.username.trim().to_string(),
        password: payload.password.trim().to_string(),
        personnel_type: payload.personnel_type,
        contact: payload.contact.unwrap_or_else(|| "+63 900 000 0000".to_string()),
        allowed_subtabs: payload.allowed_subtabs,
        is_admin: payload.is_admin.unwrap_or(false),
        is_active: true,
        created_at: "2026-11-12".to_string(),
    };

    app.personnel_accounts.push(new_personnel.clone());
    Ok((StatusCode::CREATED, Json(new_personnel)))
}

async fn update_personnel(
    Path(id): Path<String>,
    State(state): State<Arc<RwLock<AppState>>>,
    Json(payload): Json<UpdatePersonnelPayload>,
) -> Result<Json<PersonnelAccount>, (StatusCode, Json<serde_json::Value>)> {
    let mut app = state.write().unwrap();

    if let Some(user) = app.personnel_accounts.iter_mut().find(|u| u.id == id) {
        if let Some(name) = payload.name {
            user.name = name;
        }
        if let Some(pt) = payload.personnel_type {
            user.personnel_type = pt;
        }
        if let Some(contact) = payload.contact {
            user.contact = contact;
        }
        if let Some(subtabs) = payload.allowed_subtabs {
            user.allowed_subtabs = subtabs;
        }
        if let Some(is_admin) = payload.is_admin {
            user.is_admin = is_admin;
        }
        if let Some(is_active) = payload.is_active {
            user.is_active = is_active;
        }
        if let Some(password) = payload.password {
            if !password.trim().is_empty() {
                user.password = password.trim().to_string();
            }
        }
        return Ok(Json(user.clone()));
    }

    Err((
        StatusCode::NOT_FOUND,
        Json(serde_json::json!({ "error": "Personnel account not found." })),
    ))
}

async fn delete_personnel(
    Path(id): Path<String>,
    State(state): State<Arc<RwLock<AppState>>>,
) -> Result<StatusCode, (StatusCode, Json<serde_json::Value>)> {
    let mut app = state.write().unwrap();

    if let Some(pos) = app.personnel_accounts.iter().position(|u| u.id == id) {
        if app.personnel_accounts[pos].username == "admin" {
            return Err((
                StatusCode::FORBIDDEN,
                Json(serde_json::json!({ "error": "Primary administrator account cannot be deleted." })),
            ));
        }
        app.personnel_accounts.remove(pos);
        return Ok(StatusCode::NO_CONTENT);
    }

    Err((
        StatusCode::NOT_FOUND,
        Json(serde_json::json!({ "error": "Personnel account not found." })),
    ))
}

async fn admin_reset_password(
    Path(id): Path<String>,
    State(state): State<Arc<RwLock<AppState>>>,
    Json(payload): Json<AdminResetPasswordPayload>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let mut app = state.write().unwrap();

    if let Some(user) = app.personnel_accounts.iter_mut().find(|u| u.id == id) {
        user.password = payload.new_password.trim().to_string();
        return Ok(Json(serde_json::json!({
            "success": true,
            "message": format!("Password for {} ({}) has been reset.", user.name, user.username),
            "new_password": user.password.clone()
        })));
    }

    Err((
        StatusCode::NOT_FOUND,
        Json(serde_json::json!({ "error": "Personnel account not found." })),
    ))
}

async fn list_personnel_types(
    State(state): State<Arc<RwLock<AppState>>>,
) -> Json<Vec<PersonnelType>> {
    let app = state.read().unwrap();
    Json(app.personnel_types.clone())
}

#[derive(Deserialize)]
struct DeleteTypeQuery {
    name: Option<String>,
}

async fn create_personnel_type(
    State(state): State<Arc<RwLock<AppState>>>,
    Json(payload): Json<CreatePersonnelTypePayload>,
) -> Result<(StatusCode, Json<PersonnelType>), (StatusCode, Json<serde_json::Value>)> {
    let mut app = state.write().unwrap();
    let name_trimmed = payload.name.trim();

    if name_trimmed.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "Type name cannot be empty." })),
        ));
    }

    if app
        .personnel_types
        .iter()
        .any(|pt| pt.name.eq_ignore_ascii_case(name_trimmed))
    {
        return Err((
            StatusCode::CONFLICT,
            Json(serde_json::json!({ "error": "Personnel type already exists." })),
        ));
    }

    let mut next_num = app
        .personnel_types
        .iter()
        .filter_map(|pt| pt.id.strip_prefix("PT-").and_then(|s| s.parse::<u32>().ok()))
        .max()
        .unwrap_or(0) + 1;
    let mut id = format!("PT-{:02}", next_num);
    while app.personnel_types.iter().any(|pt| pt.id == id) {
        next_num += 1;
        id = format!("PT-{:02}", next_num);
    }

    let new_type = PersonnelType {
        id,
        name: name_trimmed.to_string(),
        category: payload.category.unwrap_or_else(|| "Custom".to_string()),
        is_system_default: false,
    };

    app.personnel_types.push(new_type.clone());
    Ok((StatusCode::CREATED, Json(new_type)))
}

#[derive(Deserialize)]
struct UpdatePersonnelTypePayload {
    name: String,
}

async fn update_personnel_type(
    Path(id): Path<String>,
    State(state): State<Arc<RwLock<AppState>>>,
    Json(payload): Json<UpdatePersonnelTypePayload>,
) -> Result<Json<PersonnelType>, (StatusCode, Json<serde_json::Value>)> {
    let mut app = state.write().unwrap();
    let new_name_trimmed = payload.name.trim();

    if new_name_trimmed.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "Category name cannot be empty." })),
        ));
    }

    let pos = match app.personnel_types.iter().position(|pt| pt.id == id || pt.name.eq_ignore_ascii_case(&id)) {
        Some(p) => p,
        None => {
            return Err((
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": "Personnel category not found." })),
            ));
        }
    };

    let target_id = app.personnel_types[pos].id.clone();
    if app
        .personnel_types
        .iter()
        .any(|pt| pt.id != target_id && pt.name.eq_ignore_ascii_case(new_name_trimmed))
    {
        return Err((
            StatusCode::CONFLICT,
            Json(serde_json::json!({ "error": "A personnel category with this name already exists." })),
        ));
    }

    let old_name = app.personnel_types[pos].name.clone();
    app.personnel_types[pos].name = new_name_trimmed.to_string();
    let updated = app.personnel_types[pos].clone();

    // Cascading update: also update any personnel accounts with the old category name
    for user in app.personnel_accounts.iter_mut() {
        if user.personnel_type == old_name {
            user.personnel_type = new_name_trimmed.to_string();
        }
    }

    Ok(Json(updated))
}

async fn delete_personnel_type(
    Path(id): Path<String>,
    Query(params): Query<DeleteTypeQuery>,
    State(state): State<Arc<RwLock<AppState>>>,
) -> Result<StatusCode, (StatusCode, Json<serde_json::Value>)> {
    let mut app = state.write().unwrap();

    let target_pos = if let Some(target_name) = &params.name {
        app.personnel_types
            .iter()
            .position(|pt| pt.name.eq_ignore_ascii_case(target_name))
    } else {
        app.personnel_types
            .iter()
            .position(|pt| (pt.id == id || pt.name.eq_ignore_ascii_case(&id)) && !pt.is_system_default)
            .or_else(|| {
                app.personnel_types
                    .iter()
                    .position(|pt| pt.id == id || pt.name.eq_ignore_ascii_case(&id))
            })
    };

    let pos = match target_pos {
        Some(p) => p,
        None => {
            return Err((
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": "Personnel category not found." })),
            ));
        }
    };

    let pt = &app.personnel_types[pos];
    let type_name = pt.name.clone();
    let assigned_count = app
        .personnel_accounts
        .iter()
        .filter(|u| u.personnel_type == type_name)
        .count();

    if assigned_count > 0 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": format!(
                    "Cannot delete '{}' because {} active personnel account(s) are currently assigned to it. Please reassign them first.",
                    type_name, assigned_count
                )
            })),
        ));
    }

    app.personnel_types.remove(pos);
    Ok(StatusCode::NO_CONTENT)
}

// ==========================================
// Project Batches Handlers
// ==========================================

async fn list_project_batches(
    State(state): State<Arc<RwLock<AppState>>>,
) -> impl IntoResponse {
    let app = state.read().unwrap();
    Json(app.project_batches.clone())
}

async fn create_project_batch(
    State(state): State<Arc<RwLock<AppState>>>,
    Json(payload): Json<CreateProjectBatchPayload>,
) -> Result<(StatusCode, Json<ProjectBatch>), (StatusCode, Json<serde_json::Value>)> {
    let mut app = state.write().unwrap();
    let name_trimmed = payload.name.trim();

    if name_trimmed.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "Batch name cannot be empty" })),
        ));
    }

    if app.project_batches.iter().any(|b| b.name.eq_ignore_ascii_case(name_trimmed)) {
        return Err((
            StatusCode::CONFLICT,
            Json(serde_json::json!({ "error": format!("Project Batch '{}' already exists", name_trimmed) })),
        ));
    }

    let next_num = app.project_batches.len() + 1;
    let id = format!("PB-{:03}", next_num);
    let new_batch = ProjectBatch {
        id,
        name: name_trimmed.to_string(),
        description: payload.description,
    };

    app.project_batches.push(new_batch.clone());
    Ok((StatusCode::CREATED, Json(new_batch)))
}

async fn update_project_batch(
    State(state): State<Arc<RwLock<AppState>>>,
    Path(id): Path<String>,
    Json(payload): Json<UpdateProjectBatchPayload>,
) -> Result<Json<ProjectBatch>, (StatusCode, Json<serde_json::Value>)> {
    let mut app = state.write().unwrap();
    let name_trimmed = payload.name.trim();

    if name_trimmed.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "Batch name cannot be empty" })),
        ));
    }

    if app.project_batches.iter().any(|b| b.id != id && b.name.eq_ignore_ascii_case(name_trimmed)) {
        return Err((
            StatusCode::CONFLICT,
            Json(serde_json::json!({ "error": format!("Batch name '{}' already exists", name_trimmed) })),
        ));
    }

    let old_name = {
        if let Some(b) = app.project_batches.iter().find(|b| b.id == id) {
            b.name.clone()
        } else {
            return Err((
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": "Project batch not found" })),
            ));
        }
    };

    if let Some(b) = app.project_batches.iter_mut().find(|b| b.id == id) {
        b.name = name_trimmed.to_string();
        if payload.description.is_some() {
            b.description = payload.description;
        }
    }

    // Cascading update: update active service memos referencing this batch
    for memo in app.service_memos.iter_mut() {
        if memo.project_batch == old_name {
            memo.project_batch = name_trimmed.to_string();
        }
    }

    // Cascading update: update projects referencing this batch
    for prj in app.projects.iter_mut() {
        if prj.batch == old_name {
            prj.batch = name_trimmed.to_string();
        }
    }

    let updated = app.project_batches.iter().find(|b| b.id == id).cloned().unwrap();
    Ok(Json(updated))
}

async fn delete_project_batch(
    State(state): State<Arc<RwLock<AppState>>>,
    Path(id): Path<String>,
) -> Result<StatusCode, (StatusCode, Json<serde_json::Value>)> {
    let mut app = state.write().unwrap();
    let batch_name = {
        if let Some(b) = app.project_batches.iter().find(|b| b.id == id) {
            b.name.clone()
        } else {
            return Err((
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": "Project batch not found" })),
            ));
        }
    };

    // Safeguard: block deletion if any active memo references this batch
    let memo_count = app.service_memos.iter().filter(|m| m.project_batch == batch_name).count();
    let project_count = app.projects.iter().filter(|p| p.batch == batch_name).count();

    if memo_count > 0 || project_count > 0 {
        return Err((
            StatusCode::CONFLICT,
            Json(serde_json::json!({
                "error": format!(
                    "Cannot delete '{}': currently referenced by {} service memo(s) and {} project(s). Reassign them first.",
                    batch_name, memo_count, project_count
                )
            })),
        ));
    }

    if let Some(pos) = app.project_batches.iter().position(|b| b.id == id) {
        app.project_batches.remove(pos);
        return Ok(StatusCode::NO_CONTENT);
    }

    Err((
        StatusCode::NOT_FOUND,
        Json(serde_json::json!({ "error": "Project batch not found" })),
    ))
}

// ==========================================
// Barangays Handlers
// ==========================================

async fn list_barangays(
    State(state): State<Arc<RwLock<AppState>>>,
) -> impl IntoResponse {
    let app = state.read().unwrap();
    Json(app.barangays_list.clone())
}

async fn create_barangay(
    State(state): State<Arc<RwLock<AppState>>>,
    Json(payload): Json<CreateBarangayPayload>,
) -> Result<(StatusCode, Json<BarangayItem>), (StatusCode, Json<serde_json::Value>)> {
    let mut app = state.write().unwrap();
    let name_trimmed = payload.name.trim();

    if name_trimmed.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "Barangay name cannot be empty" })),
        ));
    }

    if app.barangays_list.iter().any(|b| b.name.eq_ignore_ascii_case(name_trimmed)) {
        return Err((
            StatusCode::CONFLICT,
            Json(serde_json::json!({ "error": format!("Barangay / Site '{}' already exists", name_trimmed) })),
        ));
    }

    let next_num = app.barangays_list.len() + 1;
    let id = format!("BGY-{:03}", next_num);
    let new_bgy = BarangayItem {
        id,
        name: name_trimmed.to_string(),
        municipality: payload.municipality,
    };

    app.barangays_list.push(new_bgy.clone());
    Ok((StatusCode::CREATED, Json(new_bgy)))
}

async fn update_barangay(
    State(state): State<Arc<RwLock<AppState>>>,
    Path(id): Path<String>,
    Json(payload): Json<UpdateBarangayPayload>,
) -> Result<Json<BarangayItem>, (StatusCode, Json<serde_json::Value>)> {
    let mut app = state.write().unwrap();
    let name_trimmed = payload.name.trim();

    if name_trimmed.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "Barangay name cannot be empty" })),
        ));
    }

    if app.barangays_list.iter().any(|b| b.id != id && b.name.eq_ignore_ascii_case(name_trimmed)) {
        return Err((
            StatusCode::CONFLICT,
            Json(serde_json::json!({ "error": format!("Barangay / Site '{}' already exists", name_trimmed) })),
        ));
    }

    let old_name = {
        if let Some(b) = app.barangays_list.iter().find(|b| b.id == id) {
            b.name.clone()
        } else {
            return Err((
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": "Barangay not found" })),
            ));
        }
    };

    if let Some(b) = app.barangays_list.iter_mut().find(|b| b.id == id) {
        b.name = name_trimmed.to_string();
        if payload.municipality.is_some() {
            b.municipality = payload.municipality;
        }
    }

    // Cascading update: update service memos covering this barangay
    for memo in app.service_memos.iter_mut() {
        for bgy in memo.barangays.iter_mut() {
            if *bgy == old_name {
                *bgy = name_trimmed.to_string();
            }
        }
    }

    let updated = app.barangays_list.iter().find(|b| b.id == id).cloned().unwrap();
    Ok(Json(updated))
}

async fn delete_barangay(
    State(state): State<Arc<RwLock<AppState>>>,
    Path(id): Path<String>,
) -> Result<StatusCode, (StatusCode, Json<serde_json::Value>)> {
    let mut app = state.write().unwrap();
    let bgy_name = {
        if let Some(b) = app.barangays_list.iter().find(|b| b.id == id) {
            b.name.clone()
        } else {
            return Err((
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": "Barangay not found" })),
            ));
        }
    };

    // Safeguard: block deletion if any active memo covers this barangay
    let memo_count = app.service_memos.iter().filter(|m| m.barangays.contains(&bgy_name)).count();

    if memo_count > 0 {
        return Err((
            StatusCode::CONFLICT,
            Json(serde_json::json!({
                "error": format!(
                    "Cannot delete '{}': currently referenced by {} active service memo(s). Reassign or resolve tickets first.",
                    bgy_name, memo_count
                )
            })),
        ));
    }

    if let Some(pos) = app.barangays_list.iter().position(|b| b.id == id) {
        app.barangays_list.remove(pos);
        return Ok(StatusCode::NO_CONTENT);
    }

    Err((
        StatusCode::NOT_FOUND,
        Json(serde_json::json!({ "error": "Barangay not found" })),
    ))
}

// ==========================================
// Application Router
// ==========================================

#[tokio::main]
async fn main() {
    let state = Arc::new(RwLock::new(seed_data()));

    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PATCH,
            Method::PUT,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers(Any);

    let app = Router::new()
        .route("/api/health", get(health_check))
        .route("/api/dashboard/stats", get(get_executive_summary))
        // Technical
        .route("/api/technical/summary", get(get_technical_summary))
        .route("/api/technical/memos", get(list_service_memos).post(create_service_memo))
        .route("/api/technical/memos/{id}", put(update_service_memo).delete(delete_service_memo))
        .route("/api/technical/memos/{id}/status", patch(update_service_memo_status))
        .route("/api/technical/memos/{id}/attend", patch(attend_service_memo))
        .route("/api/technical/travels", get(list_travel_schedules).post(create_travel_schedule))
        .route("/api/technical/barangay-visits", get(list_barangay_visits).post(create_barangay_visit))
        .route("/api/technical/accounts", get(list_mco_accounts))
        .route("/api/technical/accounts/{id}/tag", patch(toggle_mco_account_tag))
        // Financial
        .route("/api/financial/reports", get(get_financial_reports))
        .route("/api/financial/collection-efficiency", get(get_collection_efficiency_analytics))
        // Institutional
        .route("/api/institutional/all", get(get_institutional_all))
        // Requests & Approvals
        .route("/api/requests/travel-allowances", get(list_travel_requests))
        .route("/api/requests/load-refunds", get(list_load_refunds))
        // General
        .route("/api/general/projects", get(list_projects).post(create_project))
        // Authentication
        .route("/api/auth/login", post(login))
        .route("/api/auth/change-password", post(change_password))
        // Admin Personnel Management
        .route("/api/admin/personnel", get(list_personnel).post(create_personnel))
        .route("/api/admin/personnel/{id}", put(update_personnel).delete(delete_personnel))
        .route("/api/admin/personnel/{id}/reset-password", post(admin_reset_password))
        // Admin Personnel Types
        .route("/api/admin/personnel-types", get(list_personnel_types).post(create_personnel_type))
        .route("/api/admin/personnel-types/{id}", put(update_personnel_type).delete(delete_personnel_type))
        // Admin Project Batches
        .route("/api/admin/project-batches", get(list_project_batches).post(create_project_batch))
        .route("/api/admin/project-batches/{id}", put(update_project_batch).delete(delete_project_batch))
        // Admin Barangays & Sites
        .route("/api/admin/barangays", get(list_barangays).post(create_barangay))
        .route("/api/admin/barangays/{id}", put(update_barangay).delete(delete_barangay))
        .layer(cors)
        .with_state(state);

    let addr = SocketAddr::from(([127, 0, 0, 1], 8080));
    println!("⚡ DASURECO SBU Rust Engine starting on http://{}", addr);

    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("Failed to bind TCP port 8080");

    axum::serve(listener, app)
        .await
        .expect("Failed to serve Axum backend");
}
