use crate::models::*;
use calamine::{open_workbook_auto_from_rs, open_workbook_from_rs, Data, Reader, Xlsx};
use chrono::{Duration, NaiveDate};
use std::collections::HashMap;
use std::io::Cursor;
use std::path::Path;
use zip::ZipArchive;

pub const MAX_EXCEL_UNCOMPRESSED_BYTES: u64 = 50 * 1024 * 1024;
pub const MAX_EXCEL_ARCHIVE_ENTRIES: usize = 2_000;
pub const MAX_EXCEL_ROWS: usize = 50_000;

const ZIP_MAGIC: [u8; 4] = *b"PK\x03\x04";
const OLE2_MAGIC: [u8; 8] = [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1];

pub fn sanitize_upload_filename(raw_name: &str, fallback: &str) -> String {
    let split_name = raw_name
        .rsplit(&['/', '\\'][..])
        .next()
        .unwrap_or(raw_name);
    let base = Path::new(split_name)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(split_name);
    let cleaned: String = base
        .chars()
        .filter(|c| !c.is_control())
        .collect::<String>()
        .trim()
        .chars()
        .take(128)
        .collect();
    if cleaned.is_empty() || cleaned == "." || cleaned == ".." {
        fallback.to_string()
    } else {
        cleaned
    }
}

pub fn validate_excel_bytes(bytes: &[u8], allow_xls: bool) -> Result<(), String> {
    if bytes.is_empty() {
        return Err("Uploaded workbook file is empty.".to_string());
    }

    if bytes.starts_with(&ZIP_MAGIC) {
        let mut archive = ZipArchive::new(Cursor::new(bytes)).map_err(|err| {
            eprintln!("[excel_parser] Invalid ZIP header in .xlsx upload: {}", err);
            "Uploaded file is not a valid .xlsx archive.".to_string()
        })?;

        if archive.len() > MAX_EXCEL_ARCHIVE_ENTRIES {
            eprintln!(
                "[excel_parser] Rejected .xlsx upload with {} archive entries (limit {})",
                archive.len(),
                MAX_EXCEL_ARCHIVE_ENTRIES
            );
            return Err("Uploaded workbook archive contains too many entries.".to_string());
        }

        let mut total_uncompressed: u64 = 0;
        for idx in 0..archive.len() {
            let entry = archive.by_index_raw(idx).map_err(|err| {
                eprintln!(
                    "[excel_parser] Failed to inspect ZIP central directory entry {}: {}",
                    idx, err
                );
                "Uploaded file has a malformed .xlsx archive structure.".to_string()
            })?;
            let entry_size = entry.size();
            total_uncompressed = total_uncompressed
                .checked_add(entry_size)
                .ok_or_else(|| "Uploaded workbook exceeds maximum safe uncompressed size.".to_string())?;
            if total_uncompressed > MAX_EXCEL_UNCOMPRESSED_BYTES {
                eprintln!(
                    "[excel_parser] Rejected .xlsx upload: uncompressed size {} exceeds {} bytes",
                    total_uncompressed, MAX_EXCEL_UNCOMPRESSED_BYTES
                );
                return Err(
                    "Uploaded workbook exceeds the 50 MB uncompressed content limit.".to_string(),
                );
            }
        }
        return Ok(());
    }

    if allow_xls && bytes.starts_with(&OLE2_MAGIC) {
        return Ok(());
    }

    Err(if allow_xls {
        "Uploaded file is not a valid .xlsx or .xls Excel workbook.".to_string()
    } else {
        "Uploaded file is not a valid .xlsx Excel workbook.".to_string()
    })
}

fn ensure_sheet_row_limit(range: Option<&calamine::Range<Data>>, label: &str) -> Result<(), String> {
    if let Some(r) = range {
        if r.height() > MAX_EXCEL_ROWS {
            eprintln!(
                "[excel_parser] Rejected sheet '{}' with {} rows (limit {})",
                label,
                r.height(),
                MAX_EXCEL_ROWS
            );
            return Err(format!(
                "Worksheet '{}' exceeds the maximum allowed {} rows.",
                label, MAX_EXCEL_ROWS
            ));
        }
    }
    Ok(())
}

pub struct ParsedWorkbookOutcome {
    pub report: MonthlyReport,
    pub sheets_parsed: Vec<String>,
    pub sheet_badges: Vec<SheetExtractionBadge>,
    pub warnings: Vec<String>,
}

fn round2(v: f64) -> f64 {
    (v * 100.0).round() / 100.0
}

/// Normalizes common UTF-8 / Windows-1252 mojibake artifacts and non-breaking spaces in Excel strings.
pub fn sanitize_excel_text(input: &str) -> String {
    let fixed = input
        .replace('\u{00A0}', " ")
        .replace('\u{FEFF}', "")
        .replace("Ã±", "ñ")
        .replace("Ã‘", "Ñ")
        .replace("Ã¡", "á")
        .replace("Ã©", "é")
        .replace("Ã\u{AD}", "í")
        .replace("Ã³", "ó")
        .replace("Ãº", "ú")
        .replace("Ã¼", "ü")
        .replace("Ã", "Á")
        .replace("Ã‰", "É")
        .replace("Ã“", "Ó");
    fixed.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn cell_str(cell: Option<&Data>) -> String {
    match cell {
        Some(Data::String(s)) => sanitize_excel_text(s),
        Some(Data::Float(f)) => {
            if !f.is_finite() {
                String::new()
            } else if (*f - f.round()).abs() < 1e-9 {
                format!("{}", f.round() as i64)
            } else {
                format!("{}", f)
            }
        }
        Some(Data::Int(i)) => i.to_string(),
        Some(Data::Bool(b)) => b.to_string(),
        Some(Data::DateTime(dt)) => excel_serial_to_ymd(dt.as_f64()).unwrap_or_default(),
        Some(Data::DateTimeIso(s)) => s.trim().to_string(),
        _ => String::new(),
    }
}

fn cell_num(cell: Option<&Data>) -> Option<f64> {
    match cell {
        Some(Data::Float(f)) => {
            if f.is_finite() {
                Some(*f)
            } else {
                None
            }
        }
        Some(Data::Int(i)) => Some(*i as f64),
        Some(Data::String(s)) => {
            let trimmed = s.trim();
            if trimmed.is_empty() || trimmed == "-" || trimmed == "—" || trimmed == "–" {
                return None;
            }
            let is_paren = trimmed.starts_with('(') && trimmed.ends_with(')');
            let cleaned = trimmed
                .trim_matches(|c| c == '(' || c == ')')
                .replace(['₱', ',', ' ', '$'], "")
                .replace("PHP", "");
            if let Ok(v) = cleaned.parse::<f64>() {
                if v.is_finite() {
                    return Some(if is_paren { -v.abs() } else { v });
                }
            }
            None
        }
        _ => None,
    }
}

fn excel_serial_to_naive_date(serial: f64) -> Option<NaiveDate> {
    if !serial.is_finite() || serial < 20_000.0 || serial > 80_000.0 {
        return None;
    }
    let epoch = NaiveDate::from_ymd_opt(1899, 12, 30)?;
    epoch.checked_add_signed(Duration::days(serial.floor() as i64))
}

fn excel_serial_to_ymd(serial: f64) -> Option<String> {
    excel_serial_to_naive_date(serial).map(|d| d.format("%Y-%m-%d").to_string())
}

fn parse_period_from_cell(cell: Option<&Data>) -> Option<(String, String)> {
    match cell {
        Some(Data::DateTime(dt)) => {
            let date = excel_serial_to_naive_date(dt.as_f64())?;
            return Some((
                date.format("%Y-%m").to_string(),
                date.format("%B %Y").to_string(),
            ));
        }
        Some(Data::Float(f)) => {
            if let Some(date) = excel_serial_to_naive_date(*f) {
                return Some((
                    date.format("%Y-%m").to_string(),
                    date.format("%B %Y").to_string(),
                ));
            }
        }
        Some(Data::DateTimeIso(s)) => {
            let trimmed = s.trim();
            let date_part = trimmed.split('T').next().unwrap_or(trimmed);
            if let Ok(date) = NaiveDate::parse_from_str(date_part, "%Y-%m-%d") {
                return Some((
                    date.format("%Y-%m").to_string(),
                    date.format("%B %Y").to_string(),
                ));
            }
        }
        _ => {}
    }

    let text = cell_str(cell);
    if text.is_empty() {
        return None;
    }
    parse_period_from_text(&text)
}

pub fn parse_period_from_text(text: &str) -> Option<(String, String)> {
    let trimmed = text.trim();
    if let Ok(d) = NaiveDate::parse_from_str(trimmed, "%Y-%m-%d") {
        return Some((d.format("%Y-%m").to_string(), d.format("%B %Y").to_string()));
    }
    if let Ok(d) = NaiveDate::parse_from_str(trimmed, "%m/%d/%Y") {
        return Some((d.format("%Y-%m").to_string(), d.format("%B %Y").to_string()));
    }

    let lower = trimmed.to_lowercase();
    let months = [
        ("january", "01", "January"),
        ("jan", "01", "January"),
        ("february", "02", "February"),
        ("feb", "02", "February"),
        ("march", "03", "March"),
        ("mar", "03", "March"),
        ("april", "04", "April"),
        ("apr", "04", "April"),
        ("may", "05", "May"),
        ("june", "06", "June"),
        ("jun", "06", "June"),
        ("july", "07", "July"),
        ("jul", "07", "July"),
        ("august", "08", "August"),
        ("aug", "08", "August"),
        ("september", "09", "September"),
        ("sept", "09", "September"),
        ("sep", "09", "September"),
        ("october", "10", "October"),
        ("oct", "10", "October"),
        ("november", "11", "November"),
        ("nov", "11", "November"),
        ("december", "12", "December"),
        ("dec", "12", "December"),
    ];

    let tokens: Vec<&str> = lower
        .split(|c: char| !c.is_ascii_alphanumeric())
        .filter(|t| !t.is_empty())
        .collect();

    let year = tokens
        .iter()
        .find(|t| t.len() == 4 && (t.starts_with("202") || t.starts_with("203")))
        .map(|s| (*s).to_string());

    if let Some(yr) = year {
        for (tok, mm, full) in months {
            if tokens.contains(&tok) {
                return Some((format!("{}-{}", yr, mm), format!("{} {}", full, yr)));
            }
        }
    }

    None
}

fn find_sheet_name(sheet_names: &[String], target: &str) -> Option<String> {
    if let Some(exact) = sheet_names.iter().find(|s| s.as_str() == target) {
        return Some(exact.clone());
    }
    let target_norm = target.trim().to_lowercase();
    sheet_names
        .iter()
        .find(|s| s.trim().to_lowercase() == target_norm)
        .cloned()
}

fn looks_like_gl_code(s: &str) -> bool {
    let parts: Vec<&str> = s.trim().split('-').collect();
    parts.len() == 2
        && parts[0].len() == 3
        && parts[0].chars().all(|c| c.is_ascii_digit())
        && (2..=4).contains(&parts[1].len())
        && parts[1].chars().all(|c| c.is_ascii_digit())
}

fn classify_cf_outflow_category(label: &str) -> &'static str {
    let lower = label.to_lowercase();
    if lower.contains("capex")
        || lower.contains("capital expenditure")
        || lower.contains("solar facility")
        || lower.contains("transportation equipment")
        || lower.contains("office equipment")
        || lower.contains("purchase of")
    {
        return "CapEx";
    }
    if lower.contains("honorarium")
        || lower.contains("bonus")
        || lower.contains("incentive")
        || lower.contains("seminar")
        || lower.contains("training")
        || lower.contains("community development")
        || lower.contains("research")
        || lower.contains("r&d")
        || lower.contains("r & d")
        || lower.contains("office suppl")
        || lower.contains("misc")
        || lower.contains("institutional")
        || lower.contains("sundr")
        || lower.contains("utilities")
        || lower.contains("representation")
        || lower.contains("admin")
    {
        if lower.contains("employees") && lower.contains("benefits") {
            return "Operating";
        }
        return "Admin";
    }
    "Operating"
}

fn is_cf_summary_row(label: &str) -> bool {
    let upper = label.trim().to_uppercase();
    upper.starts_with("CASH FOR OPERATIONS")
        || upper.starts_with("SUBTOTAL")
        || upper.starts_with("CASH FOR CAPITAL EXPENDITURES")
        || upper.starts_with("CASH FOR SINKING FUNDS")
        || upper.starts_with("ADD: CASH BALANCE BEGINNING")
        || upper.starts_with("ADD:CASH BALANCE BEGINNING")
        || upper.starts_with("CASH BALANCE BEGINNING")
        || upper.starts_with("CASH BALANCE, END")
        || upper.starts_with("CASH BALANCE END")
}

/// Parses an uploaded DASURECO SBU `.xlsx` workbook directly from the `Current TB`, `BS`, `IS`, and `CF` sheets,
/// explicitly ignoring `Previous TB`, `Cash Tran`, and `Sheet6`.
pub fn parse_sbu_excel_workbook(
    bytes: &[u8],
    filename: &str,
) -> Result<ParsedWorkbookOutcome, String> {
    let clean_name = sanitize_upload_filename(filename, "monthly_report.xlsx");
    validate_excel_bytes(bytes, false)?;

    let cursor = Cursor::new(bytes);
    let mut workbook: Xlsx<_> = open_workbook_from_rs(cursor).map_err(|e| {
        eprintln!(
            "[excel_parser] calamine failed to open '{}': {}",
            clean_name, e
        );
        "Uploaded file is not a valid or readable .xlsx workbook.".to_string()
    })?;

    let all_sheets = workbook.sheet_names().to_vec();
    let tb_name = find_sheet_name(&all_sheets, "Current TB");
    let bs_name = find_sheet_name(&all_sheets, "BS");
    let is_name = find_sheet_name(&all_sheets, "IS");
    let cf_name = find_sheet_name(&all_sheets, "CF");

    if tb_name.is_none() && bs_name.is_none() && is_name.is_none() && cf_name.is_none() {
        return Err(
            "Workbook does not contain any expected SBU sheets (Current TB, BS, IS, CF)."
                .to_string(),
        );
    }

    let tb_range = tb_name
        .as_ref()
        .and_then(|name| workbook.worksheet_range(name).ok());
    let bs_range = bs_name
        .as_ref()
        .and_then(|name| workbook.worksheet_range(name).ok());
    let is_range = is_name
        .as_ref()
        .and_then(|name| workbook.worksheet_range(name).ok());
    let cf_range = cf_name
        .as_ref()
        .and_then(|name| workbook.worksheet_range(name).ok());

    ensure_sheet_row_limit(tb_range.as_ref(), "Current TB")?;
    ensure_sheet_row_limit(bs_range.as_ref(), "BS")?;
    ensure_sheet_row_limit(is_range.as_ref(), "IS")?;
    ensure_sheet_row_limit(cf_range.as_ref(), "CF")?;

    let mut warnings: Vec<String> = Vec::new();
    let mut sheets_parsed: Vec<String> = Vec::new();
    let mut sheet_badges: Vec<SheetExtractionBadge> = Vec::new();

    // 1. Period detection from BS!J8 (row 7, col 9) / IS!E9 (row 8, col 4) -> filename fallback
    let bs_j8 = bs_range
        .as_ref()
        .and_then(|r| r.get_value((7, 9)))
        .and_then(|c| parse_period_from_cell(Some(c)));
    let is_e9 = is_range
        .as_ref()
        .and_then(|r| r.get_value((8, 4)))
        .and_then(|c| parse_period_from_cell(Some(c)));

    let (period, label) = bs_j8
        .or(is_e9)
        .or_else(|| parse_period_from_text(filename))
        .unwrap_or_else(|| crate::infer_period_and_label_from_hint(filename));

    let mut report = MonthlyReport {
        id: format!("MR-{}", period),
        period: period.clone(),
        label,
        uploaded_at: chrono::Utc::now().to_rfc3339(),
        version: 1,
        signatories: Signatories {
            prepared_by: "Arianne Shyne A. Macrohon".to_string(),
            noted_by: "Meliesa L. Robante, MPA".to_string(),
            approved_by: "Engr. Jerry D. Morastil, PEE".to_string(),
        },
        performance: FinancialPerformance::default(),
        position: FinancialPosition::default(),
        cash_flow_items: Vec::new(),
        subsidiary_ledgers: Vec::new(),
        meeting_minutes: None,
    };

    // 2. Parse Current TB (Col A: code, Col B: title, Col C: parent_code, Col D: Current, Col E: Prior, Col F: Change)
    let mut tb_titles_by_code: HashMap<String, String> = HashMap::new();
    let mut tb_rows_count = 0usize;
    fn cell_at(row: &[Data], abs_col: usize, start_col: usize) -> Option<&Data> {
        abs_col.checked_sub(start_col).and_then(|idx| row.get(idx))
    }

    if let Some(ref range) = tb_range {
        sheets_parsed.push("Current TB".to_string());
        let start_col = range.start().map(|(_, c)| c as usize).unwrap_or(0);
        for row in range.rows() {
            let code = cell_str(cell_at(row, 0, start_col));
            if !looks_like_gl_code(&code) {
                continue;
            }
            let title = cell_str(cell_at(row, 1, start_col));
            if title.is_empty() {
                continue;
            }

            let raw_parent = cell_str(cell_at(row, 2, start_col));
            let parent_code = if raw_parent.is_empty() {
                None
            } else {
                Some(raw_parent)
            };

            let curr = cell_num(cell_at(row, 3, start_col)).unwrap_or(0.0);
            let prev = cell_num(cell_at(row, 4, start_col)).unwrap_or(0.0);
            let change = cell_num(cell_at(row, 5, start_col)).unwrap_or_else(|| round2(curr - prev));

            let group = if parent_code.as_deref() == Some("100-300")
                || (code.starts_with("100-3") && code != "100-300")
            {
                "Barangay AR"
            } else if parent_code.as_deref() == Some("100-400")
                || (code.starts_with("100-4") && code != "100-400")
            {
                "Coordinator Advances"
            } else {
                "Other"
            };

            tb_titles_by_code.insert(code.clone(), title.clone());
            report.subsidiary_ledgers.push(SubsidiaryAccount {
                code,
                title,
                group: group.to_string(),
                parent_code,
                current_balance: round2(curr),
                previous_balance: round2(prev),
                delta: round2(change),
            });
            tb_rows_count += 1;
        }
    } else {
        warnings.push("Sheet 'Current TB' was not found in the workbook.".to_string());
    }
    sheet_badges.push(SheetExtractionBadge {
        sheet: "Current TB".to_string(),
        found: tb_range.is_some(),
        rows_parsed: tb_rows_count,
    });

    // 3. Parse BS (Col A: code, Col C/D: title, Col J: Current, Col K: Prior, Col L: Variance, Rows 44–45 signatories)
    let mut bs_rows_count = 0usize;
    if let Some(ref range) = bs_range {
        sheets_parsed.push("BS".to_string());
        let (start_row, start_col) = range
            .start()
            .map(|(r, c)| (r as usize, c as usize))
            .unwrap_or((0, 0));
        let mut ppe_sum = 0.0_f64;
        let mut has_ppe_component = false;
        let mut accum_depr = 0.0_f64;
        let mut has_explicit_net_ppe = false;

        for (r_idx, row) in range.rows().enumerate() {
            let abs_row = start_row + r_idx;
            let code = cell_str(cell_at(row, 0, start_col));
            let title_b = cell_str(cell_at(row, 1, start_col));
            let title_c = cell_str(cell_at(row, 2, start_col));
            let title_d = cell_str(cell_at(row, 3, start_col));
            let mut title_parts: Vec<String> = Vec::new();
            for part in [title_b, title_c, title_d] {
                if !part.is_empty()
                    && !title_parts
                        .iter()
                        .any(|existing| existing.eq_ignore_ascii_case(&part))
                {
                    title_parts.push(part);
                }
            }
            let title = title_parts.join(" ");

            // Signatory blocks in Rows 44-45 (0-indexed 43-44) and immediate neighbors
            if (41..=49).contains(&abs_row) {
                let extract_sig_value = |label_txt: &str, abs_col: usize| -> Option<String> {
                    if let Some(after) = label_txt.split(':').nth(1).map(|s| s.trim()).filter(|s| !s.is_empty()) {
                        return Some(after.to_string());
                    }
                    // Same row adjacent cells
                    for offset in 1..=4 {
                        let candidate = cell_str(cell_at(row, abs_col + offset, start_col));
                        let lc = candidate.to_lowercase();
                        if !candidate.is_empty()
                            && !lc.contains("prepared")
                            && !lc.contains("noted")
                            && !lc.contains("approved")
                        {
                            return Some(candidate);
                        }
                    }
                    // Next 1-2 rows in same or adjacent columns
                    for row_off in 1..=2 {
                        if let Some(next_row) = range.rows().nth(r_idx + row_off) {
                            for col_off in 0..=2 {
                                let candidate = cell_str(cell_at(next_row, abs_col + col_off, start_col));
                                let lc = candidate.to_lowercase();
                                if !candidate.is_empty()
                                    && !lc.contains("prepared")
                                    && !lc.contains("noted")
                                    && !lc.contains("approved")
                                {
                                    return Some(candidate);
                                }
                            }
                        }
                    }
                    None
                };

                for (rel_idx, cell) in row.iter().enumerate() {
                    let abs_col = start_col + rel_idx;
                    let txt = cell_str(Some(cell));
                    let lower_txt = txt.to_lowercase();
                    if lower_txt.contains("prepared by") {
                        if let Some(val) = extract_sig_value(&txt, abs_col) {
                            report.signatories.prepared_by = val;
                        }
                    } else if lower_txt.contains("noted by") {
                        if let Some(val) = extract_sig_value(&txt, abs_col) {
                            report.signatories.noted_by = val;
                        }
                    } else if lower_txt.contains("approved by") {
                        if let Some(val) = extract_sig_value(&txt, abs_col) {
                            report.signatories.approved_by = val;
                        }
                    }
                }
            }

            if title.is_empty() {
                continue;
            }
            let lower = title.to_lowercase();
            let current_val = match cell_num(cell_at(row, 9, start_col)) {
                Some(v) => v,
                None => continue,
            };
            // Keep Col K/L accessible cleanly (unused directly on FinancialPosition model, validated in checks)
            let _prior_val = cell_num(cell_at(row, 10, start_col));
            let _var_val = cell_num(cell_at(row, 11, start_col));

            let mut matched = true;
            if code == "100-200"
                || lower.contains("cash and cash equivalents")
                || lower.contains("cash & cash equivalents")
            {
                report.position.cash_and_equivalents = round2(current_val.abs());
            } else if code == "100-300" || lower.contains("trade and other receivables") || lower.contains("trade receivables") {
                report.position.trade_receivables = round2(current_val.abs());
            } else if code == "100-400" || lower.contains("advances to officers") {
                report.position.advances_to_officers = round2(current_val.abs());
            } else if code == "100-900"
                || (lower.contains("other current asset") && !lower.contains("total"))
            {
                report.position.other_current_assets = round2(current_val);
            } else if code == "100-600" || lower.contains("other accounts receivable") || lower.contains("other receivables") {
                report.position.other_receivables = round2(current_val.abs());
            } else if code == "100-700" || lower.contains("inventory") || lower.contains("inventories") || lower.contains("spare parts") {
                report.position.inventory = round2(current_val.abs());
            } else if lower.contains("accumulated depreciation") {
                accum_depr = -current_val.abs();
                has_ppe_component = true;
            } else if lower.contains("net ppe") || lower.contains("net property, plant") {
                report.position.net_ppe = round2(current_val);
                has_explicit_net_ppe = true;
            } else if code == "100-500"
                || lower.contains("transportation equipment")
                || lower.contains("storage facility")
                || lower.contains("office equipment")
                || lower.contains("property, plant")
            {
                ppe_sum += current_val.abs();
                has_ppe_component = true;
            } else if lower == "total assets"
                || (lower.contains("total assets")
                    && !lower.contains("current")
                    && !lower.contains("non-current")
                    && !lower.contains("noncurrent"))
            {
                report.position.total_assets = round2(current_val.abs());
            } else if code == "200-200" || lower.contains("donated capital") {
                report.position.donated_capital = round2(current_val);
            } else if code == "200-300"
                || code == "300-300"
                || lower.contains("membership equit")
            {
                report.position.membership_equities = round2(current_val);
            } else if code == "200-100" || lower.contains("accounts payable") {
                report.position.accounts_payable = round2(current_val.abs());
            } else if code == "300-100" || lower.contains("sbu capital") || lower.contains("cooperative equity") {
                report.position.sbu_capital = round2(current_val);
            } else if lower.contains("total equity and liabilities")
                || lower.contains("total liabilities and equity")
                || lower.contains("total liabilities & equity")
            {
                report.position.total_equity_and_liabilities = round2(current_val.abs());
            } else {
                matched = false;
            }

            if matched {
                bs_rows_count += 1;
            }
        }

        if !has_explicit_net_ppe && has_ppe_component {
            report.position.net_ppe = round2(ppe_sum + accum_depr);
        }
    } else {
        warnings.push("Sheet 'BS' was not found in the workbook.".to_string());
    }
    sheet_badges.push(SheetExtractionBadge {
        sheet: "BS".to_string(),
        found: bs_range.is_some(),
        rows_parsed: bs_rows_count,
    });

    // 4. Parse IS (Col B: Title, Col E: Current, Col F: Prior, Col G: To Date, Col H: Variance, Col K: Prev Balance, Col L: GL Code)
    let mut is_rows_count = 0usize;
    if let Some(ref range) = is_range {
        sheets_parsed.push("IS".to_string());
        let start_col = range.start().map(|(_, c)| c as usize).unwrap_or(0);
        for row in range.rows() {
            let title_b = cell_str(cell_at(row, 1, start_col));
            let gl_code = cell_str(cell_at(row, 11, start_col));
            if title_b.is_empty() && gl_code.is_empty() {
                continue;
            }

            let cur_opt = cell_num(cell_at(row, 4, start_col));
            let ytd_opt = cell_num(cell_at(row, 6, start_col));
            if cur_opt.is_none() && ytd_opt.is_none() {
                continue;
            }
            let current = cur_opt.unwrap_or(0.0);
            let to_date = ytd_opt.unwrap_or(current);
            let _prior = cell_num(cell_at(row, 5, start_col));
            let _var = cell_num(cell_at(row, 7, start_col));
            let _prev_bal = cell_num(cell_at(row, 10, start_col));

            // Cross-reference Col L against Current TB title to fix mislabeled rows (e.g. 400-107 PVM NEA Batch 2 - Grant Revenue)
            let tb_title = tb_titles_by_code.get(&gl_code).cloned().unwrap_or_default();
            let resolved_label = if !tb_title.is_empty() {
                tb_title.to_lowercase()
            } else {
                title_b.to_lowercase()
            };
            let raw_lower = title_b.to_lowercase();

            let abs_fig = PerformanceFigure {
                actual: round2(current.abs()),
                to_date: round2(to_date.abs()),
            };
            let signed_fig = PerformanceFigure {
                actual: round2(current),
                to_date: round2(to_date),
            };

            let mut matched = true;
            if gl_code == "400-102" || resolved_label.contains("load income") {
                report.performance.load_income = abs_fig;
            } else if gl_code == "400-104" || resolved_label.contains("processing fee") {
                report.performance.processing_fees = abs_fig;
            } else if gl_code == "400-107"
                || (resolved_label.contains("batch 2") && (resolved_label.contains("grant") || resolved_label.contains("revenue")))
            {
                report.performance.nea_batch2_grant = abs_fig;
            } else if gl_code == "400-106"
                || (resolved_label.contains("batch 1") && (resolved_label.contains("grant") || resolved_label.contains("revenue")))
            {
                report.performance.nea_batch1_grant = abs_fig;
            } else if raw_lower.contains("total revenue") || raw_lower == "total revenues" {
                report.performance.total_revenues = abs_fig;
            } else if gl_code == "500-102" || resolved_label.contains("depreciation") {
                report.performance.depreciation = abs_fig;
            } else if gl_code == "500-103" || resolved_label.contains("maintenance") {
                report.performance.maintenance = abs_fig;
            } else if gl_code == "500-105" || resolved_label.contains("salaries") {
                report.performance.salaries = abs_fig;
            } else if gl_code == "500-106" || resolved_label.contains("travel") {
                report.performance.travel = abs_fig;
            } else if resolved_label.contains("batch 1") && resolved_label.contains("expense") {
                report.performance.nea_batch1_expense = abs_fig;
            } else if resolved_label.contains("batch 2") && resolved_label.contains("expense") {
                report.performance.nea_batch2_expense = abs_fig;
            } else if raw_lower.contains("total operating") {
                report.performance.total_operating_expenses = abs_fig;
            } else if raw_lower.contains("gross margin") {
                report.performance.gross_margin = signed_fig;
            } else if gl_code == "500-203" || resolved_label.contains("miscellaneous") || resolved_label.contains("sundries") {
                report.performance.misc_expense = abs_fig;
            } else if gl_code == "500-204" || resolved_label.contains("honorarium") {
                report.performance.committee_honorarium = abs_fig;
            } else if gl_code == "500-205" || resolved_label.contains("bonus") || resolved_label.contains("incentive") {
                report.performance.bonuses_incentives = abs_fig;
            } else if gl_code == "500-206" || resolved_label.contains("office suppl") {
                report.performance.office_supplies = abs_fig;
            } else if raw_lower.contains("total gen") || raw_lower.contains("general & admin") || raw_lower.contains("general and admin") {
                report.performance.total_gen_admin_expenses = abs_fig;
            } else if raw_lower.contains("net margin") || raw_lower.contains("net surplus") {
                report.performance.net_margin = signed_fig;
            } else {
                matched = false;
            }

            if matched {
                is_rows_count += 1;
            }
        }

        // Subtotal fallback only when explicit IS total rows were blank/zero
        let p = &mut report.performance;
        if p.total_revenues.actual.abs() < 0.001 && p.total_revenues.to_date.abs() < 0.001 {
            p.total_revenues = PerformanceFigure {
                actual: round2(p.load_income.actual + p.processing_fees.actual + p.nea_batch1_grant.actual + p.nea_batch2_grant.actual),
                to_date: round2(p.load_income.to_date + p.processing_fees.to_date + p.nea_batch1_grant.to_date + p.nea_batch2_grant.to_date),
            };
        }
        if p.total_operating_expenses.actual.abs() < 0.001 && p.total_operating_expenses.to_date.abs() < 0.001 {
            p.total_operating_expenses = PerformanceFigure {
                actual: round2(p.depreciation.actual + p.maintenance.actual + p.salaries.actual + p.travel.actual + p.nea_batch1_expense.actual + p.nea_batch2_expense.actual),
                to_date: round2(p.depreciation.to_date + p.maintenance.to_date + p.salaries.to_date + p.travel.to_date + p.nea_batch1_expense.to_date + p.nea_batch2_expense.to_date),
            };
        }
        if p.gross_margin.actual.abs() < 0.001 && p.gross_margin.to_date.abs() < 0.001 {
            p.gross_margin = PerformanceFigure {
                actual: round2(p.total_revenues.actual - p.total_operating_expenses.actual),
                to_date: round2(p.total_revenues.to_date - p.total_operating_expenses.to_date),
            };
        }
        if p.total_gen_admin_expenses.actual.abs() < 0.001 && p.total_gen_admin_expenses.to_date.abs() < 0.001 {
            p.total_gen_admin_expenses = PerformanceFigure {
                actual: round2(p.misc_expense.actual + p.committee_honorarium.actual + p.bonuses_incentives.actual + p.office_supplies.actual),
                to_date: round2(p.misc_expense.to_date + p.committee_honorarium.to_date + p.bonuses_incentives.to_date + p.office_supplies.to_date),
            };
        }
        if p.net_margin.actual.abs() < 0.001 && p.net_margin.to_date.abs() < 0.001 {
            p.net_margin = PerformanceFigure {
                actual: round2(p.gross_margin.actual - p.total_gen_admin_expenses.actual),
                to_date: round2(p.gross_margin.to_date - p.total_gen_admin_expenses.to_date),
            };
        }
    } else {
        warnings.push("Sheet 'IS' was not found in the workbook.".to_string());
    }
    sheet_badges.push(SheetExtractionBadge {
        sheet: "IS".to_string(),
        found: is_range.is_some(),
        rows_parsed: is_rows_count,
    });

    // 5. Parse CF (Col A: Line Item, Col B: COB, Col C: Actual, Col D: To Date, Col E: Excess, Col F: Rate, Col G: Prior To Date)
    let mut cf_rows_count = 0usize;
    if let Some(ref range) = cf_range {
        sheets_parsed.push("CF".to_string());
        let start_col = range.start().map(|(_, c)| c as usize).unwrap_or(0);
        let mut active_section = "INFLOWS";

        for row in range.rows() {
            let label = cell_str(cell_at(row, 0, start_col));
            if label.is_empty() {
                continue;
            }
            let upper = label.to_uppercase();
            if upper == "INFLOWS" || upper.contains("CASH RECEIPTS") || upper == "RECEIPTS" {
                active_section = "INFLOWS";
                continue;
            }
            if upper == "OUTFLOWS" || upper.contains("CASH DISBURSEMENTS") {
                active_section = "OUTFLOWS";
                continue;
            }

            let cob = cell_num(cell_at(row, 1, start_col));
            let actual = cell_num(cell_at(row, 2, start_col));
            let to_date = cell_num(cell_at(row, 3, start_col));
            let excess = cell_num(cell_at(row, 4, start_col));
            let rate = cell_num(cell_at(row, 5, start_col));
            let prior_to_date = cell_num(cell_at(row, 6, start_col));

            if cob.is_none() && actual.is_none() && to_date.is_none() && excess.is_none() {
                continue;
            }

            let is_summary = is_cf_summary_row(&label);
            let section = if is_summary {
                "SUMMARY"
            } else {
                active_section
            };

            let category = if section == "SUMMARY" {
                "Summary"
            } else if section == "INFLOWS" {
                "Receipts"
            } else {
                classify_cf_outflow_category(&label)
            };

            let cob_val = round2(cob.unwrap_or(0.0));
            let actual_val = round2(actual.unwrap_or(0.0));
            let to_date_val = round2(to_date.unwrap_or(actual_val));
            let excess_val = round2(excess.unwrap_or(cob_val - to_date_val));
            let utilization_rate = if cob_val.abs() > 0.01 {
                ((to_date_val / cob_val) * 1000.0).round() / 10.0
            } else if let Some(r) = rate {
                if r.abs() <= 2.5 {
                    (r * 1000.0).round() / 10.0
                } else {
                    (r * 10.0).round() / 10.0
                }
            } else {
                0.0
            };

            report.cash_flow_items.push(CashFlowLine {
                category: category.to_string(),
                section: Some(section.to_string()),
                label,
                cob_budget: cob_val,
                actual: actual_val,
                to_date: to_date_val,
                excess: excess_val,
                utilization_rate,
                prior_to_date: prior_to_date.map(round2),
            });
            cf_rows_count += 1;
        }
    } else {
        warnings.push("Sheet 'CF' was not found in the workbook.".to_string());
    }
    sheet_badges.push(SheetExtractionBadge {
        sheet: "CF".to_string(),
        found: cf_range.is_some(),
        rows_parsed: cf_rows_count,
    });

    Ok(ParsedWorkbookOutcome {
        report,
        sheets_parsed,
        sheet_badges,
        warnings,
    })
}

pub struct ParsedAccountStatusWorkbook {
    pub sheet_name: String,
    pub rows: Vec<AccountStatusImportRow>,
    pub summary_counts: AccountStatusSummaryCounts,
    pub warnings: Vec<String>,
}

pub fn normalize_account_status(raw: &str) -> Option<&'static str> {
    let cleaned = raw
        .trim()
        .to_uppercase()
        .replace(['_', '-'], " ")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    match cleaned.as_str() {
        "ACTIVE" => Some("ACTIVE"),
        "EXPIRED" => Some("EXPIRED"),
        "DORMANT" => Some("DORMANT"),
        "NEVER LOADED" | "NEVERLOADED" => Some("NEVER LOADED"),
        _ => None,
    }
}

pub fn compute_account_status_summary_from_statuses<'a, I>(statuses: I) -> AccountStatusSummaryCounts
where
    I: IntoIterator<Item = &'a str>,
{
    let mut counts = AccountStatusSummaryCounts::default();
    for status in statuses {
        counts.total += 1;
        match status {
            "ACTIVE" => counts.active += 1,
            "EXPIRED" => counts.expired += 1,
            "DORMANT" => counts.dormant += 1,
            "NEVER LOADED" => counts.never_loaded += 1,
            _ => {}
        }
    }
    counts
}

fn cell_opt_string(cell: Option<&Data>) -> Option<String> {
    let s = cell_str(cell);
    let trimmed = s.trim();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed.to_string())
    }
}

fn cell_date_opt(cell: Option<&Data>) -> Option<String> {
    match cell {
        Some(Data::DateTime(dt)) => excel_serial_to_ymd(dt.as_f64()),
        Some(Data::Float(f)) => {
            if let Some(ymd) = excel_serial_to_ymd(*f) {
                Some(ymd)
            } else {
                cell_opt_string(cell)
            }
        }
        Some(Data::Int(i)) => {
            if let Some(ymd) = excel_serial_to_ymd(*i as f64) {
                Some(ymd)
            } else {
                Some(i.to_string())
            }
        }
        Some(Data::DateTimeIso(s)) => {
            let trimmed = s.trim();
            if trimmed.is_empty() {
                None
            } else {
                Some(trimmed.split('T').next().unwrap_or(trimmed).to_string())
            }
        }
        Some(Data::String(s)) => {
            let trimmed = sanitize_excel_text(s);
            if trimmed.is_empty() || trimmed.eq_ignore_ascii_case("null") || trimmed == "-" || trimmed == "—" {
                return None;
            }
            let date_part = trimmed.split(['T', ' ']).next().unwrap_or(&trimmed);
            for fmt in ["%Y-%m-%d", "%m/%d/%Y", "%Y/%m/%d", "%m-%d-%Y"] {
                if let Ok(d) = NaiveDate::parse_from_str(date_part, fmt) {
                    return Some(d.format("%Y-%m-%d").to_string());
                }
            }
            Some(trimmed)
        }
        _ => None,
    }
}

fn normalize_header_key(raw: &str) -> String {
    raw.chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .flat_map(|c| c.to_lowercase())
        .collect()
}

struct AccountStatusColMap {
    header_row_idx: usize,
    user_code: usize,
    user_name: Option<usize>,
    address: Option<usize>,
    account_status: usize,
    last_payment_date: Option<usize>,
    expiration_date: Option<usize>,
    total_load_days: Option<usize>,
    payment_count: Option<usize>,
    days_since_last_payment: Option<usize>,
}

fn detect_account_status_columns(range: &calamine::Range<Data>) -> Option<AccountStatusColMap> {
    let max_scan = range.rows().take(15);
    for (row_idx, row) in max_scan.enumerate() {
        let mut user_code = None;
        let mut user_name = None;
        let mut address = None;
        let mut account_status = None;
        let mut last_payment_date = None;
        let mut expiration_date = None;
        let mut total_load_days = None;
        let mut payment_count = None;
        let mut days_since_last_payment = None;

        for (col_idx, cell) in row.iter().enumerate() {
            let key = normalize_header_key(&cell_str(Some(cell)));
            match key.as_str() {
                "usercode" => user_code = Some(col_idx),
                "username" => user_name = Some(col_idx),
                "address" => address = Some(col_idx),
                "accountstatus" | "status" => account_status = Some(col_idx),
                "lastpaymentdate" => last_payment_date = Some(col_idx),
                "expirationdate" => expiration_date = Some(col_idx),
                "totalloaddays" => total_load_days = Some(col_idx),
                "paymentcount" => payment_count = Some(col_idx),
                "dayssincelastpayment" => days_since_last_payment = Some(col_idx),
                _ => {}
            }
        }

        if let (Some(uc), Some(st)) = (user_code, account_status) {
            return Some(AccountStatusColMap {
                header_row_idx: row_idx,
                user_code: uc,
                user_name,
                address,
                account_status: st,
                last_payment_date,
                expiration_date,
                total_load_days,
                payment_count,
                days_since_last_payment,
            });
        }
    }
    None
}

pub fn parse_account_status_workbook(
    bytes: &[u8],
    filename: &str,
) -> Result<ParsedAccountStatusWorkbook, String> {
    let clean_name = sanitize_upload_filename(filename, "account_status.xlsx");
    validate_excel_bytes(bytes, true)?;

    let mut workbook = open_workbook_auto_from_rs(Cursor::new(bytes)).map_err(|e| {
        eprintln!(
            "[excel_parser] calamine failed to open account status workbook '{}': {}",
            clean_name, e
        );
        format!(
            "Unable to open '{}' as a valid Excel workbook (.xlsx / .xls).",
            clean_name
        )
    })?;

    let sheet_names = workbook.sheet_names().to_vec();
    if sheet_names.is_empty() {
        return Err("The uploaded Excel workbook contains no worksheets.".to_string());
    }

    // Prefer exact/case-insensitive 'vw_account_status' sheet, else first sheet matching schema headers
    let preferred_sheet = find_sheet_name(&sheet_names, "vw_account_status");
    let mut candidate_order: Vec<String> = Vec::new();
    if let Some(ref pref) = preferred_sheet {
        candidate_order.push(pref.clone());
    }
    for name in &sheet_names {
        if preferred_sheet.as_ref() != Some(name) {
            candidate_order.push(name.clone());
        }
    }

    let mut chosen: Option<(String, calamine::Range<Data>, AccountStatusColMap)> = None;
    for name in candidate_order {
        if let Ok(range) = workbook.worksheet_range(&name) {
            if let Some(cols) = detect_account_status_columns(&range) {
                chosen = Some((name, range, cols));
                break;
            }
        }
    }

    let Some((sheet_name, range, cols)) = chosen else {
        return Err(
            "Could not find a worksheet matching the vw_account_status schema (required columns: UserCode, AccountStatus)."
                .to_string(),
        );
    };

    ensure_sheet_row_limit(Some(&range), &sheet_name)?;

    let mut warnings: Vec<String> = Vec::new();
    if !sheet_name.eq_ignore_ascii_case("vw_account_status") {
        warnings.push(format!(
            "Sheet 'vw_account_status' was not found; parsed matching columns from '{}'.",
            sheet_name
        ));
    }

    let mut rows: Vec<AccountStatusImportRow> = Vec::new();
    let mut index_by_code: HashMap<String, usize> = HashMap::new();
    let mut duplicate_count: usize = 0;
    let mut invalid_status_count: usize = 0;

    for row in range.rows().skip(cols.header_row_idx + 1) {
        let user_code = cell_str(row.get(cols.user_code)).trim().to_string();
        if user_code.is_empty() {
            continue;
        }

        let raw_status = cell_str(row.get(cols.account_status));
        let Some(normalized_status) = normalize_account_status(&raw_status) else {
            invalid_status_count += 1;
            continue;
        };

        let parsed_row = AccountStatusImportRow {
            user_code: user_code.clone(),
            user_name: cols.user_name.and_then(|c| cell_opt_string(row.get(c))),
            address: cols.address.and_then(|c| cell_opt_string(row.get(c))),
            account_status: normalized_status.to_string(),
            last_payment_date: cols.last_payment_date.and_then(|c| cell_date_opt(row.get(c))),
            expiration_date: cols.expiration_date.and_then(|c| cell_date_opt(row.get(c))),
            total_load_days: cols.total_load_days.and_then(|c| cell_num(row.get(c))),
            payment_count: cols.payment_count.and_then(|c| cell_num(row.get(c))),
            days_since_last_payment: cols.days_since_last_payment.and_then(|c| cell_num(row.get(c))),
        };

        let key = user_code.to_ascii_uppercase();
        if let Some(&existing_idx) = index_by_code.get(&key) {
            duplicate_count += 1;
            rows[existing_idx] = parsed_row;
        } else {
            index_by_code.insert(key, rows.len());
            rows.push(parsed_row);
        }
    }

    if invalid_status_count > 0 {
        warnings.push(format!(
            "Skipped {} row(s) with unrecognized AccountStatus values (expected ACTIVE, EXPIRED, DORMANT, or NEVER LOADED).",
            invalid_status_count
        ));
    }
    if duplicate_count > 0 {
        warnings.push(format!(
            "Merged {} duplicate UserCode row(s) within the workbook (kept latest row per UserCode).",
            duplicate_count
        ));
    }

    if rows.is_empty() {
        return Err(format!(
            "Worksheet '{}' had no valid account rows with UserCode and recognized AccountStatus.",
            sheet_name
        ));
    }

    let summary_counts = compute_account_status_summary_from_statuses(
        rows.iter().map(|r| r.account_status.as_str()),
    );

    Ok(ParsedAccountStatusWorkbook {
        sheet_name,
        rows,
        summary_counts,
        warnings,
    })
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    fn crc32(data: &[u8]) -> u32 {
        let mut crc: u32 = 0xFFFF_FFFF;
        for &b in data {
            crc ^= b as u32;
            for _ in 0..8 {
                let mask = (crc & 1).wrapping_neg();
                crc = (crc >> 1) ^ (0xEDB8_8320 & mask);
            }
        }
        !crc
    }

    fn build_stored_zip(entries: &[(&str, &[u8])]) -> Vec<u8> {
        let mut out = Vec::new();
        let mut central = Vec::new();

        for &(name, data) in entries {
            let offset = out.len() as u32;
            let crc = crc32(data);
            let len = data.len() as u32;
            let name_bytes = name.as_bytes();
            let name_len = name_bytes.len() as u16;

            // Local file header
            out.extend_from_slice(&0x0403_4b50u32.to_le_bytes());
            out.extend_from_slice(&20u16.to_le_bytes()); // version
            out.extend_from_slice(&0u16.to_le_bytes()); // flags
            out.extend_from_slice(&0u16.to_le_bytes()); // stored
            out.extend_from_slice(&0u16.to_le_bytes()); // mod time
            out.extend_from_slice(&0u16.to_le_bytes()); // mod date
            out.extend_from_slice(&crc.to_le_bytes());
            out.extend_from_slice(&len.to_le_bytes());
            out.extend_from_slice(&len.to_le_bytes());
            out.extend_from_slice(&name_len.to_le_bytes());
            out.extend_from_slice(&0u16.to_le_bytes());
            out.extend_from_slice(name_bytes);
            out.extend_from_slice(data);

            // Central directory header
            central.extend_from_slice(&0x0201_4b50u32.to_le_bytes());
            central.extend_from_slice(&20u16.to_le_bytes()); // version made by
            central.extend_from_slice(&20u16.to_le_bytes()); // version needed
            central.extend_from_slice(&0u16.to_le_bytes()); // flags
            central.extend_from_slice(&0u16.to_le_bytes()); // compression
            central.extend_from_slice(&0u16.to_le_bytes()); // mod time
            central.extend_from_slice(&0u16.to_le_bytes()); // mod date
            central.extend_from_slice(&crc.to_le_bytes());
            central.extend_from_slice(&len.to_le_bytes());
            central.extend_from_slice(&len.to_le_bytes());
            central.extend_from_slice(&name_len.to_le_bytes());
            central.extend_from_slice(&0u16.to_le_bytes());
            central.extend_from_slice(&0u16.to_le_bytes());
            central.extend_from_slice(&0u16.to_le_bytes());
            central.extend_from_slice(&0u16.to_le_bytes());
            central.extend_from_slice(&0u32.to_le_bytes());
            central.extend_from_slice(&offset.to_le_bytes());
            central.extend_from_slice(name_bytes);
        }

        let cd_offset = out.len() as u32;
        let cd_size = central.len() as u32;
        out.extend_from_slice(&central);

        // End of central directory
        let count = entries.len() as u16;
        out.extend_from_slice(&0x0605_4b50u32.to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes());
        out.extend_from_slice(&count.to_le_bytes());
        out.extend_from_slice(&count.to_le_bytes());
        out.extend_from_slice(&cd_size.to_le_bytes());
        out.extend_from_slice(&cd_offset.to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes());
        out
    }

    fn xml_escape(s: &str) -> String {
        s.replace('&', "&amp;")
            .replace('<', "&lt;")
            .replace('>', "&gt;")
    }

    fn col_letter(idx: usize) -> String {
        let mut n = idx;
        let mut res = String::new();
        loop {
            res.insert(0, (b'A' + (n % 26) as u8) as char);
            if n < 26 {
                break;
            }
            n = (n / 26) - 1;
        }
        res
    }

    #[derive(Clone)]
    enum CellVal {
        Str(String),
        Num(f64),
    }

    fn build_sheet_xml(rows: &[(usize, Vec<(usize, CellVal)>)]) -> String {
        let mut s = String::from(
            r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>"#,
        );
        for (r_idx, cells) in rows {
            let r_num = r_idx + 1;
            s.push_str(&format!(r#"<row r="{}">"#, r_num));
            for (c_idx, val) in cells {
                let coord = format!("{}{}", col_letter(*c_idx), r_num);
                match val {
                    CellVal::Str(txt) => {
                        s.push_str(&format!(
                            r#"<c r="{}" t="inlineStr"><is><t>{}</t></is></c>"#,
                            coord,
                            xml_escape(txt)
                        ));
                    }
                    CellVal::Num(n) => {
                        s.push_str(&format!(r#"<c r="{}"><v>{}</v></c>"#, coord, n));
                    }
                }
            }
            s.push_str("</row>");
        }
        s.push_str("</sheetData></worksheet>");
        s
    }

    pub(crate) fn build_sample_sbu_xlsx() -> Vec<u8> {
        let content_types = br#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet4.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet5.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet6.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet7.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>"#;

        let root_rels = br#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>"#;

        let workbook_xml = br#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Current TB" sheetId="1" r:id="rId1"/>
    <sheet name="Previous TB" sheetId="2" r:id="rId2"/>
    <sheet name="BS" sheetId="3" r:id="rId3"/>
    <sheet name="IS" sheetId="4" r:id="rId4"/>
    <sheet name="CF" sheetId="5" r:id="rId5"/>
    <sheet name="Cash Tran" sheetId="6" r:id="rId6"/>
    <sheet name="Sheet6" sheetId="7" r:id="rId7"/>
  </sheets>
</workbook>"#;

        let workbook_rels = br#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet4.xml"/>
  <Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet5.xml"/>
  <Relationship Id="rId6" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet6.xml"/>
  <Relationship Id="rId7" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet7.xml"/>
</Relationships>"#;

        let tb_xml = build_sheet_xml(&[
            (0, vec![(0, CellVal::Str("100-200".into())), (1, CellVal::Str("Cash and Cash Equivalents".into())), (3, CellVal::Num(500000.0)), (4, CellVal::Num(450000.0)), (5, CellVal::Num(50000.0))]),
            (1, vec![(0, CellVal::Str("100-303".into())), (1, CellVal::Str("Sto. NiÃ±o AR".into())), (2, CellVal::Str("100-300".into())), (3, CellVal::Num(120000.0)), (4, CellVal::Num(100000.0)), (5, CellVal::Num(20000.0))]),
            (2, vec![(0, CellVal::Str("400-107".into())), (1, CellVal::Str("PVM NEA Batch 2 - Grant Revenue".into())), (3, CellVal::Num(75000.0)), (4, CellVal::Num(75000.0)), (5, CellVal::Num(0.0))]),
        ]);

        let prev_tb_xml = build_sheet_xml(&[
            (0, vec![(0, CellVal::Str("999-999".into())), (1, CellVal::Str("Ignored Previous TB".into())), (3, CellVal::Num(999.0))]),
        ]);

        let bs_xml = build_sheet_xml(&[
            (7, vec![(9, CellVal::Str("December 31, 2025".into()))]), // BS!J8
            (10, vec![(0, CellVal::Str("100-200".into())), (2, CellVal::Str("Cash and Cash Equivalents".into())), (9, CellVal::Num(500000.0)), (10, CellVal::Num(450000.0)), (11, CellVal::Num(50000.0))]),
            (11, vec![(0, CellVal::Str("100-300".into())), (2, CellVal::Str("Trade and Other Receivables".into())), (9, CellVal::Num(120000.0))]),
            (12, vec![(0, CellVal::Str("100-900".into())), (2, CellVal::Str("Other current Assets".into())), (9, CellVal::Num(5200.0))]),
            (13, vec![(0, CellVal::Str("100-500".into())), (2, CellVal::Str("Property, Plant and Equipment".into())), (9, CellVal::Num(200000.0))]),
            (25, vec![(1, CellVal::Str("TOTAL ASSETS".into())), (9, CellVal::Num(825200.0)), (10, CellVal::Num(750000.0))]),
            (28, vec![(0, CellVal::Str("200-100".into())), (2, CellVal::Str("Accounts Payable".into())), (9, CellVal::Num(220000.0))]),
            (29, vec![(0, CellVal::Str("200-200".into())), (2, CellVal::Str("Donated Capital".into())), (9, CellVal::Num(1000.0))]),
            (30, vec![(0, CellVal::Str("200-300".into())), (2, CellVal::Str("Membership Equities".into())), (9, CellVal::Num(40.0))]),
            (31, vec![(0, CellVal::Str("300-100".into())), (2, CellVal::Str("SBU Capital".into())), (9, CellVal::Num(604160.0))]),
            (36, vec![(1, CellVal::Str("TOTAL EQUITY AND LIABILITIES".into())), (9, CellVal::Num(825200.0)), (10, CellVal::Num(750000.0))]),
            (43, vec![(0, CellVal::Str("Prepared by:".into())), (3, CellVal::Str("Noted by:".into())), (6, CellVal::Str("Approved by:".into()))]),
            (44, vec![(0, CellVal::Str("Juan Dela Cruz".into())), (3, CellVal::Str("Maria Santos".into())), (6, CellVal::Str("Engr. Jerry Morastil".into()))]),
        ]);

        let is_xml = build_sheet_xml(&[
            (8, vec![(4, CellVal::Str("For the Month Ended December 2025".into()))]), // IS!E9
            (10, vec![(1, CellVal::Str("Load Income".into())), (4, CellVal::Num(100000.0)), (6, CellVal::Num(900000.0)), (11, CellVal::Str("400-102".into()))]),
            // Mislabeled Batch 1 text in Col B, but Col L has 400-107 which maps to PVM NEA Batch 2 - Grant Revenue in Current TB!
            (11, vec![(1, CellVal::Str("PVM NEA Batch 1 - Grant Revenue".into())), (4, CellVal::Num(75000.0)), (6, CellVal::Num(75000.0)), (11, CellVal::Str("400-107".into()))]),
            (12, vec![(1, CellVal::Str("Salaries and Wages".into())), (4, CellVal::Num(25000.0)), (6, CellVal::Num(225000.0)), (11, CellVal::Str("500-105".into()))]),
        ]);

        let cf_xml = build_sheet_xml(&[
            (4, vec![(0, CellVal::Str("INFLOWS".into()))]),
            (5, vec![(0, CellVal::Str("Collection from Load Sales".into())), (1, CellVal::Num(1000000.0)), (2, CellVal::Num(100000.0)), (3, CellVal::Num(900000.0)), (4, CellVal::Num(100000.0)), (5, CellVal::Num(0.9)), (6, CellVal::Num(800000.0))]),
            (6, vec![(0, CellVal::Str("OUTFLOWS".into()))]),
            (7, vec![(0, CellVal::Str("SSS/PHIC/Pag-ibig Contributions".into())), (1, CellVal::Num(50000.0)), (2, CellVal::Num(4000.0)), (3, CellVal::Num(40000.0)), (4, CellVal::Num(10000.0)), (5, CellVal::Num(0.8)), (6, CellVal::Num(36000.0))]),
            (8, vec![(0, CellVal::Str("CASH BALANCE, END".into())), (1, CellVal::Num(0.0)), (2, CellVal::Num(500000.0)), (3, CellVal::Num(500000.0))]),
        ]);

        let cash_tran_xml = build_sheet_xml(&[(0, vec![(0, CellVal::Str("Ignored".into()))])]);
        let sheet6_xml = build_sheet_xml(&[(0, vec![(0, CellVal::Str("Ignored".into()))])]);

        build_stored_zip(&[
            ("[Content_Types].xml", content_types),
            ("_rels/.rels", root_rels),
            ("xl/workbook.xml", workbook_xml),
            ("xl/_rels/workbook.xml.rels", workbook_rels),
            ("xl/worksheets/sheet1.xml", tb_xml.as_bytes()),
            ("xl/worksheets/sheet2.xml", prev_tb_xml.as_bytes()),
            ("xl/worksheets/sheet3.xml", bs_xml.as_bytes()),
            ("xl/worksheets/sheet4.xml", is_xml.as_bytes()),
            ("xl/worksheets/sheet5.xml", cf_xml.as_bytes()),
            ("xl/worksheets/sheet6.xml", cash_tran_xml.as_bytes()),
            ("xl/worksheets/sheet7.xml", sheet6_xml.as_bytes()),
        ])
    }

    #[test]
    fn parses_sbu_xlsx_sheets_and_ignores_unused_sheets() {
        let bytes = build_sample_sbu_xlsx();
        let outcome = parse_sbu_excel_workbook(&bytes, "random_upload.xlsx").expect("valid xlsx");

        assert_eq!(outcome.report.period, "2025-12");
        assert_eq!(outcome.report.label, "December 2025");
        assert_eq!(
            outcome.sheets_parsed,
            vec!["Current TB", "BS", "IS", "CF"]
        );

        // Current TB mojibake fix + ignored Previous TB
        assert_eq!(outcome.report.subsidiary_ledgers.len(), 3);
        let sto_nino = outcome
            .report
            .subsidiary_ledgers
            .iter()
            .find(|a| a.code == "100-303")
            .unwrap();
        assert_eq!(sto_nino.title, "Sto. Niño AR");
        assert_eq!(sto_nino.parent_code.as_deref(), Some("100-300"));
        assert_eq!(sto_nino.group, "Barangay AR");

        // IS Col L 400-107 cross-referenced to Current TB maps to nea_batch2_grant even when Col B said Batch 1
        assert!((outcome.report.performance.nea_batch2_grant.actual - 75000.0).abs() < 0.01);
        assert!((outcome.report.performance.total_revenues.actual - 175000.0).abs() < 0.01);

        // BS Column B TOTAL ASSETS / TOTAL EQUITY AND LIABILITIES + 100-900, 200-300, 200-200
        assert!((outcome.report.position.other_current_assets - 5200.0).abs() < 0.01);
        assert!((outcome.report.position.membership_equities - 40.0).abs() < 0.01);
        assert!((outcome.report.position.donated_capital - 1000.0).abs() < 0.01);
        assert!((outcome.report.position.total_assets - 825200.0).abs() < 0.01);
        assert!((outcome.report.position.total_equity_and_liabilities - 825200.0).abs() < 0.01);

        // BS Rows 44-45 signatories
        assert_eq!(outcome.report.signatories.prepared_by, "Juan Dela Cruz");
        assert_eq!(outcome.report.signatories.noted_by, "Maria Santos");
        assert_eq!(outcome.report.signatories.approved_by, "Engr. Jerry Morastil");

        // CF INFLOWS, OUTFLOWS category & SUMMARY + Prior To Date
        assert_eq!(outcome.report.cash_flow_items.len(), 3);
        assert_eq!(outcome.report.cash_flow_items[0].section.as_deref(), Some("INFLOWS"));
        assert_eq!(outcome.report.cash_flow_items[0].prior_to_date, Some(800000.0));
        assert_eq!(outcome.report.cash_flow_items[1].category, "Operating");
        assert_eq!(outcome.report.cash_flow_items[2].section.as_deref(), Some("SUMMARY"));
    }

    pub(crate) fn build_sample_account_status_xlsx() -> Vec<u8> {
        let content_types = br#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>"#;

        let root_rels = br#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>"#;

        let workbook_xml = br#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="vw_account_status" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>"#;

        let workbook_rels = br#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>"#;

        let sheet_xml = build_sheet_xml(&[
            (
                0,
                vec![
                    (0, CellVal::Str("UserCode".into())),
                    (1, CellVal::Str("UserName".into())),
                    (2, CellVal::Str("ADDRESS".into())),
                    (3, CellVal::Str("AccountStatus".into())),
                    (4, CellVal::Str("LastPaymentDate".into())),
                    (5, CellVal::Str("ExpirationDate".into())),
                    (6, CellVal::Str("TotalLoadDays".into())),
                    (7, CellVal::Str("PaymentCount".into())),
                    (8, CellVal::Str("DaysSinceLastPayment".into())),
                ],
            ),
            (
                1,
                vec![
                    (0, CellVal::Str("0204FBB0".into())),
                    (1, CellVal::Str("Juan Dela Cruz".into())),
                    (2, CellVal::Str("Brgy. Goma, Digos City".into())),
                    (3, CellVal::Str("ACTIVE".into())),
                    (4, CellVal::Str("2026-11-01".into())),
                    (5, CellVal::Str("2026-12-01".into())),
                    (6, CellVal::Num(120.0)),
                    (7, CellVal::Num(4.0)),
                    (8, CellVal::Num(17.0)),
                ],
            ),
            (
                2,
                vec![
                    (0, CellVal::Str("0204FBB1".into())),
                    (1, CellVal::Str("".into())),
                    (2, CellVal::Str("   ".into())),
                    (3, CellVal::Str("DORMANT".into())),
                    (4, CellVal::Num(45900.0)),
                    (6, CellVal::Num(30.0)),
                    (7, CellVal::Num(1.0)),
                    (8, CellVal::Num(95.0)),
                ],
            ),
            (
                3,
                vec![
                    (0, CellVal::Str("0204FBB2".into())),
                    (1, CellVal::Str("Maria Santos".into())),
                    (2, CellVal::Str("Matanao, Davao del Sur".into())),
                    (3, CellVal::Str("EXPIRED".into())),
                ],
            ),
            (
                4,
                vec![
                    (0, CellVal::Str("0204FBB3".into())),
                    (1, CellVal::Str("Pedro Reyes".into())),
                    (2, CellVal::Str("Bansalan".into())),
                    (3, CellVal::Str("never loaded".into())),
                ],
            ),
        ]);

        build_stored_zip(&[
            ("[Content_Types].xml", content_types),
            ("_rels/.rels", root_rels),
            ("xl/workbook.xml", workbook_xml),
            ("xl/_rels/workbook.xml.rels", workbook_rels),
            ("xl/worksheets/sheet1.xml", sheet_xml.as_bytes()),
        ])
    }

    #[test]
    fn parses_vw_account_status_xlsx_with_telemetry_and_null_fallbacks() {
        let bytes = build_sample_account_status_xlsx();
        let parsed = parse_account_status_workbook(&bytes, "vw_account_status.xlsx")
            .expect("valid vw_account_status.xlsx");

        assert_eq!(parsed.sheet_name, "vw_account_status");
        assert_eq!(parsed.rows.len(), 4);
        assert_eq!(parsed.summary_counts.total, 4);
        assert_eq!(parsed.summary_counts.active, 1);
        assert_eq!(parsed.summary_counts.dormant, 1);
        assert_eq!(parsed.summary_counts.expired, 1);
        assert_eq!(parsed.summary_counts.never_loaded, 1);

        assert_eq!(parsed.rows[0].user_code, "0204FBB0");
        assert_eq!(parsed.rows[0].user_name.as_deref(), Some("Juan Dela Cruz"));
        assert_eq!(parsed.rows[0].total_load_days, Some(120.0));
        assert_eq!(parsed.rows[0].payment_count, Some(4.0));
        assert_eq!(parsed.rows[0].days_since_last_payment, Some(17.0));

        assert_eq!(parsed.rows[1].user_code, "0204FBB1");
        assert_eq!(parsed.rows[1].user_name, None);
        assert_eq!(parsed.rows[1].address, None);
        assert_eq!(parsed.rows[1].account_status, "DORMANT");
        assert!(parsed.rows[1].last_payment_date.is_some());

        assert_eq!(parsed.rows[3].account_status, "NEVER LOADED");
    }

    #[test]
    fn sanitize_upload_filename_strips_paths_control_chars_and_caps_length() {
        assert_eq!(
            sanitize_upload_filename("../../etc/passwd\\evil\n\r\tname.xlsx", "fallback.xlsx"),
            "evilname.xlsx"
        );
        assert_eq!(
            sanitize_upload_filename("C:\\Users\\test\\report.xlsx", "fallback.xlsx"),
            "report.xlsx"
        );
        let long = format!("{}.xlsx", "a".repeat(200));
        let cleaned = sanitize_upload_filename(&long, "fallback.xlsx");
        assert_eq!(cleaned.chars().count(), 128);
        assert_eq!(sanitize_upload_filename("../..", "fallback.xlsx"), "fallback.xlsx");
    }

    #[test]
    fn validate_excel_bytes_rejects_invalid_magic_and_oversized_zip_cd() {
        let err = validate_excel_bytes(b"not an excel file", true).unwrap_err();
        assert!(err.contains("not a valid"));

        // Build a minimal stored ZIP then tamper its central directory uncompressed size > 50 MB
        let mut zip_bytes = build_stored_zip(&[("xl/workbook.xml", b"<workbook/>")]);
        // Find central directory header (PK\x01\x02) and overwrite uncompressed size at offset + 24
        let cd_pos = zip_bytes
            .windows(4)
            .position(|w| w == [0x50, 0x4b, 0x01, 0x02])
            .expect("central directory header");
        let inflated: u32 = (MAX_EXCEL_UNCOMPRESSED_BYTES as u32) + 1024;
        zip_bytes[cd_pos + 24..cd_pos + 28].copy_from_slice(&inflated.to_le_bytes());

        let bomb_err = validate_excel_bytes(&zip_bytes, false).unwrap_err();
        assert!(bomb_err.contains("50 MB uncompressed"));
    }

    #[test]
    fn ensure_sheet_row_limit_rejects_over_limit() {
        let empty = calamine::Range::<Data>::new((0, 0), (MAX_EXCEL_ROWS as u32, 0));
        let err = ensure_sheet_row_limit(Some(&empty), "Current TB").unwrap_err();
        assert!(err.contains("50000"));
    }
}
