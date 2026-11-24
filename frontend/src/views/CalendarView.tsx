import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  EyeOff,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { api } from '../api';
import { API_BASE } from '../config/apiConfig';
import { authFetch } from '../utils/authToken';
import { EventModal } from '../components/calendar/EventModal';
import { EventDetailsModal } from '../components/calendar/EventDetailsModal';
import { AssignTaskModal, AssignTaskSavePayload } from '../components/calendar/AssignTaskModal';
import { TaskGroupDetailsModal } from '../components/calendar/TaskGroupDetailsModal';
import { NativeModalDialog } from '../components/common/NativeModalDialog';
import { getClickableRowProps } from '../components/common/TableContainer';
import { useNotification } from '../context/NotificationContext';
import { PersonnelAccount, canEditCalendar, isCalendarSecretary } from '../types/auth';
import {
  AssignedTask,
  AssignedTaskGroup,
  CreateAssignedTaskPayload,
  TaskPriority,
  TaskStatus,
  UpdateAssignedTaskPayload,
} from '../types/assignedTask';
import { groupAssignedTasks } from '../utils/taskGrouping';
import {
  CALENDAR_CATEGORIES,
  CalendarEventCategory,
  CalendarEvent,
  CalendarOccurrence,
  CalendarEventPayload,
  CalendarEventStatus,
} from '../types/calendar';
import {
  MONTH_NAMES,
  WEEKDAY_SHORT,
  addDaysYmd,
  buildMonthGridDays,
  buildWeekDays,
  expandCalendarEventsInRange,
  formatCompactTime,
  formatTime12h,
  formatYmd,
  getDaysInMonth,
  getEventColorClasses,
  getTodayYmd,
  groupUpcomingOccurrences,
  parseYmd,
} from '../utils/calendarRecurrence';

type CalendarViewMode = 'month' | 'week' | 'agenda';

interface CalendarViewProps {
  currentUser: PersonnelAccount | null;
}

const WEEK_HOURS = Array.from({ length: 16 }, (_, i) => i + 6); // 06:00 .. 21:00

const STATUS_BADGE_STYLES: Record<CalendarEventStatus, string> = {
  Pending:
    'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  'In Progress':
    'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  Completed:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
};

const TASK_PRIORITY_STYLES: Record<TaskPriority, string> = {
  Low: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  Medium: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  High: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
};

const TASK_STATUS_STYLES: Record<TaskStatus, string> = {
  Pending: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
};

export const CalendarView: React.FC<CalendarViewProps> = ({ currentUser }) => {
  const notify = useNotification();
  const notifyRef = useRef(notify);
  notifyRef.current = notify;

  const todayYmd = getTodayYmd();
  const canEdit = canEditCalendar(currentUser);
  const isSecretary = isCalendarSecretary(currentUser);

  const [workspaceTab, setWorkspaceTab] = useState<'calendar' | 'tasks'>('calendar');
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [assignedTasks, setAssignedTasks] = useState<AssignedTask[]>([]);
  const [myTasks, setMyTasks] = useState<AssignedTask[]>([]);
  const [personnelList, setPersonnelList] = useState<PersonnelAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [cursorDate, setCursorDate] = useState<string>(todayYmd);
  const [selectedDate, setSelectedDate] = useState<string>(todayYmd);
  const [categoryFilter, setCategoryFilter] = useState<CalendarEventCategory | 'All'>('All');
  const [showCalendarTasks, setShowCalendarTasks] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [hideCompleted, setHideCompleted] = useState(false);

  const [taskSearch, setTaskSearch] = useState('');
  const [taskStatusFilter, setTaskStatusFilter] = useState<TaskStatus | 'All'>('All');
  const [taskPriorityFilter, setTaskPriorityFilter] = useState<TaskPriority | 'All'>('All');
  const [taskAssigneeFilter, setTaskAssigneeFilter] = useState<string>('All');
  const [expandedTaskGroups, setExpandedTaskGroups] = useState<Record<string, boolean>>({});
  const [inspectingTaskGroupKey, setInspectingTaskGroupKey] = useState<string | null>(null);
  const [togglingTaskId, setTogglingTaskId] = useState<string | null>(null);
  const [savingRemarksTaskId, setSavingRemarksTaskId] = useState<string | null>(null);
  const [bulkTaskBusy, setBulkTaskBusy] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<AssignedTask | null>(null);
  const [deletingTask, setDeletingTask] = useState<AssignedTask | null>(null);
  const [deletingTaskGroup, setDeletingTaskGroup] = useState<AssignedTaskGroup | null>(null);
  const [deletingTaskBusy, setDeletingTaskBusy] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingOccurrence, setEditingOccurrence] = useState<CalendarOccurrence | null>(null);
  const [preselectedEditScope, setPreselectedEditScope] = useState<'single' | 'series' | null>(null);
  const [inspectingOccurrence, setInspectingOccurrence] = useState<CalendarOccurrence | null>(null);
  const [modalPrefillDate, setModalPrefillDate] = useState<string | null>(null);
  const [modalPrefillTime, setModalPrefillTime] = useState<string | null>(null);
  const [overflowDay, setOverflowDay] = useState<string | null>(null);

  const actorUsername = currentUser?.username;

  useEffect(() => {
    if (!isSecretary && workspaceTab !== 'calendar') {
      setWorkspaceTab('calendar');
    }
  }, [isSecretary, workspaceTab]);

  const fetchData = useCallback(async () => {
    try {
      const [eventData, persRes, myTasksData, tasksData] = await Promise.all([
        api.getCalendarEvents(actorUsername),
        authFetch(`${API_BASE}/api/reference/personnel`).then((r) => (r.ok ? r.json() : [])),
        api.getMyAssignedTasks().catch(() => [] as AssignedTask[]),
        isSecretary ? api.getAssignedTasks() : Promise.resolve<AssignedTask[]>([]),
      ]);
      setEvents(Array.isArray(eventData) ? eventData : []);
      setPersonnelList(Array.isArray(persRes) ? persRes : []);
      setMyTasks(Array.isArray(myTasksData) ? myTasksData : []);
      setAssignedTasks(isSecretary && Array.isArray(tasksData) ? tasksData : []);
    } catch (err) {
      notifyRef.current.error(err instanceof Error ? err.message : 'Failed to load calendar events');
    } finally {
      setLoading(false);
    }
  }, [actorUsername, isSecretary]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    const handleTasksUpdated = () => {
      void fetchData();
    };
    window.addEventListener('sbu:tasks-updated', handleTasksUpdated);
    return () => window.removeEventListener('sbu:tasks-updated', handleTasksUpdated);
  }, [fetchData]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((e) => {
      if (categoryFilter !== 'All' && e.category !== categoryFilter) return false;
      if (q) {
        const haystack = [
          e.title,
          e.category,
          e.location,
          e.assigned_to,
          e.description,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [events, categoryFilter, searchQuery]);

  const cursorDt = useMemo(() => parseYmd(cursorDate), [cursorDate]);
  const cursorYear = cursorDt.getFullYear();
  const cursorMonth = cursorDt.getMonth();

  const monthGridDays = useMemo(
    () => buildMonthGridDays(cursorYear, cursorMonth),
    [cursorYear, cursorMonth]
  );

  const weekDays = useMemo(() => buildWeekDays(cursorDate), [cursorDate]);

  const activeRange = useMemo(() => {
    if (viewMode === 'month') {
      return {
        start: monthGridDays[0],
        end: monthGridDays[monthGridDays.length - 1],
      };
    }
    if (viewMode === 'week') {
      return {
        start: weekDays[0],
        end: weekDays[weekDays.length - 1],
      };
    }
    const lastDay = getDaysInMonth(cursorYear, cursorMonth);
    return {
      start: formatYmd(new Date(cursorYear, cursorMonth, 1, 12, 0, 0, 0)),
      end: formatYmd(new Date(cursorYear, cursorMonth, lastDay, 12, 0, 0, 0)),
    };
  }, [viewMode, monthGridDays, weekDays, cursorYear, cursorMonth]);

  const calendarOccurrences = useMemo(() => {
    const expanded = expandCalendarEventsInRange(filteredEvents, activeRange.start, activeRange.end);
    return hideCompleted ? expanded.filter((o) => !o.isCompleted) : expanded;
  }, [filteredEvents, activeRange, hideCompleted]);

  const occurrencesByDate = useMemo(() => {
    const map = new Map<string, CalendarOccurrence[]>();
    for (const occ of calendarOccurrences) {
      const list = map.get(occ.occurrenceDate);
      if (list) list.push(occ);
      else map.set(occ.occurrenceDate, [occ]);
    }
    return map;
  }, [calendarOccurrences]);

  const myTaskIdSet = useMemo(() => new Set(myTasks.map((t) => t.id)), [myTasks]);

  const calendarTaskSource = useMemo(() => {
    if (!isSecretary) return myTasks;
    const byId = new Map<string, AssignedTask>();
    for (const t of assignedTasks) {
      byId.set(t.id, t);
    }
    for (const t of myTasks) {
      if (!byId.has(t.id)) {
        byId.set(t.id, t);
      }
    }
    return Array.from(byId.values());
  }, [isSecretary, assignedTasks, myTasks]);

  const allTaskGroups = useMemo(
    () => groupAssignedTasks(calendarTaskSource, todayYmd),
    [calendarTaskSource, todayYmd]
  );

  const inspectingTaskGroup = useMemo(
    () =>
      inspectingTaskGroupKey
        ? allTaskGroups.find((g) => g.groupKey === inspectingTaskGroupKey) || null
        : null,
    [inspectingTaskGroupKey, allTaskGroups]
  );

  const calendarTaskGroups = useMemo(() => {
    if (!showCalendarTasks || categoryFilter !== 'All') return [];
    const q = searchQuery.trim().toLowerCase();
    return allTaskGroups.filter((g) => {
      if (hideCompleted && g.isAllCompleted) return false;
      if (q) {
        const hay = [
          g.title,
          g.description,
          g.priority,
          ...g.tasks.map((t) => `${t.id} ${t.assigned_to_name} ${t.personnel_remarks || ''}`),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [showCalendarTasks, categoryFilter, allTaskGroups, searchQuery, hideCompleted]);

  const taskGroupsByDate = useMemo(() => {
    const map = new Map<string, AssignedTaskGroup[]>();
    for (const g of calendarTaskGroups) {
      if (!g.dueDate) continue;
      if (g.dueDate < activeRange.start || g.dueDate > activeRange.end) continue;
      const list = map.get(g.dueDate);
      if (list) list.push(g);
      else map.set(g.dueDate, [g]);
    }
    return map;
  }, [calendarTaskGroups, activeRange]);

  const selectedDaySummary = useMemo(() => {
    const dt = parseYmd(selectedDate || todayYmd);
    const label = `${WEEKDAY_SHORT[dt.getDay()]}, ${MONTH_NAMES[dt.getMonth()].slice(0, 3)} ${dt.getDate()}, ${dt.getFullYear()}`;
    const eventCount = (occurrencesByDate.get(selectedDate) || []).length;
    const taskCount = (taskGroupsByDate.get(selectedDate) || []).length;
    const hasActiveFilter =
      categoryFilter !== 'All' ||
      Boolean(searchQuery.trim()) ||
      hideCompleted ||
      !showCalendarTasks;
    return {
      label,
      isToday: selectedDate === todayYmd,
      eventCount,
      taskCount,
      totalCount: eventCount + taskCount,
      hasActiveFilter,
    };
  }, [
    selectedDate,
    todayYmd,
    occurrencesByDate,
    taskGroupsByDate,
    categoryFilter,
    searchQuery,
    hideCompleted,
    showCalendarTasks,
  ]);

  const upcomingGroups = useMemo(() => {
    const groups = groupUpcomingOccurrences(filteredEvents, todayYmd);
    if (!hideCompleted) return groups;
    return {
      today: groups.today.filter((o) => !o.isCompleted),
      thisWeek: groups.thisWeek.filter((o) => !o.isCompleted),
      upcoming: groups.upcoming.filter((o) => !o.isCompleted),
    };
  }, [filteredEvents, todayYmd, hideCompleted]);

  const upcomingTaskGroups = useMemo(() => {
    const horizonEnd = addDaysYmd(todayYmd, 30);
    const todayDt = parseYmd(todayYmd);
    const endOfThisWeek = addDaysYmd(todayYmd, 6 - todayDt.getDay());
    const today: AssignedTaskGroup[] = [];
    const thisWeek: AssignedTaskGroup[] = [];
    const upcoming: AssignedTaskGroup[] = [];

    for (const g of calendarTaskGroups) {
      if (!g.dueDate || g.dueDate < todayYmd || g.dueDate > horizonEnd) continue;
      if (g.dueDate === todayYmd) today.push(g);
      else if (g.dueDate <= endOfThisWeek) thisWeek.push(g);
      else upcoming.push(g);
    }
    return { today, thisWeek, upcoming };
  }, [calendarTaskGroups, todayYmd]);

  const periodHeading = useMemo(() => {
    if (viewMode === 'week') {
      const first = parseYmd(weekDays[0]);
      const last = parseYmd(weekDays[6]);
      const m1 = MONTH_NAMES[first.getMonth()].slice(0, 3);
      const m2 = MONTH_NAMES[last.getMonth()].slice(0, 3);
      if (first.getMonth() === last.getMonth()) {
        return `${MONTH_NAMES[first.getMonth()]} ${first.getDate()}–${last.getDate()}, ${first.getFullYear()}`;
      }
      return `${m1} ${first.getDate()} – ${m2} ${last.getDate()}, ${last.getFullYear()}`;
    }
    return `${MONTH_NAMES[cursorMonth]} ${cursorYear}`;
  }, [viewMode, weekDays, cursorMonth, cursorYear]);

  const handleNavigatePeriod = (dir: -1 | 1) => {
    if (viewMode === 'week') {
      const next = addDaysYmd(cursorDate, dir * 7);
      setCursorDate(next);
      return;
    }
    const nextDt = new Date(cursorYear, cursorMonth + dir, 1, 12, 0, 0, 0);
    const nextYmd = formatYmd(nextDt);
    setCursorDate(nextYmd);
  };

  const handleGoToday = () => {
    setCursorDate(todayYmd);
    setSelectedDate(todayYmd);
  };

  const handleSelectMainDay = (ymd: string) => {
    setSelectedDate(ymd);
    const dt = parseYmd(ymd);
    if (dt.getMonth() !== cursorMonth || dt.getFullYear() !== cursorYear) {
      setCursorDate(ymd);
    }
  };

  const handleResetFilters = () => {
    setCategoryFilter('All');
    setSearchQuery('');
    setHideCompleted(false);
    setShowCalendarTasks(true);
  };

  const openCreateModal = (dateYmd?: string, startTime?: string) => {
    if (!canEdit) return;
    setEditingOccurrence(null);
    setPreselectedEditScope(null);
    setModalPrefillDate(dateYmd || selectedDate || todayYmd);
    setModalPrefillTime(startTime || null);
    setIsModalOpen(true);
  };

  const openDetailsModal = (occ: CalendarOccurrence) => {
    setOverflowDay(null);
    setInspectingOccurrence(occ);
  };

  const openEditModal = (occ: CalendarOccurrence, scope?: 'single' | 'series') => {
    if (!canEdit) return;
    setOverflowDay(null);
    setInspectingOccurrence(null);
    setEditingOccurrence(occ);
    setPreselectedEditScope(scope || null);
    setModalPrefillDate(null);
    setModalPrefillTime(null);
    setIsModalOpen(true);
  };

  const handleSaveEvent = async (
    payload: CalendarEventPayload,
    existingId?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      if (existingId) {
        await api.updateCalendarEvent(existingId, payload, actorUsername);
        notifyRef.current.success(
          payload.edit_scope === 'single'
            ? 'Updated this occurrence as a standalone event'
            : 'Event updated'
        );
      } else {
        await api.createCalendarEvent(payload, actorUsername);
        notifyRef.current.success('Event scheduled');
      }
      await fetchData();
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to save event',
      };
    }
  };

  const handleDeleteEvent = async (
    id: string,
    scope: 'single' | 'series',
    occurrenceDate?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      await api.deleteCalendarEvent(id, scope, occurrenceDate, actorUsername);
      notifyRef.current.success(
        scope === 'single'
          ? `Removed occurrence on ${occurrenceDate}`
          : 'Event deleted'
      );
      await fetchData();
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to delete event',
      };
    }
  };

  const handleStatusChange = async (
    occ: CalendarOccurrence,
    nextStatus: CalendarEventStatus
  ) => {
    if (!canEdit) return;
    setTogglingKey(occ.occurrenceKey);
    try {
      const updated = await api.updateCalendarEventStatus(
        occ.event.id,
        nextStatus,
        occ.isRecurring ? occ.seriesStartDate : undefined,
        actorUsername
      );
      setEvents((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setInspectingOccurrence((prev) => {
        if (!prev || prev.occurrenceKey !== occ.occurrenceKey) return prev;
        const completedSet = new Set(updated.completed_dates || []);
        const isCompleted =
          updated.status === 'Completed' ||
          (prev.isRecurring && completedSet.has(prev.seriesStartDate));
        return {
          ...prev,
          event: updated,
          isCompleted,
          effectiveStatus: isCompleted ? 'Completed' : nextStatus,
        };
      });
      notifyRef.current.success(`Updated "${occ.event.title}" to ${nextStatus}`);
    } catch (err) {
      notifyRef.current.error(err instanceof Error ? err.message : 'Failed to update status');
    } finally {
      setTogglingKey(null);
    }
  };

  const handleToggleCompletion = async (
    e: React.MouseEvent | React.ChangeEvent,
    occ: CalendarOccurrence
  ) => {
    e.stopPropagation();
    if (!canEdit) return;
    const nextStatus: CalendarEventStatus = occ.isCompleted ? 'Pending' : 'Completed';
    await handleStatusChange(occ, nextStatus);
  };

  const handleSaveAssignedTask = async (
    payload: AssignTaskSavePayload,
    existingId?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!isSecretary) {
      return { ok: false, error: 'Secretary privileges required.' };
    }
    try {
      if (existingId) {
        await api.updateAssignedTask(existingId, payload as UpdateAssignedTaskPayload);
        notifyRef.current.success('Assigned task updated');
      } else {
        const createPayload = payload as CreateAssignedTaskPayload & {
          assigned_to_user_ids?: string[];
        };
        const targetIds =
          Array.isArray(createPayload.assigned_to_user_ids) &&
          createPayload.assigned_to_user_ids.length > 0
            ? createPayload.assigned_to_user_ids
            : [createPayload.assigned_to_user_id];

        for (const uid of targetIds) {
          await api.createAssignedTask({
            title: createPayload.title,
            description: createPayload.description,
            assigned_to_user_id: uid,
            due_date: createPayload.due_date,
            priority: createPayload.priority,
            status: createPayload.status,
            group_id: createPayload.group_id,
          });
        }
        notifyRef.current.success(
          targetIds.length > 1
            ? `Assigned task to ${targetIds.length} personnel`
            : 'Task assigned to personnel'
        );
      }
      await fetchData();
      window.dispatchEvent(new Event('sbu:tasks-updated'));
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to save assigned task',
      };
    }
  };

  const handleConfirmDeleteTask = async () => {
    if (!isSecretary || !deletingTask) return;
    setDeletingTaskBusy(true);
    try {
      await api.deleteAssignedTask(deletingTask.id);
      notifyRef.current.success(`Deleted task "${deletingTask.title}"`);
      setDeletingTask(null);
      await fetchData();
      window.dispatchEvent(new Event('sbu:tasks-updated'));
    } catch (err) {
      notifyRef.current.error(err instanceof Error ? err.message : 'Failed to delete task');
    } finally {
      setDeletingTaskBusy(false);
    }
  };

  const handleConfirmDeleteTaskGroup = async () => {
    if (!isSecretary || !deletingTaskGroup) return;
    setDeletingTaskBusy(true);
    try {
      for (const task of deletingTaskGroup.tasks) {
        await api.deleteAssignedTask(task.id);
      }
      notifyRef.current.success(
        `Deleted "${deletingTaskGroup.title}" (${deletingTaskGroup.tasks.length} ${
          deletingTaskGroup.tasks.length === 1 ? 'assignment' : 'assignments'
        })`
      );
      setDeletingTaskGroup(null);
      setInspectingTaskGroupKey(null);
      await fetchData();
      window.dispatchEvent(new Event('sbu:tasks-updated'));
    } catch (err) {
      notifyRef.current.error(err instanceof Error ? err.message : 'Failed to delete task group');
    } finally {
      setDeletingTaskBusy(false);
    }
  };

  const handleToggleAssignedTaskStatus = async (
    task: AssignedTask,
    nextStatus: TaskStatus
  ) => {
    if (!isSecretary) return;
    setTogglingTaskId(task.id);
    try {
      const updated = await api.updateAssignedTaskStatus(task.id, { status: nextStatus });
      setAssignedTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      window.dispatchEvent(new Event('sbu:tasks-updated'));
      notifyRef.current.success(`Marked "${task.assigned_to_name}" as ${nextStatus}`);
    } catch (err) {
      notifyRef.current.error(err instanceof Error ? err.message : 'Failed to update task status');
    } finally {
      setTogglingTaskId(null);
    }
  };

  const handleBulkTaskStatusChange = async (
    tasks: AssignedTask[],
    nextStatus: TaskStatus
  ) => {
    if (!isSecretary) return;
    const toUpdate = tasks.filter((t) => t.status !== nextStatus);
    if (toUpdate.length === 0) return;

    setBulkTaskBusy(true);
    try {
      const updatedById = new Map<string, AssignedTask>();
      for (const t of toUpdate) {
        const updated = await api.updateAssignedTaskStatus(t.id, { status: nextStatus });
        updatedById.set(updated.id, updated);
      }
      setAssignedTasks((prev) => prev.map((t) => updatedById.get(t.id) || t));
      window.dispatchEvent(new Event('sbu:tasks-updated'));
      notifyRef.current.success(
        `Marked ${toUpdate.length} ${toUpdate.length === 1 ? 'task' : 'tasks'} as ${nextStatus}`
      );
    } catch (err) {
      notifyRef.current.error(err instanceof Error ? err.message : 'Failed to update group status');
    } finally {
      setBulkTaskBusy(false);
    }
  };

  const handleSaveTaskRemarks = async (task: AssignedTask, remarks: string) => {
    setSavingRemarksTaskId(task.id);
    try {
      const updated = await api.updateAssignedTaskRemarks(task.id, remarks);
      setMyTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setAssignedTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      window.dispatchEvent(new Event('sbu:tasks-updated'));
      notifyRef.current.success('Remarks saved');
    } catch (err) {
      notifyRef.current.error(err instanceof Error ? err.message : 'Failed to save remarks');
    } finally {
      setSavingRemarksTaskId(null);
    }
  };

  const secretaryPendingTaskCount = useMemo(
    () => assignedTasks.filter((t) => t.status !== 'Completed').length,
    [assignedTasks]
  );

  const filteredAssignedTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    return assignedTasks.filter((t) => {
      const normStatus: TaskStatus = t.status === 'Completed' ? 'Completed' : 'Pending';
      if (taskStatusFilter !== 'All' && normStatus !== taskStatusFilter) return false;
      if (taskPriorityFilter !== 'All' && t.priority !== taskPriorityFilter) return false;
      if (taskAssigneeFilter !== 'All' && t.assigned_to_user_id !== taskAssigneeFilter) return false;
      if (q) {
        const hay = [
          t.id,
          t.title,
          t.description || '',
          t.assigned_to_name,
          t.personnel_remarks || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [assignedTasks, taskSearch, taskStatusFilter, taskPriorityFilter, taskAssigneeFilter]);

  const groupedLedgerTasks = useMemo(
    () => (isSecretary ? groupAssignedTasks(filteredAssignedTasks, todayYmd) : []),
    [isSecretary, filteredAssignedTasks, todayYmd]
  );

  const taskKpis = useMemo(() => {
    return {
      total: assignedTasks.length,
      pending: assignedTasks.filter((t) => t.status !== 'Completed').length,
      completed: assignedTasks.filter((t) => t.status === 'Completed').length,
    };
  }, [assignedTasks]);

  const agendaDates = useMemo(() => {
    const set = new Set<string>(occurrencesByDate.keys());
    for (const dateKey of taskGroupsByDate.keys()) {
      set.add(dateKey);
    }
    return Array.from(set).sort();
  }, [occurrencesByDate, taskGroupsByDate]);

  const overflowEvents = overflowDay ? occurrencesByDate.get(overflowDay) || [] : [];
  const overflowTaskGroups = overflowDay ? taskGroupsByDate.get(overflowDay) || [] : [];

  const renderTaskGroupPill = (group: AssignedTaskGroup) => {
    const includesMe = group.tasks.some((t) => myTaskIdSet.has(t.id));
    const suffix =
      group.tasks.length > 1
        ? `${group.tasks.length} personnel`
        : isSecretary
          ? group.tasks[0]?.assigned_to_name || '1 personnel'
          : group.priority;

    const prioDotClass =
      group.priority === 'High'
        ? 'bg-rose-500'
        : group.priority === 'Medium'
          ? 'bg-amber-500'
          : 'bg-slate-400';

    return (
      <button
        key={`tsk::${group.groupKey}`}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setInspectingTaskGroupKey(group.groupKey);
        }}
        title={`${group.title} · ${suffix}${includesMe && isSecretary ? ' · Assigned to you' : ''} (${group.completedCount}/${group.tasks.length} completed)`}
        className={`w-full text-left px-1.5 py-0.5 rounded-r-md rounded-l-[3px] text-[11px] leading-tight flex items-center gap-1 border border-violet-500/25 border-l-2 border-l-violet-500 bg-violet-500/15 text-violet-950 dark:bg-violet-500/20 dark:border-violet-500/30 dark:border-l-violet-400 dark:text-violet-200 transition-[filter,opacity,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:brightness-95 dark:hover:brightness-110 cursor-pointer ${
          group.isAllCompleted ? 'opacity-60' : ''
        }`}
      >
        <ClipboardList className="w-2.5 h-2.5 shrink-0 opacity-85" />
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${prioDotClass}`} aria-hidden="true" />
        <span className={`truncate font-medium flex-1 ${group.isAllCompleted ? 'line-through' : ''}`}>
          {group.title} · {suffix}
        </span>
        {group.tasks.length > 1 ? (
          <span className="font-mono text-[9.5px] font-bold shrink-0 opacity-80 tabular-nums">
            {group.completedCount}/{group.tasks.length}
          </span>
        ) : (
          includesMe &&
          isSecretary && (
            <span className="px-1 rounded text-[9px] font-bold bg-violet-600/15 dark:bg-violet-400/20 shrink-0">
              You
            </span>
          )
        )}
      </button>
    );
  };

  const renderEventPill = (occ: CalendarOccurrence, compact = true) => {
    const colorCls = getEventColorClasses(occ.event.color);
    const timeLabel = occ.event.is_all_day
      ? 'All day'
      : formatCompactTime(occ.event.start_time);

    return (
      <button
        key={occ.occurrenceKey}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          openDetailsModal(occ);
        }}
        title={`${occ.event.title}${occ.event.assigned_to ? ` · ${occ.event.assigned_to}` : ''}`}
        className={`w-full text-left px-1.5 py-0.5 rounded-r-md rounded-l-[3px] text-[11px] leading-tight flex items-center gap-1 transition-[filter,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:brightness-95 dark:hover:brightness-110 cursor-pointer ${
          colorCls.pillClass
        } ${occ.isCompleted ? 'opacity-60' : ''}`}
      >
        {compact && timeLabel && (
          <span className="font-mono text-[10px] font-semibold tabular-nums shrink-0 opacity-90">
            {timeLabel}
          </span>
        )}
        <span className={`truncate font-medium flex-1 ${occ.isCompleted ? 'line-through' : ''}`}>
          {occ.event.title}
        </span>
        {occ.isRecurring && (
          <RefreshCw
            className="w-2.5 h-2.5 shrink-0 opacity-75"
            strokeWidth={2.25}
            aria-label="Recurring event"
          />
        )}
      </button>
    );
  };

  const renderUpcomingGroup = (
    label: string,
    items: CalendarOccurrence[],
    taskItems: AssignedTaskGroup[] = []
  ) => {
    const totalCount = items.length + taskItems.length;
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {label}
          </h4>
          <span className="text-[11px] font-mono font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
            {totalCount}
          </span>
        </div>

        {totalCount === 0 ? (
          <div className="px-3 py-2.5 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/70 text-[11px] text-slate-400 dark:text-slate-400">
            No events scheduled
          </div>
        ) : (
          <div className="space-y-2">
            {taskItems.map((group) => {
              const dueDt = parseYmd(group.dueDate);
              const dateBadge = `${MONTH_NAMES[dueDt.getMonth()].slice(0, 3)} ${dueDt.getDate()}`;
              const assigneeSummary =
                group.tasks.length > 1
                  ? `${group.tasks.length} personnel`
                  : group.tasks[0]?.assigned_to_name || '1 personnel';
              return (
                <div
                  key={`up-tsk::${group.groupKey}`}
                  onClick={() => setInspectingTaskGroupKey(group.groupKey)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setInspectingTaskGroupKey(group.groupKey);
                    }
                  }}
                  className="p-2.5 rounded-xl border border-violet-200/80 dark:border-violet-800/50 bg-violet-50/30 dark:bg-violet-950/20 hover:border-violet-400/60 dark:hover:border-violet-500/50 hover:shadow-xs transition-[transform,opacity,background-color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer flex items-start gap-2.5 group"
                >
                  <ClipboardList className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <span
                      className={`block text-xs font-semibold leading-snug text-slate-900 dark:text-slate-100 group-hover:text-violet-700 dark:group-hover:text-violet-300 transition-colors ${
                        group.isAllCompleted ? 'line-through text-slate-500 dark:text-slate-400' : ''
                      }`}
                    >
                      {group.title}
                    </span>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      <span className="inline-block w-1.5 h-1.5 rounded-full bg-violet-600 dark:bg-violet-400" />
                      <span>Due {dateBadge}</span>
                      <span>·</span>
                      <span>{assigneeSummary}</span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                      <span
                        className={`inline-flex items-center px-1.5 py-0.5 rounded-md border text-[10px] font-semibold tabular-nums ${
                          group.isAllCompleted
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                            : 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {group.tasks.length > 1
                          ? `${group.completedCount}/${group.tasks.length} Completed`
                          : group.isAllCompleted
                            ? 'Completed'
                            : 'Pending'}
                      </span>
                      <span
                        className={`inline-flex items-center px-1.5 py-0.5 rounded-md border text-[10px] font-semibold ${TASK_PRIORITY_STYLES[group.priority]}`}
                      >
                        {group.priority}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
            {items.map((occ) => {
              const colorCls = getEventColorClasses(occ.event.color);
              const occDt = parseYmd(occ.occurrenceDate);
              const dateBadge = `${MONTH_NAMES[occDt.getMonth()].slice(0, 3)} ${occDt.getDate()}`;
              const isBusy = togglingKey === occ.occurrenceKey;

              return (
                <div
                  key={occ.occurrenceKey}
                  onClick={() => openDetailsModal(occ)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openDetailsModal(occ);
                    }
                  }}
                  className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#006784]/40 dark:hover:border-teal-500/40 hover:shadow-xs transition-[transform,opacity,background-color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer flex items-start gap-2.5 group"
                >
                  {canEdit ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      aria-label={
                        occ.isCompleted
                          ? `Mark ${occ.event.title} pending`
                          : `Mark ${occ.event.title} completed`
                      }
                      onClick={(e) => handleToggleCompletion(e, occ)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.stopPropagation();
                        }
                      }}
                      className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                        occ.isCompleted
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 hover:border-[#006784] dark:hover:border-teal-400'
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 className="w-2.5 h-2.5 animate-spin" />
                      ) : (
                        occ.isCompleted && <Check className="w-3 h-3" strokeWidth={3} />
                      )}
                    </button>
                  ) : (
                    <span
                      aria-hidden="true"
                      className={`mt-1 w-2.5 h-2.5 rounded-full shrink-0 ${
                        occ.isCompleted ? 'bg-emerald-500' : colorCls.dotClass
                      }`}
                    />
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-1.5">
                      <span
                        className={`text-xs font-semibold leading-snug text-slate-900 dark:text-slate-100 group-hover:text-[#006784] dark:group-hover:text-teal-300 transition-colors ${
                          occ.isCompleted ? 'line-through text-slate-500 dark:text-slate-400' : ''
                        }`}
                      >
                        {occ.event.title}
                      </span>
                      {occ.isRecurring && (
                        <span
                          title="Recurring series"
                          className="shrink-0 mt-0.5 text-slate-500 dark:text-slate-400"
                        >
                          <RefreshCw className="w-3 h-3" strokeWidth={2} />
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      <span className={`inline-block w-1.5 h-1.5 rounded-full ${colorCls.dotClass}`} />
                      <span>{dateBadge}</span>
                      <span>·</span>
                      <span>
                        {occ.event.is_all_day
                          ? 'All day'
                          : formatTime12h(occ.event.start_time)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                      <span
                        className={`inline-flex items-center px-1.5 py-0.5 rounded-md border text-[10px] font-semibold ${
                          STATUS_BADGE_STYLES[occ.effectiveStatus]
                        }`}
                      >
                        {occ.effectiveStatus}
                      </span>

                      <span className="inline-flex items-center gap-1 text-[10.5px] text-slate-500 dark:text-slate-400 truncate max-w-[140px]">
                        <User className="w-2.5 h-2.5 text-slate-500 dark:text-slate-400 shrink-0" />
                        <span className="truncate">{occ.event.assigned_to || 'Unassigned'}</span>
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
      {/* ========================================================
          HEADER TOOLBAR
         ======================================================== */}
      <div className="px-4 sm:px-6 py-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 space-y-3">
        {isSecretary && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div
              role="tablist"
              aria-label="Calendar and Secretary Task Workspace"
              className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/70 p-1 gap-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={workspaceTab === 'calendar'}
                onClick={() => setWorkspaceTab('calendar')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-[background-color,border-color,color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                  workspaceTab === 'calendar'
                    ? 'bg-white dark:bg-slate-900 text-[#006784] dark:text-teal-300 shadow-xs border border-slate-200/80 dark:border-slate-700'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <CalendarCheck className="w-3.5 h-3.5" />
                Shared Calendar
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={workspaceTab === 'tasks'}
                onClick={() => setWorkspaceTab('tasks')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-[background-color,border-color,color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                  workspaceTab === 'tasks'
                    ? 'bg-white dark:bg-slate-900 text-[#006784] dark:text-teal-300 shadow-xs border border-slate-200/80 dark:border-slate-700'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5" />
                Assigned Personnel Tasks
                <span
                  title={`${secretaryPendingTaskCount} active of ${assignedTasks.length} total assigned tasks`}
                  className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                    workspaceTab === 'tasks'
                      ? 'bg-teal-100 dark:bg-teal-900/70 text-[#004E64] dark:text-teal-200'
                      : 'bg-slate-200/80 dark:bg-slate-700/80 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {secretaryPendingTaskCount}/{assignedTasks.length}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingTask(null);
                setIsAssignModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2.25} />
              Assign Task
            </button>
          </div>
        )}

        {(!isSecretary || workspaceTab === 'calendar') && (
          <>
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Left: Title + Month/Year + Navigation */}
              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-500/30 text-[#006784] dark:text-teal-300 flex items-center justify-center shrink-0">
                    <CalendarCheck className="w-5 h-5" strokeWidth={1.9} />
                  </div>
                  <h2 className="font-display text-lg sm:text-xl font-bold tracking-[-0.015em] text-slate-900 dark:text-white truncate">
                    {periodHeading}
                  </h2>
                </div>

                <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleNavigatePeriod(-1)}
                    aria-label="Previous period"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleGoToday}
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-[#006784] dark:hover:text-teal-300 hover:bg-white dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavigatePeriod(1)}
                    aria-label="Next period"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Right: View Switcher + Primary CTA */}
              <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5 w-full lg:w-auto shrink-0">
                <div
                  role="group"
                  aria-label="Calendar view mode"
                  className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/70 p-1 gap-0.5"
                >
                  {(['month', 'week', 'agenda'] as CalendarViewMode[]).map((mode) => {
                    const active = viewMode === mode;
                    const label = mode.charAt(0).toUpperCase() + mode.slice(1);
                    return (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setViewMode(mode)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-[background-color,border-color,color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                          active
                            ? 'bg-white dark:bg-slate-900 text-[#006784] dark:text-teal-300 shadow-xs border border-slate-200/80 dark:border-slate-700'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                {canEdit && (
                  <button
                    type="button"
                    onClick={() => openCreateModal(selectedDate || todayYmd)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" strokeWidth={2.25} />
                    New Event
                  </button>
                )}
              </div>
            </div>

            {/* Category Filter Pills + Search & Hide Completed */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 pt-1 border-t border-slate-100 dark:border-slate-800/80">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('All')}
                  className={`px-2.5 py-1.5 rounded-full text-xs font-medium border transition-[background-color,border-color,color] duration-200 cursor-pointer ${
                    categoryFilter === 'All'
                      ? 'bg-slate-900 dark:bg-teal-600 text-white border-slate-900 dark:border-teal-500'
                      : 'bg-white dark:bg-slate-800/70 text-slate-600 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  All Categories
                </button>

                {CALENDAR_CATEGORIES.map((cat) => {
                  const active = categoryFilter === cat.value;
                  return (
                    <button
                      key={cat.value}
                      type="button"
                      onClick={() => setCategoryFilter(active ? 'All' : cat.value)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium border transition-[background-color,border-color,color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                        active
                          ? `${cat.pillBg} ${cat.pillText} ${cat.pillBorder} font-semibold ring-1 ring-slate-300 dark:ring-slate-600`
                          : 'bg-white dark:bg-slate-800/70 text-slate-600 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${cat.dotClass}`} />
                      {cat.label}
                    </button>
                  );
                })}

                <button
                  type="button"
                  aria-pressed={showCalendarTasks && categoryFilter === 'All'}
                  onClick={() => {
                    if (categoryFilter !== 'All') {
                      setCategoryFilter('All');
                      setShowCalendarTasks(true);
                    } else {
                      setShowCalendarTasks((prev) => !prev);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium border transition-[background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                    showCalendarTasks && categoryFilter === 'All'
                      ? 'bg-violet-50 dark:bg-violet-500/15 text-violet-800 dark:text-violet-300 border-violet-300 dark:border-violet-500/40 font-semibold'
                      : 'bg-white dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <ClipboardList className="w-3 h-3" />
                  Assigned Tasks
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="relative flex-1 sm:flex-none min-w-[180px]">
                  <Search className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    aria-label="Search events"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search events..."
                    className="w-full sm:w-52 pl-8 pr-7 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-500 transition-colors"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  aria-pressed={hideCompleted}
                  onClick={() => setHideCompleted((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    hideCompleted
                      ? 'bg-teal-50 dark:bg-teal-500/20 text-teal-800 dark:text-teal-200 border-teal-300 dark:border-teal-500/40 font-semibold'
                      : 'bg-white dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  Hide Completed
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* ========================================================
          SPLIT WORKSPACE: ~72% LEFT CALENDAR | ~28% RIGHT PANEL
          (Or Secretary-Only Assigned Personnel Tasks View)
         ======================================================== */}
      {isSecretary && workspaceTab === 'tasks' ? (
        <div className="p-4 sm:p-6 bg-white dark:bg-slate-900 space-y-5">
          {/* KPI Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Total Assigned
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {taskKpis.total}
              </p>
            </div>
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Pending
              </p>
              <p className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                {taskKpis.pending}
              </p>
            </div>
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Completed
              </p>
              <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {taskKpis.completed}
              </p>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['All', 'Pending', 'Completed'] as const).map((statusOpt) => {
                const active = taskStatusFilter === statusOpt;
                return (
                  <button
                    key={statusOpt}
                    type="button"
                    onClick={() => setTaskStatusFilter(statusOpt)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-900 dark:bg-teal-600 text-white border-slate-900 dark:border-teal-500'
                        : 'bg-white dark:bg-slate-800/70 text-slate-600 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {statusOpt === 'All' ? 'All Statuses' : statusOpt}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by assignee"
                value={taskAssigneeFilter}
                onChange={(e) => setTaskAssigneeFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/25 cursor-pointer"
              >
                <option value="All">All Personnel</option>
                {personnelList
                  .filter((p) => p.is_active !== false)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>

              <select
                aria-label="Filter by priority"
                value={taskPriorityFilter}
                onChange={(e) => setTaskPriorityFilter(e.target.value as TaskPriority | 'All')}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/25 cursor-pointer"
              >
                <option value="All">All Priorities</option>
                <option value="High">High Priority</option>
                <option value="Medium">Medium Priority</option>
                <option value="Low">Low Priority</option>
              </select>

              <div className="relative flex-1 sm:flex-none">
                <Search className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  aria-label="Search assigned tasks"
                  value={taskSearch}
                  onChange={(e) => setTaskSearch(e.target.value)}
                  placeholder="Search tasks or remarks..."
                  className="w-full sm:w-52 pl-8 pr-7 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/25"
                />
                {taskSearch && (
                  <button
                    type="button"
                    onClick={() => setTaskSearch('')}
                    aria-label="Clear task search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Assigned Tasks Table */}
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-teal-600 dark:text-teal-400" />
              <span className="text-xs font-medium">Loading assigned personnel tasks...</span>
            </div>
          ) : groupedLedgerTasks.length === 0 ? (
            <div className="py-14 px-6 text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/30">
              <ClipboardList className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto mb-2.5" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                No assigned personnel tasks match your filters
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Click &ldquo;+ Assign Task&rdquo; to delegate a deliverable directly to a personnel member.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-3.5">Task</th>
                    <th className="py-2.5 px-3.5">Assignee(s)</th>
                    <th className="py-2.5 px-3.5 whitespace-nowrap">Due Date</th>
                    <th className="py-2.5 px-3.5">Priority</th>
                    <th className="py-2.5 px-3.5">Status</th>
                    <th className="py-2.5 px-3.5">Personnel Remarks</th>
                    <th className="py-2.5 px-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {groupedLedgerTasks.map((group) => {
                    const isMulti = group.tasks.length > 1;
                    const isExpanded = Boolean(expandedTaskGroups[group.groupKey]);

                    if (!isMulti) {
                      const task = group.tasks[0];
                      const normStatus: TaskStatus =
                        task.status === 'Completed' ? 'Completed' : 'Pending';
                      const isDone = normStatus === 'Completed';
                      const isBusy = togglingTaskId === task.id;
                      const isOverdue =
                        !isDone && Boolean(task.due_date) && task.due_date < todayYmd;

                      return (
                        <tr
                          key={task.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-3 px-3.5 max-w-xs">
                            <div className="flex items-center gap-1.5 mb-0.5">
                              <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                {task.id}
                              </span>
                            </div>
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              {task.title}
                            </p>
                            {task.description && (
                              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                                {task.description}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-3.5 whitespace-nowrap font-medium text-slate-800 dark:text-slate-200">
                            {task.assigned_to_name}
                          </td>
                          <td className="py-3 px-3.5 whitespace-nowrap tabular-nums">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={
                                  isOverdue
                                    ? 'font-semibold text-rose-600 dark:text-rose-400'
                                    : 'text-slate-700 dark:text-slate-300'
                                }
                              >
                                {task.due_date}
                              </span>
                              {isOverdue && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                                  <AlertCircle className="w-2.5 h-2.5" />
                                  Overdue
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold ${TASK_PRIORITY_STYLES[task.priority]}`}
                            >
                              {task.priority}
                            </span>
                          </td>
                          <td className="py-3 px-3.5 whitespace-nowrap">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleToggleAssignedTaskStatus(
                                  task,
                                  isDone ? 'Pending' : 'Completed'
                                )
                              }
                              title={isDone ? 'Click to mark Pending' : 'Click to mark Completed'}
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-60 ${TASK_STATUS_STYLES[normStatus]}`}
                            >
                              {isBusy ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : isDone ? (
                                <CheckCircle2 className="w-3 h-3" />
                              ) : (
                                <Clock className="w-3 h-3" />
                              )}
                              {normStatus}
                            </button>
                          </td>
                          <td className="py-3 px-3.5 max-w-[220px]">
                            {task.personnel_remarks ? (
                              <p className="text-[11px] text-slate-600 dark:text-slate-300 whitespace-pre-wrap line-clamp-2">
                                {task.personnel_remarks}
                              </p>
                            ) : (
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                                No remarks yet
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTask(task);
                                  setIsAssignModalOpen(true);
                                }}
                                title="Edit assigned task"
                                aria-label="Edit assigned task"
                                className="p-1.5 rounded-lg text-slate-500 hover:text-teal-700 dark:text-slate-400 dark:hover:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingTask(task)}
                                title="Delete assigned task"
                                aria-label="Delete assigned task"
                                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    const firstAssignee = group.tasks[0]?.assigned_to_name || 'Assignee';
                    const extraAssignees = group.tasks.length - 1;
                    const remarksCount = group.tasks.filter(
                      (t) => Boolean(t.personnel_remarks?.trim())
                    ).length;

                    return (
                      <React.Fragment key={group.groupKey}>
                        {/* Collapsible Group Parent Row */}
                        <tr
                          onClick={() =>
                            setExpandedTaskGroups((prev) => ({
                              ...prev,
                              [group.groupKey]: !isExpanded,
                            }))
                          }
                          {...getClickableRowProps(() =>
                            setExpandedTaskGroups((prev) => ({
                              ...prev,
                              [group.groupKey]: !isExpanded,
                            }))
                          )}
                          className="bg-slate-50/40 dark:bg-slate-800/20 hover:bg-slate-100/70 dark:hover:bg-slate-800/50 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400"
                        >
                          <td className="py-3 px-3.5 max-w-xs">
                            <div className="flex items-start gap-2">
                              <span
                                className="mt-0.5 p-0.5 rounded text-slate-500 dark:text-slate-400 shrink-0"
                                aria-hidden="true"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                )}
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 mb-0.5">
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800/60 tabular-nums">
                                    {group.tasks.length} assignees
                                  </span>
                                </div>
                                <p className="font-semibold text-slate-900 dark:text-slate-100">
                                  {group.title}
                                </p>
                                {group.description && (
                                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                                    {group.description}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3.5 whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-[11px] font-medium">
                                {firstAssignee}
                              </span>
                              <span className="px-1.5 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/50 text-[#006784] dark:text-teal-300 text-[10.5px] font-semibold tabular-nums">
                                +{extraAssignees} more
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-3.5 whitespace-nowrap tabular-nums">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={
                                  group.isOverdue
                                    ? 'font-semibold text-rose-600 dark:text-rose-400'
                                    : 'text-slate-700 dark:text-slate-300'
                                }
                              >
                                {group.dueDate}
                              </span>
                              {group.isOverdue && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                                  <AlertCircle className="w-2.5 h-2.5" />
                                  Overdue
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold ${TASK_PRIORITY_STYLES[group.priority]}`}
                            >
                              {group.priority}
                            </span>
                          </td>
                          <td className="py-3 px-3.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold tabular-nums ${
                                group.isAllCompleted
                                  ? TASK_STATUS_STYLES.Completed
                                  : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                              }`}
                            >
                              {group.completedCount}/{group.tasks.length} Completed
                            </span>
                          </td>
                          <td className="py-3 px-3.5 whitespace-nowrap text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {remarksCount > 0
                              ? `${remarksCount}/${group.tasks.length} remarked`
                              : 'Expand to view remarks'}
                          </td>
                          <td
                            className="py-3 px-3.5 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setInspectingTaskGroupKey(group.groupKey)}
                                className="px-2 py-1 rounded-lg text-[11px] font-semibold text-[#006784] dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors cursor-pointer"
                              >
                                Details
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingTaskGroup(group)}
                                title="Delete entire task group"
                                aria-label="Delete entire task group"
                                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>

                        {/* Expanded Per-Assignee Child Rows */}
                        {isExpanded &&
                          group.tasks.map((task) => {
                            const normStatus: TaskStatus =
                              task.status === 'Completed' ? 'Completed' : 'Pending';
                            const isDone = normStatus === 'Completed';
                            const isBusy = togglingTaskId === task.id;
                            return (
                              <tr
                                key={task.id}
                                className="bg-white dark:bg-slate-900/90 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                              >
                                <td className="py-2.5 pl-10 pr-3.5">
                                  <span className="font-mono text-[10.5px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                    {task.id}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3.5 whitespace-nowrap font-medium text-slate-800 dark:text-slate-200">
                                  {task.assigned_to_name}
                                </td>
                                <td className="py-2.5 px-3.5 whitespace-nowrap text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                  {task.completed_at
                                    ? `Done ${task.completed_at.slice(0, 10)}`
                                    : task.due_date}
                                </td>
                                <td className="py-2.5 px-3.5 whitespace-nowrap text-[11px] text-slate-500 dark:text-slate-400">
                                  —
                                </td>
                                <td className="py-2.5 px-3.5 whitespace-nowrap">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      handleToggleAssignedTaskStatus(
                                        task,
                                        isDone ? 'Pending' : 'Completed'
                                      )
                                    }
                                    title={isDone ? 'Click to mark Pending' : 'Click to mark Completed'}
                                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-60 ${TASK_STATUS_STYLES[normStatus]}`}
                                  >
                                    {isBusy ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : isDone ? (
                                      <CheckCircle2 className="w-3 h-3" />
                                    ) : (
                                      <Clock className="w-3 h-3" />
                                    )}
                                    {normStatus}
                                  </button>
                                </td>
                                <td className="py-2.5 px-3.5 max-w-[220px]">
                                  {task.personnel_remarks ? (
                                    <p className="text-[11px] text-slate-600 dark:text-slate-300 whitespace-pre-wrap line-clamp-2">
                                      {task.personnel_remarks}
                                    </p>
                                  ) : (
                                    <span className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                                      No remarks yet
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingTask(task);
                                        setIsAssignModalOpen(true);
                                      }}
                                      title="Edit assigned task"
                                      aria-label={`Edit task ${task.id}`}
                                      className="p-1.5 rounded-lg text-slate-500 hover:text-teal-700 dark:text-slate-400 dark:hover:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors cursor-pointer"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeletingTask(task)}
                                      title="Delete assigned task"
                                      aria-label={`Delete task ${task.id}`}
                                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col lg:flex-row bg-white dark:bg-slate-900">
        {/* LEFT MAIN CALENDAR (~72%) */}
        <div className="w-full lg:w-[72%] border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 min-w-0">
          {loading ? (
            <div className="h-[540px] flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-teal-600 dark:text-teal-400" />
              <span className="text-xs font-medium">Loading SBU calendar...</span>
            </div>
          ) : viewMode === 'month' ? (
            <div>
              {/* Day-of-week Header */}
              <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60">
                {WEEKDAY_SHORT.map((day) => (
                  <div
                    key={day}
                    className="py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 border-r last:border-r-0 border-slate-200/70 dark:border-slate-800"
                  >
                    {day}
                  </div>
                ))}
              </div>

              {/* Uniform 6-row x 7-column Month Grid (42 equal-height cells) */}
              <div className="grid grid-cols-7 grid-rows-6">
                {monthGridDays.map((dayYmd, idx) => {
                  const dt = parseYmd(dayYmd);
                  const isCurrentMonth = dt.getMonth() === cursorMonth;
                  const isToday = dayYmd === todayYmd;
                  const isSelected = dayYmd === selectedDate;
                  const dayEvents = occurrencesByDate.get(dayYmd) || [];
                  const dayTasks = taskGroupsByDate.get(dayYmd) || [];
                  const combinedCount = dayEvents.length + dayTasks.length;
                  const visibleEvents = dayEvents.slice(0, 3);
                  const remainingSlots = Math.max(0, 3 - visibleEvents.length);
                  const visibleTasks = dayTasks.slice(0, remainingSlots);
                  const overflowCount =
                    combinedCount - visibleEvents.length - visibleTasks.length;
                  const isLastCol = idx % 7 === 6;
                  const isLastRow = idx >= 35;

                  return (
                    <div
                      key={dayYmd}
                      onClick={() => handleSelectMainDay(dayYmd)}
                      onDoubleClick={() => openCreateModal(dayYmd)}
                      className={`h-[120px] sm:h-[126px] p-1.5 border-b border-r border-slate-100 dark:border-slate-800 cursor-pointer flex flex-col gap-1 group overflow-hidden ${
                        isLastCol ? 'border-r-0' : ''
                      } ${isLastRow ? 'border-b-0' : ''} ${
                        isSelected
                          ? 'bg-teal-50/40 dark:bg-teal-950/35 ring-2 ring-inset ring-teal-500/50'
                          : isCurrentMonth
                            ? 'bg-white dark:bg-slate-900'
                            : 'bg-slate-50/60 dark:bg-slate-950/60 text-slate-400 dark:text-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between px-0.5 shrink-0">
                        <span
                          className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-semibold tabular-nums ${
                            isToday
                              ? 'bg-teal-600 text-white shadow-xs'
                              : isSelected
                                ? 'bg-teal-100 dark:bg-teal-500/20 text-[#004E64] dark:text-teal-300'
                                : isCurrentMonth
                                  ? 'text-slate-700 dark:text-slate-200'
                                  : 'text-slate-400 dark:text-slate-600'
                          }`}
                        >
                          {dt.getDate()}
                        </span>

                        {canEdit && (
                          <button
                            type="button"
                            aria-label={`Quick add event on ${dayYmd}`}
                            title={`Add event on ${dayYmd}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedDate(dayYmd);
                              openCreateModal(dayYmd);
                            }}
                            className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 w-5 h-5 rounded-md flex items-center justify-center text-slate-400 dark:text-slate-400 hover:text-teal-700 dark:hover:text-teal-300 hover:bg-teal-100/70 dark:hover:bg-teal-500/20 transition-[opacity,background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" strokeWidth={2.25} />
                          </button>
                        )}
                      </div>

                      <div className="space-y-1 flex-1 min-h-0 overflow-hidden">
                        {visibleEvents.map((occ) => renderEventPill(occ, true))}
                        {visibleTasks.map((group) => renderTaskGroupPill(group))}
                        {overflowCount > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOverflowDay(dayYmd);
                            }}
                            className="w-full text-left px-1.5 py-0.5 rounded text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-500/15 transition-colors cursor-pointer"
                          >
                            +{overflowCount} more
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : viewMode === 'week' ? (
            <div className="overflow-x-auto">
              <div className="min-w-[700px]">
                {/* Week Header */}
                <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60">
                  <div className="p-2 text-[10px] font-semibold text-slate-500 dark:text-slate-400 flex items-end justify-center border-r border-slate-200 dark:border-slate-800">
                    GMT+8
                  </div>
                  {weekDays.map((dayYmd) => {
                    const dt = parseYmd(dayYmd);
                    const isToday = dayYmd === todayYmd;
                    const isSelected = dayYmd === selectedDate;
                    return (
                      <div
                        key={dayYmd}
                        onClick={() => handleSelectMainDay(dayYmd)}
                        onDoubleClick={() => openCreateModal(dayYmd)}
                        className={`py-2.5 px-1 text-center border-r last:border-r-0 border-slate-200 dark:border-slate-800 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-teal-50/50 dark:bg-teal-950/35'
                            : 'bg-transparent'
                        }`}
                      >
                        <div className="text-[10.5px] font-bold uppercase text-slate-500 dark:text-slate-400">
                          {WEEKDAY_SHORT[dt.getDay()]}
                        </div>
                        <div
                          className={`mx-auto mt-1 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold tabular-nums ${
                            isToday
                              ? 'bg-teal-600 text-white'
                              : isSelected
                                ? 'bg-teal-100 dark:bg-teal-500/20 text-[#004E64] dark:text-teal-300'
                                : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {dt.getDate()}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* All-Day Strip */}
                <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40">
                  <div className="px-1.5 py-2 text-[10px] font-semibold text-slate-500 dark:text-slate-400 text-center border-r border-slate-200 dark:border-slate-800">
                    All day
                  </div>
                  {weekDays.map((dayYmd) => {
                    const allDayOccs = (occurrencesByDate.get(dayYmd) || []).filter(
                      (o) => o.event.is_all_day
                    );
                    const weekTaskGroups = taskGroupsByDate.get(dayYmd) || [];
                    return (
                      <div
                        key={dayYmd}
                        onClick={() => openCreateModal(dayYmd)}
                        className="p-1 space-y-1 border-r last:border-r-0 border-slate-200 dark:border-slate-800 min-h-[36px] cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      >
                        {allDayOccs.map((occ) => renderEventPill(occ, false))}
                        {weekTaskGroups.map((group) => renderTaskGroupPill(group))}
                      </div>
                    );
                  })}
                </div>

                {/* Hourly Grid */}
                <div className="max-h-[540px] overflow-y-auto">
                  {WEEK_HOURS.map((hour) => {
                    const hourLabel =
                      hour === 12
                        ? '12 PM'
                        : hour > 12
                          ? `${hour - 12} PM`
                          : `${hour} AM`;
                    const slotPrefix = `${String(hour).padStart(2, '0')}:`;

                    return (
                      <div
                        key={hour}
                        className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-slate-100 dark:border-slate-800/80 min-h-[52px]"
                      >
                        <div className="px-2 py-1 text-[10px] font-mono text-slate-500 dark:text-slate-400 text-right border-r border-slate-200 dark:border-slate-800 tabular-nums">
                          {hourLabel}
                        </div>
                        {weekDays.map((dayYmd) => {
                          const slotOccs = (occurrencesByDate.get(dayYmd) || []).filter(
                            (o) =>
                              !o.event.is_all_day &&
                              (o.event.start_time || '09:00').startsWith(slotPrefix)
                          );
                          return (
                            <div
                              key={dayYmd}
                              onClick={() => openCreateModal(dayYmd, `${slotPrefix}00`)}
                              className="p-1 border-r last:border-r-0 border-slate-100 dark:border-slate-800 hover:bg-teal-50/30 dark:hover:bg-teal-950/30 transition-colors cursor-pointer space-y-1"
                            >
                              {slotOccs.map((occ) => renderEventPill(occ, true))}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            /* AGENDA VIEW */
            <div className="p-4 sm:p-6 space-y-4 min-h-[540px] max-h-[680px] overflow-y-auto">
              {agendaDates.length === 0 ? (
                <div className="py-20 text-center space-y-3">
                  <div className="mx-auto w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center">
                    <CalendarCheck className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                      No events in {MONTH_NAMES[cursorMonth]} {cursorYear}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Click &ldquo;+ New Event&rdquo; to schedule a report deadline, meeting, or field activity.
                    </p>
                  </div>
                </div>
              ) : (
                agendaDates.map((dateYmd) => {
                  const dt = parseYmd(dateYmd);
                  const isToday = dateYmd === todayYmd;
                  const items = occurrencesByDate.get(dateYmd) || [];
                  const dayTaskGroups = taskGroupsByDate.get(dateYmd) || [];

                  return (
                    <div
                      key={dateYmd}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900"
                    >
                      <div
                        className={`px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between ${
                          isToday
                            ? 'bg-teal-50/70 dark:bg-teal-950/40'
                            : 'bg-slate-50 dark:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold tabular-nums ${
                              isToday
                                ? 'bg-teal-600 text-white'
                                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {dt.getDate()}
                          </span>
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                            {WEEKDAY_SHORT[dt.getDay()]}, {MONTH_NAMES[dt.getMonth()]} {dt.getDate()},{' '}
                            {dt.getFullYear()}
                          </span>
                          {isToday && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-600 text-white">
                              Today
                            </span>
                          )}
                        </div>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openCreateModal(dateYmd)}
                            className="text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                          >
                            + Add
                          </button>
                        )}
                      </div>

                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {items.map((occ) => {
                          const colorCls = getEventColorClasses(occ.event.color);
                          return (
                            <div
                              key={occ.occurrenceKey}
                              onClick={() => openDetailsModal(occ)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  openDetailsModal(occ);
                                }
                              }}
                              className="px-4 py-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                            >
                              <div className="flex items-start gap-3 min-w-0">
                                {canEdit ? (
                                  <button
                                    type="button"
                                    aria-label="Toggle event completion"
                                    onClick={(e) => handleToggleCompletion(e, occ)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        e.stopPropagation();
                                      }
                                    }}
                                    className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                                      occ.isCompleted
                                        ? 'bg-emerald-600 border-emerald-600 text-white'
                                        : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 hover:border-[#006784] dark:hover:border-teal-400'
                                    }`}
                                  >
                                    {occ.isCompleted && <Check className="w-3 h-3" strokeWidth={3} />}
                                  </button>
                                ) : (
                                  <span
                                    aria-hidden="true"
                                    className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${
                                      occ.isCompleted ? 'bg-emerald-500' : colorCls.dotClass
                                    }`}
                                  />
                                )}

                                <div className={`w-1 self-stretch rounded-full shrink-0 ${colorCls.dotClass}`} />

                                <div className="min-w-0 space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span
                                      className={`text-sm font-semibold text-slate-900 dark:text-slate-100 ${
                                        occ.isCompleted ? 'line-through text-slate-500 dark:text-slate-400' : ''
                                      }`}
                                    >
                                      {occ.event.title}
                                    </span>
                                    {occ.isRecurring && (
                                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-medium">
                                        <RefreshCw className="w-2.5 h-2.5" />
                                        Recurring
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                                    <span className="inline-flex items-center gap-1 tabular-nums">
                                      <Clock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                                      {occ.event.is_all_day
                                        ? 'All day'
                                        : `${formatTime12h(occ.event.start_time)} – ${formatTime12h(
                                            occ.event.end_time
                                          )}`}
                                    </span>
                                    {occ.event.location && (
                                      <span className="inline-flex items-center gap-1">
                                        <MapPin className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                                        {occ.event.location}
                                      </span>
                                    )}
                                    <span className="inline-flex items-center gap-1">
                                      <User className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                                      {occ.event.assigned_to || 'Unassigned'}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0 pl-7 sm:pl-0">
                                <span
                                  className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${colorCls.pillClass}`}
                                >
                                  {occ.event.category}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                                    STATUS_BADGE_STYLES[occ.effectiveStatus]
                                  }`}
                                >
                                  {occ.effectiveStatus}
                                </span>
                              </div>
                            </div>
                          );
                        })}

                        {dayTaskGroups.map((group) => {
                          const suffix =
                            group.tasks.length > 1
                              ? `${group.tasks.length} personnel`
                              : group.tasks[0]?.assigned_to_name || '1 personnel';
                          return (
                            <div
                              key={`ag-tsk::${group.groupKey}`}
                              onClick={() => setInspectingTaskGroupKey(group.groupKey)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setInspectingTaskGroupKey(group.groupKey);
                                }
                              }}
                              className="px-4 py-3 bg-violet-50/20 dark:bg-violet-950/10 hover:bg-violet-50/50 dark:hover:bg-violet-950/25 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                            >
                              <div className="flex items-start gap-3 min-w-0">
                                <ClipboardList className="mt-0.5 w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
                                <div className="w-1 self-stretch rounded-full shrink-0 bg-violet-500 dark:bg-violet-400" />
                                <div className="min-w-0 space-y-1">
                                  <span
                                    className={`block text-sm font-semibold text-slate-900 dark:text-slate-100 ${
                                      group.isAllCompleted
                                        ? 'line-through text-slate-500 dark:text-slate-400'
                                        : ''
                                    }`}
                                  >
                                    {group.title}
                                  </span>
                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                                    <span className="inline-flex items-center gap-1">
                                      <User className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                                      {suffix}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0 pl-7 sm:pl-0">
                                <span className="px-2 py-0.5 rounded-full border text-[11px] font-medium bg-violet-500/15 border-violet-500/25 text-violet-900 dark:text-violet-200">
                                  Assigned Task
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold tabular-nums ${
                                    group.isAllCompleted
                                      ? TASK_STATUS_STYLES.Completed
                                      : TASK_STATUS_STYLES.Pending
                                  }`}
                                >
                                  {group.tasks.length > 1
                                    ? `${group.completedCount}/${group.tasks.length} Completed`
                                    : group.isAllCompleted
                                      ? 'Completed'
                                      : 'Pending'}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* ========================================================
            RIGHT SIDE PANEL (~28%): CONTEXT SUMMARY + UPCOMING FEED
           ======================================================== */}
        <aside className="w-full lg:w-[28%] bg-slate-50/70 dark:bg-slate-900 p-4 space-y-4 shrink-0 flex flex-col">
          {/* Selected Date & Active Filter Context Card */}
          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 shadow-2xs space-y-2.5 transition-colors">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Selected Date
                  </span>
                  {selectedDaySummary.isToday && (
                    <span className="px-1.5 py-0.5 rounded-full text-[9.5px] font-bold bg-teal-50 dark:bg-teal-950/60 text-[#006784] dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/60">
                      Today
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                  {selectedDaySummary.label}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {selectedDaySummary.totalCount === 0
                    ? 'No scheduled items on this day'
                    : `${selectedDaySummary.eventCount} ${
                        selectedDaySummary.eventCount === 1 ? 'event' : 'events'
                      }${
                        showCalendarTasks && categoryFilter === 'All'
                          ? ` · ${selectedDaySummary.taskCount} ${
                              selectedDaySummary.taskCount === 1 ? 'task' : 'tasks'
                            }`
                          : ''
                      }`}
                </p>
              </div>

              {canEdit && (
                <button
                  type="button"
                  onClick={() => openCreateModal(selectedDate || todayYmd)}
                  title="Schedule event on selected date"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-[#006784] dark:text-teal-300 bg-teal-50 dark:bg-teal-950/50 hover:bg-teal-100 dark:hover:bg-teal-900/60 border border-teal-200/80 dark:border-teal-800/60 transition-colors cursor-pointer shrink-0"
                >
                  <Plus className="w-3 h-3" strokeWidth={2.25} />
                  Add
                </button>
              )}
            </div>

            {selectedDaySummary.hasActiveFilter && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap items-center gap-1 min-w-0">
                  {categoryFilter !== 'All' && (
                    <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                      {categoryFilter}
                    </span>
                  )}
                  {hideCompleted && (
                    <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                      Active only
                    </span>
                  )}
                  {searchQuery.trim() && (
                    <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 max-w-[130px] truncate">
                      &ldquo;{searchQuery.trim()}&rdquo;
                    </span>
                  )}
                  {!showCalendarTasks && (
                    <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                      Tasks hidden
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-[11px] font-semibold text-[#006784] dark:text-teal-300 hover:underline cursor-pointer shrink-0"
                >
                  Reset
                </button>
              </div>
            )}
          </div>

          {/* Upcoming Events & Tasks Feed */}
          <div className="space-y-3.5 flex-1 min-h-0 flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Upcoming Events
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                Next 30 days
              </span>
            </div>

            <div className="space-y-4 max-h-[600px] lg:max-h-[650px] overflow-y-auto pr-1 flex-1">
              {renderUpcomingGroup('Today', upcomingGroups.today, upcomingTaskGroups.today)}
              {renderUpcomingGroup('This Week', upcomingGroups.thisWeek, upcomingTaskGroups.thisWeek)}
              {renderUpcomingGroup('Upcoming', upcomingGroups.upcoming, upcomingTaskGroups.upcoming)}
            </div>
          </div>
        </aside>
      </div>
      )}

      {/* ========================================================
          DAY OVERFLOW POPOVER MODAL (+N more)
         ======================================================== */}
      <NativeModalDialog
        isOpen={Boolean(overflowDay)}
        onRequestClose={() => setOverflowDay(null)}
        labelledBy="overflow-day-title"
        maxWidthClass="w-full max-w-md"
        lightDismiss
      >
        {overflowDay && (
          <div className="bg-white dark:bg-slate-900">
            <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3
                  id="overflow-day-title"
                  className="font-display text-sm font-bold text-slate-900 dark:text-slate-100"
                >
                  {WEEKDAY_SHORT[parseYmd(overflowDay).getDay()]},{' '}
                  {MONTH_NAMES[parseYmd(overflowDay).getMonth()]}{' '}
                  {parseYmd(overflowDay).getDate()}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {overflowEvents.length + overflowTaskGroups.length} scheduled items
                </p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    const target = overflowDay;
                    setOverflowDay(null);
                    openCreateModal(target);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              )}
            </div>
            <div className="p-4 space-y-1.5 max-h-[360px] overflow-y-auto">
              {overflowEvents.map((occ) => renderEventPill(occ, true))}
              {overflowTaskGroups.map((group) => renderTaskGroupPill(group))}
            </div>
          </div>
        )}
      </NativeModalDialog>

      {/* ========================================================
          READ-ONLY EVENT DETAILS MODAL
         ======================================================== */}
      <EventDetailsModal
        isOpen={Boolean(inspectingOccurrence)}
        occurrence={inspectingOccurrence}
        canEdit={canEdit}
        onClose={() => setInspectingOccurrence(null)}
        onEdit={openEditModal}
        onDelete={handleDeleteEvent}
        onStatusChange={handleStatusChange}
      />

      {/* ========================================================
          CREATE / EDIT EVENT MODAL
         ======================================================== */}
      <EventModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setPreselectedEditScope(null);
        }}
        editingOccurrence={editingOccurrence}
        preselectedEditScope={preselectedEditScope}
        prefillDate={modalPrefillDate}
        prefillStartTime={modalPrefillTime}
        personnelList={personnelList}
        currentUserName={currentUser?.name || ''}
        onSave={handleSaveEvent}
        onDelete={handleDeleteEvent}
      />

      <TaskGroupDetailsModal
        isOpen={Boolean(inspectingTaskGroup)}
        group={inspectingTaskGroup}
        isSecretary={isSecretary}
        currentUserId={currentUser?.id}
        onClose={() => setInspectingTaskGroupKey(null)}
        onToggleTaskStatus={isSecretary ? handleToggleAssignedTaskStatus : undefined}
        onBulkStatusChange={isSecretary ? handleBulkTaskStatusChange : undefined}
        onSaveRemarks={handleSaveTaskRemarks}
        onEditTask={
          isSecretary
            ? (task) => {
                setEditingTask(task);
                setIsAssignModalOpen(true);
              }
            : undefined
        }
        onDeleteTask={isSecretary ? (task) => setDeletingTask(task) : undefined}
        onDeleteGroup={isSecretary ? (grp) => setDeletingTaskGroup(grp) : undefined}
        busyTaskId={togglingTaskId}
        savingRemarksId={savingRemarksTaskId}
        bulkBusy={bulkTaskBusy}
      />

      {isSecretary && (
        <>
          <AssignTaskModal
            isOpen={isAssignModalOpen}
            onClose={() => {
              setIsAssignModalOpen(false);
              setEditingTask(null);
            }}
            editingTask={editingTask}
            personnelList={personnelList}
            onSave={handleSaveAssignedTask}
          />

          <NativeModalDialog
            isOpen={Boolean(deletingTaskGroup)}
            onRequestClose={() => !deletingTaskBusy && setDeletingTaskGroup(null)}
            labelledBy="delete-task-group-title"
            maxWidthClass="w-full max-w-md"
          >
            {deletingTaskGroup && (
              <div className="p-5 space-y-4">
                <div>
                  <h3
                    id="delete-task-group-title"
                    className="text-base font-semibold text-slate-900 dark:text-slate-100"
                  >
                    Delete {deletingTaskGroup.tasks.length > 1 ? 'task group' : 'assigned task'}?
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    This will permanently remove <strong>{deletingTaskGroup.title}</strong> across{' '}
                    <strong>{deletingTaskGroup.tasks.length}</strong>{' '}
                    {deletingTaskGroup.tasks.length === 1 ? 'assignee' : 'assignees'}.
                  </p>
                </div>
                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={deletingTaskBusy}
                    onClick={() => setDeletingTaskGroup(null)}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={deletingTaskBusy}
                    onClick={handleConfirmDeleteTaskGroup}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {deletingTaskBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Delete {deletingTaskGroup.tasks.length > 1 ? 'Group' : 'Task'}
                  </button>
                </div>
              </div>
            )}
          </NativeModalDialog>

          <NativeModalDialog
            isOpen={Boolean(deletingTask)}
            onRequestClose={() => !deletingTaskBusy && setDeletingTask(null)}
            labelledBy="delete-task-title"
            maxWidthClass="w-full max-w-md"
          >
            {deletingTask && (
              <div className="p-5 space-y-4">
                <div>
                  <h3
                    id="delete-task-title"
                    className="text-base font-semibold text-slate-900 dark:text-slate-100"
                  >
                    Delete assigned task?
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    This will permanently remove <strong>{deletingTask.title}</strong> ({deletingTask.id}) assigned to{' '}
                    <strong>{deletingTask.assigned_to_name}</strong>.
                  </p>
                </div>
                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={deletingTaskBusy}
                    onClick={() => setDeletingTask(null)}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={deletingTaskBusy}
                    onClick={handleConfirmDeleteTask}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {deletingTaskBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Delete Task
                  </button>
                </div>
              </div>
            )}
          </NativeModalDialog>
        </>
      )}
    </div>
  );
};
