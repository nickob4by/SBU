use crate::models::{AccountStatusRecord, AccountStatusSummaryCounts};
use chrono::Local;
use rust_xlsxwriter::{Color, Format, FormatAlign, FormatBorder, Workbook, Worksheet};
use std::collections::HashMap;

const BRAND_TEAL: u32 = 0x006784;
const WHITE: u32 = 0xFFFFFF;
const SLATE_TEXT: u32 = 0x0F172A;
const SLATE_MUTED: u32 = 0x475569;
const SLATE_BORDER: u32 = 0xCBD5E1;
const ZEBRA_BG: u32 = 0xF8FAFC;
const TOTAL_BG: u32 = 0xE2E8F0;

const TEAL_DARK: u32 = 0x0F766E;
const TEAL_BADGE_BG: u32 = 0xCCFBF1;
const AMBER_DARK: u32 = 0xB45309;
const AMBER_BADGE_BG: u32 = 0xFEF3C7;
const ROSE_DARK: u32 = 0xBE123C;
const ROSE_BADGE_BG: u32 = 0xFFE4E6;
const SLATE_BADGE_TEXT: u32 = 0x334155;
const SLATE_BADGE_BG: u32 = 0xF1F5F9;
const SKY_DARK: u32 = 0x0369A1;
const SKY_BADGE_BG: u32 = 0xE0F2FE;

pub struct AccountExportRowInput {
    pub record: AccountStatusRecord,
    pub barangay: String,
    pub municipality: String,
    pub movement: String,
}

pub struct AccountExportParams {
    pub reporting_period: Option<String>,
    pub status_filter: String,
    pub movement_filter: String,
    pub location_filter_label: String,
    pub search_query: String,
    pub last_uploaded_at: Option<String>,
    pub rows: Vec<AccountExportRowInput>,
}

struct LocationAgg {
    barangay: String,
    municipality: String,
    total: usize,
    active: usize,
    expired: usize,
    dormant: usize,
    never_loaded: usize,
}

/// Neutralize spreadsheet formula / DDE / control-character injection matching `sanitizeSpreadsheetCell`.
pub fn sanitize_spreadsheet_cell(value: &str) -> String {
    if value.is_empty() || value.starts_with('\'') {
        return value.to_string();
    }
    let starts_trigger = |s: &str| {
        s.chars()
            .next()
            .is_some_and(|c| matches!(c, '=' | '+' | '-' | '@' | '\t' | '\r' | '\n'))
    };
    if starts_trigger(value) || starts_trigger(value.trim_start()) {
        format!("'{}", value)
    } else {
        value.to_string()
    }
}

fn format_display_text(val: Option<&str>) -> String {
    match val.map(str::trim).filter(|s| !s.is_empty()) {
        Some(s) => s.to_string(),
        None => "—".to_string(),
    }
}

fn format_long_period(period: &str) -> String {
    const MONTHS: [&str; 12] = [
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
        "November",
        "December",
    ];
    let mut parts = period.split('-');
    if let (Some(year), Some(mm)) = (parts.next(), parts.next()) {
        if let Ok(idx) = mm.parse::<usize>() {
            if (1..=12).contains(&idx) {
                return format!("{} {}", MONTHS[idx - 1], year);
            }
        }
    }
    period.to_string()
}

fn base_data_format(zebra: bool, align: FormatAlign) -> Format {
    let mut fmt = Format::new()
        .set_font_name("Calibri")
        .set_font_size(10.5)
        .set_font_color(Color::RGB(SLATE_TEXT))
        .set_align(FormatAlign::VerticalCenter)
        .set_align(align)
        .set_border(FormatBorder::Thin)
        .set_border_color(Color::RGB(SLATE_BORDER));
    if zebra {
        fmt = fmt.set_background_color(Color::RGB(ZEBRA_BG));
    }
    fmt
}

struct StylePalette {
    header: Format,
    text_left: [Format; 2],
    text_wrap: [Format; 2],
    text_center: [Format; 2],
    text_right: [Format; 2],
    muted_left: [Format; 2],
    muted_center: [Format; 2],
    muted_right: [Format; 2],
    muted_wrap: [Format; 2],
    bold_left: [Format; 2],
    bold_right: [Format; 2],
    code_bold: [Format; 2],
    loc_active: [Format; 2],
    loc_expired: [Format; 2],
    loc_dormant: [Format; 2],
    status_active: Format,
    status_expired: Format,
    status_dormant: Format,
    status_never: Format,
    mov_dormant: Format,
    mov_expired: Format,
    mov_reactivated: Format,
    mov_new: Format,
    total_left: Format,
    total_right: Format,
    title: Format,
    bold_plain: Format,
}

impl StylePalette {
    fn new() -> Self {
        let header = Format::new()
            .set_font_name("Calibri")
            .set_font_size(11.0)
            .set_bold()
            .set_font_color(Color::RGB(WHITE))
            .set_background_color(Color::RGB(BRAND_TEAL))
            .set_align(FormatAlign::VerticalCenter)
            .set_align(FormatAlign::Left)
            .set_text_wrap()
            .set_border(FormatBorder::Thin)
            .set_border_color(Color::RGB(SLATE_BORDER));

        let pair = |make: fn(bool) -> Format| [make(false), make(true)];

        let badge = |fg: u32, bg: u32| {
            base_data_format(false, FormatAlign::Center)
                .set_bold()
                .set_font_color(Color::RGB(fg))
                .set_background_color(Color::RGB(bg))
        };

        Self {
            header,
            text_left: pair(|z| base_data_format(z, FormatAlign::Left)),
            text_wrap: pair(|z| base_data_format(z, FormatAlign::Left).set_text_wrap()),
            text_center: pair(|z| base_data_format(z, FormatAlign::Center)),
            text_right: pair(|z| base_data_format(z, FormatAlign::Right)),
            muted_left: pair(|z| {
                base_data_format(z, FormatAlign::Left).set_font_color(Color::RGB(SLATE_MUTED))
            }),
            muted_center: pair(|z| {
                base_data_format(z, FormatAlign::Center).set_font_color(Color::RGB(SLATE_MUTED))
            }),
            muted_right: pair(|z| {
                base_data_format(z, FormatAlign::Right).set_font_color(Color::RGB(SLATE_MUTED))
            }),
            muted_wrap: pair(|z| {
                base_data_format(z, FormatAlign::Left)
                    .set_text_wrap()
                    .set_font_color(Color::RGB(SLATE_MUTED))
            }),
            bold_left: pair(|z| base_data_format(z, FormatAlign::Left).set_bold()),
            bold_right: pair(|z| base_data_format(z, FormatAlign::Right).set_bold()),
            code_bold: pair(|z| {
                base_data_format(z, FormatAlign::Left)
                    .set_bold()
                    .set_font_color(Color::RGB(TEAL_DARK))
            }),
            loc_active: pair(|z| {
                base_data_format(z, FormatAlign::Right)
                    .set_bold()
                    .set_font_color(Color::RGB(TEAL_DARK))
            }),
            loc_expired: pair(|z| {
                base_data_format(z, FormatAlign::Right)
                    .set_bold()
                    .set_font_color(Color::RGB(AMBER_DARK))
            }),
            loc_dormant: pair(|z| {
                base_data_format(z, FormatAlign::Right)
                    .set_bold()
                    .set_font_color(Color::RGB(ROSE_DARK))
            }),
            status_active: badge(TEAL_DARK, TEAL_BADGE_BG),
            status_expired: badge(AMBER_DARK, AMBER_BADGE_BG),
            status_dormant: badge(ROSE_DARK, ROSE_BADGE_BG),
            status_never: badge(SLATE_BADGE_TEXT, SLATE_BADGE_BG),
            mov_dormant: badge(ROSE_DARK, ROSE_BADGE_BG),
            mov_expired: badge(AMBER_DARK, AMBER_BADGE_BG),
            mov_reactivated: badge(TEAL_DARK, TEAL_BADGE_BG),
            mov_new: badge(SKY_DARK, SKY_BADGE_BG),
            total_left: base_data_format(false, FormatAlign::Left)
                .set_bold()
                .set_background_color(Color::RGB(TOTAL_BG)),
            total_right: base_data_format(false, FormatAlign::Right)
                .set_bold()
                .set_background_color(Color::RGB(TOTAL_BG)),
            title: Format::new()
                .set_font_name("Calibri")
                .set_font_size(13.0)
                .set_bold()
                .set_font_color(Color::RGB(BRAND_TEAL)),
            bold_plain: Format::new().set_bold(),
        }
    }
}

fn write_optional_number(
    ws: &mut Worksheet,
    row: u32,
    col: u16,
    val: Option<f64>,
    fmt: &Format,
) -> Result<(), rust_xlsxwriter::XlsxError> {
    match val.filter(|v| v.is_finite()) {
        Some(num) => {
            ws.write_number_with_format(row, col, num, fmt)?;
        }
        None => {
            ws.write_string_with_format(row, col, "—", fmt)?;
        }
    }
    Ok(())
}

pub fn build_account_status_xlsx(params: &AccountExportParams) -> Result<Vec<u8>, String> {
    let mut workbook = Workbook::new();
    let styles = StylePalette::new();

    let period_code = params
        .reporting_period
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or("Unassigned");
    let safe_period = sanitize_spreadsheet_cell(period_code);

    let mut summary = AccountStatusSummaryCounts {
        total: params.rows.len(),
        ..Default::default()
    };
    let mut loc_map: HashMap<String, LocationAgg> = HashMap::new();

    // Sheet 1: vw_account_status
    {
        let ws = workbook
            .add_worksheet()
            .set_name("vw_account_status")
            .map_err(|e| format!("Worksheet error: {}", e))?;
        ws.set_freeze_panes(1, 0)
            .map_err(|e| format!("Freeze panes error: {}", e))?;

        const HEADERS: [&str; 17] = [
            "ReportingPeriod",
            "UserCode",
            "UserName",
            "ADDRESS",
            "Barangay",
            "Municipality",
            "AccountStatus",
            "StatusMovement",
            "DaysSinceLastPayment",
            "LastPaymentDate",
            "ExpirationDate",
            "TotalLoadDays",
            "PaymentCount",
            "ManualOverride",
            "TagRemarks",
            "TaggedBy",
            "TaggedAt",
        ];
        ws.set_row_height(0, 28.0)
            .map_err(|e| format!("Row height error: {}", e))?;
        for (col_idx, h) in HEADERS.iter().enumerate() {
            ws.write_string_with_format(0, col_idx as u16, *h, &styles.header)
                .map_err(|e| format!("Header write error: {}", e))?;
        }

        const WIDTHS: [f64; 17] = [
            16.0, 16.0, 28.0, 36.0, 22.0, 20.0, 16.0, 18.0, 20.0, 16.0, 16.0, 15.0, 14.0, 15.0,
            28.0, 22.0, 22.0,
        ];
        for (col_idx, w) in WIDTHS.iter().enumerate() {
            ws.set_column_width(col_idx as u16, *w)
                .map_err(|e| format!("Column width error: {}", e))?;
        }

        for (idx, item) in params.rows.iter().enumerate() {
            let row_idx = (idx + 1) as u32;
            let z = idx % 2;
            let rec = &item.record;

            match rec.account_status.as_str() {
                "ACTIVE" => summary.active += 1,
                "EXPIRED" => summary.expired += 1,
                "DORMANT" => summary.dormant += 1,
                "NEVER LOADED" => summary.never_loaded += 1,
                _ => {}
            }

            let loc_key = format!(
                "{}::{}",
                item.barangay.to_lowercase(),
                item.municipality.to_lowercase()
            );
            let agg = loc_map.entry(loc_key).or_insert_with(|| LocationAgg {
                barangay: item.barangay.clone(),
                municipality: item.municipality.clone(),
                total: 0,
                active: 0,
                expired: 0,
                dormant: 0,
                never_loaded: 0,
            });
            agg.total += 1;
            match rec.account_status.as_str() {
                "ACTIVE" => agg.active += 1,
                "EXPIRED" => agg.expired += 1,
                "DORMANT" => agg.dormant += 1,
                "NEVER LOADED" => agg.never_loaded += 1,
                _ => {}
            }

            ws.set_row_height(row_idx, 20.0)
                .map_err(|e| format!("Row height error: {}", e))?;

            ws.write_string_with_format(row_idx, 0, &safe_period, &styles.muted_center[z])
                .map_err(|e| e.to_string())?;
            ws.write_string_with_format(
                row_idx,
                1,
                &sanitize_spreadsheet_cell(&rec.user_code),
                &styles.code_bold[z],
            )
            .map_err(|e| e.to_string())?;
            ws.write_string_with_format(
                row_idx,
                2,
                &sanitize_spreadsheet_cell(&format_display_text(rec.user_name.as_deref())),
                &styles.text_left[z],
            )
            .map_err(|e| e.to_string())?;
            ws.write_string_with_format(
                row_idx,
                3,
                &sanitize_spreadsheet_cell(&format_display_text(rec.address.as_deref())),
                &styles.text_wrap[z],
            )
            .map_err(|e| e.to_string())?;
            ws.write_string_with_format(
                row_idx,
                4,
                &sanitize_spreadsheet_cell(&item.barangay),
                &styles.bold_left[z],
            )
            .map_err(|e| e.to_string())?;
            ws.write_string_with_format(
                row_idx,
                5,
                &sanitize_spreadsheet_cell(&item.municipality),
                &styles.muted_left[z],
            )
            .map_err(|e| e.to_string())?;

            let status_fmt = match rec.account_status.as_str() {
                "ACTIVE" => &styles.status_active,
                "EXPIRED" => &styles.status_expired,
                "DORMANT" => &styles.status_dormant,
                "NEVER LOADED" => &styles.status_never,
                _ => &styles.text_center[z],
            };
            ws.write_string_with_format(
                row_idx,
                6,
                &sanitize_spreadsheet_cell(&rec.account_status),
                status_fmt,
            )
            .map_err(|e| e.to_string())?;

            let mov_fmt = match item.movement.as_str() {
                "Newly Dormant" => &styles.mov_dormant,
                "Newly Expired" => &styles.mov_expired,
                "Reactivated" => &styles.mov_reactivated,
                "New Account" => &styles.mov_new,
                _ => &styles.muted_center[z],
            };
            ws.write_string_with_format(
                row_idx,
                7,
                &sanitize_spreadsheet_cell(&item.movement),
                mov_fmt,
            )
            .map_err(|e| e.to_string())?;

            write_optional_number(
                ws,
                row_idx,
                8,
                rec.days_since_last_payment,
                &styles.text_right[z],
            )
            .map_err(|e| e.to_string())?;

            ws.write_string_with_format(
                row_idx,
                9,
                &sanitize_spreadsheet_cell(&format_display_text(rec.last_payment_date.as_deref())),
                &styles.text_center[z],
            )
            .map_err(|e| e.to_string())?;
            ws.write_string_with_format(
                row_idx,
                10,
                &sanitize_spreadsheet_cell(&format_display_text(rec.expiration_date.as_deref())),
                &styles.text_center[z],
            )
            .map_err(|e| e.to_string())?;

            write_optional_number(ws, row_idx, 11, rec.total_load_days, &styles.text_right[z])
                .map_err(|e| e.to_string())?;
            write_optional_number(ws, row_idx, 12, rec.payment_count, &styles.text_right[z])
                .map_err(|e| e.to_string())?;

            ws.write_string_with_format(
                row_idx,
                13,
                if rec.is_manual_override { "Yes" } else { "No" },
                &styles.text_center[z],
            )
            .map_err(|e| e.to_string())?;

            let has_remarks = rec
                .tag_remarks
                .as_deref()
                .is_some_and(|s| !s.trim().is_empty());
            ws.write_string_with_format(
                row_idx,
                14,
                &sanitize_spreadsheet_cell(&format_display_text(rec.tag_remarks.as_deref())),
                if has_remarks {
                    &styles.text_wrap[z]
                } else {
                    &styles.muted_wrap[z]
                },
            )
            .map_err(|e| e.to_string())?;
            ws.write_string_with_format(
                row_idx,
                15,
                &sanitize_spreadsheet_cell(&format_display_text(rec.tagged_by.as_deref())),
                &styles.muted_left[z],
            )
            .map_err(|e| e.to_string())?;
            ws.write_string_with_format(
                row_idx,
                16,
                &sanitize_spreadsheet_cell(&format_display_text(rec.tagged_at.as_deref())),
                &styles.muted_left[z],
            )
            .map_err(|e| e.to_string())?;
        }
    }

    // Sheet 2: Location Summary
    {
        let loc_ws = workbook
            .add_worksheet()
            .set_name("Location Summary")
            .map_err(|e| format!("Worksheet error: {}", e))?;
        loc_ws
            .set_freeze_panes(1, 0)
            .map_err(|e| format!("Freeze panes error: {}", e))?;

        const LOC_HEADERS: [&str; 8] = [
            "Barangay",
            "Municipality",
            "Total Accounts",
            "Active",
            "Expired",
            "Dormant",
            "Never Loaded",
            "Active Share %",
        ];
        loc_ws
            .set_row_height(0, 28.0)
            .map_err(|e| format!("Row height error: {}", e))?;
        for (col_idx, h) in LOC_HEADERS.iter().enumerate() {
            loc_ws
                .write_string_with_format(0, col_idx as u16, *h, &styles.header)
                .map_err(|e| e.to_string())?;
        }

        const LOC_WIDTHS: [f64; 8] = [24.0, 22.0, 16.0, 13.0, 13.0, 13.0, 15.0, 16.0];
        for (col_idx, w) in LOC_WIDTHS.iter().enumerate() {
            loc_ws
                .set_column_width(col_idx as u16, *w)
                .map_err(|e| e.to_string())?;
        }

        let mut locs: Vec<LocationAgg> = loc_map.into_values().collect();
        locs.sort_by(|a, b| {
            b.dormant
                .cmp(&a.dormant)
                .then_with(|| b.total.cmp(&a.total))
                .then_with(|| a.barangay.cmp(&b.barangay))
        });

        let mut grand_total = 0usize;
        let mut grand_active = 0usize;
        let mut grand_expired = 0usize;
        let mut grand_dormant = 0usize;
        let mut grand_never = 0usize;

        for (idx, loc) in locs.iter().enumerate() {
            let r = (idx + 1) as u32;
            let z = idx % 2;
            grand_total += loc.total;
            grand_active += loc.active;
            grand_expired += loc.expired;
            grand_dormant += loc.dormant;
            grand_never += loc.never_loaded;

            let active_pct = if loc.total > 0 {
                (loc.active as f64 / loc.total as f64) * 100.0
            } else {
                0.0
            };

            loc_ws.set_row_height(r, 20.0).map_err(|e| e.to_string())?;
            loc_ws
                .write_string_with_format(
                    r,
                    0,
                    &sanitize_spreadsheet_cell(&loc.barangay),
                    &styles.bold_left[z],
                )
                .map_err(|e| e.to_string())?;
            loc_ws
                .write_string_with_format(
                    r,
                    1,
                    &sanitize_spreadsheet_cell(&loc.municipality),
                    &styles.muted_left[z],
                )
                .map_err(|e| e.to_string())?;
            loc_ws
                .write_number_with_format(r, 2, loc.total as f64, &styles.bold_right[z])
                .map_err(|e| e.to_string())?;
            loc_ws
                .write_number_with_format(r, 3, loc.active as f64, &styles.loc_active[z])
                .map_err(|e| e.to_string())?;
            loc_ws
                .write_number_with_format(r, 4, loc.expired as f64, &styles.loc_expired[z])
                .map_err(|e| e.to_string())?;
            loc_ws
                .write_number_with_format(r, 5, loc.dormant as f64, &styles.loc_dormant[z])
                .map_err(|e| e.to_string())?;
            loc_ws
                .write_number_with_format(r, 6, loc.never_loaded as f64, &styles.muted_right[z])
                .map_err(|e| e.to_string())?;
            loc_ws
                .write_string_with_format(
                    r,
                    7,
                    &format!("{:.1}%", active_pct),
                    &styles.bold_right[z],
                )
                .map_err(|e| e.to_string())?;
        }

        let total_row = (locs.len() + 1) as u32;
        let grand_pct = if grand_total > 0 {
            (grand_active as f64 / grand_total as f64) * 100.0
        } else {
            0.0
        };
        loc_ws
            .set_row_height(total_row, 22.0)
            .map_err(|e| e.to_string())?;
        loc_ws
            .write_string_with_format(
                total_row,
                0,
                &format!("Grand Total ({} Locations)", locs.len()),
                &styles.total_left,
            )
            .map_err(|e| e.to_string())?;
        loc_ws
            .write_string_with_format(total_row, 1, "", &styles.total_left)
            .map_err(|e| e.to_string())?;
        loc_ws
            .write_number_with_format(total_row, 2, grand_total as f64, &styles.total_right)
            .map_err(|e| e.to_string())?;
        loc_ws
            .write_number_with_format(total_row, 3, grand_active as f64, &styles.total_right)
            .map_err(|e| e.to_string())?;
        loc_ws
            .write_number_with_format(total_row, 4, grand_expired as f64, &styles.total_right)
            .map_err(|e| e.to_string())?;
        loc_ws
            .write_number_with_format(total_row, 5, grand_dormant as f64, &styles.total_right)
            .map_err(|e| e.to_string())?;
        loc_ws
            .write_number_with_format(total_row, 6, grand_never as f64, &styles.total_right)
            .map_err(|e| e.to_string())?;
        loc_ws
            .write_string_with_format(
                total_row,
                7,
                &format!("{:.1}%", grand_pct),
                &styles.total_right,
            )
            .map_err(|e| e.to_string())?;
    }

    // Sheet 3: Export Summary
    {
        let summary_ws = workbook
            .add_worksheet()
            .set_name("Export Summary")
            .map_err(|e| format!("Worksheet error: {}", e))?;

        summary_ws
            .set_row_height(0, 24.0)
            .map_err(|e| e.to_string())?;
        summary_ws
            .write_string_with_format(
                0,
                0,
                "DASURECO SBU — Account Status Tagging Export",
                &styles.title,
            )
            .map_err(|e| e.to_string())?;

        let period_display = params
            .reporting_period
            .as_deref()
            .filter(|s| !s.trim().is_empty())
            .map(|p| format!("{} ({})", format_long_period(p), p))
            .unwrap_or_else(|| "N/A".to_string());

        let exported_at = Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
        let last_sync = params
            .last_uploaded_at
            .as_deref()
            .filter(|s| !s.trim().is_empty())
            .unwrap_or("N/A");
        let loc_label = if params.location_filter_label.trim().is_empty() {
            "All Locations"
        } else {
            params.location_filter_label.as_str()
        };
        let search_label = if params.search_query.trim().is_empty() {
            "None"
        } else {
            params.search_query.as_str()
        };

        let meta_rows: [(&str, String); 7] = [
            ("Reporting Period", sanitize_spreadsheet_cell(&period_display)),
            ("Exported At", sanitize_spreadsheet_cell(&exported_at)),
            ("Last Workbook Sync", sanitize_spreadsheet_cell(last_sync)),
            (
                "Status Filter",
                sanitize_spreadsheet_cell(&params.status_filter),
            ),
            (
                "Movement Filter",
                sanitize_spreadsheet_cell(&params.movement_filter),
            ),
            ("Location Filter", sanitize_spreadsheet_cell(loc_label)),
            ("Search Query", sanitize_spreadsheet_cell(search_label)),
        ];

        for (idx, (k, v)) in meta_rows.iter().enumerate() {
            let r = (idx + 1) as u32;
            summary_ws.write_string(r, 0, *k).map_err(|e| e.to_string())?;
            summary_ws.write_string(r, 1, v).map_err(|e| e.to_string())?;
        }

        summary_ws
            .write_string(8, 0, "Exported Rows")
            .map_err(|e| e.to_string())?;
        summary_ws
            .write_number(8, 1, params.rows.len() as f64)
            .map_err(|e| e.to_string())?;

        summary_ws
            .write_string_with_format(10, 0, "Status Breakdown (Filtered)", &styles.bold_plain)
            .map_err(|e| e.to_string())?;
        summary_ws
            .write_string_with_format(10, 1, "Count", &styles.bold_plain)
            .map_err(|e| e.to_string())?;

        let breakdown: [(&str, usize); 5] = [
            ("Total", summary.total),
            ("ACTIVE", summary.active),
            ("EXPIRED", summary.expired),
            ("DORMANT", summary.dormant),
            ("NEVER LOADED", summary.never_loaded),
        ];
        for (idx, (label, count)) in breakdown.iter().enumerate() {
            let r = (11 + idx) as u32;
            summary_ws
                .write_string(r, 0, *label)
                .map_err(|e| e.to_string())?;
            summary_ws
                .write_number(r, 1, *count as f64)
                .map_err(|e| e.to_string())?;
        }

        summary_ws
            .set_column_width(0, 28.0)
            .map_err(|e| e.to_string())?;
        summary_ws
            .set_column_width(1, 32.0)
            .map_err(|e| e.to_string())?;
    }

    workbook
        .save_to_buffer()
        .map_err(|e| format!("Failed to serialize Excel workbook: {}", e))
}

#[cfg(test)]
mod tests {
    use super::*;
    use calamine::{open_workbook_from_rs, Reader, Xlsx};
    use std::io::Cursor;

    #[test]
    fn generates_valid_three_sheet_xlsx_and_sanitizes_formulas() {
        let params = AccountExportParams {
            reporting_period: Some("2026-11".to_string()),
            status_filter: "ALL".to_string(),
            movement_filter: "ALL".to_string(),
            location_filter_label: "All Locations".to_string(),
            search_query: String::new(),
            last_uploaded_at: Some("2026-11-24T10:00:00Z".to_string()),
            rows: vec![
                AccountExportRowInput {
                    record: AccountStatusRecord {
                        user_code: "U001".to_string(),
                        user_name: Some("=CMD|'/C calc'!A0".to_string()),
                        address: Some("Brgy. Caburan Big, Jose Abad Santos".to_string()),
                        account_status: "ACTIVE".to_string(),
                        last_payment_date: Some("2026-11-20".to_string()),
                        expiration_date: Some("2026-12-20".to_string()),
                        total_load_days: Some(30.0),
                        payment_count: Some(2.0),
                        days_since_last_payment: Some(4.0),
                        is_manual_override: false,
                        tag_remarks: None,
                        tagged_by: None,
                        tagged_at: None,
                        sheet_status: None,
                        updated_at: None,
                    },
                    barangay: "Caburan Big".to_string(),
                    municipality: "Jose Abad Santos".to_string(),
                    movement: "Unchanged".to_string(),
                },
                AccountExportRowInput {
                    record: AccountStatusRecord {
                        user_code: "U002".to_string(),
                        user_name: Some("Juan Dela Cruz".to_string()),
                        address: Some("Brgy. Nuing, Jose Abad Santos".to_string()),
                        account_status: "DORMANT".to_string(),
                        last_payment_date: None,
                        expiration_date: None,
                        total_load_days: None,
                        payment_count: None,
                        days_since_last_payment: Some(95.0),
                        is_manual_override: true,
                        tag_remarks: Some("Needs visit".to_string()),
                        tagged_by: Some("admin".to_string()),
                        tagged_at: Some("2026-11-21".to_string()),
                        sheet_status: Some("DORMANT".to_string()),
                        updated_at: None,
                    },
                    barangay: "Nuing".to_string(),
                    municipality: "Jose Abad Santos".to_string(),
                    movement: "Newly Dormant".to_string(),
                },
            ],
        };

        let bytes = build_account_status_xlsx(&params).expect("build xlsx");
        assert!(bytes.starts_with(b"PK\x03\x04"));

        let mut wb: Xlsx<_> = open_workbook_from_rs(Cursor::new(bytes)).expect("open with calamine");
        assert_eq!(
            wb.sheet_names(),
            vec!["vw_account_status", "Location Summary", "Export Summary"]
        );

        let sheet1 = wb.worksheet_range("vw_account_status").expect("sheet 1");
        assert_eq!(sheet1.height(), 3); // header + 2 rows
        assert_eq!(sheet1.get((1, 2)).unwrap().to_string(), "'=CMD|'/C calc'!A0");
        assert_eq!(sheet1.get((2, 13)).unwrap().to_string(), "Yes");

        let sheet2 = wb.worksheet_range("Location Summary").expect("sheet 2");
        assert_eq!(sheet2.height(), 4); // header + 2 locations + grand total
    }

    #[test]
    fn bench_10272_rows_matches_production_scale() {
        let mut rows = Vec::with_capacity(10_272);
        for i in 0..10_272 {
            rows.push(AccountExportRowInput {
                record: AccountStatusRecord {
                    user_code: format!("U{:05}", i),
                    user_name: Some(format!("Account Holder {}", i)),
                    address: Some(format!("Brgy. Sample {}, Jose Abad Santos", i % 40)),
                    account_status: match i % 4 {
                        0 => "ACTIVE",
                        1 => "EXPIRED",
                        2 => "DORMANT",
                        _ => "NEVER LOADED",
                    }
                    .to_string(),
                    last_payment_date: Some("2026-11-15".to_string()),
                    expiration_date: Some("2026-12-15".to_string()),
                    total_load_days: Some(30.0),
                    payment_count: Some(2.0),
                    days_since_last_payment: Some((i % 120) as f64),
                    is_manual_override: i % 10 == 0,
                    tag_remarks: if i % 5 == 0 {
                        Some("Field verified".to_string())
                    } else {
                        None
                    },
                    tagged_by: Some("admin".to_string()),
                    tagged_at: Some("2026-11-20".to_string()),
                    sheet_status: None,
                    updated_at: None,
                },
                barangay: format!("Barangay {}", i % 40),
                municipality: "Jose Abad Santos".to_string(),
                movement: "Unchanged".to_string(),
            });
        }
        let params = AccountExportParams {
            reporting_period: Some("2026-11".to_string()),
            status_filter: "ALL".to_string(),
            movement_filter: "ALL".to_string(),
            location_filter_label: "All Locations".to_string(),
            search_query: String::new(),
            last_uploaded_at: Some("2026-11-24T08:00:00Z".to_string()),
            rows,
        };
        let t0 = std::time::Instant::now();
        let bytes = build_account_status_xlsx(&params).expect("10272-row export");
        let elapsed_ms = t0.elapsed().as_secs_f64() * 1000.0;
        println!(
            "Rust rust_xlsxwriter 10,272 rows: {:.1} ms, {} bytes",
            elapsed_ms,
            bytes.len()
        );
        assert!(bytes.starts_with(b"PK\x03\x04"));
    }
}
