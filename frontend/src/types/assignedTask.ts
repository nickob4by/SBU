export type TaskPriority = 'Low' | 'Medium' | 'High';

export type TaskStatus = 'Pending' | 'Completed';

export interface AssignedTask {
  id: string;
  group_id?: string | null;
  title: string;
  description?: string;
  assigned_to_user_id: string;
  assigned_to_name: string;
  assigned_by_user_id: string;
  assigned_by_name: string;
  due_date: string;
  priority: TaskPriority;
  status: TaskStatus;
  personnel_remarks?: string;
  created_at: string;
  updated_at: string;
  completed_at?: string;
}

export interface CreateAssignedTaskPayload {
  title: string;
  description?: string;
  assigned_to_user_id: string;
  due_date: string;
  priority: TaskPriority;
  status?: TaskStatus;
  group_id?: string;
}

export interface UpdateAssignedTaskPayload {
  title?: string;
  description?: string;
  assigned_to_user_id?: string;
  due_date?: string;
  priority?: TaskPriority;
  status?: TaskStatus;
  personnel_remarks?: string;
  group_id?: string;
}

export interface UpdateAssignedTaskStatusPayload {
  status?: TaskStatus;
  personnel_remarks?: string;
}

export interface AssignedTaskGroup {
  groupKey: string;
  groupId?: string | null;
  title: string;
  description: string;
  dueDate: string;
  priority: TaskPriority;
  assignedByName: string;
  tasks: AssignedTask[];
  completedCount: number;
  pendingCount: number;
  isAllCompleted: boolean;
  isOverdue: boolean;
}
