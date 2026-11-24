import type { Cell, Row } from 'exceljs';
import { api } from '../api';
import {
  AccountLocationSummary,
  AccountStatusEnrichedRecord,
  AccountStatusSummaryCounts,
  formatDisplayText,
  formatLongPeriod,
} from '../types/accountStatus';
import { sanitizeSpreadsheetCell } from './spreadsheetSanitize';

export interface ExportAccountStatusParams {
  records: AccountStatusEnrichedRecord[];
  summary: AccountStatusSummaryCounts;
  locationSummaries: AccountLocationSummary[];
  reportingPeriod: string | null;
  statusFilter: string;
  movementFilter: string;
  locationFilterLabel?: string;
  searchQuery: string;
  lastUploadedAt?: string | null;
}

export interface ExportAccountStatusResult {
  filename: string;
  toastMessage: string;
}

const BRAND_TEAL = 'FF006784';
const WHITE = 'FFFFFFFF';
const SLATE_TEXT = 'FF0F172A';
const SLATE_MUTED = 'FF475569';
const SLATE_BORDER = 'FFCBD5E1';
const ZEBRA_BG = 'FFF8FAFC';

const THIN_BORDER = {
  top: { style: 'thin' as const, color: { argb: SLATE_BORDER } },
  left: { style: 'thin' as const, color: { argb: SLATE_BORDER } },
  bottom: { style: 'thin' as const, color: { argb: SLATE_BORDER } },
  right: { style: 'thin' as const, color: { argb: SLATE_BORDER } },
};

const styleHeaderRow = (row: Row, height = 26) => {
  row.height = height;
  row.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: WHITE } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND_TEAL } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    cell.border = THIN_BORDER;
  });
};

const styleDataCell = (
  cell: Cell,
  options?: {
    zebra?: boolean;
    bold?: boolean;
    align?: 'left' | 'center' | 'right';
    color?: string;
    fill?: string;
    wrapText?: boolean;
  }
) => {
  cell.font = {
    name: 'Calibri',
    size: 10.5,
    bold: options?.bold ?? false,
    color: { argb: options?.color ?? SLATE_TEXT },
  };
  if (options?.fill || options?.zebra) {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: options?.fill ?? ZEBRA_BG },
    };
  }
  cell.alignment = {
    vertical: 'middle',
    horizontal: options?.align ?? 'left',
    wrapText: options?.wrapText ?? false,
  };
  cell.border = THIN_BORDER;
};

function getLocalDateIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function triggerExcelDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export const exportAccountStatusToExcel = async (
  params: ExportAccountStatusParams
): Promise<ExportAccountStatusResult> => {
  const now = new Date();
  const periodSuffix = params.reportingPeriod ? `_${params.reportingPeriod}` : '';
  const defaultFilename = `vw_account_status${periodSuffix}_export_${getLocalDateIso(now)}.xlsx`;

  if (
    params.reportingPeriod &&
    /^\d{4}-\d{2}$/.test(params.reportingPeriod) &&
    params.records.length > 0
  ) {
    try {
      const { blob, filename: serverFilename } = await api.exportAccountStatusExcel({
        period: params.reportingPeriod,
        statusFilter: params.statusFilter,
        movementFilter: params.movementFilter,
        locationFilterLabel: params.locationFilterLabel || 'All Locations',
        searchQuery: params.searchQuery,
        rows: params.records.map(({ record, location, movement }) => [
          record.UserCode,
          location.barangay,
          location.municipality,
          movement,
        ]),
      });
      const finalFilename = serverFilename || defaultFilename;
      triggerExcelDownload(blob, finalFilename);
      return {
        filename: finalFilename,
        toastMessage: `Exported ${params.records.length.toLocaleString()} account record${params.records.length === 1 ? '' : 's'} to ${finalFilename}`,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/^(?:401|403):/.test(msg)) {
        throw new Error(msg.replace(/^\d+:/, ''));
      }
      console.warn('[export] Backend Rust export unavailable, falling back to ExcelJS:', err);
    }
  }

  const ExcelModule = await import('exceljs');
  const ExcelJS = ExcelModule.default ?? ExcelModule;
  const workbook = new ExcelJS.Workbook();
  const periodCode = params.reportingPeriod || 'Unassigned';

  workbook.creator = 'DASURECO SBU System';
  workbook.created = now;
  workbook.modified = now;

  // Sheet 1: vw_account_status (Filtered Snapshot Ledger)
  const ws = workbook.addWorksheet('vw_account_status', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  const headers = [
    'ReportingPeriod',
    'UserCode',
    'UserName',
    'ADDRESS',
    'Barangay',
    'Municipality',
    'AccountStatus',
    'StatusMovement',
    'DaysSinceLastPayment',
    'LastPaymentDate',
    'ExpirationDate',
    'TotalLoadDays',
    'PaymentCount',
    'ManualOverride',
    'TagRemarks',
    'TaggedBy',
    'TaggedAt',
  ];
  const headerRow = ws.addRow(headers);
  styleHeaderRow(headerRow, 28);

  const statusStyleMap: Record<string, { fill: string; color: string }> = {
    ACTIVE: { fill: 'FFCCFBF1', color: 'FF0F766E' },
    EXPIRED: { fill: 'FFFEF3C7', color: 'FFB45309' },
    DORMANT: { fill: 'FFFFE4E6', color: 'FFBE123C' },
    'NEVER LOADED': { fill: 'FFF1F5F9', color: 'FF334155' },
  };

  const movementStyleMap: Record<string, { fill: string; color: string }> = {
    'Newly Dormant': { fill: 'FFFFE4E6', color: 'FFBE123C' },
    'Newly Expired': { fill: 'FFFEF3C7', color: 'FFB45309' },
    Reactivated: { fill: 'FFCCFBF1', color: 'FF0F766E' },
    'New Account': { fill: 'FFE0F2FE', color: 'FF0369A1' },
  };

  params.records.forEach(({ record: rec, movement, location }, idx) => {
    const zebra = idx % 2 === 1;
    const row = ws.addRow([
      sanitizeSpreadsheetCell(periodCode),
      sanitizeSpreadsheetCell(rec.UserCode),
      sanitizeSpreadsheetCell(formatDisplayText(rec.UserName)),
      sanitizeSpreadsheetCell(formatDisplayText(rec.ADDRESS)),
      sanitizeSpreadsheetCell(location.barangay),
      sanitizeSpreadsheetCell(location.municipality),
      sanitizeSpreadsheetCell(rec.AccountStatus),
      sanitizeSpreadsheetCell(movement),
      typeof rec.DaysSinceLastPayment === 'number' && Number.isFinite(rec.DaysSinceLastPayment)
        ? rec.DaysSinceLastPayment
        : sanitizeSpreadsheetCell(rec.DaysSinceLastPayment ?? '—'),
      sanitizeSpreadsheetCell(rec.LastPaymentDate || '—'),
      sanitizeSpreadsheetCell(rec.ExpirationDate || '—'),
      typeof rec.TotalLoadDays === 'number' && Number.isFinite(rec.TotalLoadDays)
        ? rec.TotalLoadDays
        : sanitizeSpreadsheetCell(rec.TotalLoadDays ?? '—'),
      typeof rec.PaymentCount === 'number' && Number.isFinite(rec.PaymentCount)
        ? rec.PaymentCount
        : sanitizeSpreadsheetCell(rec.PaymentCount ?? '—'),
      rec.isManualOverride ? 'Yes' : 'No',
      sanitizeSpreadsheetCell(rec.tagRemarks || '—'),
      sanitizeSpreadsheetCell(rec.taggedBy || '—'),
      sanitizeSpreadsheetCell(rec.taggedAt || '—'),
    ]);
    row.height = 20;

    styleDataCell(row.getCell(1), { zebra, align: 'center', color: SLATE_MUTED });
    styleDataCell(row.getCell(2), { zebra, bold: true, color: 'FF0F766E' });
    styleDataCell(row.getCell(3), { zebra });
    styleDataCell(row.getCell(4), { zebra, wrapText: true });
    styleDataCell(row.getCell(5), { zebra, bold: true });
    styleDataCell(row.getCell(6), { zebra, color: SLATE_MUTED });

    const badge = statusStyleMap[rec.AccountStatus] ?? { fill: ZEBRA_BG, color: SLATE_TEXT };
    styleDataCell(row.getCell(7), {
      bold: true,
      align: 'center',
      fill: badge.fill,
      color: badge.color,
    });

    const movStyle = movementStyleMap[movement];
    styleDataCell(row.getCell(8), {
      zebra: !movStyle && zebra,
      bold: Boolean(movStyle),
      align: 'center',
      fill: movStyle?.fill,
      color: movStyle?.color ?? SLATE_MUTED,
    });

    styleDataCell(row.getCell(9), { zebra, align: 'right' });
    styleDataCell(row.getCell(10), { zebra, align: 'center' });
    styleDataCell(row.getCell(11), { zebra, align: 'center' });
    styleDataCell(row.getCell(12), { zebra, align: 'right' });
    styleDataCell(row.getCell(13), { zebra, align: 'right' });
    styleDataCell(row.getCell(14), { zebra, align: 'center' });
    styleDataCell(row.getCell(15), {
      zebra,
      wrapText: true,
      color: rec.tagRemarks ? SLATE_TEXT : SLATE_MUTED,
    });
    styleDataCell(row.getCell(16), { zebra, color: SLATE_MUTED });
    styleDataCell(row.getCell(17), { zebra, color: SLATE_MUTED });
  });

  const colWidths = [16, 16, 28, 36, 22, 20, 16, 18, 20, 16, 16, 15, 14, 15, 28, 22, 22];
  colWidths.forEach((w, idx) => {
    ws.getColumn(idx + 1).width = w;
  });

  // Sheet 2: Location Summary
  const locWs = workbook.addWorksheet('Location Summary', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  const locHeaders = [
    'Barangay',
    'Municipality',
    'Total Accounts',
    'Active',
    'Expired',
    'Dormant',
    'Never Loaded',
    'Active Share %',
  ];
  styleHeaderRow(locWs.addRow(locHeaders), 28);

  const sortedLocs = [...params.locationSummaries].sort(
    (a, b) => b.dormant - a.dormant || b.total - a.total || a.barangay.localeCompare(b.barangay)
  );
  let grandTotal = 0;
  let grandActive = 0;
  let grandExpired = 0;
  let grandDormant = 0;
  let grandNever = 0;

  sortedLocs.forEach((loc, idx) => {
    const zebra = idx % 2 === 1;
    grandTotal += loc.total;
    grandActive += loc.active;
    grandExpired += loc.expired;
    grandDormant += loc.dormant;
    grandNever += loc.neverLoaded;

    const r = locWs.addRow([
      sanitizeSpreadsheetCell(loc.barangay),
      sanitizeSpreadsheetCell(loc.municipality),
      loc.total,
      loc.active,
      loc.expired,
      loc.dormant,
      loc.neverLoaded,
      `${loc.activeSharePct.toFixed(1)}%`,
    ]);
    r.height = 20;
    styleDataCell(r.getCell(1), { zebra, bold: true });
    styleDataCell(r.getCell(2), { zebra, color: SLATE_MUTED });
    styleDataCell(r.getCell(3), { zebra, align: 'right', bold: true });
    styleDataCell(r.getCell(4), { zebra, align: 'right', color: 'FF0F766E', bold: true });
    styleDataCell(r.getCell(5), { zebra, align: 'right', color: 'FFB45309', bold: true });
    styleDataCell(r.getCell(6), { zebra, align: 'right', color: 'FFBE123C', bold: true });
    styleDataCell(r.getCell(7), { zebra, align: 'right', color: SLATE_MUTED });
    styleDataCell(r.getCell(8), { zebra, align: 'right', bold: true });
  });

  const grandActiveShare = grandTotal > 0 ? (grandActive / grandTotal) * 100 : 0;
  const totalRow = locWs.addRow([
    `Grand Total (${sortedLocs.length} Locations)`,
    '',
    grandTotal,
    grandActive,
    grandExpired,
    grandDormant,
    grandNever,
    `${grandActiveShare.toFixed(1)}%`,
  ]);
  totalRow.height = 22;
  for (let c = 1; c <= 8; c++) {
    styleDataCell(totalRow.getCell(c), {
      bold: true,
      align: c >= 3 ? 'right' : 'left',
      fill: 'FFE2E8F0',
    });
  }
  [24, 22, 16, 13, 13, 13, 15, 16].forEach((w, idx) => {
    locWs.getColumn(idx + 1).width = w;
  });

  // Sheet 3: Summary Metadata
  const summaryWs = workbook.addWorksheet('Export Summary');
  summaryWs.addRow(['DASURECO SBU — Account Status Tagging Export']).height = 24;
  summaryWs.getCell('A1').font = {
    name: 'Calibri',
    size: 13,
    bold: true,
    color: { argb: BRAND_TEAL },
  };
  summaryWs.addRow([
    'Reporting Period',
    sanitizeSpreadsheetCell(
      params.reportingPeriod
        ? `${formatLongPeriod(params.reportingPeriod)} (${params.reportingPeriod})`
        : 'N/A'
    ),
  ]);
  summaryWs.addRow(['Exported At', sanitizeSpreadsheetCell(now.toLocaleString())]);
  summaryWs.addRow([
    'Last Workbook Sync',
    sanitizeSpreadsheetCell(params.lastUploadedAt || 'N/A'),
  ]);
  summaryWs.addRow(['Status Filter', sanitizeSpreadsheetCell(params.statusFilter)]);
  summaryWs.addRow(['Movement Filter', sanitizeSpreadsheetCell(params.movementFilter)]);
  summaryWs.addRow([
    'Location Filter',
    sanitizeSpreadsheetCell(params.locationFilterLabel || 'All Locations'),
  ]);
  summaryWs.addRow(['Search Query', sanitizeSpreadsheetCell(params.searchQuery || 'None')]);
  summaryWs.addRow(['Exported Rows', params.records.length]);
  summaryWs.addRow([]);
  summaryWs.addRow(['Status Breakdown (Filtered)', 'Count']);
  summaryWs.addRow(['Total', params.summary.total]);
  summaryWs.addRow(['ACTIVE', params.summary.active]);
  summaryWs.addRow(['EXPIRED', params.summary.expired]);
  summaryWs.addRow(['DORMANT', params.summary.dormant]);
  summaryWs.addRow(['NEVER LOADED', params.summary.neverLoaded]);
  summaryWs.getColumn(1).width = 28;
  summaryWs.getColumn(2).width = 32;

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  triggerExcelDownload(blob, defaultFilename);

  return {
    filename: defaultFilename,
    toastMessage: `Exported ${params.records.length.toLocaleString()} account record${params.records.length === 1 ? '' : 's'} to ${defaultFilename}`,
  };
};
