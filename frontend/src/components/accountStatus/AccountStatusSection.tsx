import React, { useState, useEffect, useMemo, useRef, useDeferredValue } from 'react';
import {
  Users,
  Upload,
  FileSpreadsheet,
  Search,
  X,
  Clock,
  CheckCircle2,
  AlertTriangle,
  UserX,
  HelpCircle,
  MoreVertical,
  Activity,
  Tag,
  Loader2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Lock,
  GitCompare,
  ArrowUpDown,
  FolderKanban,
} from 'lucide-react';
import {
  ACCOUNT_MOVEMENT_OPTIONS,
  ACCOUNT_STATUS_META,
  AccountStatusEnrichedRecord,
  AccountStatusMovement,
  AccountStatusParsePreview,
  AccountStatusRecord,
  AccountStatusSnapshot,
  AccountStatusSnapshotSummaryItem,
  AccountStatusType,
  SHORT_MONTHS,
  canEditAccountStatus,
  computeAccountMovement,
  computeSummaryFromRecords,
  formatDisplayText,
  formatLongPeriod,
  formatShortPeriod,
} from '../../types/accountStatus';
import { api } from '../../api';
import { useNotification } from '../../context/NotificationContext';
import { IconBox } from '../common/IconBox';
import {
  TableContainer,
  TableThead,
  TABLE_BODY_CLASS,
  STICKY_RIGHT_SHADOW_CLASS,
  getClickableRowProps,
  getTableCellClass,
  getTableRowClass,
  useHorizontalScrollShadow,
} from '../common/TableContainer';
import { RoundedSelect, RoundedSelectOption } from '../common/RoundedSelect';
import { RowActionMenuState } from '../common/RowActionMenuPortal';
import { RowActionMenu, RowActionMenuItem } from '../common/RowActionMenu';
import { exportAccountStatusToExcel } from '../../utils/exportAccountStatusExcel';
import {
  aggregateLocationSummaries,
  buildBarangayRegistryIndex,
  extractAccountLocation,
} from '../../utils/accountStatusLocation';
import { API_BASE } from '../../config/apiConfig';
import { authFetch } from '../../utils/authToken';
import type { BarangayItem } from '../../types/auth';
import type { ParsedAccountLocation } from '../../types/accountStatus';
import { SearchableLocationSelect } from '../serviceMemos/SearchableLocationSelect';
import { AccountStatusLocationSummaryTable } from './AccountStatusLocationSummaryTable';
import { AccountStatusImportModal } from './AccountStatusImportModal';
import { AccountStatusWorkbooksModal } from './AccountStatusWorkbooksModal';
import { AccountTelemetryModal } from './AccountTelemetryModal';
import { UpdateAccountStatusModal } from './UpdateAccountStatusModal';
import type { AccountTaggingFilterPreset } from '../../types/technicalSummary';

interface AccountStatusSectionProps {
  currentUser?: {
    id?: string;
    name: string;
    username: string;
    personnel_type?: string;
    is_admin?: boolean;
    allowed_subtabs?: string[];
  } | null;
  filterPreset?: AccountTaggingFilterPreset | null;
}

type StatusFilter = 'ALL' | AccountStatusType;
type MovementFilter = 'ALL' | AccountStatusMovement;

const PAGE_SIZE_OPTIONS: RoundedSelectOption[] = [
  { value: '25', label: '25 rows' },
  { value: '50', label: '50 rows' },
  { value: '100', label: '100 rows' },
];

const STATUS_PILLS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'EXPIRED', label: 'Expired' },
  { value: 'DORMANT', label: 'Dormant' },
  { value: 'NEVER LOADED', label: 'Never Loaded' },
];

function formatSyncTimestamp(iso?: string | null): string {
  if (!iso) return 'Not yet synced';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatStatusLabel(status: AccountStatusType): string {
  if (status === 'ACTIVE') return 'Active';
  if (status === 'EXPIRED') return 'Expired';
  if (status === 'DORMANT') return 'Dormant';
  return 'Never Loaded';
}

function formatDaysSince(val?: number | null): string | null {
  if (val === null || val === undefined || !Number.isFinite(val)) return null;
  const rounded = Math.round(val);
  return `${rounded.toLocaleString()} ${rounded === 1 ? 'day' : 'days'} since load`;
}

function snapshotToSummaryItem(snap: AccountStatusSnapshot): AccountStatusSnapshotSummaryItem {
  return {
    period: snap.period,
    fileName: snap.fileName,
    uploadedAt: snap.uploadedAt,
    uploadedBy: snap.uploadedBy,
    totalAccounts: snap.summaryCounts.total,
    activeCount: snap.summaryCounts.active,
    expiredCount: snap.summaryCounts.expired,
    dormantCount: snap.summaryCounts.dormant,
    neverLoadedCount: snap.summaryCounts.neverLoaded,
  };
}

function resolveSnapshotsSummary(
  serverSummary: AccountStatusSnapshotSummaryItem[] | undefined,
  ...fallbackSnapshots: Array<AccountStatusSnapshot | null | undefined>
): AccountStatusSnapshotSummaryItem[] {
  if (Array.isArray(serverSummary) && serverSummary.length > 0) {
    return serverSummary;
  }
  const byPeriod = new Map<string, AccountStatusSnapshotSummaryItem>();
  for (const snap of fallbackSnapshots) {
    if (snap && !byPeriod.has(snap.period)) {
      byPeriod.set(snap.period, snapshotToSummaryItem(snap));
    }
  }
  return Array.from(byPeriod.values()).sort((a, b) => b.period.localeCompare(a.period));
}

export const AccountStatusSection: React.FC<AccountStatusSectionProps> = ({
  currentUser,
  filterPreset,
}) => {
  const notify = useNotification();
  const canEdit = canEditAccountStatus(currentUser);

  // Snapshot State
  const [fallbackPeriod] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [periods, setPeriods] = useState<string[]>([]);
  const [snapshotsSummary, setSnapshotsSummary] = useState<AccountStatusSnapshotSummaryItem[]>([]);
  const [selectedPeriod, setSelectedPeriod] = useState<string | null>(null);
  const [explicitYear, setExplicitYear] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<AccountStatusSnapshot | null>(null);
  const [previousSnapshot, setPreviousSnapshot] = useState<AccountStatusSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [switchingPeriod, setSwitchingPeriod] = useState(false);

  // Filters & Pagination
  const [appliedPresetNonce, setAppliedPresetNonce] = useState<number | null>(
    filterPreset?.nonce ?? null
  );
  const [searchQuery, setSearchQuery] = useState(() => filterPreset?.searchQuery ?? '');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(
    () => filterPreset?.status ?? 'ALL'
  );
  const [movementFilter, setMovementFilter] = useState<MovementFilter>('ALL');
  const [municipalityFilter, setMunicipalityFilter] = useState<string>('ALL');
  const [selectedLocation, setSelectedLocation] = useState<ParsedAccountLocation | null>(null);
  const [barangaysList, setBarangaysList] = useState<BarangayItem[]>([]);
  const [pageSize, setPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);

  if (filterPreset && filterPreset.nonce !== appliedPresetNonce) {
    setAppliedPresetNonce(filterPreset.nonce);
    if (filterPreset.status) setStatusFilter(filterPreset.status);
    if (filterPreset.searchQuery !== undefined) setSearchQuery(filterPreset.searchQuery);
    setMovementFilter('ALL');
    setMunicipalityFilter('ALL');
    setSelectedLocation(null);
    setCurrentPage(1);
  }

  useEffect(() => {
    let active = true;
    authFetch(`${API_BASE}/api/reference/barangays`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && Array.isArray(data)) {
          setBarangaysList(data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Upload / Parse / Import State
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingTargetPeriodRef = useRef<string | null>(null);
  const [isParsingWorkbook, setIsParsingWorkbook] = useState(false);
  const [importPreview, setImportPreview] = useState<AccountStatusParsePreview | null>(null);
  const [importTargetPeriod, setImportTargetPeriod] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Row Actions & Modals
  const [isWorkbooksModalOpen, setIsWorkbooksModalOpen] = useState(false);
  const [telemetryRecord, setTelemetryRecord] = useState<AccountStatusRecord | null>(null);
  const [editingRecord, setEditingRecord] = useState<AccountStatusRecord | null>(null);
  const [actionMenu, setActionMenu] = useState<RowActionMenuState<AccountStatusRecord> | null>(null);
  const tableScrollRef = useRef<HTMLDivElement | null>(null);

  const actorUsername = currentUser?.username;
  const actorName = currentUser?.name;
  const notifyError = notify.error;

  const records = useMemo(() => snapshot?.records ?? [], [snapshot]);
  const summaryCounts = useMemo(
    () => snapshot?.summaryCounts ?? computeSummaryFromRecords(records),
    [snapshot, records]
  );

  const { canScrollRight } = useHorizontalScrollShadow(tableScrollRef, records.length);

  // Initial load (latest period)
  useEffect(() => {
    let active = true;
    api
      .getAccountStatus(undefined, actorUsername)
      .then((data) => {
        if (!active) return;
        setPeriods(data.periods ?? []);
        setSnapshotsSummary(
          data.periods?.length
            ? resolveSnapshotsSummary(
                data.snapshotsSummary,
                data.snapshot,
                data.previousSnapshot
              )
            : (data.snapshotsSummary ?? [])
        );
        setSelectedPeriod(data.selectedPeriod ?? null);
        setExplicitYear(data.selectedPeriod ? data.selectedPeriod.slice(0, 4) : null);
        setSnapshot(data.snapshot ?? null);
        setPreviousSnapshot(data.previousSnapshot ?? null);
      })
      .catch((err) => {
        if (!active) return;
        notifyError(
          err instanceof Error ? err.message : 'Could not load Account Status records.'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [actorUsername, notifyError]);

  const loadPeriod = async (period: string) => {
    try {
      setSwitchingPeriod(true);
      const data = await api.getAccountStatus(period, actorUsername);
      setPeriods(data.periods ?? []);
      setSnapshotsSummary(
        data.periods?.length
          ? resolveSnapshotsSummary(
              data.snapshotsSummary,
              data.snapshot,
              data.previousSnapshot
            )
          : (data.snapshotsSummary ?? [])
      );
      setSelectedPeriod(data.selectedPeriod ?? period);
      setExplicitYear(period.slice(0, 4));
      setSnapshot(data.snapshot ?? null);
      setPreviousSnapshot(data.previousSnapshot ?? null);
      if (!data.previousSnapshot) {
        setMovementFilter('ALL');
      }
      setCurrentPage(1);
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : `Could not load snapshot for ${period}.`
      );
    } finally {
      setSwitchingPeriod(false);
    }
  };

  // Period Navigation Computations
  const availableYears = useMemo(() => {
    const yrs = new Set<string>();
    for (const p of periods) {
      yrs.add(p.slice(0, 4));
    }
    if (selectedPeriod) {
      yrs.add(selectedPeriod.slice(0, 4));
    }
    if (yrs.size === 0) {
      yrs.add(fallbackPeriod.slice(0, 4));
    }
    return Array.from(yrs).sort((a, b) => b.localeCompare(a));
  }, [periods, selectedPeriod, fallbackPeriod]);

  const activeYear = explicitYear ?? selectedPeriod?.slice(0, 4) ?? availableYears[0];

  const yearOptions: RoundedSelectOption[] = useMemo(
    () => availableYears.map((yr) => ({ value: yr, label: yr })),
    [availableYears]
  );

  const uploadedPeriodSet = useMemo(() => new Set(periods), [periods]);

  const selectedPeriodIdx = selectedPeriod ? periods.indexOf(selectedPeriod) : -1;
  const canStepPrev = selectedPeriodIdx > 0;
  const canStepNext = selectedPeriodIdx >= 0 && selectedPeriodIdx < periods.length - 1;

  const handleStepPeriod = (dir: -1 | 1) => {
    if (selectedPeriodIdx < 0) return;
    const nextPeriod = periods[selectedPeriodIdx + dir];
    if (nextPeriod) {
      void loadPeriod(nextPeriod);
    }
  };

  const handleYearChange = (newYear: string) => {
    setExplicitYear(newYear);
    const inYear = periods.filter((p) => p.startsWith(`${newYear}-`));
    if (inYear.length === 0) return;
    const currentMm = selectedPeriod?.slice(5, 7);
    const sameMonth = currentMm ? inYear.find((p) => p.slice(5, 7) === currentMm) : undefined;
    const targetPeriod = sameMonth ?? inYear[inYear.length - 1];
    if (targetPeriod && targetPeriod !== selectedPeriod) {
      void loadPeriod(targetPeriod);
    }
  };

  // Previous Snapshot Status Lookup + Enriched Movement Rows
  const prevStatusByCode = useMemo(() => {
    const map = new Map<string, AccountStatusType>();
    if (!previousSnapshot) return map;
    for (const r of previousSnapshot.records) {
      map.set(r.UserCode.toUpperCase(), r.AccountStatus);
    }
    return map;
  }, [previousSnapshot]);

  const barangayIndex = useMemo(() => buildBarangayRegistryIndex(barangaysList), [barangaysList]);

  const enrichedRecords: AccountStatusEnrichedRecord[] = useMemo(() => {
    const hasPrev = Boolean(previousSnapshot);
    return records.map((record) => {
      const prevStatus = hasPrev ? prevStatusByCode.get(record.UserCode.toUpperCase()) : undefined;
      const { movement, previousStatus } = computeAccountMovement(
        record.AccountStatus,
        prevStatus,
        hasPrev
      );
      const location = extractAccountLocation(record.ADDRESS, barangayIndex);
      return { record, movement, previousStatus, location };
    });
  }, [records, previousSnapshot, prevStatusByCode, barangayIndex]);

  const locationSummaries = useMemo(
    () => aggregateLocationSummaries(enrichedRecords),
    [enrichedRecords]
  );

  const { locationSelectItems, locationCountsByLabel, locationByLabel } = useMemo(() => {
    const sorted = [...locationSummaries].sort(
      (a, b) => b.total - a.total || a.barangay.localeCompare(b.barangay)
    );
    const items: BarangayItem[] = [];
    const counts: Record<string, number> = {};
    const byLabel = new Map<string, ParsedAccountLocation>();

    for (const loc of sorted) {
      items.push({
        id: loc.key,
        name: loc.label,
        municipality: `${loc.municipality} · ${loc.dormant.toLocaleString()} dormant · ${loc.active.toLocaleString()} active`,
      });
      counts[loc.label] = loc.total;
      byLabel.set(loc.label, {
        key: loc.key,
        barangay: loc.barangay,
        municipality: loc.municipality,
        label: loc.label,
      });
    }

    return {
      locationSelectItems: items,
      locationCountsByLabel: counts,
      locationByLabel: byLabel,
    };
  }, [locationSummaries]);

  const movementCounts = useMemo(() => {
    const counts: Record<AccountStatusMovement, number> = {
      'Newly Dormant': 0,
      'Newly Expired': 0,
      Reactivated: 0,
      'New Account': 0,
      Unchanged: 0,
    };
    for (const item of enrichedRecords) {
      counts[item.movement]++;
    }
    return counts;
  }, [enrichedRecords]);

  const movementOptions: RoundedSelectOption[] = useMemo(() => {
    if (!previousSnapshot) {
      return [
        {
          value: 'ALL',
          label: 'Movements (Needs 2+ months)',
        },
      ];
    }

    const opts: RoundedSelectOption[] = [
      {
        value: 'ALL',
        label: 'All Movements',
        badge: enrichedRecords.length.toLocaleString(),
      },
    ];
    for (const m of ACCOUNT_MOVEMENT_OPTIONS) {
      opts.push({
        value: m,
        label: m,
        badge: movementCounts[m].toLocaleString(),
      });
    }
    return opts;
  }, [enrichedRecords.length, movementCounts, previousSnapshot]);

  const applyStatusFilter = (next: StatusFilter) => {
    setStatusFilter(next);
    setCurrentPage(1);
  };

  const applyMovementFilter = (next: MovementFilter) => {
    setMovementFilter(next);
    setCurrentPage(1);
  };

  const applySearchQuery = (next: string) => {
    setSearchQuery(next);
    setCurrentPage(1);
  };

  const applyPageSize = (nextSize: number) => {
    setPageSize(nextSize);
    setCurrentPage(1);
  };

  const handleMunicipalityFilterChange = (nextMuni: string) => {
    setMunicipalityFilter(nextMuni);
    if (nextMuni !== 'ALL' && selectedLocation && selectedLocation.municipality !== nextMuni) {
      setSelectedLocation(null);
    }
    setCurrentPage(1);
  };

  const handleSelectLocation = (nextLoc: ParsedAccountLocation | null) => {
    setSelectedLocation(nextLoc);
    setCurrentPage(1);
  };

  const handleLocationDropdownChange = (label: string) => {
    if (!label) {
      setSelectedLocation(null);
      setMunicipalityFilter('ALL');
      setCurrentPage(1);
      return;
    }
    const matched = locationByLabel.get(label) ?? null;
    setSelectedLocation(matched);
    if (matched && municipalityFilter !== 'ALL' && matched.municipality !== municipalityFilter) {
      setMunicipalityFilter('ALL');
    }
    setCurrentPage(1);
  };

  const filteredRecords = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    return enrichedRecords.filter(({ record: rec, movement, location }) => {
      if (statusFilter !== 'ALL' && rec.AccountStatus !== statusFilter) {
        return false;
      }
      if (movementFilter !== 'ALL' && movement !== movementFilter) {
        return false;
      }
      if (selectedLocation) {
        if (location.key !== selectedLocation.key) return false;
      } else if (municipalityFilter !== 'ALL') {
        if (location.municipality !== municipalityFilter) return false;
      }
      if (!q) return true;
      const codeMatch = rec.UserCode.toLowerCase().includes(q);
      const nameMatch = (rec.UserName ?? '').toLowerCase().includes(q);
      const addrMatch = (rec.ADDRESS ?? '').toLowerCase().includes(q);
      const locMatch = location.label.toLowerCase().includes(q);
      return codeMatch || nameMatch || addrMatch || locMatch;
    });
  }, [
    enrichedRecords,
    statusFilter,
    movementFilter,
    selectedLocation,
    municipalityFilter,
    deferredSearchQuery,
  ]);

  const totalFiltered = filteredRecords.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedRecords = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, safePage, pageSize]);

  const showingStart = totalFiltered === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const showingEnd = Math.min(safePage * pageSize, totalFiltered);

  const handleToggleStatusFilter = (target: StatusFilter) => {
    setStatusFilter((prev) => (prev === target ? 'ALL' : target));
    setCurrentPage(1);
  };

  const triggerWorkbookPicker = (targetPeriod: string | null = null) => {
    pendingTargetPeriodRef.current = targetPeriod;
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const requestedPeriod = pendingTargetPeriodRef.current;
    pendingTargetPeriodRef.current = null;
    if (!file) return;

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
      notify.error('Please select a valid Excel workbook (.xlsx or .xls).');
      return;
    }

    try {
      setIsParsingWorkbook(true);
      const preview = await api.parseAccountStatusWorkbook(file, actorUsername);
      setImportTargetPeriod(requestedPeriod);
      setImportPreview(preview);
    } catch (err) {
      notify.error(
        err instanceof Error ? err.message : 'Failed to read the selected Excel workbook.'
      );
    } finally {
      setIsParsingWorkbook(false);
    }
  };

  const handleConfirmImport = async (period: string, preserveManualOverrides: boolean) => {
    if (!importPreview) return;
    try {
      setIsImporting(true);
      const res = await api.importAccountStatusRows(
        {
          period,
          fileName: importPreview.filename,
          records: importPreview.rows,
          preserveManualOverrides,
          uploadedBy: actorName,
        },
        actorUsername
      );
      setPeriods(res.periods);
      if (Array.isArray(res.snapshotsSummary) && res.snapshotsSummary.length > 0) {
        setSnapshotsSummary(res.snapshotsSummary);
      } else {
        const nextItem = snapshotToSummaryItem(res.snapshot);
        setSnapshotsSummary((prev) =>
          [...prev.filter((s) => s.period !== nextItem.period), nextItem].sort((a, b) =>
            b.period.localeCompare(a.period)
          )
        );
      }
      setSelectedPeriod(res.period);
      setExplicitYear(res.period.slice(0, 4));
      setSnapshot(res.snapshot);
      setPreviousSnapshot(res.previousSnapshot ?? null);
      if (!res.previousSnapshot) {
        setMovementFilter('ALL');
      }
      setImportPreview(null);
      setImportTargetPeriod(null);
      setCurrentPage(1);

      const details = [`${res.importedCount.toLocaleString()} accounts saved to ${formatLongPeriod(res.period)}`];
      if (res.preservedOverrideCount > 0) {
        details.push(`${res.preservedOverrideCount.toLocaleString()} manual tags preserved`);
      }
      notify.success(`Snapshot imported (${details.join(' · ')}).`);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to import account rows.');
    } finally {
      setIsImporting(false);
    }
  };

  const handleDeleteSnapshot = async (period: string, adminPassword: string) => {
    const res = await api.deleteAccountStatusSnapshot(period, actorUsername, adminPassword);
    setPeriods(res.periods);
    setSnapshotsSummary(res.snapshotsSummary);

    if (res.periods.length === 0) {
      setSelectedPeriod(null);
      setExplicitYear(null);
      setSnapshot(null);
      setPreviousSnapshot(null);
      setSelectedLocation(null);
      setMunicipalityFilter('ALL');
      setMovementFilter('ALL');
      setCurrentPage(1);
    } else if (period === selectedPeriod) {
      const nextLatest = res.periods[res.periods.length - 1];
      setSelectedLocation(null);
      setMunicipalityFilter('ALL');
      await loadPeriod(nextLatest);
    } else if (selectedPeriod && period === previousSnapshot?.period) {
      await loadPeriod(selectedPeriod);
    }

    notify.success(`Removed ${formatLongPeriod(period)} workbook snapshot.`);
  };

  const handleUpdateAccountStatus = async (
    userCode: string,
    accountStatus: AccountStatusType,
    tagRemarks: string | null
  ) => {
    if (!selectedPeriod) {
      throw new Error('No reporting period selected.');
    }
    const res = await api.updateAccountStatus(
      selectedPeriod,
      userCode,
      { accountStatus, tagRemarks },
      actorUsername
    );
    setSnapshot((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        summaryCounts: res.summaryCounts,
        records: prev.records.map((item) =>
          item.UserCode === res.record.UserCode ? res.record : item
        ),
      };
    });
    setSnapshotsSummary((prev) =>
      prev.map((item) =>
        item.period === selectedPeriod
          ? {
              ...item,
              totalAccounts: res.summaryCounts.total,
              activeCount: res.summaryCounts.active,
              expiredCount: res.summaryCounts.expired,
              dormantCount: res.summaryCounts.dormant,
              neverLoadedCount: res.summaryCounts.neverLoaded,
            }
          : item
      )
    );
    notify.success(
      `Updated ${res.record.UserCode} to ${res.record.AccountStatus} (${formatShortPeriod(selectedPeriod, true)}).`
    );
  };

  const handleExportFiltered = async () => {
    if (filteredRecords.length === 0) {
      notify.info('There are no matching accounts to export.');
      return;
    }
    try {
      setIsExporting(true);
      const filteredSummary = computeSummaryFromRecords(
        filteredRecords.map((item) => item.record)
      );
      const filteredLocationSummaries = aggregateLocationSummaries(filteredRecords);
      const locationFilterLabel = selectedLocation
        ? selectedLocation.label
        : municipalityFilter !== 'ALL'
          ? `${municipalityFilter} (Municipality)`
          : 'All Locations';
      const result = await exportAccountStatusToExcel({
        records: filteredRecords,
        summary: filteredSummary,
        locationSummaries: filteredLocationSummaries,
        reportingPeriod: selectedPeriod,
        statusFilter,
        movementFilter,
        locationFilterLabel,
        searchQuery: deferredSearchQuery.trim(),
        lastUploadedAt: snapshot?.uploadedAt,
      });
      notify.success(result.toastMessage);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to export Excel file.');
    } finally {
      setIsExporting(false);
    }
  };

  const openActionMenu = (buttonEl: HTMLButtonElement, record: AccountStatusRecord) => {
    if (actionMenu?.item.UserCode === record.UserCode) {
      setActionMenu(null);
      return;
    }
    const rect = buttonEl.getBoundingClientRect();
    const containerRect = tableScrollRef.current?.getBoundingClientRect();
    setActionMenu({
      anchorRect: {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
      },
      containerBottom:
        containerRect && containerRect.height > 0 ? containerRect.bottom : window.innerHeight,
      item: record,
      key: record.UserCode,
    });
  };

  const getRowActionItems = (record: AccountStatusRecord): RowActionMenuItem[] => [
    {
      key: 'telemetry',
      label: 'View Telemetry Details',
      icon: Activity,
      tone: 'view',
      onClick: () => setTelemetryRecord(record),
    },
    {
      key: 'update-status',
      label: 'Update Account Status',
      icon: Tag,
      tone: 'edit',
      disabled: !canEdit,
      title: canEdit ? undefined : 'View-Only permission: re-tagging disabled',
      onClick: () => setEditingRecord(record),
    },
  ];

  const pctShare = (count: number) => {
    if (summaryCounts.total === 0) return '0.0%';
    return `${((count / summaryCounts.total) * 100).toFixed(1)}%`;
  };

  const prevCounts = previousSnapshot?.summaryCounts ?? null;
  const prevPeriodLabel = previousSnapshot
    ? formatShortPeriod(
        previousSnapshot.period,
        Boolean(selectedPeriod && previousSnapshot.period.slice(0, 4) !== selectedPeriod.slice(0, 4))
      )
    : null;

  const getDeltaBadge = (
    currentVal: number,
    prevVal: number | null,
    polarity: 'positiveGood' | 'negativeGood' | 'neutral'
  ): { text: string; className: string } => {
    if (prevVal === null || !prevPeriodLabel) {
      return {
        text: 'Baseline month',
        className:
          'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200/80 dark:border-slate-700',
      };
    }

    const diff = currentVal - prevVal;
    const sign = diff > 0 ? '+' : '';
    const text = `${sign}${diff.toLocaleString()} vs ${prevPeriodLabel}`;

    if (diff === 0 || polarity === 'neutral') {
      const neutralTeal = polarity === 'neutral' && diff > 0;
      return {
        text,
        className: neutralTeal
          ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border-teal-200/80 dark:border-teal-800/60'
          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700',
      };
    }

    const isGood = polarity === 'positiveGood' ? diff > 0 : diff < 0;
    return {
      text,
      className: isGood
        ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border-teal-200/80 dark:border-teal-800/60'
        : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-800/60',
    };
  };

  const kpiCards: Array<{
    key: StatusFilter;
    title: string;
    count: number;
    prevCount: number | null;
    polarity: 'positiveGood' | 'negativeGood' | 'neutral';
    share: string;
    icon: React.FC<{ className?: string; strokeWidth?: number }>;
    variant: 'teal' | 'amber' | 'rose' | 'slate';
    labelClass: string;
    activeClass: string;
  }> = [
    {
      key: 'ALL',
      title: 'Total Accounts',
      count: summaryCounts.total,
      prevCount: prevCounts ? prevCounts.total : null,
      polarity: 'neutral',
      share: '100% of ledger',
      icon: Users,
      variant: 'teal',
      labelClass: 'text-slate-600 dark:text-slate-300',
      activeClass:
        statusFilter === 'ALL'
          ? 'border-teal-500 dark:border-teal-400 ring-2 ring-teal-500/15'
          : 'border-slate-200/90 dark:border-slate-800 hover:border-teal-300 dark:hover:border-teal-700',
    },
    {
      key: 'ACTIVE',
      title: 'Active',
      count: summaryCounts.active,
      prevCount: prevCounts ? prevCounts.active : null,
      polarity: 'positiveGood',
      share: `${pctShare(summaryCounts.active)} share`,
      icon: CheckCircle2,
      variant: 'teal',
      labelClass: 'text-teal-700 dark:text-teal-300',
      activeClass:
        statusFilter === 'ACTIVE'
          ? `${ACCOUNT_STATUS_META.ACTIVE.cardBorderActive} ${ACCOUNT_STATUS_META.ACTIVE.cardRingActive}`
          : 'border-slate-200/90 dark:border-slate-800 hover:border-teal-300 dark:hover:border-teal-700',
    },
    {
      key: 'EXPIRED',
      title: 'Expired',
      count: summaryCounts.expired,
      prevCount: prevCounts ? prevCounts.expired : null,
      polarity: 'negativeGood',
      share: `${pctShare(summaryCounts.expired)} share`,
      icon: AlertTriangle,
      variant: 'amber',
      labelClass: 'text-amber-700 dark:text-amber-300',
      activeClass:
        statusFilter === 'EXPIRED'
          ? `${ACCOUNT_STATUS_META.EXPIRED.cardBorderActive} ${ACCOUNT_STATUS_META.EXPIRED.cardRingActive}`
          : 'border-slate-200/90 dark:border-slate-800 hover:border-amber-300 dark:hover:border-amber-700',
    },
    {
      key: 'DORMANT',
      title: 'Dormant',
      count: summaryCounts.dormant,
      prevCount: prevCounts ? prevCounts.dormant : null,
      polarity: 'negativeGood',
      share: `${pctShare(summaryCounts.dormant)} share`,
      icon: UserX,
      variant: 'rose',
      labelClass: 'text-rose-700 dark:text-rose-300',
      activeClass:
        statusFilter === 'DORMANT'
          ? `${ACCOUNT_STATUS_META.DORMANT.cardBorderActive} ${ACCOUNT_STATUS_META.DORMANT.cardRingActive}`
          : 'border-slate-200/90 dark:border-slate-800 hover:border-rose-300 dark:hover:border-rose-700',
    },
    {
      key: 'NEVER LOADED',
      title: 'Never Loaded',
      count: summaryCounts.neverLoaded,
      prevCount: prevCounts ? prevCounts.neverLoaded : null,
      polarity: 'negativeGood',
      share: `${pctShare(summaryCounts.neverLoaded)} share`,
      icon: HelpCircle,
      variant: 'slate',
      labelClass: 'text-slate-600 dark:text-slate-300',
      activeClass:
        statusFilter === 'NEVER LOADED'
          ? `${ACCOUNT_STATUS_META['NEVER LOADED'].cardBorderActive} ${ACCOUNT_STATUS_META['NEVER LOADED'].cardRingActive}`
          : 'border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-600',
    },
  ];

  const defaultModalPeriod = fallbackPeriod;

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      {/* Module Header Card */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <IconBox variant="teal">
              <Users className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-base sm:text-lg font-semibold tracking-[-0.01em] text-slate-900 dark:text-white">
                  Account Status Tagging (Active / Dormant)
                </h3>
                {selectedPeriod && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/70">
                    {formatLongPeriod(selectedPeriod)}
                  </span>
                )}
                {!canEdit && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                    <Lock className="w-3 h-3" />
                    View Only
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  Last Workbook Sync:{' '}
                  <strong className="font-medium text-slate-700 dark:text-slate-200">
                    {formatSyncTimestamp(snapshot?.uploadedAt)}
                  </strong>
                </span>
                {snapshot?.uploadedBy && (
                  <span>
                    by{' '}
                    <strong className="font-medium text-slate-700 dark:text-slate-200">
                      {snapshot.uploadedBy}
                    </strong>
                  </span>
                )}
                {snapshot?.fileName && (
                  <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {snapshot.fileName}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls"
              onChange={handleFileChange}
              className="hidden"
              aria-label="Upload vw_account_status Excel workbook"
            />
            {canEdit && (
              <button
                type="button"
                disabled={isParsingWorkbook}
                onClick={() => triggerWorkbookPicker(null)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60"
              >
                {isParsingWorkbook ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Reading Workbook...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" strokeWidth={2} />
                    <span>Upload Excel (.xlsx)</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsWorkbooksModalOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/80 transition-colors cursor-pointer tabular-nums"
            >
              <FolderKanban
                className="w-4 h-4 text-teal-600 dark:text-teal-400"
                strokeWidth={1.85}
              />
              <span>Manage Workbooks ({periods.length})</span>
            </button>
            <button
              type="button"
              disabled={isExporting || filteredRecords.length === 0}
              onClick={() => void handleExportFiltered()}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/80 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isExporting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                  <span>Exporting...</span>
                </>
              ) : (
                <>
                  <FileSpreadsheet
                    className="w-4 h-4 text-teal-600 dark:text-teal-400"
                    strokeWidth={1.85}
                  />
                  <span>Export Filtered</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Standardized Multi-Year & 12-Month Period Navigation Bar */}
      <div
        className="px-4 py-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-2.5"
        role="group"
        aria-label="Account status monthly snapshot selector"
      >
        <div className="flex flex-wrap lg:flex-nowrap items-center gap-1.5 min-w-0">
          <div className="inline-flex items-center gap-1 shrink-0">
            <RoundedSelect
              ariaLabel="Reporting year"
              value={activeYear}
              options={yearOptions}
              onChange={handleYearChange}
              menuWidthClass="min-w-[120px]"
            />

            <button
              type="button"
              onClick={() => handleStepPeriod(-1)}
              disabled={!canStepPrev || switchingPeriod}
              aria-label="Previous uploaded month"
              title="Previous uploaded month"
              className="h-9 w-8 inline-flex items-center justify-center rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleStepPeriod(1)}
              disabled={!canStepNext || switchingPeriod}
              aria-label="Next uploaded month"
              title="Next uploaded month"
              className="h-9 w-8 inline-flex items-center justify-center rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="inline-flex items-center gap-1 overflow-x-auto max-w-full pb-0.5 lg:pb-0">
            {SHORT_MONTHS.map((mLabel, idx) => {
              const mm = String(idx + 1).padStart(2, '0');
              const periodKey = `${activeYear}-${mm}`;
              const hasSnapshot = uploadedPeriodSet.has(periodKey);
              const isActive = selectedPeriod === periodKey;

              return (
                <button
                  key={mm}
                  type="button"
                  disabled={!hasSnapshot || switchingPeriod}
                  onClick={() => {
                    if (hasSnapshot && !isActive) {
                      void loadPeriod(periodKey);
                    }
                  }}
                  title={
                    hasSnapshot
                      ? `View ${formatLongPeriod(periodKey)} snapshot`
                      : `No workbook uploaded for ${mLabel} ${activeYear}`
                  }
                  className={`h-9 inline-flex items-center px-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                    !hasSnapshot
                      ? 'bg-slate-50 dark:bg-slate-800/40 text-slate-400 dark:text-slate-500 opacity-40 cursor-not-allowed'
                      : isActive
                        ? 'bg-teal-600 text-white shadow-xs cursor-pointer'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer'
                  }`}
                >
                  {mLabel}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 text-[11px] font-medium text-slate-500 dark:text-slate-400">
          {switchingPeriod ? (
            <span className="inline-flex items-center gap-1.5 text-teal-700 dark:text-teal-300">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Loading snapshot...</span>
            </span>
          ) : previousSnapshot ? (
            <>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70">
                <GitCompare className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>
                  MoM vs{' '}
                  <strong className="font-semibold text-slate-700 dark:text-slate-200">
                    {formatShortPeriod(previousSnapshot.period, true)}
                  </strong>
                </span>
              </span>
              <button
                type="button"
                onClick={() => setIsWorkbooksModalOpen(true)}
                title="Open Uploaded Excel Workbooks Manager"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800/70 hover:bg-teal-50/70 dark:hover:bg-teal-950/40 text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-300 border border-slate-200/80 dark:border-slate-700/70 hover:border-teal-300 dark:hover:border-teal-700 transition-colors cursor-pointer tabular-nums"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>
                  {periods.length} month{periods.length === 1 ? '' : 's'} stored
                </span>
              </button>
            </>
          ) : periods.length > 0 ? (
            <button
              type="button"
              onClick={() => setIsWorkbooksModalOpen(true)}
              title="Open Uploaded Excel Workbooks Manager"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800/70 hover:bg-teal-50/70 dark:hover:bg-teal-950/40 text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-300 border border-slate-200/80 dark:border-slate-700/70 hover:border-teal-300 dark:hover:border-teal-700 transition-colors cursor-pointer tabular-nums"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>
                Baseline snapshot ({periods.length} month{periods.length === 1 ? '' : 's'} stored)
              </span>
            </button>
          ) : null}
        </div>
      </div>

      {/* 5-Card Status Summary Grid with MoM Delta Pills */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          const isActive = statusFilter === card.key;
          const delta = getDeltaBadge(card.count, card.prevCount, card.polarity);

          return (
            <button
              key={card.key}
              type="button"
              onClick={() =>
                card.key === 'ALL' ? applyStatusFilter('ALL') : handleToggleStatusFilter(card.key)
              }
              aria-pressed={isActive}
              className={`text-left p-4 rounded-2xl bg-white dark:bg-slate-900 border shadow-xs transition-[transform,opacity,background-color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer space-y-2.5 ${card.activeClass}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-semibold ${card.labelClass}`}>{card.title}</span>
                <IconBox variant={card.variant}>
                  <Icon className="w-[18px] h-[18px]" strokeWidth={1.85} />
                </IconBox>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display text-2xl font-bold tracking-[-0.02em] text-slate-900 dark:text-white tabular-nums">
                  {card.count.toLocaleString()}
                </span>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                  {card.share}
                </span>
              </div>
              <div>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border tabular-nums ${delta.className}`}
                >
                  {delta.text}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Collapsible Summary Monitoring per Location Card */}
      <AccountStatusLocationSummaryTable
        summaries={locationSummaries}
        municipalityFilter={municipalityFilter}
        onMunicipalityFilterChange={handleMunicipalityFilterChange}
        selectedLocation={selectedLocation}
        onSelectLocation={handleSelectLocation}
      />

      {/* Filter Toolbar + Table Container Card */}
      <div className="space-y-3">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative min-w-[240px] flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => applySearchQuery(e.target.value)}
                placeholder="Search by UserCode, UserName, or ADDRESS..."
                aria-label="Search accounts by UserCode, UserName, or ADDRESS"
                className="w-full h-9 pl-9 pr-8 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => applySearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Location Selector */}
            <SearchableLocationSelect
              value={selectedLocation?.label ?? ''}
              onChange={handleLocationDropdownChange}
              memoBarangays={[]}
              allBarangays={locationSelectItems}
              placeholder="All Locations"
              allOptionsLabel="Locations (Barangay, Municipality)"
              allowClear
              clearLabel="All Locations"
              compact
              wrapperClassName="w-full sm:w-64 shrink-0"
              countsByLabel={locationCountsByLabel}
            />

            {/* Status Pills + Movement Filter + Rows Per Page */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div
                role="group"
                aria-label="Filter by account status"
                className="h-9 inline-flex items-center gap-1 px-1 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70 overflow-x-auto max-w-full"
              >
                {STATUS_PILLS.map((pill) => {
                  const active = statusFilter === pill.value;
                  return (
                    <button
                      key={pill.value}
                      type="button"
                      onClick={() => applyStatusFilter(pill.value)}
                      className={`h-7 px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-[transform,opacity,background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>

              <RoundedSelect
                value={previousSnapshot ? movementFilter : 'ALL'}
                options={movementOptions}
                onChange={(val) => applyMovementFilter(val as MovementFilter)}
                ariaLabel="Filter by status movement"
                size="md"
                align="right"
                disabled={!previousSnapshot}
                title={
                  !previousSnapshot
                    ? 'Upload at least 2 monthly snapshots to compare status movements'
                    : undefined
                }
                prefixIcon={
                  <ArrowUpDown
                    className={`w-3.5 h-3.5 shrink-0 ${
                      previousSnapshot ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  />
                }
                menuWidthClass="min-w-[230px]"
                triggerClassName="text-xs"
              />

              <RoundedSelect
                value={String(pageSize)}
                options={PAGE_SIZE_OPTIONS}
                onChange={(val) => applyPageSize(Number(val))}
                ariaLabel="Rows per page"
                size="md"
                align="right"
                menuWidthClass="min-w-[135px]"
                triggerClassName="text-xs"
              />
            </div>
          </div>

          {(selectedLocation || municipalityFilter !== 'ALL') && (
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800/80">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Active Location Filter:
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelectedLocation(null);
                  setMunicipalityFilter('ALL');
                  setCurrentPage(1);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200/90 dark:border-teal-800/70 hover:bg-teal-100/80 dark:hover:bg-teal-900/50 transition-colors cursor-pointer"
              >
                <span>
                  Location:{' '}
                  {selectedLocation ? selectedLocation.label : `${municipalityFilter} (All Barangays)`}
                </span>
                <X className="w-3.5 h-3.5" strokeWidth={2} />
              </button>
            </div>
          )}
        </div>

        {/* Standardized TableContainer */}
        <TableContainer scrollRef={tableScrollRef} noVerticalScroll>
          <table className="w-full text-left text-xs border-collapse">
            <TableThead>
              <tr>
                <th className="py-3 px-4 text-left whitespace-nowrap">User Code</th>
                <th className="py-3 px-4 text-left whitespace-nowrap">Name</th>
                <th className="py-3 px-4 text-left whitespace-nowrap">Address</th>
                <th className="py-3 px-4 text-left whitespace-nowrap">Account Status</th>
                <th
                  className={`py-3 px-3 text-right sticky right-0 z-20 bg-slate-50/95 dark:bg-slate-900/95 w-14 ${
                    canScrollRight ? STICKY_RIGHT_SHADOW_CLASS : ''
                  }`}
                >
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </TableThead>
            <tbody className={TABLE_BODY_CLASS}>
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-16 text-center text-slate-500 dark:text-slate-400">
                    <div className="inline-flex items-center gap-2 text-xs font-medium">
                      <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                      <span>Loading account status ledger...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedRecords.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-16 px-6 text-center">
                    {records.length === 0 ? (
                      <div className="max-w-md mx-auto space-y-2">
                        <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                          No Account Status Workbook Imported Yet
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {canEdit
                            ? 'Click "Upload Excel (.xlsx)" above to import vw_account_status.xlsx and save a monthly snapshot.'
                            : 'An authorized user has not uploaded a vw_account_status workbook yet.'}
                        </p>
                      </div>
                    ) : (
                      <div className="max-w-md mx-auto space-y-2">
                        <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                          No matching accounts found
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Try clearing your search query or adjusting the status and movement filters.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            applySearchQuery('');
                            applyStatusFilter('ALL');
                            applyMovementFilter('ALL');
                            setSelectedLocation(null);
                            setMunicipalityFilter('ALL');
                          }}
                          className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 hover:bg-teal-100/80 transition-colors cursor-pointer"
                        >
                          Reset Filters
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ) : (
                paginatedRecords.map(({ record: rec, movement, previousStatus }) => {
                  const statusMeta =
                    ACCOUNT_STATUS_META[rec.AccountStatus] ?? ACCOUNT_STATUS_META['NEVER LOADED'];
                  const isMenuOpen = actionMenu?.item.UserCode === rec.UserCode;
                  const cellClass = getTableCellClass({ selected: isMenuOpen });
                  const stickyCellClass = getTableCellClass({
                    selected: isMenuOpen,
                    stickyOpaque: true,
                  });

                  const showDays =
                    (rec.AccountStatus === 'EXPIRED' || rec.AccountStatus === 'DORMANT') &&
                    rec.DaysSinceLastPayment !== null &&
                    rec.DaysSinceLastPayment !== undefined;
                  const daysLabel = showDays ? formatDaysSince(rec.DaysSinceLastPayment) : null;
                  const movementSubtitle =
                    movement === 'New Account'
                      ? 'New Account'
                      : movement !== 'Unchanged' && previousStatus
                        ? `From ${formatStatusLabel(previousStatus)}`
                        : null;
                  const subParts = [daysLabel, movementSubtitle].filter(Boolean) as string[];

                  return (
                    <tr
                      key={rec.UserCode}
                      onClick={() => setTelemetryRecord(rec)}
                      {...getClickableRowProps(() => setTelemetryRecord(rec))}
                      className={getTableRowClass(true, isMenuOpen)}
                    >
                      <td className={`py-3 px-4 text-left whitespace-nowrap ${cellClass}`}>
                        <span className="font-mono text-teal-700 dark:text-teal-400 font-medium">
                          {rec.UserCode}
                        </span>
                      </td>
                      <td className={`py-3 px-4 text-left min-w-[180px] ${cellClass}`}>
                        <span className="font-medium text-slate-800 dark:text-slate-100">
                          {formatDisplayText(rec.UserName)}
                        </span>
                      </td>
                      <td className={`py-3 px-4 text-left min-w-[220px] max-w-md ${cellClass}`}>
                        <span className="text-slate-600 dark:text-slate-300 line-clamp-2">
                          {formatDisplayText(rec.ADDRESS)}
                        </span>
                      </td>
                      <td className={`py-3 px-4 text-left whitespace-nowrap ${cellClass}`}>
                        <div className="flex flex-col items-start gap-1">
                          <div className="inline-flex items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusMeta.badgeClass}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                              {statusMeta.shortLabel}
                            </span>
                            {rec.isManualOverride && (
                              <span
                                title={
                                  rec.tagRemarks
                                    ? `Manual tag: ${rec.tagRemarks}`
                                    : 'Manually tagged override'
                                }
                                className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60"
                              >
                                Manual
                              </span>
                            )}
                          </div>
                          {subParts.length > 0 && (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight tabular-nums">
                              {subParts.join(' · ')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td
                        onClick={(e) => e.stopPropagation()}
                        className={`py-2 px-3 text-right sticky right-0 z-10 ${stickyCellClass} ${
                          canScrollRight ? STICKY_RIGHT_SHADOW_CLASS : ''
                        }`}
                      >
                        <button
                          type="button"
                          data-row-menu-trigger="true"
                          aria-label={`Actions for ${rec.UserCode}`}
                          aria-haspopup="menu"
                          aria-expanded={isMenuOpen}
                          onClick={(e) => {
                            e.stopPropagation();
                            openActionMenu(e.currentTarget, rec);
                          }}
                          className={`inline-flex items-center justify-center w-8 h-8 rounded-lg transition-colors cursor-pointer ${
                            isMenuOpen
                              ? 'bg-teal-100/80 dark:bg-teal-900/50 text-teal-700 dark:text-teal-300'
                              : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </TableContainer>

        {/* Pagination Footer */}
        <div className="px-4 py-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="text-slate-500 dark:text-slate-400 tabular-nums">
            Showing{' '}
            <strong className="font-semibold text-slate-800 dark:text-slate-100">
              {showingStart.toLocaleString()}–{showingEnd.toLocaleString()}
            </strong>{' '}
            of{' '}
            <strong className="font-semibold text-slate-800 dark:text-slate-100">
              {totalFiltered.toLocaleString()}
            </strong>{' '}
            account{totalFiltered === 1 ? '' : 's'}
            {totalFiltered !== records.length && (
              <span className="text-slate-400 dark:text-slate-500">
                {' '}
                (filtered from {records.length.toLocaleString()})
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 self-end sm:self-auto">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage(1)}
              aria-label="First page"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <ChevronsLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </button>

            <span className="px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
              Page {safePage.toLocaleString()} of {totalPages.toLocaleString()}
            </span>

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Next page"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage(totalPages)}
              aria-label="Last page"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <ChevronsRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Portal Row Action Menu */}
      <RowActionMenu
        menu={actionMenu}
        scrollContainerRef={tableScrollRef}
        onClose={() => setActionMenu(null)}
        getMenu={(rec) => ({
          code: rec.UserCode,
          status: rec.AccountStatus,
          items: getRowActionItems(rec),
        })}
      />

      {/* Uploaded Excel Workbooks Manager Modal */}
      <AccountStatusWorkbooksModal
        isOpen={isWorkbooksModalOpen}
        snapshots={snapshotsSummary}
        selectedPeriod={selectedPeriod}
        canEdit={canEdit}
        isParsingWorkbook={isParsingWorkbook}
        onClose={() => setIsWorkbooksModalOpen(false)}
        onSwitchToMonth={(period) => void loadPeriod(period)}
        onRequestUpload={() => triggerWorkbookPicker(null)}
        onRequestReplace={(period) => triggerWorkbookPicker(period)}
        onDeleteSnapshot={handleDeleteSnapshot}
      />

      {/* Preview / Confirmation Modal for Monthly Snapshot Import */}
      <AccountStatusImportModal
        key={
          importPreview
            ? `${importPreview.filename}-${importPreview.totalRows}-${importTargetPeriod ?? ''}`
            : 'closed'
        }
        isOpen={Boolean(importPreview)}
        preview={importPreview}
        existingPeriods={periods}
        defaultPeriod={importTargetPeriod ?? defaultModalPeriod}
        isImporting={isImporting}
        onClose={() => {
          setImportPreview(null);
          setImportTargetPeriod(null);
        }}
        onConfirmImport={handleConfirmImport}
      />

      {/* Telemetry Details Modal */}
      <AccountTelemetryModal
        isOpen={Boolean(telemetryRecord)}
        record={telemetryRecord}
        onClose={() => setTelemetryRecord(null)}
        onRequestUpdateStatus={(rec) => setEditingRecord(rec)}
        canEdit={canEdit}
      />

      {/* Manual Re-Tag Modal */}
      <UpdateAccountStatusModal
        isOpen={Boolean(editingRecord)}
        record={editingRecord}
        onClose={() => setEditingRecord(null)}
        onSubmit={handleUpdateAccountStatus}
      />
    </div>
  );
};
