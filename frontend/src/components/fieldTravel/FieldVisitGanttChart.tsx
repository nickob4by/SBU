import React, { useEffect, useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Filter,
  Maximize2,
  Minimize2,
  Moon,
  Plus,
} from 'lucide-react';
import {
  FieldTravelSchedule,
  FieldVisitItineraryItem,
  TravelScheduleStatus,
  addDaysToCalendarDate,
  formatGanttHeaderRange,
  formatTimeRange12h,
  getCalendarDaysInRange,
  getCoordinatorPalette,
  getMondayOfWeek,
  getTodayCalendarDate,
  getTravelStatusMeta,
} from '../../types/fieldTravel';
import { IconBox } from '../common/IconBox';
import { toZoomedCssCoord } from '../../utils/zoomPosition';
import {
  CoordinatorFilterMode,
  CoordinatorMultiSelect,
  CoordinatorOption,
} from './CoordinatorMultiSelect';

export type GanttStatusVisibility = 'active' | 'all' | 'cancelled';

interface GanttBarEntry {
  schedule: FieldTravelSchedule;
  item: FieldVisitItineraryItem;
}

interface TooltipState {
  entry: GanttBarEntry;
  anchorRect: DOMRect;
}

interface FieldVisitGanttChartProps {
  schedules: FieldTravelSchedule[];
  statusFilter: 'ALL' | TravelScheduleStatus;
  coordinatorOptions: CoordinatorOption[];
  coordinatorMode: CoordinatorFilterMode;
  selectedCoordinators: string[];
  currentUsername: string;
  onCoordinatorFilterChange: (mode: CoordinatorFilterMode, selected: string[]) => void;
  onSelectSchedule: (schedule: FieldTravelSchedule) => void;
  onClickEmptyCell: (prefill: {
    coordinatorUsername: string;
    coordinatorName: string;
    visitDate: string;
    barangay: string;
  }) => void;
}

export const FieldVisitGanttChart: React.FC<FieldVisitGanttChartProps> = ({
  schedules,
  statusFilter,
  coordinatorOptions,
  coordinatorMode,
  selectedCoordinators,
  currentUsername,
  onCoordinatorFilterChange,
  onSelectSchedule,
  onClickEmptyCell,
}) => {
  const headingId = useId();

  const [today] = useState<string>(() => getTodayCalendarDate());
  const [rangeStart, setRangeStart] = useState<string>(() => getMondayOfWeek(getTodayCalendarDate()));
  const [spanMode, setSpanMode] = useState<'5d' | '7d' | 'custom'>('5d');
  const [customEnd, setCustomEnd] = useState<string>(() =>
    addDaysToCalendarDate(getMondayOfWeek(getTodayCalendarDate()), 4)
  );
  const [ganttStatusMode, setGanttStatusMode] = useState<GanttStatusVisibility>('active');
  const [collapsedCoordinators, setCollapsedCoordinators] = useState<Record<string, boolean>>({});
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  const rangeEnd = useMemo(() => {
    if (spanMode === '5d') return addDaysToCalendarDate(rangeStart, 4);
    if (spanMode === '7d') return addDaysToCalendarDate(rangeStart, 6);
    return customEnd >= rangeStart ? customEnd : rangeStart;
  }, [spanMode, rangeStart, customEnd]);

  const visibleDays = useMemo(
    () => getCalendarDaysInRange(rangeStart, rangeEnd, 21),
    [rangeStart, rangeEnd]
  );

  // Dismiss tooltip or exit fullscreen on Escape (unless a <dialog> modal is open above it)
  useEffect(() => {
    if (!tooltip && !isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (tooltip) {
          setTooltip(null);
        } else if (isFullscreen && !document.querySelector('dialog[open]')) {
          setIsFullscreen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tooltip, isFullscreen]);

  // Apply Gantt status toggle when top statusFilter === 'ALL' (if user explicitly selected Cancelled on top pills, honor it!)
  const ganttSchedules = useMemo(() => {
    if (statusFilter !== 'ALL') {
      return schedules;
    }
    return schedules.filter((s) => {
      if (ganttStatusMode === 'active') return s.status !== 'Cancelled';
      if (ganttStatusMode === 'cancelled') return s.status === 'Cancelled';
      return true;
    });
  }, [schedules, statusFilter, ganttStatusMode]);

  // Build grouped Coordinator -> Barangay swimlanes with waterfall chronological sorting & daily rollups
  const { swimlanes, coordinatorOrder } = useMemo(() => {
    const coordMap = new Map<
      string,
      {
        coordinatorKey: string;
        coordinatorUsername: string;
        coordinatorName: string;
        barangays: Map<string, Map<string, GanttBarEntry[]>>;
        dailyRollup: Map<string, { count: number; hasOvernight: boolean }>;
      }
    >();

    for (const sched of ganttSchedules) {
      const coordKey = sched.coordinator_username || sched.coordinator_name;
      let group = coordMap.get(coordKey);
      if (!group) {
        group = {
          coordinatorKey: coordKey,
          coordinatorUsername: sched.coordinator_username,
          coordinatorName: sched.coordinator_name,
          barangays: new Map(),
          dailyRollup: new Map(),
        };
        coordMap.set(coordKey, group);
      }

      for (const item of sched.itinerary_items || []) {
        const bgy = item.barangay || 'Unspecified Barangay';
        let dayMap = group.barangays.get(bgy);
        if (!dayMap) {
          dayMap = new Map();
          group.barangays.set(bgy, dayMap);
        }
        const cellList = dayMap.get(item.visit_date) ?? [];
        cellList.push({ schedule: sched, item });
        cellList.sort((a, b) => a.item.start_time.localeCompare(b.item.start_time));
        dayMap.set(item.visit_date, cellList);

        const prevRollup = group.dailyRollup.get(item.visit_date) ?? {
          count: 0,
          hasOvernight: false,
        };
        group.dailyRollup.set(item.visit_date, {
          count: prevRollup.count + 1,
          hasOvernight: prevRollup.hasOvernight || Boolean(item.is_overnight),
        });
      }
    }

    const orderedCoords = Array.from(coordMap.values()).sort((a, b) =>
      a.coordinatorName.localeCompare(b.coordinatorName)
    );
    const orderKeys = orderedCoords.map((c) => c.coordinatorKey);

    const getEarliestKey = (dayMap: Map<string, GanttBarEntry[]>) => {
      let bestVisible: string | null = null;
      let bestAny: string | null = null;

      for (const [date, entries] of dayMap.entries()) {
        for (const e of entries) {
          const key = `${date}T${e.item.start_time || '99:99'}`;
          if (!bestAny || key < bestAny) bestAny = key;
          if (date >= rangeStart && date <= rangeEnd) {
            if (!bestVisible || key < bestVisible) bestVisible = key;
          }
        }
      }
      // Prioritize rows appearing inside the active date range so waterfall flows left-to-right
      return {
        inWindowRank: bestVisible ? 0 : 1,
        sortKey: bestVisible ?? bestAny ?? '9999-99-99T99:99',
      };
    };

    const lanes = orderedCoords.map((group) => {
      const rows = Array.from(group.barangays.entries())
        .map(([barangay, dayMap]) => ({
          barangay,
          dayMap,
          ...getEarliestKey(dayMap),
        }))
        .sort((a, b) => {
          if (a.inWindowRank !== b.inWindowRank) return a.inWindowRank - b.inWindowRank;
          const k = a.sortKey.localeCompare(b.sortKey);
          if (k !== 0) return k;
          return a.barangay.localeCompare(b.barangay);
        });

      return {
        ...group,
        palette: getCoordinatorPalette(group.coordinatorKey, orderKeys),
        rows,
      };
    });

    return { swimlanes: lanes, coordinatorOrder: orderKeys };
  }, [ganttSchedules, rangeStart, rangeEnd]);

  const allCollapsed =
    swimlanes.length > 0 &&
    swimlanes.every((lane) => Boolean(collapsedCoordinators[lane.coordinatorKey]));

  const handleToggleAllSwimlanes = () => {
    if (allCollapsed) {
      setCollapsedCoordinators({});
    } else {
      const next: Record<string, boolean> = {};
      for (const lane of swimlanes) {
        next[lane.coordinatorKey] = true;
      }
      setCollapsedCoordinators(next);
    }
  };

  const toggleCoordinatorCollapse = (key: string) => {
    setCollapsedCoordinators((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleShiftWeek = (deltaDays: number) => {
    setTooltip(null);
    const nextStart = addDaysToCalendarDate(rangeStart, deltaDays);
    setRangeStart(nextStart);
    if (spanMode === 'custom') {
      setCustomEnd(addDaysToCalendarDate(rangeEnd, deltaDays));
    }
  };

  const handleThisWeek = () => {
    setTooltip(null);
    const monday = getMondayOfWeek(today);
    setRangeStart(monday);
    if (spanMode === 'custom') {
      setSpanMode('5d');
    }
  };

  const headerTitle = useMemo(
    () => formatGanttHeaderRange(rangeStart, rangeEnd),
    [rangeStart, rangeEnd]
  );

  // Compute clamped fixed tooltip position below the hovered bar (flipping above only on bottom overflow)
  const tooltipStyle = useMemo<React.CSSProperties | null>(() => {
    if (!tooltip) return null;
    const { anchorRect } = tooltip;
    const width = 308;
    const estimatedHeight = 205;
    const margin = 12;

    let left = anchorRect.left + anchorRect.width / 2 - width / 2;
    left = Math.max(margin, Math.min(left, window.innerWidth - width - margin));

    const belowTop = anchorRect.bottom + 10;
    const wouldOverflowBottom = belowTop + estimatedHeight > window.innerHeight - margin;

    if (wouldOverflowBottom && anchorRect.top - 10 - estimatedHeight >= margin) {
      const bottomOffset = window.innerHeight - anchorRect.top + 10;
      return {
        position: 'fixed',
        left: `${Math.round(toZoomedCssCoord(left))}px`,
        bottom: `${Math.round(toZoomedCssCoord(bottomOffset))}px`,
        width: `${Math.round(toZoomedCssCoord(width))}px`,
      };
    }

    const clampedTop = Math.min(belowTop, window.innerHeight - estimatedHeight - margin);
    return {
      position: 'fixed',
      left: `${Math.round(toZoomedCssCoord(left))}px`,
      top: `${Math.round(toZoomedCssCoord(Math.max(margin, clampedTop)))}px`,
      width: `${Math.round(toZoomedCssCoord(width))}px`,
    };
  }, [tooltip]);

  const ganttContent = (
    <section
      aria-labelledby={headingId}
      className={
        isFullscreen
          ? 'w-full max-w-[calc(100vw-2rem)] h-full max-h-full p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col gap-3.5 overflow-hidden'
          : 'p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3.5'
      }
      onClick={(e) => e.stopPropagation()}
    >
      {/* Top Toolbar: Title + Week Navigation + Filters */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <IconBox variant="teal">
            <Calendar className="w-[18px] h-[18px]" strokeWidth={1.85} />
          </IconBox>
          <div>
            <h3
              id={headingId}
              className="font-display text-[15px] sm:text-base font-semibold tracking-[-0.01em] text-slate-900 dark:text-white"
            >
              {headerTitle}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Chronological coordinator swimlanes. Click a bar to inspect, or hover any empty slot to schedule.
            </p>
          </div>
        </div>

        {/* Navigation & Filter Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Week Prev / Today / Next */}
          <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-0.5">
            <button
              type="button"
              onClick={() => handleShiftWeek(-7)}
              className="px-2 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white transition-colors flex items-center gap-1 cursor-pointer"
              title="Previous week"
              aria-label="Previous week"
            >
              <ChevronLeft className="w-3.5 h-3.5" strokeWidth={2} />
              <span className="hidden sm:inline">Prev</span>
            </button>
            <button
              type="button"
              onClick={handleThisWeek}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold text-teal-700 dark:text-teal-300 hover:bg-white dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              This Week
            </button>
            <button
              type="button"
              onClick={() => handleShiftWeek(7)}
              className="px-2 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white transition-colors flex items-center gap-1 cursor-pointer"
              title="Next week"
              aria-label="Next week"
            >
              <span className="hidden sm:inline">Next</span>
              <ChevronRight className="w-3.5 h-3.5" strokeWidth={2} />
            </button>
          </div>

          {/* Day Span Mode */}
          <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setSpanMode('5d');
                setRangeStart(getMondayOfWeek(rangeStart));
              }}
              className={`px-2 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                spanMode === '5d'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Mon–Fri
            </button>
            <button
              type="button"
              onClick={() => {
                setSpanMode('7d');
                setRangeStart(getMondayOfWeek(rangeStart));
              }}
              className={`px-2 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                spanMode === '7d'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              7 Days
            </button>
            <button
              type="button"
              onClick={() => {
                setSpanMode('custom');
                setCustomEnd(rangeEnd);
              }}
              className={`px-2 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                spanMode === 'custom'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Custom
            </button>
          </div>

          {/* Custom Date Range Inputs */}
          {spanMode === 'custom' && (
            <div className="flex items-center gap-1.5 text-xs">
              <input
                type="date"
                aria-label="Gantt start date"
                value={rangeStart}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val) {
                    setRangeStart(val);
                    if (customEnd < val) setCustomEnd(addDaysToCalendarDate(val, 4));
                  }
                }}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs"
              />
              <span className="text-slate-400">to</span>
              <input
                type="date"
                aria-label="Gantt end date"
                value={customEnd}
                min={rangeStart}
                onChange={(e) => {
                  if (e.target.value) setCustomEnd(e.target.value);
                }}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs"
              />
            </div>
          )}

          {/* Gantt Cancelled Toggle (shown when top Status filter is ALL) */}
          {statusFilter === 'ALL' && (
            <div className="inline-flex items-center gap-0.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-0.5 text-xs">
              <Filter className="w-3 h-3 text-slate-400 ml-1.5 mr-0.5" strokeWidth={2} />
              {(['active', 'all', 'cancelled'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setGanttStatusMode(mode)}
                  className={`px-2 py-1 rounded-lg font-medium capitalize transition-colors cursor-pointer ${
                    ganttStatusMode === mode
                      ? mode === 'cancelled'
                        ? 'bg-rose-600 text-white shadow-2xs'
                        : 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          )}

          {/* Global Expand All / Collapse All Toggle */}
          {swimlanes.length > 0 && (
            <button
              type="button"
              onClick={handleToggleAllSwimlanes}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
            >
              {allCollapsed ? (
                <>
                  <ChevronsUpDown className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  Expand All
                </>
              ) : (
                <>
                  <ChevronsDownUp className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  Collapse All
                </>
              )}
            </button>
          )}

          {/* Searchable Multi-Select Personnel Dropdown */}
          <CoordinatorMultiSelect
            options={coordinatorOptions}
            mode={coordinatorMode}
            selectedUsernames={selectedCoordinators}
            currentUsername={currentUsername}
            onChange={onCoordinatorFilterChange}
          />

          {/* Expand / Exit Fullscreen Modal Toggle */}
          <button
            type="button"
            onClick={() => {
              setTooltip(null);
              setIsFullscreen((prev) => !prev);
            }}
            aria-label={isFullscreen ? 'Exit expanded Gantt view' : 'Expand Gantt view'}
            title={isFullscreen ? 'Exit expanded view (Esc)' : 'Expand Gantt view'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span className="hidden sm:inline">Exit Fullscreen</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span className="hidden sm:inline">Expand</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Coordinator Color Legend */}
      {swimlanes.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-slate-400 uppercase tracking-wider text-[10px]">
            Coordinators:
          </span>
          {swimlanes.map((lane) => (
            <span key={lane.coordinatorKey} className="inline-flex items-center gap-1.5 font-medium">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: lane.palette.barBg }}
              />
              <span>{lane.coordinatorName}</span>
            </span>
          ))}
          <span className="ml-auto inline-flex items-center gap-1 text-slate-400">
            <Moon className="w-3 h-3" strokeWidth={2} />
            <span>Overnight stay</span>
          </span>
        </div>
      )}

      {/* Gantt Swimlane Grid */}
      {swimlanes.length === 0 ? (
        <div className="p-8 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-2">
          <Calendar className="w-6 h-6 text-slate-300 dark:text-slate-600 mx-auto" strokeWidth={1.75} />
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {ganttStatusMode === 'cancelled' || statusFilter === 'Cancelled'
              ? 'No cancelled travel schedules match the current filter.'
              : 'No itinerary stops found for the current personnel, search, and status filters.'}
          </p>
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby={headingId}
          className={`${
            isFullscreen ? 'flex-1 min-h-0' : 'max-h-[480px]'
          } overflow-auto rounded-xl border border-slate-200 dark:border-slate-800 scrollbar-thin focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500`}
        >
          <table className="w-full min-w-[760px] border-separate border-spacing-0 text-xs">
            <thead className="sticky top-0 z-30 bg-slate-50 dark:bg-slate-900 shadow-xs">
              <tr>
                <th
                  scope="col"
                  className="sticky left-0 top-0 z-40 bg-slate-50 dark:bg-slate-900 text-left py-2.5 px-3.5 border-b border-r border-slate-200 dark:border-slate-800 font-semibold text-slate-600 dark:text-slate-300 min-w-[260px] w-[280px]"
                >
                  Coordinator / Barangay
                </th>
                {visibleDays.map((day) => {
                  const isToday = day.date === today;
                  return (
                    <th
                      key={day.date}
                      scope="col"
                      className={`py-2 px-2 text-center border-b border-slate-200 dark:border-slate-800 min-w-[120px] font-semibold ${
                        isToday
                          ? 'bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300'
                          : day.isWeekend
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                          : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span className="font-mono text-[12px] font-bold">{day.dayNum}</span>
                        <span className="text-[11px] font-medium opacity-80">{day.weekdayShort}</span>
                      </div>
                      <div className="text-[10px] font-normal text-slate-400">{day.monthShort}</div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {swimlanes.map((lane) => {
                const isCollapsed = Boolean(collapsedCoordinators[lane.coordinatorKey]);

                return (
                  <React.Fragment key={lane.coordinatorKey}>
                    {/* Collapsible Coordinator Swimlane Header Row with Rolled-Up Daily Summary Pills */}
                    <tr>
                      <th
                        scope="row"
                        className="sticky left-0 z-20 bg-slate-100 dark:bg-slate-800 text-left py-1.5 px-2.5 border-b border-r border-slate-200 dark:border-slate-700 font-semibold text-slate-800 dark:text-slate-100 min-w-[260px] w-[280px]"
                      >
                        <button
                          type="button"
                          onClick={() => toggleCoordinatorCollapse(lane.coordinatorKey)}
                          aria-expanded={!isCollapsed}
                          className="w-full flex items-center gap-2 text-left rounded-lg px-1.5 py-1 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer"
                        >
                          {isCollapsed ? (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" strokeWidth={2.2} />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" strokeWidth={2.2} />
                          )}
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: lane.palette.barBg }}
                          />
                          <span className="truncate flex-1">{lane.coordinatorName}</span>
                          <span className="text-[10.5px] font-normal text-slate-500 dark:text-slate-400 shrink-0">
                            {lane.rows.length} {lane.rows.length === 1 ? 'site' : 'sites'}
                          </span>
                        </button>
                      </th>

                      {visibleDays.map((day) => {
                        const rollup = lane.dailyRollup.get(day.date);
                        if (!isCollapsed) {
                          return (
                            <td
                              key={day.date}
                              className="bg-slate-100/80 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700/80"
                            />
                          );
                        }

                        if (!rollup || rollup.count === 0) {
                          return (
                            <td
                              key={day.date}
                              className="p-1 bg-slate-100/60 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700/80 text-center"
                            >
                              <div className="h-[28px] rounded-md bg-slate-50/60 dark:bg-slate-900/30" />
                            </td>
                          );
                        }

                        return (
                          <td
                            key={day.date}
                            className="p-1 bg-slate-100/80 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700/80 text-center"
                          >
                            <button
                              type="button"
                              onClick={() => toggleCoordinatorCollapse(lane.coordinatorKey)}
                              title={`Expand ${lane.coordinatorName} (${rollup.count} ${
                                rollup.count === 1 ? 'visit' : 'visits'
                              })`}
                              style={{ backgroundColor: lane.palette.barBg }}
                              className="w-full h-[28px] px-2 rounded-md text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 shadow-2xs hover:brightness-95 transition cursor-pointer"
                            >
                              <span>
                                {rollup.count} {rollup.count === 1 ? 'visit' : 'visits'}
                              </span>
                              {rollup.hasOvernight && (
                                <Moon
                                  className="w-3 h-3 text-amber-200 fill-amber-200 shrink-0"
                                  strokeWidth={2}
                                />
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>

                    {/* Distinct Barangay Sub-Rows (Waterfall Chronological Order) */}
                    {!isCollapsed &&
                      (lane.rows.length === 0 ? (
                        <tr>
                          <th
                            scope="row"
                            className="sticky left-0 z-10 bg-white dark:bg-slate-900 text-left py-1.5 px-3.5 pl-8 border-b border-r border-slate-100 dark:border-slate-800/70 font-normal italic text-slate-400"
                          >
                            No barangay stops yet
                          </th>
                          {visibleDays.map((day) => (
                            <td
                              key={day.date}
                              className="p-1 border-b border-slate-100 dark:border-slate-800/70"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  onClickEmptyCell({
                                    coordinatorUsername: lane.coordinatorUsername,
                                    coordinatorName: lane.coordinatorName,
                                    visitDate: day.date,
                                    barangay: '',
                                  })
                                }
                                aria-label={`Schedule visit for ${lane.coordinatorName} on ${day.date}`}
                                className="w-full h-[34px] rounded-lg bg-slate-50/60 dark:bg-slate-800/35 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors flex items-center justify-center text-slate-400 hover:text-teal-700 dark:hover:text-teal-300 cursor-pointer group"
                              >
                                <Plus className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                              </button>
                            </td>
                          ))}
                        </tr>
                      ) : (
                        lane.rows.map((row) => (
                          <tr key={`${lane.coordinatorKey}-${row.barangay}`}>
                            <th
                              scope="row"
                              className="sticky left-0 z-10 bg-white dark:bg-slate-900 text-left py-1 px-3.5 pl-8 border-b border-r border-slate-100 dark:border-slate-800/70 font-medium text-slate-700 dark:text-slate-200 min-w-[260px] max-w-[280px] h-[34px]"
                              title={row.barangay}
                            >
                              <span className="block truncate">{row.barangay}</span>
                            </th>

                            {visibleDays.map((day) => {
                              const entries = row.dayMap.get(day.date) ?? [];
                              if (entries.length === 0) {
                                return (
                                  <td
                                    key={day.date}
                                    className="p-1 border-b border-slate-100 dark:border-slate-800/70 align-middle"
                                  >
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onClickEmptyCell({
                                          coordinatorUsername: lane.coordinatorUsername,
                                          coordinatorName: lane.coordinatorName,
                                          visitDate: day.date,
                                          barangay: row.barangay,
                                        })
                                      }
                                      aria-label={`Schedule ${row.barangay} for ${lane.coordinatorName} on ${day.date}`}
                                      title={`Click to schedule ${row.barangay} on ${day.date}`}
                                      className="w-full h-[34px] rounded-lg bg-slate-50/60 dark:bg-slate-800/35 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors flex items-center justify-center text-slate-400 hover:text-teal-700 dark:hover:text-teal-300 cursor-pointer group"
                                    >
                                      <Plus
                                        className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity"
                                        strokeWidth={2}
                                      />
                                    </button>
                                  </td>
                                );
                              }

                              return (
                                <td
                                  key={day.date}
                                  className="p-1 border-b border-slate-100 dark:border-slate-800/70 align-middle"
                                >
                                  <div className="space-y-1">
                                    {entries.map((entry) => {
                                      const isCancelled = entry.schedule.status === 'Cancelled';
                                      const palette = getCoordinatorPalette(
                                        lane.coordinatorKey,
                                        coordinatorOrder
                                      );
                                      const timeLabel = formatTimeRange12h(
                                        entry.item.start_time,
                                        entry.item.end_time
                                      );
                                      return (
                                        <button
                                          key={entry.item.itinerary_id}
                                          type="button"
                                          onClick={() => {
                                            setTooltip(null);
                                            onSelectSchedule(entry.schedule);
                                          }}
                                          onMouseEnter={(e) =>
                                            setTooltip({
                                              entry,
                                              anchorRect: e.currentTarget.getBoundingClientRect(),
                                            })
                                          }
                                          onMouseLeave={() => setTooltip(null)}
                                          onFocus={(e) =>
                                            setTooltip({
                                              entry,
                                              anchorRect: e.currentTarget.getBoundingClientRect(),
                                            })
                                          }
                                          onBlur={() => setTooltip(null)}
                                          style={{
                                            backgroundColor: isCancelled
                                              ? '#64748B'
                                              : palette.barBg,
                                          }}
                                          className={`w-full h-[34px] px-2 rounded-lg text-white text-[11px] font-semibold shadow-2xs hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 dark:focus-visible:outline-white transition flex items-center justify-between gap-1 cursor-pointer ${
                                            isCancelled ? 'opacity-65 line-through' : ''
                                          }`}
                                          aria-label={`${entry.schedule.travel_id} at ${entry.item.barangay}, ${timeLabel}${
                                            entry.item.is_overnight ? ', Overnight' : ''
                                          }`}
                                        >
                                          <span className="truncate font-medium tracking-[-0.01em]">
                                            {timeLabel}
                                          </span>
                                          {entry.item.is_overnight && (
                                            <Moon
                                              className="w-3 h-3 shrink-0 text-amber-200 fill-amber-200"
                                              strokeWidth={2}
                                              aria-hidden="true"
                                            />
                                          )}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                        ))
                      ))}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Clean Light-Mode Portal Hover Popover */}
      {tooltip &&
        tooltipStyle &&
        createPortal(
          <div
            role="tooltip"
            style={tooltipStyle}
            className="pointer-events-none z-50 rounded-xl bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 p-3.5 shadow-xl border border-slate-200 dark:border-slate-700 text-xs space-y-2"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
              <span className="font-mono font-bold text-teal-700 dark:text-teal-300 text-[12px]">
                {tooltip.entry.schedule.travel_id}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                  getTravelStatusMeta(tooltip.entry.schedule.status).badgeClass
                }`}
              >
                {tooltip.entry.schedule.status}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-[11px]">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Project Batch
                </div>
                <div className="font-medium text-slate-900 dark:text-white truncate">
                  {tooltip.entry.item.project_batch || tooltip.entry.schedule.default_project_batch}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Time Schedule
                </div>
                <div className="font-medium text-slate-900 dark:text-white">
                  {formatTimeRange12h(tooltip.entry.item.start_time, tooltip.entry.item.end_time)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Barangay
                </div>
                <div className="font-medium text-slate-900 dark:text-white truncate">
                  {tooltip.entry.item.barangay}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Overnight
                </div>
                <div className="font-medium flex items-center gap-1">
                  {tooltip.entry.item.is_overnight ? (
                    <span className="text-amber-700 dark:text-amber-300 inline-flex items-center gap-1 font-medium">
                      <Moon className="w-3 h-3 fill-amber-500 dark:fill-amber-300" /> Yes
                    </span>
                  ) : (
                    <span className="text-slate-900 dark:text-slate-200 font-medium">No</span>
                  )}
                </div>
              </div>
            </div>

            <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-0.5">
                Planned Activities
              </div>
              <p className="text-[11px] font-medium text-slate-900 dark:text-slate-100 leading-relaxed line-clamp-3">
                {tooltip.entry.item.planned_activities || '—'}
              </p>
            </div>
          </div>,
          document.body
        )}
    </section>
  );

  if (isFullscreen) {
    return (
      <>
        <div className="p-8 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 text-center text-xs text-slate-500 dark:text-slate-400">
          Field Visit Gantt Chart is open in expanded fullscreen view.
        </div>
        {createPortal(
          <div
            onClick={() => setIsFullscreen(false)}
            className="fixed inset-0 z-40 bg-slate-950/65 backdrop-blur-xs p-4 flex items-center justify-center sbu-backdrop-enter"
          >
            {ganttContent}
          </div>,
          document.body
        )}
      </>
    );
  }

  return ganttContent;
};
