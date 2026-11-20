import type { Cell, Row, Worksheet } from 'exceljs';
import {
  LoadCollectionBarangaySummary,
  LoadCollectionRecord,
  getLocalDateISO,
} from '../types/loadCollection';
import { sanitizeSpreadsheetCell } from './spreadsheetSanitize';

export interface ExportLoadCollectionsParams {
  particularsFilter: string;
  batchFilter: string;
  dateFilterLabel: string;
  searchQuery: string;
  selectedBarangay: string | null;
  summaries: LoadCollectionBarangaySummary[];
  records: LoadCollectionRecord[];
}

export interface ExportLoadCollectionsResult {
  filename: string;
  toastMessage: string;
}

const BRAND_TEAL = 'FF006784';
const BRAND_TEAL_DARK = 'FF004F66';
const BRAND_TEAL_SOFT = 'FFE6F3F7';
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

const PHP_FORMAT = '₱#,##0.00';

const styleHeaderRow = (row: Row, height = 26) => {
  row.height = height;
  row.eachCell((cell) => {
    cell.font = {
      name: 'Calibri',
      size: 11,
      bold: true,
      color: { argb: WHITE },
    };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: BRAND_TEAL },
    };
    cell.alignment = {
      vertical: 'middle',
      horizontal: 'left',
      wrapText: true,
    };
    cell.border = THIN_BORDER;
  });
};

const styleDataCell = (
  cell: Cell,
  options?: {
    zebra?: boolean;
    bold?: boolean;
    align?: 'left' | 'center' | 'right';
    italic?: boolean;
    color?: string;
    fill?: string;
    wrapText?: boolean;
    numFmt?: string;
  }
) => {
  cell.font = {
    name: 'Calibri',
    size: 10.5,
    bold: options?.bold ?? false,
    italic: options?.italic ?? false,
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
  if (options?.numFmt) {
    cell.numFmt = options.numFmt;
  }
  cell.border = THIN_BORDER;
};

const autoSizeColumns = (
  ws: Worksheet,
  overrides?: Record<number, { min?: number; max?: number }>
) => {
  ws.columns.forEach((col, idx) => {
    let maxLen = 10;
    col.eachCell?.({ includeEmpty: false }, (cell) => {
      if (cell.isMerged && cell.master !== cell) return;
      if (cell.isMerged && cell.master === cell) {
        const range = ws.model.merges?.find((m) => m.startsWith(`${cell.address}:`));
        if (range) {
          const [, endAddr] = range.split(':');
          const startCol = cell.address.replace(/\d+/g, '');
          const endCol = endAddr?.replace(/\d+/g, '');
          if (startCol && endCol && startCol !== endCol) return;
        }
      }
      const text = cell.value === null || cell.value === undefined ? '' : String(cell.value);
      for (const line of text.split(/\r?\n/)) {
        if (line.length > maxLen) maxLen = line.length;
      }
    });
    const ov = overrides?.[idx + 1];
    const min = ov?.min ?? 12;
    const max = ov?.max ?? 48;
    col.width = Math.min(max, Math.max(min, maxLen + 4));
  });
};

export const exportLoadCollectionsToExcel = async (
  params: ExportLoadCollectionsParams
): Promise<ExportLoadCollectionsResult> => {
  const ExcelModule = await import('exceljs');
  const ExcelJS = ExcelModule.default ?? ExcelModule;
  const workbook = new ExcelJS.Workbook();

  const now = new Date();
  const exportedStamp = `${getLocalDateISO(now)} ${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;

  workbook.creator = 'DASURECO SBU System';
  workbook.created = now;
  workbook.modified = now;

  // Sheet 1: Overview & Applied Filters
  const summaryWs = workbook.addWorksheet('Summary', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  summaryWs.mergeCells('A1:D1');
  const titleCell = summaryWs.getCell('A1');
  titleCell.value = 'DASURECO Solar Business Unit — Daily Load Collection Report';
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: WHITE } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND_TEAL } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  summaryWs.getRow(1).height = 32;

  summaryWs.mergeCells('A2:D2');
  const subCell = summaryWs.getCell('A2');
  subCell.value = 'Per-Barangay Collection Summary & Sales Invoice Remittance Ledger';
  subCell.font = { name: 'Calibri', size: 10.5, italic: true, color: { argb: BRAND_TEAL_DARK } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND_TEAL_SOFT } };
  subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  summaryWs.getRow(2).height = 22;

  summaryWs.addRow([]);

  const hdr = summaryWs.addRow(['APPLIED FILTERS', '', 'COLLECTION TOTALS', '']);
  summaryWs.mergeCells(`A${hdr.number}:B${hdr.number}`);
  summaryWs.mergeCells(`C${hdr.number}:D${hdr.number}`);
  hdr.height = 24;
  [1, 2, 3, 4].forEach((c) => {
    const cell = hdr.getCell(c);
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: WHITE } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND_TEAL_DARK } };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
    cell.border = THIN_BORDER;
  });

  const totalCollected = params.records.reduce((acc, r) => acc + r.amount, 0);
  const loadSum = params.records
    .filter((r) => r.particulars === 'Load')
    .reduce((acc, r) => acc + r.amount, 0);
  const cardsSum = params.records
    .filter((r) => r.particulars === 'User Cards')
    .reduce((acc, r) => acc + r.amount, 0);
  const loanSum = params.records
    .filter((r) => r.particulars === 'Loan Payment')
    .reduce((acc, r) => acc + r.amount, 0);
  const othersSum = params.records
    .filter((r) => r.particulars === 'Others')
    .reduce((acc, r) => acc + r.amount, 0);

  const pairs: Array<[string, string, string, number, string?]> = [
    [
      'Particulars Filter',
      sanitizeSpreadsheetCell(
        params.particularsFilter === 'ALL' ? 'All Particulars' : params.particularsFilter
      ),
      'Total Collections Count',
      params.records.length,
    ],
    [
      'Project Batch',
      sanitizeSpreadsheetCell(
        params.batchFilter === 'ALL' ? 'All Batches' : params.batchFilter
      ),
      'Total Collected (₱)',
      totalCollected,
      PHP_FORMAT,
    ],
    [
      'Date Range',
      sanitizeSpreadsheetCell(params.dateFilterLabel),
      'Load Collections (₱)',
      loadSum,
      PHP_FORMAT,
    ],
    [
      'Barangay Drilldown',
      sanitizeSpreadsheetCell(params.selectedBarangay || 'All Barangays'),
      'User Cards (₱)',
      cardsSum,
      PHP_FORMAT,
    ],
    [
      'Search Query',
      sanitizeSpreadsheetCell(params.searchQuery.trim() || 'None'),
      'Loan Payments (₱)',
      loanSum,
      PHP_FORMAT,
    ],
    [
      'Exported At',
      sanitizeSpreadsheetCell(exportedStamp),
      'Others (₱)',
      othersSum,
      PHP_FORMAT,
    ],
  ];

  pairs.forEach(([lLabel, lVal, rLabel, rVal, rFmt], idx) => {
    const row = summaryWs.addRow([lLabel, lVal, rLabel, rVal]);
    row.height = 22;
    const zebra = idx % 2 === 1;
    styleDataCell(row.getCell(1), { zebra, bold: true, color: SLATE_MUTED });
    styleDataCell(row.getCell(2), { zebra });
    styleDataCell(row.getCell(3), { zebra, bold: true, color: SLATE_MUTED });
    styleDataCell(row.getCell(4), {
      zebra,
      bold: true,
      align: 'right',
      numFmt: rFmt,
    });
  });

  autoSizeColumns(summaryWs, {
    1: { min: 20, max: 28 },
    2: { min: 26, max: 36 },
    3: { min: 24, max: 30 },
    4: { min: 18, max: 24 },
  });

  // Sheet 2: Barangay Summary
  const bgyWs = workbook.addWorksheet('Barangay Summary', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  const bgyHeader = bgyWs.addRow([
    'Name of Barangay',
    'Municipality',
    'Collections',
    'Total Amount (₱)',
    'Load (₱)',
    'User Cards (₱)',
    'Loan Payment (₱)',
    'Others (₱)',
  ]);
  styleHeaderRow(bgyHeader, 26);
  [3, 4, 5, 6, 7, 8].forEach((c) => {
    bgyHeader.getCell(c).alignment = { vertical: 'middle', horizontal: 'right' };
  });
  bgyWs.autoFilter = 'A1:H1';

  params.summaries.forEach((s, idx) => {
    const row = bgyWs.addRow([
      sanitizeSpreadsheetCell(s.barangay),
      sanitizeSpreadsheetCell(s.municipality),
      s.collectionCount,
      s.totalAmount,
      s.loadAmount,
      s.userCardsAmount,
      s.loanPaymentAmount,
      s.othersAmount,
    ]);
    row.height = 22;
    const zebra = idx % 2 === 1;
    styleDataCell(row.getCell(1), { zebra, bold: true });
    styleDataCell(row.getCell(2), { zebra, color: SLATE_MUTED });
    styleDataCell(row.getCell(3), { zebra, align: 'right', bold: true });
    styleDataCell(row.getCell(4), { zebra, align: 'right', bold: true, numFmt: PHP_FORMAT });
    styleDataCell(row.getCell(5), { zebra, align: 'right', numFmt: PHP_FORMAT });
    styleDataCell(row.getCell(6), { zebra, align: 'right', numFmt: PHP_FORMAT });
    styleDataCell(row.getCell(7), { zebra, align: 'right', numFmt: PHP_FORMAT });
    styleDataCell(row.getCell(8), { zebra, align: 'right', numFmt: PHP_FORMAT });
  });

  const grandTotals = params.summaries.reduce(
    (acc, s) => ({
      count: acc.count + s.collectionCount,
      total: acc.total + s.totalAmount,
      load: acc.load + s.loadAmount,
      cards: acc.cards + s.userCardsAmount,
      loan: acc.loan + s.loanPaymentAmount,
      others: acc.others + s.othersAmount,
    }),
    { count: 0, total: 0, load: 0, cards: 0, loan: 0, others: 0 }
  );

  const bgyTotalRow = bgyWs.addRow([
    `GRAND TOTAL (${params.summaries.length} Barangays)`,
    '',
    grandTotals.count,
    grandTotals.total,
    grandTotals.load,
    grandTotals.cards,
    grandTotals.loan,
    grandTotals.others,
  ]);
  bgyTotalRow.height = 24;
  for (let c = 1; c <= 8; c++) {
    styleDataCell(bgyTotalRow.getCell(c), {
      bold: true,
      fill: BRAND_TEAL_SOFT,
      color: BRAND_TEAL_DARK,
      align: c <= 2 ? 'left' : 'right',
      numFmt: c >= 4 ? PHP_FORMAT : undefined,
    });
  }

  autoSizeColumns(bgyWs, {
    1: { min: 24, max: 36 },
    2: { min: 18, max: 28 },
    3: { min: 12, max: 16 },
    4: { min: 18, max: 24 },
    5: { min: 15, max: 22 },
    6: { min: 15, max: 22 },
    7: { min: 16, max: 22 },
    8: { min: 15, max: 22 },
  });

  // Sheet 3: Collection Ledger
  const ledgerWs = workbook.addWorksheet('Collection Ledger', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  const ledgerHeader = ledgerWs.addRow([
    'Ref No.',
    'Date Paid',
    'SI Number',
    'Project Batch',
    'Barangay',
    'Agent Code',
    'Particulars',
    'Amount (₱)',
    'Load Reference',
    'Remarks',
    'Encoded By',
  ]);
  styleHeaderRow(ledgerHeader, 26);
  ledgerHeader.getCell(2).alignment = { vertical: 'middle', horizontal: 'center' };
  ledgerHeader.getCell(8).alignment = { vertical: 'middle', horizontal: 'right' };
  ledgerWs.autoFilter = 'A1:K1';

  params.records.forEach((rec, idx) => {
    const hasRemarks = Boolean(rec.remarks?.trim());
    const row = ledgerWs.addRow([
      sanitizeSpreadsheetCell(rec.refNo),
      sanitizeSpreadsheetCell(rec.datePaid),
      sanitizeSpreadsheetCell(rec.siNumber),
      sanitizeSpreadsheetCell(rec.projectBatch),
      sanitizeSpreadsheetCell(rec.barangay),
      sanitizeSpreadsheetCell(rec.agentCode),
      sanitizeSpreadsheetCell(rec.particulars),
      rec.amount,
      sanitizeSpreadsheetCell(rec.loadReference || '—'),
      sanitizeSpreadsheetCell(hasRemarks ? rec.remarks : '—'),
      sanitizeSpreadsheetCell(rec.encodedBy),
    ]);
    row.height = hasRemarks && rec.remarks.length > 65 ? 32 : 22;
    const zebra = idx % 2 === 1;

    styleDataCell(row.getCell(1), { zebra, bold: true, color: BRAND_TEAL_DARK });
    styleDataCell(row.getCell(2), { zebra, align: 'center' });
    styleDataCell(row.getCell(3), { zebra, bold: true });
    styleDataCell(row.getCell(4), { zebra });
    styleDataCell(row.getCell(5), { zebra, bold: true });
    styleDataCell(row.getCell(6), { zebra });
    styleDataCell(row.getCell(7), { zebra, bold: true });
    styleDataCell(row.getCell(8), { zebra, align: 'right', bold: true, numFmt: PHP_FORMAT });
    styleDataCell(row.getCell(9), { zebra });
    styleDataCell(row.getCell(10), {
      zebra,
      wrapText: true,
      italic: !hasRemarks,
      color: hasRemarks ? SLATE_TEXT : SLATE_MUTED,
    });
    styleDataCell(row.getCell(11), { zebra, color: SLATE_MUTED });
  });

  autoSizeColumns(ledgerWs, {
    1: { min: 13, max: 18 },
    2: { min: 13, max: 16 },
    3: { min: 15, max: 22 },
    4: { min: 16, max: 24 },
    5: { min: 22, max: 34 },
    6: { min: 14, max: 20 },
    7: { min: 15, max: 20 },
    8: { min: 15, max: 20 },
    9: { min: 16, max: 24 },
    10: { min: 28, max: 54 },
    11: { min: 20, max: 30 },
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const filename = `DASURECO_Daily_Load_Collection_${getLocalDateISO(now)}.xlsx`;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);

  return {
    filename,
    toastMessage: `Exported ${params.records.length} load collection record${params.records.length === 1 ? '' : 's'} to ${filename}`,
  };
};
