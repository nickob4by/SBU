import type { Cell, Row, Worksheet } from 'exceljs';
import {
  BarangayCoverageSummary,
  BarangayVisit,
  DatePresetFilter,
  QuarterFilter,
  getQuarterFromDate,
} from '../types/barangayVisit';
import { sanitizeSpreadsheetCell } from './spreadsheetSanitize';

export type BarangayExportMode = 'FULL' | 'COVERAGE_ONLY' | 'LOG_ONLY';

export interface ExportBarangayVisitsParams {
  mode?: BarangayExportMode;
  yearFilter: string;
  quarterFilter: QuarterFilter | null;
  datePreset?: DatePresetFilter | null;
  dateBounds?: { start: string; end: string; label: string } | null;
  municipalityFilter: string;
  searchQuery: string;
  selectedBarangay: string | null;
  coverageSummaries: BarangayCoverageSummary[];
  filteredVisits: BarangayVisit[];
}

export interface ExportBarangayVisitsResult {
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
const EMERALD_BG = 'FFDCFCE7';
const EMERALD_TEXT = 'FF166534';
const AMBER_BG = 'FFFEF3C7';
const AMBER_TEXT = 'FF92400E';

const THIN_BORDER = {
  top: { style: 'thin' as const, color: { argb: SLATE_BORDER } },
  left: { style: 'thin' as const, color: { argb: SLATE_BORDER } },
  bottom: { style: 'thin' as const, color: { argb: SLATE_BORDER } },
  right: { style: 'thin' as const, color: { argb: SLATE_BORDER } },
};

const sanitizeFilenameToken = (value: string): string =>
  value
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'All';

export const buildBarangayExportFilename = ({
  mode = 'FULL',
  yearFilter,
  quarterFilter,
  datePreset = null,
  dateBounds = null,
  municipalityFilter,
}: Pick<
  ExportBarangayVisitsParams,
  'mode' | 'yearFilter' | 'quarterFilter' | 'datePreset' | 'dateBounds' | 'municipalityFilter'
>): string => {
  const muniToken =
    municipalityFilter === 'ALL'
      ? 'All-Municipalities'
      : sanitizeFilenameToken(municipalityFilter);

  const suffix =
    mode === 'COVERAGE_ONLY'
      ? '_Coverage-Summary'
      : mode === 'LOG_ONLY'
      ? '_Visit-Log'
      : '';

  let timeframeSlug: string;
  if (datePreset && dateBounds) {
    if (datePreset === 'TODAY') {
      timeframeSlug = `Today_${sanitizeFilenameToken(dateBounds.start)}`;
    } else if (datePreset === 'LAST_7_DAYS') {
      timeframeSlug = 'Last-7-Days';
    } else if (datePreset === 'THIS_MONTH') {
      timeframeSlug = `This-Month_${sanitizeFilenameToken(dateBounds.start.slice(0, 7))}`;
    } else {
      timeframeSlug = `${sanitizeFilenameToken(dateBounds.start)}_to_${sanitizeFilenameToken(
        dateBounds.end
      )}`;
    }
  } else {
    const yearToken = yearFilter === 'ALL' ? 'All-Years' : sanitizeFilenameToken(yearFilter);
    const quarterToken =
      !quarterFilter || quarterFilter === 'ALL' ? 'All-Quarters' : quarterFilter;
    timeframeSlug = `${yearToken}_${quarterToken}`;
  }

  return `DASURECO_Barangay_Visits_${timeframeSlug}_${muniToken}${suffix}.xlsx`;
};

const formatExportTimestamp = (date: Date): string => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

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
  cell.border = THIN_BORDER;
};

const autoSizeWorksheetColumns = (
  worksheet: Worksheet,
  options?: {
    minWidth?: number;
    maxWidth?: number;
    padding?: number;
    colOverrides?: Record<number, { min?: number; max?: number }>;
  }
) => {
  const minWidth = options?.minWidth ?? 12;
  const maxWidth = options?.maxWidth ?? 52;
  const padding = options?.padding ?? 4;

  worksheet.columns.forEach((column, idx) => {
    const colNumber = idx + 1;
    let longest = 0;

    column.eachCell?.({ includeEmpty: false }, (cell) => {
      // Skip horizontally merged banner cells so they don't bloat column A
      if (cell.isMerged && cell.master !== cell) return;
      if (cell.isMerged && cell.master === cell) {
        const range = worksheet.model.merges?.find((m) =>
          m.startsWith(`${cell.address}:`)
        );
        if (range) {
          const [, endAddr] = range.split(':');
          const startCol = cell.address.replace(/\d+/g, '');
          const endCol = endAddr?.replace(/\d+/g, '');
          if (startCol && endCol && startCol !== endCol) return;
        }
      }

      const raw = cell.value;
      if (raw === null || raw === undefined) return;
      const text =
        typeof raw === 'object' && 'richText' in raw
          ? raw.richText.map((r) => r.text).join('')
          : String(raw);

      for (const line of text.split(/\r?\n/)) {
        if (line.length > longest) longest = line.length;
      }
    });

    const override = options?.colOverrides?.[colNumber];
    const colMin = override?.min ?? minWidth;
    const colMax = override?.max ?? maxWidth;
    column.width = Math.min(colMax, Math.max(colMin, longest + padding));
  });
};

const buildSummarySheet = (
  workbook: InstanceType<typeof import('exceljs').Workbook>,
  params: ExportBarangayVisitsParams,
  exportedAt: string
) => {
  const ws = workbook.addWorksheet('Summary', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  // Row 1: Main Banner (frozen top row)
  ws.mergeCells('A1:F1');
  const titleCell = ws.getCell('A1');
  titleCell.value = 'DASURECO Solar Business Unit — Barangay Visit Monitoring';
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: WHITE } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND_TEAL } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(1).height = 32;

  // Row 2: Subtitle Banner
  ws.mergeCells('A2:F2');
  const subtitleCell = ws.getCell('A2');
  subtitleCell.value = 'Quarterly Field Coverage & Barangay Visit Report';
  subtitleCell.font = { name: 'Calibri', size: 10.5, italic: true, color: { argb: BRAND_TEAL_DARK } };
  subtitleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND_TEAL_SOFT } };
  subtitleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(2).height = 22;

  ws.addRow([]);

  // Applied Filters Section
  const filterHeaderRow = ws.addRow(['APPLIED REPORT FILTERS', '', '', 'COVERAGE OVERVIEW', '', '']);
  ws.mergeCells(`A${filterHeaderRow.number}:C${filterHeaderRow.number}`);
  ws.mergeCells(`D${filterHeaderRow.number}:F${filterHeaderRow.number}`);
  filterHeaderRow.height = 24;
  [1, 2, 3, 4, 5, 6].forEach((c) => {
    const cell = filterHeaderRow.getCell(c);
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: WHITE } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND_TEAL_DARK } };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
    cell.border = THIN_BORDER;
  });

  const totalSites = params.coverageSummaries.length;
  const visitedCount = params.coverageSummaries.filter((s) => s.visit_count > 0).length;
  const unvisitedCount = totalSites - visitedCount;
  const coverageRatio = totalSites > 0 ? visitedCount / totalSites : 0;
  const totalLoggedVisits = params.filteredVisits.length;

  const yearDisplay = sanitizeSpreadsheetCell(
    params.yearFilter === 'ALL' ? 'All Years' : params.yearFilter
  );
  const quarterDisplay = sanitizeSpreadsheetCell(
    !params.quarterFilter || params.quarterFilter === 'ALL'
      ? 'All Quarters'
      : params.quarterFilter
  );
  const muniDisplay = sanitizeSpreadsheetCell(
    params.municipalityFilter === 'ALL'
      ? 'All Municipalities'
      : params.municipalityFilter
  );
  const searchDisplay = sanitizeSpreadsheetCell(params.searchQuery.trim() || 'None');
  const drilldownDisplay = sanitizeSpreadsheetCell(params.selectedBarangay || 'None');

  const isPresetActive = Boolean(params.datePreset && params.dateBounds);
  const firstFilterLabel = isPresetActive ? 'Timeframe Preset' : 'Year';
  const firstFilterVal = isPresetActive
    ? sanitizeSpreadsheetCell(params.dateBounds!.label)
    : yearDisplay;
  const secondFilterLabel = isPresetActive ? 'Date Range' : 'Quarter';
  const secondFilterVal = isPresetActive
    ? sanitizeSpreadsheetCell(`${params.dateBounds!.start} to ${params.dateBounds!.end}`)
    : quarterDisplay;

  const kvPairs: Array<[string, string | number, string, string | number, string?]> = [
    [firstFilterLabel, firstFilterVal, 'Total Covered Sites', totalSites],
    [secondFilterLabel, secondFilterVal, 'Visited Barangays', visitedCount],
    ['Municipality', muniDisplay, 'Unvisited Barangays', unvisitedCount],
    ['Search Query', searchDisplay, 'Coverage Percentage', coverageRatio, '0.0%'],
    ['Barangay Drilldown', drilldownDisplay, 'Visit Log Records', totalLoggedVisits],
    [
      'Exported Date/Time',
      sanitizeSpreadsheetCell(exportedAt),
      'Report Scope',
      params.selectedBarangay ? 'Filtered Drilldown' : 'Matching Filters',
    ],
  ];

  kvPairs.forEach(([leftLabel, leftVal, rightLabel, rightVal, rightFmt], index) => {
    const safeLeftVal =
      typeof leftVal === 'number' ? leftVal : sanitizeSpreadsheetCell(leftVal);
    const safeRightVal =
      typeof rightVal === 'number' ? rightVal : sanitizeSpreadsheetCell(rightVal);
    const r = ws.addRow([leftLabel, safeLeftVal, '', rightLabel, safeRightVal, '']);
    ws.mergeCells(`B${r.number}:C${r.number}`);
    ws.mergeCells(`E${r.number}:F${r.number}`);
    r.height = 21;
    const zebra = index % 2 === 1;

    styleDataCell(r.getCell(1), { zebra, bold: true, color: SLATE_MUTED });
    styleDataCell(r.getCell(2), { zebra });
    styleDataCell(r.getCell(3), { zebra });
    styleDataCell(r.getCell(4), { zebra, bold: true, color: SLATE_MUTED });
    styleDataCell(r.getCell(5), {
      zebra,
      bold: true,
      align: typeof rightVal === 'number' ? 'right' : 'left',
      color: leftLabel === 'Search Query' ? BRAND_TEAL_DARK : SLATE_TEXT,
    });
    styleDataCell(r.getCell(6), { zebra });
    if (rightFmt) {
      r.getCell(5).numFmt = rightFmt;
    }
  });

  ws.addRow([]);

  // Municipality Breakdown Section
  const breakdownBanner = ws.addRow(['MUNICIPALITY SUMMARY BREAKDOWN']);
  ws.mergeCells(`A${breakdownBanner.number}:F${breakdownBanner.number}`);
  breakdownBanner.height = 24;
  for (let c = 1; c <= 6; c++) {
    const cell = breakdownBanner.getCell(c);
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: WHITE } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND_TEAL_DARK } };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
    cell.border = THIN_BORDER;
  }

  const muniHeader = ws.addRow([
    'Municipality',
    'Total Sites',
    'Visited',
    'Unvisited',
    'Coverage %',
    'Total Visits',
  ]);
  styleHeaderRow(muniHeader, 24);
  [2, 3, 4, 5, 6].forEach((idx) => {
    muniHeader.getCell(idx).alignment = { vertical: 'middle', horizontal: 'right' };
  });

  const muniMap = new Map<
    string,
    { total: number; visited: number; unvisited: number; visits: number }
  >();
  for (const s of params.coverageSummaries) {
    const key = s.municipality || 'Unassigned';
    const current = muniMap.get(key) ?? {
      total: 0,
      visited: 0,
      unvisited: 0,
      visits: 0,
    };
    current.total += 1;
    if (s.visit_count > 0) {
      current.visited += 1;
    } else {
      current.unvisited += 1;
    }
    current.visits += s.visit_count;
    muniMap.set(key, current);
  }

  const muniEntries = Array.from(muniMap.entries()).sort(([a], [b]) =>
    a.localeCompare(b)
  );

  let grandVisits = 0;
  muniEntries.forEach(([muni, counts], idx) => {
    grandVisits += counts.visits;
    const ratio = counts.total > 0 ? counts.visited / counts.total : 0;
    const row = ws.addRow([
      sanitizeSpreadsheetCell(muni),
      counts.total,
      counts.visited,
      counts.unvisited,
      ratio,
      counts.visits,
    ]);
    row.height = 21;
    const zebra = idx % 2 === 1;
    styleDataCell(row.getCell(1), { zebra, bold: true });
    styleDataCell(row.getCell(2), { zebra, align: 'right' });
    styleDataCell(row.getCell(3), {
      zebra,
      align: 'right',
      color: counts.visited > 0 ? EMERALD_TEXT : SLATE_TEXT,
    });
    styleDataCell(row.getCell(4), {
      zebra,
      align: 'right',
      color: counts.unvisited > 0 ? AMBER_TEXT : SLATE_MUTED,
    });
    styleDataCell(row.getCell(5), { zebra, align: 'right', bold: true });
    row.getCell(5).numFmt = '0.0%';
    styleDataCell(row.getCell(6), { zebra, align: 'right' });
  });

  const totalRow = ws.addRow([
    'TOTAL',
    totalSites,
    visitedCount,
    unvisitedCount,
    coverageRatio,
    grandVisits,
  ]);
  totalRow.height = 23;
  for (let c = 1; c <= 6; c++) {
    styleDataCell(totalRow.getCell(c), {
      bold: true,
      fill: BRAND_TEAL_SOFT,
      color: BRAND_TEAL_DARK,
      align: c === 1 ? 'left' : 'right',
    });
  }
  totalRow.getCell(5).numFmt = '0.0%';

  autoSizeWorksheetColumns(ws, {
    minWidth: 14,
    maxWidth: 38,
    padding: 4,
    colOverrides: {
      1: { min: 24, max: 34 },
      2: { min: 16, max: 26 },
      4: { min: 22, max: 30 },
    },
  });
};

const buildCoverageSheet = (
  workbook: InstanceType<typeof import('exceljs').Workbook>,
  summaries: BarangayCoverageSummary[]
) => {
  const ws = workbook.addWorksheet('Barangay Coverage', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  const headerRow = ws.addRow([
    'Barangay / Site',
    'Municipality',
    'Coverage Status',
    'Visit Count',
    'Last Visited',
    'Latest Remarks',
  ]);
  styleHeaderRow(headerRow, 26);
  headerRow.getCell(3).alignment = { vertical: 'middle', horizontal: 'center' };
  headerRow.getCell(4).alignment = { vertical: 'middle', horizontal: 'right' };
  headerRow.getCell(5).alignment = { vertical: 'middle', horizontal: 'center' };

  ws.autoFilter = 'A1:F1';

  summaries.forEach((item, idx) => {
    const isVisited = item.visit_count > 0;
    const row = ws.addRow([
      sanitizeSpreadsheetCell(item.barangay),
      sanitizeSpreadsheetCell(item.municipality),
      isVisited ? 'Visited' : 'Unvisited',
      item.visit_count,
      sanitizeSpreadsheetCell(item.last_visited_date || '—'),
      sanitizeSpreadsheetCell(isVisited ? item.latest_remarks || 'No remarks' : '—'),
    ]);
    row.height = item.latest_remarks && item.latest_remarks.length > 70 ? 34 : 22;
    const zebra = idx % 2 === 1;

    styleDataCell(row.getCell(1), { zebra, bold: true });
    styleDataCell(row.getCell(2), { zebra, color: SLATE_MUTED });
    styleDataCell(row.getCell(3), {
      align: 'center',
      bold: true,
      fill: isVisited ? EMERALD_BG : AMBER_BG,
      color: isVisited ? EMERALD_TEXT : AMBER_TEXT,
    });
    styleDataCell(row.getCell(4), { zebra, align: 'right', bold: isVisited });
    styleDataCell(row.getCell(5), { zebra, align: 'center', color: item.last_visited_date ? SLATE_TEXT : SLATE_MUTED });
    styleDataCell(row.getCell(6), {
      zebra,
      wrapText: true,
      italic: !isVisited || !item.latest_remarks,
      color: isVisited && item.latest_remarks ? SLATE_TEXT : SLATE_MUTED,
    });
  });

  autoSizeWorksheetColumns(ws, {
    minWidth: 14,
    maxWidth: 54,
    padding: 4,
    colOverrides: {
      1: { min: 22, max: 36 },
      2: { min: 18, max: 30 },
      3: { min: 16, max: 20 },
      4: { min: 13, max: 16 },
      5: { min: 14, max: 18 },
      6: { min: 28, max: 56 },
    },
  });
};

const buildVisitLogSheet = (
  workbook: InstanceType<typeof import('exceljs').Workbook>,
  visits: BarangayVisit[]
) => {
  const ws = workbook.addWorksheet('Visit Log', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  const headerRow = ws.addRow([
    'Visit ID',
    'Visit Date',
    'Quarter',
    'Barangay',
    'Municipality',
    'Field Remarks',
    'Encoded By',
  ]);
  styleHeaderRow(headerRow, 26);
  headerRow.getCell(2).alignment = { vertical: 'middle', horizontal: 'center' };
  headerRow.getCell(3).alignment = { vertical: 'middle', horizontal: 'center' };

  ws.autoFilter = 'A1:G1';

  visits.forEach((v, idx) => {
    const quarter = getQuarterFromDate(v.visit_date) || '—';
    const hasRemarks = Boolean(v.remarks?.trim());
    const row = ws.addRow([
      sanitizeSpreadsheetCell(v.id),
      sanitizeSpreadsheetCell(v.visit_date),
      sanitizeSpreadsheetCell(quarter),
      sanitizeSpreadsheetCell(v.barangay),
      sanitizeSpreadsheetCell(v.municipality),
      sanitizeSpreadsheetCell(hasRemarks ? v.remarks : 'No remarks'),
      sanitizeSpreadsheetCell(v.encoded_by),
    ]);
    row.height = hasRemarks && v.remarks.length > 70 ? 34 : 22;
    const zebra = idx % 2 === 1;

    styleDataCell(row.getCell(1), { zebra, bold: true, color: BRAND_TEAL_DARK });
    styleDataCell(row.getCell(2), { zebra, align: 'center' });
    styleDataCell(row.getCell(3), { zebra, align: 'center', bold: true });
    styleDataCell(row.getCell(4), { zebra, bold: true });
    styleDataCell(row.getCell(5), { zebra, color: SLATE_MUTED });
    styleDataCell(row.getCell(6), {
      zebra,
      wrapText: true,
      italic: !hasRemarks,
      color: hasRemarks ? SLATE_TEXT : SLATE_MUTED,
    });
    styleDataCell(row.getCell(7), { zebra });
  });

  autoSizeWorksheetColumns(ws, {
    minWidth: 12,
    maxWidth: 56,
    padding: 4,
    colOverrides: {
      1: { min: 13, max: 18 },
      2: { min: 14, max: 18 },
      3: { min: 11, max: 14 },
      4: { min: 22, max: 36 },
      5: { min: 18, max: 30 },
      6: { min: 28, max: 58 },
      7: { min: 20, max: 32 },
    },
  });
};

export const exportBarangayVisitsToExcel = async (
  params: ExportBarangayVisitsParams
): Promise<ExportBarangayVisitsResult> => {
  const mode: BarangayExportMode = params.mode ?? 'FULL';
  const ExcelModule = await import('exceljs');
  const ExcelJS = ExcelModule.default ?? ExcelModule;
  const workbook = new ExcelJS.Workbook();

  const now = new Date();
  workbook.creator = 'DASURECO SBU System';
  workbook.created = now;
  workbook.modified = now;

  if (mode === 'FULL') {
    buildSummarySheet(workbook, params, formatExportTimestamp(now));
    buildCoverageSheet(workbook, params.coverageSummaries);
    buildVisitLogSheet(workbook, params.filteredVisits);
  } else if (mode === 'COVERAGE_ONLY') {
    buildCoverageSheet(workbook, params.coverageSummaries);
  } else {
    buildVisitLogSheet(workbook, params.filteredVisits);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const filename = buildBarangayExportFilename({
    mode,
    yearFilter: params.yearFilter,
    quarterFilter: params.quarterFilter,
    datePreset: params.datePreset ?? null,
    dateBounds: params.dateBounds ?? null,
    municipalityFilter: params.municipalityFilter,
  });

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);

  const reportLabel =
    mode === 'COVERAGE_ONLY'
      ? 'coverage summary'
      : mode === 'LOG_ONLY'
      ? 'visit log'
      : 'report';

  let periodDescriptor: string;
  if (params.datePreset && params.dateBounds) {
    periodDescriptor = params.dateBounds.label;
  } else {
    const yearLabel = params.yearFilter === 'ALL' ? 'All Years' : params.yearFilter;
    const quarterLabel =
      !params.quarterFilter || params.quarterFilter === 'ALL'
        ? 'All Quarters'
        : params.quarterFilter;
    periodDescriptor = `${yearLabel} ${quarterLabel}`;
  }

  return {
    filename,
    toastMessage: `Exported ${periodDescriptor} ${reportLabel}`,
  };
};
