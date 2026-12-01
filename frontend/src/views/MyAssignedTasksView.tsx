import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  Loader2,
  MessageSquare,
  Save,
  Search,
  UserCheck,
  X,
} from '../components/icons';
import { api } from '../api';
import { useNotification } from '../context/NotificationContext';
import { PersonnelAccount } from '../types/auth';
import { AssignedTask, TaskPriority, TaskStatus } from '../types/assignedTask';
import { getTodayYmd } from '../utils/calendarRecurrence';

interface MyAssignedTasksViewProps {
  currentUser: PersonnelAccount | null;
}

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  Low: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  Medium: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  High: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
};

const STATUS_STYLES: Record<TaskStatus, string> = {
  Pending: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
};

export const MyAssignedTasksView: React.FC<MyAssignedTasksViewProps> = ({ currentUser }) => {
  const notify = useNotification();
  const notifyRef = useRef(notify);
  notifyRef.current = notify;

  const todayYmd = getTodayYmd();

  const [tasks, setTasks] = useState<AssignedTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'All'>('All');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'All'>('All');

  const [draftRemarks, setDraftRemarks] = useState<Record<string, string>>({});
  const [savingTaskId, setSavingTaskId] = useState<string | null>(null);

  const loadMyTasks = useCallback(async () => {
    try {
      const data = await api.getMyAssignedTasks();
      const list = Array.isArray(data) ? data : [];
      setTasks(list);
      setDraftRemarks((prev) => {
        const next: Record<string, string> = { ...prev };
        for (const t of list) {
          if (next[t.id] === undefined) {
            next[t.id] = t.personnel_remarks || '';
          }
        }
        return next;
      });
    } catch (err) {
      notifyRef.current.error(err instanceof Error ? err.message : 'Failed to load assigned tasks');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMyTasks();
  }, [loadMyTasks, currentUser?.id]);

  const kpis = useMemo(() => {
    return {
      total: tasks.length,
      pending: tasks.filter((t) => t.status !== 'Completed').length,
      completed: tasks.filter((t) => t.status === 'Completed').length,
    };
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((t) => {
      const normalizedStatus: TaskStatus = t.status === 'Completed' ? 'Completed' : 'Pending';
      if (statusFilter !== 'All' && normalizedStatus !== statusFilter) return false;
      if (priorityFilter !== 'All' && t.priority !== priorityFilter) return false;
      if (q) {
        const hay = [t.id, t.title, t.description || '', t.assigned_by_name, t.personnel_remarks || '']
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, searchQuery, statusFilter, priorityFilter]);

  const handleSaveRemarks = async (task: AssignedTask) => {
    setSavingTaskId(task.id);
    try {
      const remarks = draftRemarks[task.id] ?? '';
      const updated = await api.updateAssignedTaskRemarks(task.id, remarks);
      setTasks((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setDraftRemarks((prev) => ({ ...prev, [updated.id]: updated.personnel_remarks || '' }));
      notifyRef.current.success('Remarks saved');
    } catch (err) {
      notifyRef.current.error(err instanceof Error ? err.message : 'Failed to save remarks');
    } finally {
      setSavingTaskId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Total Assigned
            </span>
            <ClipboardList className="w-4 h-4 text-[#006784] dark:text-teal-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {kpis.total}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Pending
            </span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {kpis.pending}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Completed
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {kpis.completed}
          </p>
        </div>
      </div>

      {/* Main Panel */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        {/* Toolbar */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['All', 'Pending', 'Completed'] as const).map((statusOpt) => {
              const active = statusFilter === statusOpt;
              return (
                <button
                  key={statusOpt}
                  type="button"
                  onClick={() => setStatusFilter(statusOpt)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-900 dark:bg-teal-600 text-white border-slate-900 dark:border-teal-500'
                      : 'bg-white dark:bg-slate-800/70 text-slate-600 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {statusOpt === 'All' ? 'All Tasks' : statusOpt}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as TaskPriority | 'All')}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/25 cursor-pointer"
            >
              <option value="All">All Priorities</option>
              <option value="High">High Priority</option>
              <option value="Medium">Medium Priority</option>
              <option value="Low">Low Priority</option>
            </select>

            <div className="relative flex-1 sm:flex-none">
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                aria-label="Search my assigned tasks"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search my tasks..."
                className="w-full sm:w-56 pl-8 pr-7 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/25"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Task List */}
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin text-teal-600 dark:text-teal-400" />
            <span className="text-xs font-medium">Loading your assigned tasks...</span>
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <CheckCircle2 className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2.5" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              {tasks.length === 0
                ? 'No tasks assigned to you right now'
                : 'No tasks match your current filters'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {tasks.length === 0
                ? 'Tasks assigned to your account by the SBU Secretary will appear here automatically.'
                : 'Try clearing your search or switching status filters.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredTasks.map((task) => {
              const isOverdue =
                task.status !== 'Completed' && Boolean(task.due_date) && task.due_date < todayYmd;
              const isSaving = savingTaskId === task.id;
              const currentDraft = draftRemarks[task.id] ?? task.personnel_remarks ?? '';
              const hasUnsavedRemarks = currentDraft !== (task.personnel_remarks || '');

              return (
                <div
                  key={task.id}
                  className="p-4 sm:p-5 hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors space-y-3"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {task.id}
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold ${PRIORITY_STYLES[task.priority]}`}
                        >
                          {task.priority} Priority
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold ${STATUS_STYLES[task.status]}`}
                        >
                          {task.status}
                        </span>
                        {isOverdue && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                            <AlertCircle className="w-3 h-3" />
                            Overdue
                          </span>
                        )}
                      </div>

                      <h3
                        className={`text-sm font-semibold ${
                          task.status === 'Completed'
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {task.title}
                      </h3>

                      {task.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                          {task.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-[11.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <CalendarClock className="w-3.5 h-3.5 text-slate-400" />
                          Due:{' '}
                          <strong
                            className={
                              isOverdue
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-700 dark:text-slate-200'
                            }
                          >
                            {task.due_date}
                          </strong>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                          Assigned by: <strong className="text-slate-700 dark:text-slate-200">{task.assigned_by_name}</strong>
                        </span>
                        {task.completed_at && (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Completed {task.completed_at.slice(0, 10)}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Read-only Status Badge (Secretary/Admin updates status) */}
                    <div className="flex flex-col items-start lg:items-end gap-1 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold ${
                          STATUS_STYLES[task.status === 'Completed' ? 'Completed' : 'Pending']
                        }`}
                      >
                        {task.status === 'Completed' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        {task.status === 'Completed' ? 'Completed' : 'Pending'}
                      </span>
                      <span className="text-[10.5px] text-slate-400 dark:text-slate-500">
                        Status managed by Secretary
                      </span>
                    </div>
                  </div>

                  {/* Assignee Remarks / Progress Update Box */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center gap-2">
                    <div className="relative flex-1">
                      <MessageSquare className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-3 top-2.5 pointer-events-none" />
                      <input
                        type="text"
                        aria-label={`Progress remarks for ${task.title}`}
                        value={currentDraft}
                        onChange={(e) =>
                          setDraftRemarks((prev) => ({ ...prev, [task.id]: e.target.value }))
                        }
                        placeholder="Add completion notes or progress remarks..."
                        className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-500"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={isSaving || !hasUnsavedRemarks}
                      onClick={() => handleSaveRemarks(task)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 text-white text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
                    >
                      {isSaving ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5" />
                      )}
                      Save Remarks
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
