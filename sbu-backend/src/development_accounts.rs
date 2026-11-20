// Public synthetic credentials for explicitly provisioned, isolated development databases only.
// This entire module is excluded from release builds. Never use these passwords for real users.
use crate::{auth, models::PersonnelAccount};

pub const ADMIN_TEST_PASSWORD: &str = "admin123";
pub const STAFF_TEST_PASSWORD: &str = "pass123";

pub fn accounts() -> Vec<PersonnelAccount> {
    let admin_hash =
        auth::hash_password(ADMIN_TEST_PASSWORD).expect("Failed to hash seed admin password");
    let staff_hash =
        auth::hash_password(STAFF_TEST_PASSWORD).expect("Failed to hash seed staff password");

    vec![
        PersonnelAccount {
            id: "PERS-001".to_string(),
            name: "DASURECO SBU Administrator".to_string(),
            username: "admin".to_string(),
            password: admin_hash,
            personnel_type: "System Administrator".to_string(),
            contact: "+63 917 554 9901".to_string(),
            allowed_subtabs: crate::administrator_subtabs(),
            is_admin: true,
            is_secretary: false,
            is_active: true,
            has_password: true,
            created_at: "2026-01-01".to_string(),
        },
        PersonnelAccount {
            id: "PERS-002".to_string(),
            name: "Engr. Jerry Dela Cruz".to_string(),
            username: "engr.delacruz".to_string(),
            password: staff_hash.clone(),
            personnel_type: "Lead Engineer".to_string(),
            contact: "+63 919 443 8900".to_string(),
            allowed_subtabs: vec![
                "overview".to_string(),
                "tech-alerts".to_string(),
                "tech-my-memos".to_string(),
                "tech-memos".to_string(),
                "tech-movements".to_string(),
                "tech-movements-edit".to_string(),
                "tech-travels".to_string(),
                "req-travel-allowance".to_string(),
            ],
            is_admin: false,
            is_secretary: false,
            is_active: true,
            has_password: true,
            created_at: "2026-02-15".to_string(),
        },
        PersonnelAccount {
            id: "PERS-003".to_string(),
            name: "Reynaldo Santos".to_string(),
            username: "tech.santos".to_string(),
            password: staff_hash.clone(),
            personnel_type: "Solar Field Technician".to_string(),
            contact: "+63 928 331 4455".to_string(),
            allowed_subtabs: vec![
                "tech-my-memos".to_string(),
                "tech-movements".to_string(),
                "tech-barangay".to_string(),
            ],
            is_admin: false,
            is_secretary: false,
            is_active: true,
            has_password: true,
            created_at: "2026-03-10".to_string(),
        },
        PersonnelAccount {
            id: "PERS-004".to_string(),
            name: "Eduardo Morales".to_string(),
            username: "menba.lead".to_string(),
            password: staff_hash,
            personnel_type: "MENBA Service Provider (Contractor Lead)".to_string(),
            contact: "+63 945 882 1029".to_string(),
            allowed_subtabs: vec!["tech-my-memos".to_string()],
            is_admin: false,
            is_secretary: false,
            is_active: true,
            has_password: true,
            created_at: "2026-04-05".to_string(),
        },
    ]
}
