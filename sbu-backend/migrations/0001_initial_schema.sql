PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS system_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sequence_counters (
    kind TEXT NOT NULL,
    year INTEGER NOT NULL,
    seq INTEGER NOT NULL,
    PRIMARY KEY (kind, year)
);

-- ==========================================
-- Directory, Auth & Governance
-- ==========================================

CREATE TABLE IF NOT EXISTS personnel_types (
    id TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL,
    name TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL,
    is_system_default INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS personnel_accounts (
    id TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL,
    name TEXT NOT NULL,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    personnel_type TEXT NOT NULL,
    contact TEXT NOT NULL,
    is_admin INTEGER NOT NULL,
    is_secretary INTEGER NOT NULL,
    is_active INTEGER NOT NULL,
    has_password INTEGER NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS personnel_allowed_subtabs (
    personnel_id TEXT NOT NULL REFERENCES personnel_accounts(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL,
    subtab TEXT NOT NULL,
    PRIMARY KEY (personnel_id, subtab)
);

CREATE TABLE IF NOT EXISTS project_batches (
    id TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL,
    name TEXT NOT NULL UNIQUE,
    description TEXT
);

CREATE TABLE IF NOT EXISTS barangays (
    id TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL,
    name TEXT NOT NULL UNIQUE,
    municipality TEXT
);

CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL,
    name TEXT NOT NULL,
    location TEXT NOT NULL,
    capacity_kwp REAL NOT NULL,
    date_implemented TEXT NOT NULL,
    batch TEXT NOT NULL,
    status TEXT NOT NULL,
    active_mco_count INTEGER NOT NULL,
    active_agents INTEGER NOT NULL,
    collection_efficiency REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS mco_accounts (
    id TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL,
    account_number TEXT NOT NULL,
    full_name TEXT NOT NULL,
    barangay TEXT NOT NULL,
    municipality TEXT NOT NULL,
    project_batch TEXT NOT NULL,
    project_name TEXT NOT NULL,
    system_type TEXT NOT NULL,
    status TEXT NOT NULL,
    monthly_due REAL NOT NULL,
    outstanding_balance REAL NOT NULL,
    last_payment_date TEXT NOT NULL,
    agent_assigned TEXT NOT NULL
);

-- ==========================================
-- Technical Operations
-- ==========================================

CREATE TABLE IF NOT EXISTS service_memos (
    id TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL,
    memo_number TEXT NOT NULL UNIQUE,
    memo_type TEXT NOT NULL,
    title TEXT NOT NULL,
    incident_description TEXT NOT NULL,
    project_batch TEXT NOT NULL,
    priority TEXT NOT NULL,
    units_for_inspection INTEGER NOT NULL,
    date_created TEXT NOT NULL,
    date_attended TEXT,
    status TEXT NOT NULL,
    findings_operational INTEGER NOT NULL,
    findings_tampered INTEGER NOT NULL,
    findings_battery_replacement INTEGER NOT NULL,
    findings_unit_replacement INTEGER NOT NULL,
    findings_fire_damaged INTEGER NOT NULL,
    findings_other INTEGER NOT NULL,
    findings_notes TEXT,
    contractor_fee REAL,
    contractor_receipt_no TEXT,
    is_paid INTEGER
);

CREATE TABLE IF NOT EXISTS service_memo_assigned_personnel (
    memo_id TEXT NOT NULL REFERENCES service_memos(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL,
    person_name TEXT NOT NULL,
    PRIMARY KEY (memo_id, sort_order)
);

CREATE TABLE IF NOT EXISTS service_memo_barangays (
    memo_id TEXT NOT NULL REFERENCES service_memos(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL,
    barangay TEXT NOT NULL,
    PRIMARY KEY (memo_id, sort_order)
);

CREATE TABLE IF NOT EXISTS service_memo_requests (
    memo_id TEXT NOT NULL REFERENCES service_memos(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL,
    request_item TEXT NOT NULL,
    PRIMARY KEY (memo_id, sort_order)
);

CREATE TABLE IF NOT EXISTS service_memo_unit_findings (
    id TEXT NOT NULL,
    memo_id TEXT NOT NULL REFERENCES service_memos(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL,
    finding_category TEXT NOT NULL,
    owner_name TEXT NOT NULL,
    item_inspected TEXT NOT NULL,
    item_other_specify TEXT,
    serial_number TEXT NOT NULL,
    location TEXT NOT NULL,
    remarks TEXT NOT NULL,
    recorded_by TEXT,
    recorded_at TEXT NOT NULL,
    inspection_date TEXT,
    PRIMARY KEY (memo_id, id)
);

CREATE TABLE IF NOT EXISTS service_memo_proof_photos (
    id TEXT NOT NULL,
    memo_id TEXT NOT NULL REFERENCES service_memos(id) ON DELETE CASCADE,
    unit_finding_id TEXT,
    sort_order INTEGER NOT NULL,
    label TEXT NOT NULL,
    photo_url TEXT NOT NULL,
    timestamp TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_memo_proof_photos_memo ON service_memo_proof_photos(memo_id, unit_finding_id, sort_order);

CREATE TABLE IF NOT EXISTS unit_movements (
    id TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL,
    movement_number TEXT NOT NULL UNIQUE,
    date TEXT NOT NULL,
    project_batch TEXT NOT NULL,
    barangay TEXT NOT NULL,
    account_name TEXT NOT NULL,
    account_no TEXT NOT NULL,
    unit_serial_no TEXT NOT NULL,
    pv_serial_no TEXT NOT NULL,
    activity_type TEXT NOT NULL,
    previous_location TEXT NOT NULL,
    new_location TEXT NOT NULL,
    personnel TEXT NOT NULL,
    status TEXT NOT NULL,
    remarks TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS barangay_visits (
    id TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL,
    barangay TEXT NOT NULL,
    municipality TEXT NOT NULL,
    visit_date TEXT NOT NULL,
    remarks TEXT NOT NULL,
    encoded_by TEXT NOT NULL,
    created_at TEXT NOT NULL
);

-- ==========================================
-- Field Travel & Allowance Module
-- ==========================================

CREATE TABLE IF NOT EXISTS allowance_rate_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    base_daily_rate REAL NOT NULL,
    overnight_multiplier REAL NOT NULL,
    via_gensan_multiplier REAL NOT NULL,
    updated_at TEXT NOT NULL,
    updated_by TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS allowance_location_multipliers (
    id TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL,
    location_name TEXT NOT NULL,
    multiplier REAL NOT NULL,
    notes TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS travel_schedules (
    id TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL,
    travel_id TEXT NOT NULL UNIQUE,
    coordinator_id TEXT NOT NULL,
    coordinator_username TEXT NOT NULL,
    coordinator_name TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    default_project_batch TEXT NOT NULL,
    transportation TEXT NOT NULL,
    general_purpose TEXT NOT NULL,
    general_remarks TEXT NOT NULL,
    status TEXT NOT NULL,
    linked_allowance_request_id TEXT,
    cancellation_reason TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS travel_itinerary_items (
    itinerary_id TEXT NOT NULL,
    schedule_id TEXT NOT NULL REFERENCES travel_schedules(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL,
    travel_id TEXT NOT NULL,
    visit_date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    project_batch TEXT NOT NULL,
    barangay TEXT NOT NULL,
    planned_activities TEXT NOT NULL,
    is_overnight INTEGER NOT NULL,
    remarks TEXT NOT NULL,
    PRIMARY KEY (schedule_id, itinerary_id)
);

CREATE TABLE IF NOT EXISTS travel_amendment_logs (
    id TEXT NOT NULL,
    schedule_id TEXT NOT NULL REFERENCES travel_schedules(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL,
    amended_at TEXT NOT NULL,
    amended_by TEXT NOT NULL,
    reason TEXT NOT NULL,
    PRIMARY KEY (schedule_id, id)
);

CREATE TABLE IF NOT EXISTS travel_amendment_changes (
    schedule_id TEXT NOT NULL,
    amendment_id TEXT NOT NULL,
    sort_order INTEGER NOT NULL,
    change_text TEXT NOT NULL,
    FOREIGN KEY (schedule_id, amendment_id) REFERENCES travel_amendment_logs(schedule_id, id) ON DELETE CASCADE,
    PRIMARY KEY (schedule_id, amendment_id, sort_order)
);

CREATE TABLE IF NOT EXISTS travel_allowance_requests (
    id TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL,
    ta_id TEXT NOT NULL UNIQUE,
    travel_id TEXT,
    coordinator_id TEXT NOT NULL,
    coordinator_username TEXT NOT NULL,
    coordinator_name TEXT NOT NULL,
    personnel TEXT NOT NULL,
    destination TEXT NOT NULL,
    departure_date TEXT NOT NULL,
    return_date TEXT NOT NULL,
    purpose TEXT NOT NULL,
    project_batch TEXT,
    transportation TEXT,
    remarks TEXT,
    via_gensan INTEGER NOT NULL,
    route_details TEXT NOT NULL,
    other_travel_details TEXT NOT NULL,
    schedule_snapshot_json TEXT,
    daily_allowance_total REAL NOT NULL,
    has_incidental INTEGER NOT NULL,
    incidental_purpose TEXT NOT NULL,
    incidental_requested_amount REAL NOT NULL,
    incidental_remarks TEXT NOT NULL,
    grand_total REAL NOT NULL,
    amount REAL NOT NULL,
    status TEXT NOT NULL,
    version INTEGER NOT NULL,
    created_by_id TEXT NOT NULL,
    created_by_username TEXT NOT NULL,
    created_by_name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    submitted_at TEXT,
    approved_at TEXT,
    approved_by TEXT,
    reviewed_by TEXT
);

CREATE TABLE IF NOT EXISTS travel_allowance_daily_items (
    id TEXT NOT NULL,
    request_id TEXT NOT NULL REFERENCES travel_allowance_requests(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL,
    ta_id TEXT NOT NULL,
    visit_date TEXT NOT NULL,
    barangays_json TEXT NOT NULL,
    time_window TEXT NOT NULL,
    is_overnight INTEGER NOT NULL,
    location_multiplier REAL NOT NULL,
    policy_computed_amount REAL NOT NULL,
    requested_amount REAL NOT NULL,
    remarks TEXT NOT NULL,
    PRIMARY KEY (request_id, id)
);

CREATE TABLE IF NOT EXISTS travel_allowance_approval_logs (
    id TEXT NOT NULL,
    request_id TEXT NOT NULL REFERENCES travel_allowance_requests(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL,
    ta_id TEXT NOT NULL,
    version INTEGER NOT NULL,
    action TEXT NOT NULL,
    from_status TEXT NOT NULL,
    to_status TEXT NOT NULL,
    actor_username TEXT NOT NULL,
    actor_name TEXT NOT NULL,
    remarks TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    PRIMARY KEY (request_id, id)
);

-- ==========================================
-- Account Status Snapshots (High-Volume)
-- ==========================================

CREATE TABLE IF NOT EXISTS account_status_snapshots (
    period TEXT PRIMARY KEY,
    file_name TEXT,
    uploaded_at TEXT,
    uploaded_by TEXT
);

CREATE TABLE IF NOT EXISTS account_status_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    period TEXT NOT NULL REFERENCES account_status_snapshots(period) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL,
    user_code TEXT NOT NULL,
    user_name TEXT,
    address TEXT,
    account_status TEXT NOT NULL,
    last_payment_date TEXT,
    expiration_date TEXT,
    total_load_days REAL,
    payment_count REAL,
    days_since_last_payment REAL,
    is_manual_override INTEGER NOT NULL,
    tag_remarks TEXT,
    tagged_by TEXT,
    tagged_at TEXT,
    sheet_status TEXT,
    updated_at TEXT,
    UNIQUE(period, user_code)
);
CREATE INDEX IF NOT EXISTS idx_account_status_period_order ON account_status_records(period, sort_order);
CREATE INDEX IF NOT EXISTS idx_account_status_period_status ON account_status_records(period, account_status);

-- ==========================================
-- Financial Ledgers & Monthly Reports
-- ==========================================

CREATE TABLE IF NOT EXISTS load_collections (
    id TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL,
    ref_no TEXT NOT NULL UNIQUE,
    project_batch TEXT NOT NULL,
    barangay TEXT NOT NULL,
    agent_code TEXT NOT NULL,
    date_paid TEXT NOT NULL,
    si_number TEXT NOT NULL,
    amount REAL NOT NULL,
    particulars TEXT NOT NULL,
    remarks TEXT NOT NULL,
    load_reference TEXT NOT NULL,
    encoded_by TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS monthly_reports (
    id TEXT PRIMARY KEY,
    period TEXT NOT NULL,
    label TEXT NOT NULL,
    uploaded_at TEXT NOT NULL,
    version INTEGER NOT NULL,
    prepared_by TEXT NOT NULL,
    noted_by TEXT NOT NULL,
    approved_by TEXT NOT NULL,
    performance_json TEXT NOT NULL,
    position_json TEXT NOT NULL,
    meeting_date TEXT,
    meeting_venue TEXT,
    meeting_attendees_json TEXT,
    meeting_highlights_json TEXT,
    meeting_action_items_json TEXT
);

CREATE TABLE IF NOT EXISTS monthly_report_cash_flow_items (
    report_id TEXT NOT NULL REFERENCES monthly_reports(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL,
    category TEXT NOT NULL,
    section TEXT,
    label TEXT NOT NULL,
    cob_budget REAL NOT NULL,
    actual REAL NOT NULL,
    to_date REAL NOT NULL,
    excess REAL NOT NULL,
    utilization_rate REAL NOT NULL,
    prior_to_date REAL,
    PRIMARY KEY (report_id, sort_order)
);

CREATE TABLE IF NOT EXISTS monthly_report_subsidiary_ledgers (
    report_id TEXT NOT NULL REFERENCES monthly_reports(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL,
    code TEXT NOT NULL,
    title TEXT NOT NULL,
    acct_group TEXT NOT NULL,
    parent_code TEXT,
    current_balance REAL NOT NULL,
    previous_balance REAL NOT NULL,
    delta REAL NOT NULL,
    PRIMARY KEY (report_id, sort_order)
);

-- ==========================================
-- Deliverables, Tasks & Institutional PDFs
-- ==========================================

CREATE TABLE IF NOT EXISTS deliverables (
    id TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    color TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    is_all_day INTEGER NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    location TEXT NOT NULL,
    assigned_to TEXT NOT NULL,
    status TEXT NOT NULL,
    reminder TEXT NOT NULL,
    description TEXT NOT NULL,
    rec_frequency TEXT NOT NULL,
    rec_interval INTEGER NOT NULL,
    rec_days_of_week_json TEXT NOT NULL,
    rec_end_type TEXT NOT NULL,
    rec_end_date TEXT,
    rec_count INTEGER,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS deliverable_excluded_dates (
    deliverable_id TEXT NOT NULL REFERENCES deliverables(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL,
    date_ymd TEXT NOT NULL,
    PRIMARY KEY (deliverable_id, date_ymd)
);

CREATE TABLE IF NOT EXISTS deliverable_completed_dates (
    deliverable_id TEXT NOT NULL REFERENCES deliverables(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL,
    date_ymd TEXT NOT NULL,
    PRIMARY KEY (deliverable_id, date_ymd)
);

CREATE TABLE IF NOT EXISTS assigned_tasks (
    id TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL,
    group_id TEXT,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    assigned_to_user_id TEXT NOT NULL,
    assigned_to_name TEXT NOT NULL,
    assigned_by_user_id TEXT NOT NULL,
    assigned_by_name TEXT NOT NULL,
    due_date TEXT NOT NULL,
    priority TEXT NOT NULL,
    status TEXT NOT NULL,
    personnel_remarks TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    completed_at TEXT
);

CREATE TABLE IF NOT EXISTS institutional_pdfs (
    id TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    reference_no TEXT NOT NULL,
    date_issued TEXT NOT NULL,
    original_filename TEXT NOT NULL,
    stored_filename TEXT NOT NULL,
    file_size_bytes INTEGER NOT NULL,
    content_type TEXT NOT NULL,
    uploaded_by_name TEXT NOT NULL,
    uploaded_by_username TEXT NOT NULL,
    uploaded_at TEXT NOT NULL
);
