import { AssignedTask, AssignedTaskGroup, TaskPriority } from '../types/assignedTask';

/**
 * Compute a deterministic grouping key for multi-assignee or identical tasks.
 * Prefers explicit `group_id` when present, falling back to normalized
 * (title + due_date + priority + description) so existing/legacy records group automatically.
 */
export function getTaskGroupKey(task: AssignedTask): string {
  const gid = (task.group_id || '').trim();
  if (gid) return `gid:${gid}`;

  const normTitle = (task.title || '').trim().toLowerCase();
  const normDue = (task.due_date || '').trim();
  const normPrio = (task.priority || 'Medium').trim().toLowerCase();
  const normDesc = (task.description || '').trim().toLowerCase();
  return `comp:${normTitle}::${normDue}::${normPrio}::${normDesc}`;
}

export function groupAssignedTasks(
  tasks: AssignedTask[],
  todayYmd: string
): AssignedTaskGroup[] {
  const buckets = new Map<string, AssignedTask[]>();

  for (const t of tasks) {
    const key = getTaskGroupKey(t);
    const list = buckets.get(key);
    if (list) list.push(t);
    else buckets.set(key, [t]);
  }

  const groups: AssignedTaskGroup[] = [];

  for (const [groupKey, members] of buckets.entries()) {
    const sortedMembers = [...members].sort((a, b) =>
      a.assigned_to_name.localeCompare(b.assigned_to_name) || a.id.localeCompare(b.id)
    );
    const first = sortedMembers[0];
    const completedCount = sortedMembers.filter((m) => m.status === 'Completed').length;
    const pendingCount = sortedMembers.length - completedCount;
    const isAllCompleted = pendingCount === 0 && sortedMembers.length > 0;
    const isOverdue =
      pendingCount > 0 && Boolean(first.due_date) && first.due_date < todayYmd;

    groups.push({
      groupKey,
      groupId: first.group_id || null,
      title: first.title,
      description: first.description || '',
      dueDate: first.due_date,
      priority: (first.priority as TaskPriority) || 'Medium',
      assignedByName: first.assigned_by_name,
      tasks: sortedMembers,
      completedCount,
      pendingCount,
      isAllCompleted,
      isOverdue,
    });
  }

  return groups.sort((a, b) => {
    if (a.isAllCompleted !== b.isAllCompleted) {
      return a.isAllCompleted ? 1 : -1;
    }
    if (a.dueDate !== b.dueDate) {
      return a.dueDate.localeCompare(b.dueDate);
    }
    return a.title.localeCompare(b.title);
  });
}
