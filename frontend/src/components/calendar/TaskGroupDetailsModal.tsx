import React, { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  Loader2,
  MessageSquare,
  Pencil,
  Save,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  AssignedTask,
  AssignedTaskGroup,
  TaskPriority,
  TaskStatus,
} from '../../types/assignedTask';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';

interface TaskGroupDetailsModalProps {
  isOpen: boolean;
  group: AssignedTaskGroup | null;
  isSecretary: boolean;
  currentUserId?: string;
  onClose: () => void;
  onToggleTaskStatus?: (task: AssignedTask, nextStatus: TaskStatus) => Promise<void>;
  onBulkStatusChange?: (tasks: AssignedTask[], nextStatus: TaskStatus) => Promise<void>;
  onSaveRemarks?: (task: AssignedTask, remarks: string) => Promise<void>;
  onEditTask?: (task: AssignedTask) => void;
  onDeleteTask?: (task: AssignedTask) => void;
  onDeleteGroup?: (group: AssignedTaskGroup) => void;
  busyTaskId?: string | null;
  savingRemarksId?: string | null;
  bulkBusy?: boolean;
}

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  Low: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  Medium: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  High: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
};

export const TaskGroupDetailsModal: React.FC<TaskGroupDetailsModalProps> = ({
  isOpen,
  group,
  isSecretary,
  currentUserId,
  onClose,
  onToggleTaskStatus,
  onBulkStatusChange,
  onSaveRemarks,
  onEditTask,
  onDeleteTask,
  onDeleteGroup,
  busyTaskId,
  savingRemarksId,
  bulkBusy = false,
}) => {
  const headingId = useId();
  useBodyScrollLock(isOpen && Boolean(group));

  const [draftRemarks, setDraftRemarks] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isOpen || !group) return;
    const initial: Record<string, string> = {};
    for (const t of group.tasks) {
      initial[t.id] = t.personnel_remarks || '';
    }
    setDraftRemarks(initial);
  }, [isOpen, group]);

  useEffect(() => {
    if (!isOpen || !group) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !bulkBusy && !busyTaskId && !savingRemarksId) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, group, bulkBusy, busyTaskId, savingRemarksId, onClose]);

  if (!isOpen || !group) return null;

  const progressPct =
    group.tasks.length > 0
      ? Math.round((group.completedCount / group.tasks.length) * 100)
      : 0;
  const isModalBusy = Boolean(bulkBusy || busyTaskId || savingRemarksId);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/50 dark:bg-slate-950/70 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isModalBusy) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        style={{ maxHeight: 'min(88vh, calc(88dvh / var(--app-zoom, 1)))' }}
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden text-left"
      >
        {/* Header */}
        <div className="shrink-0 px-6 py-4 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 select-none">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-violet-50 dark:bg-violet-950/60 border border-violet-200 dark:border-violet-800/60 flex items-center justify-center shrink-0 mt-0.5">
              <ClipboardList className="w-4 h-4 text-violet-600 dark:text-violet-300" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center px-2 py-0.5 rounded-full border text-[10.5px] font-semibold bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30">
                  Assigned Task
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10.5px] font-semibold ${PRIORITY_STYLES[group.priority]}`}
                >
                  {group.priority} Priority
                </span>
                {group.tasks.length > 1 ? (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-semibold tabular-nums ${
                      group.isAllCompleted
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                        : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                    }`}
                  >
                    {group.completedCount}/{group.tasks.length} Completed
                  </span>
                ) : (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-semibold ${
                      group.isAllCompleted
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                        : 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                    }`}
                  >
                    {group.isAllCompleted ? 'Completed' : 'Pending'}
                  </span>
                )}
                {group.isOverdue && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-[10.5px] font-semibold text-rose-700 dark:text-rose-300">
                    <AlertCircle className="w-3 h-3" />
                    Overdue
                  </span>
                )}
              </div>

              <h2
                id={headingId}
                className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug"
              >
                {group.title}
              </h2>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <CalendarClock className="w-3 h-3" />
                  Due: <strong className="text-slate-700 dark:text-slate-200">{group.dueDate}</strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  <UserCheck className="w-3 h-3" />
                  Assigned by: <strong className="text-slate-700 dark:text-slate-200">{group.assignedByName}</strong>
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {isSecretary && group.tasks.length === 1 && onEditTask && (
              <button
                type="button"
                onClick={() => onEditTask(group.tasks[0])}
                title="Edit task"
                aria-label="Edit task"
                className="p-1.5 rounded-lg text-slate-400 hover:text-teal-700 dark:hover:text-teal-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Pencil className="w-4 h-4" />
              </button>
            )}
            {isSecretary && onDeleteGroup && (
              <button
                type="button"
                onClick={() => onDeleteGroup(group)}
                title={group.tasks.length > 1 ? 'Delete entire task group' : 'Delete task'}
                aria-label={group.tasks.length > 1 ? 'Delete entire task group' : 'Delete task'}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-6 py-4 space-y-4">
          {group.description && (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                Instructions / Notes
              </p>
              <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                {group.description}
              </p>
            </div>
          )}

          {/* Aggregate Progress & Bulk Toggle (shown for multi-assignee groups) */}
          {group.tasks.length > 1 && (
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                  Completion Progress: {group.completedCount} Completed · {group.pendingCount} Pending
                </div>

                {isSecretary && onBulkStatusChange && (
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() =>
                      onBulkStatusChange(
                        group.tasks,
                        group.isAllCompleted ? 'Pending' : 'Completed'
                      )
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                      group.isAllCompleted
                        ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                    }`}
                  >
                    {bulkBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : group.isAllCompleted ? (
                      <Clock className="w-3.5 h-3.5" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {group.isAllCompleted ? 'Reopen All Pending' : 'Mark All Completed'}
                    </span>
                  </button>
                )}
              </div>

              <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          {/* Individual Assignees */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {group.tasks.length > 1 ? `Assignees (${group.tasks.length})` : 'Assignment & Remarks'}
              </span>
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                {isSecretary
                  ? 'Secretary toggles status · Assignees submit remarks'
                  : 'Status managed by Secretary · You can save remarks'}
              </span>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900">
              {group.tasks.map((task) => {
                const isDone = task.status === 'Completed';
                const isBusy = bulkBusy || busyTaskId === task.id;
                const isMe = Boolean(currentUserId && task.assigned_to_user_id === currentUserId);
                const canEditMyRemarks = Boolean(isMe && onSaveRemarks);
                const draft = draftRemarks[task.id] ?? task.personnel_remarks ?? '';
                const hasUnsavedRemarks = draft !== (task.personnel_remarks || '');
                const isSavingMyRemarks = savingRemarksId === task.id;

                return (
                  <div
                    key={task.id}
                    className="p-3.5 space-y-2.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="font-mono text-[10.5px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                          {task.id}
                        </span>
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {task.assigned_to_name}
                        </span>
                        {isMe && (
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-teal-50 dark:bg-teal-950/60 text-[#006784] dark:text-teal-300 border border-teal-200 dark:border-teal-800/60">
                            You
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isSecretary && onToggleTaskStatus ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              onToggleTaskStatus(task, isDone ? 'Pending' : 'Completed')
                            }
                            title={isDone ? 'Mark Pending' : 'Mark Completed'}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                              isDone
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                                : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                            }`}
                          >
                            {isBusy ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : isDone ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : (
                              <Clock className="w-3 h-3" />
                            )}
                            <span>{isDone ? 'Completed' : 'Pending'}</span>
                          </button>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-semibold ${
                              isDone
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                                : 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                            }`}
                          >
                            {isDone ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : (
                              <Clock className="w-3 h-3" />
                            )}
                            <span>{isDone ? 'Completed' : 'Pending'}</span>
                          </span>
                        )}

                        {isSecretary && onEditTask && (
                          <button
                            type="button"
                            onClick={() => onEditTask(task)}
                            title="Edit task assignment"
                            aria-label={`Edit task ${task.id}`}
                            className="p-1 rounded-lg text-slate-400 hover:text-teal-700 dark:hover:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {isSecretary && onDeleteTask && (
                          <button
                            type="button"
                            onClick={() => onDeleteTask(task)}
                            title="Delete task assignment"
                            aria-label={`Delete task ${task.id}`}
                            className="p-1 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {task.completed_at && (
                      <div className="text-[11px] text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        Completed {task.completed_at.slice(0, 10)}
                      </div>
                    )}

                    {canEditMyRemarks ? (
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-0.5">
                        <div className="relative flex-1">
                          <MessageSquare className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-3 top-2 pointer-events-none" />
                          <input
                            type="text"
                            aria-label={`Remarks for ${task.title}`}
                            value={draft}
                            onChange={(e) =>
                              setDraftRemarks((prev) => ({ ...prev, [task.id]: e.target.value }))
                            }
                            placeholder="Add completion notes or progress remarks..."
                            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={isSavingMyRemarks || !hasUnsavedRemarks}
                          onClick={() => onSaveRemarks!(task, draft)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 text-white text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
                        >
                          {isSavingMyRemarks ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Save className="w-3.5 h-3.5" />
                          )}
                          Save Remarks
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-start gap-1.5 text-[11.5px] pl-0.5">
                        <MessageSquare className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                        {task.personnel_remarks ? (
                          <p className="text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                            {task.personnel_remarks}
                          </p>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500 italic">
                            No personnel remarks submitted yet
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 px-6 py-3 bg-slate-50 dark:bg-slate-950/50 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end select-none">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
