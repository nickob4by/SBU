import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CalendarClock,
  ClipboardList,
  Loader2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  AssignedTask,
  CreateAssignedTaskPayload,
  TaskPriority,
  TaskStatus,
  UpdateAssignedTaskPayload,
} from '../../types/assignedTask';
import { getTodayYmd } from '../../utils/calendarRecurrence';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { PersonnelMultiSelect } from './PersonnelMultiSelect';

export interface PersonnelOption {
  id: string;
  name: string;
  username: string;
  personnel_type?: string;
  is_active?: boolean;
}

export type AssignTaskSavePayload =
  | (CreateAssignedTaskPayload & { assigned_to_user_ids?: string[] })
  | UpdateAssignedTaskPayload;

interface AssignTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingTask: AssignedTask | null;
  personnelList: PersonnelOption[];
  onSave: (
    payload: AssignTaskSavePayload,
    existingId?: string
  ) => Promise<{ ok: boolean; error?: string }>;
}

const PRIORITY_OPTIONS: TaskPriority[] = ['Low', 'Medium', 'High'];
const STATUS_OPTIONS: TaskStatus[] = ['Pending', 'Completed'];

export const AssignTaskModal: React.FC<AssignTaskModalProps> = ({
  isOpen,
  onClose,
  editingTask,
  personnelList,
  onSave,
}) => {
  const headingId = useId();
  const titleId = useId();
  const dueDateId = useId();
  const priorityId = useId();
  const statusId = useId();
  const descriptionId = useId();

  const titleInputRef = useRef<HTMLInputElement>(null);
  const bodyScrollRef = useRef<HTMLDivElement>(null);
  const isEditing = Boolean(editingTask);

  useBodyScrollLock(isOpen);

  const [title, setTitle] = useState('');
  const [selectedAssigneeIds, setSelectedAssigneeIds] = useState<string[]>([]);
  const [dueDate, setDueDate] = useState(getTodayYmd);
  const [priority, setPriority] = useState<TaskPriority>('Medium');
  const [status, setStatus] = useState<TaskStatus>('Pending');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activePersonnel = personnelList.filter((p) => p.is_active !== false);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setSaving(false);

    if (editingTask) {
      setTitle(editingTask.title || '');
      setSelectedAssigneeIds(
        editingTask.assigned_to_user_id ? [editingTask.assigned_to_user_id] : []
      );
      setDueDate(editingTask.due_date || getTodayYmd());
      setPriority(editingTask.priority || 'Medium');
      setStatus(editingTask.status === 'Completed' ? 'Completed' : 'Pending');
      setDescription(editingTask.description || '');
    } else {
      setTitle('');
      setSelectedAssigneeIds([]);
      setDueDate(getTodayYmd());
      setPriority('Medium');
      setStatus('Pending');
      setDescription('');
    }

    if (bodyScrollRef.current) {
      bodyScrollRef.current.scrollTop = 0;
    }

    const rafId = window.requestAnimationFrame(() => {
      if (bodyScrollRef.current) {
        bodyScrollRef.current.scrollTop = 0;
      }
      titleInputRef.current?.focus({ preventScroll: true });
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editingTask?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Please enter a task title.');
      return;
    }
    if (selectedAssigneeIds.length === 0) {
      setError('Please select at least one personnel assignee.');
      return;
    }
    if (!dueDate) {
      setError('Please select a due date.');
      return;
    }

    setSaving(true);
    try {
      const batchGroupId =
        editingTask?.group_id ??
        `GRP-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      const payload: AssignTaskSavePayload = isEditing
        ? {
            title: title.trim(),
            assigned_to_user_id: selectedAssigneeIds[0],
            due_date: dueDate,
            priority,
            status,
            description: description.trim() || undefined,
            group_id: editingTask?.group_id || undefined,
          }
        : {
            title: title.trim(),
            assigned_to_user_id: selectedAssigneeIds[0],
            assigned_to_user_ids: selectedAssigneeIds,
            due_date: dueDate,
            priority,
            status,
            description: description.trim() || undefined,
            group_id: batchGroupId,
          };

      const res = await onSave(payload, editingTask?.id);
      if (!res.ok) {
        setError(res.error || 'Failed to save assigned task.');
        setSaving(false);
        return;
      }
      setSaving(false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save assigned task.');
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  const submitLabel = isEditing
    ? 'Save Task'
    : selectedAssigneeIds.length > 1
      ? `Assign to ${selectedAssigneeIds.length} Personnel`
      : 'Assign Task';

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/50 dark:bg-slate-950/70 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving) {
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
        <div className="shrink-0 px-6 py-4 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 select-none">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/60 flex items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4 text-[#006784] dark:text-teal-300" />
            </div>
            <div className="min-w-0">
              <h2
                id={headingId}
                className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate"
              >
                {isEditing ? 'Edit Assigned Task' : 'Assign Personnel Task'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {isEditing
                  ? `Updating ${editingTask?.id}`
                  : 'Select one or more team members to create individual task deliverables'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} noValidate className="flex flex-col min-h-0 flex-1 bg-white dark:bg-slate-900">
          <div
            ref={bodyScrollRef}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-6 py-4 space-y-4"
          >
            {error && (
              <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs font-medium text-rose-700 dark:text-rose-300">
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor={titleId}
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 select-none"
              >
                Task Title <span className="text-rose-500">*</span>
              </label>
              <input
                ref={titleInputRef}
                id={titleId}
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Submit Barangay Field Reconciliation Sheet"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
              />
            </div>

            <div>
              <span className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 select-none">
                <span className="inline-flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                  Assign To <span className="text-rose-500">*</span>
                </span>
                {!isEditing && (
                  <span className="text-[11px] font-normal text-slate-400 dark:text-slate-500">
                    Creates one task per selected assignee
                  </span>
                )}
              </span>
              <PersonnelMultiSelect
                options={activePersonnel}
                selectedValues={selectedAssigneeIds}
                onChange={(nextIds) => {
                  setSelectedAssigneeIds(nextIds);
                  if (error) setError(null);
                }}
                valueKey="id"
                multiple={!isEditing}
                placeholder="Search and select personnel..."
                searchPlaceholder="Search by name or role..."
                ariaLabel="Assign task to personnel"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label
                  htmlFor={dueDateId}
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 select-none"
                >
                  <CalendarClock className="w-3.5 h-3.5 text-slate-400" />
                  Due Date <span className="text-rose-500">*</span>
                </label>
                <input
                  id={dueDateId}
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                />
              </div>

              <div>
                <label
                  htmlFor={priorityId}
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 select-none"
                >
                  Priority Level
                </label>
                <select
                  id={priorityId}
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 cursor-pointer"
                >
                  {PRIORITY_OPTIONS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor={statusId}
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 select-none"
                >
                  Status
                </label>
                <select
                  id={statusId}
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TaskStatus)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 cursor-pointer"
                >
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor={descriptionId}
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 select-none"
              >
                Instructions / Task Notes
              </label>
              <textarea
                id={descriptionId}
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe expected output, submission link, or instructions for the assignee..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 resize-y"
              />
            </div>

            {isEditing && editingTask?.personnel_remarks && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                  Assignee Remarks ({editingTask.assigned_to_name})
                </p>
                <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                  {editingTask.personnel_remarks}
                </p>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="shrink-0 px-6 py-3.5 bg-slate-50 dark:bg-slate-950/50 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5 select-none">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-xs transition-colors disabled:opacity-60 cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{submitLabel}</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
