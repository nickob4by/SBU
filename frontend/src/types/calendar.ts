export type CalendarEventCategory =
  | 'Report Deadline'
  | 'Field Activity'
  | 'Meeting'
  | 'Institutional Event'
  | 'Submission';

export type CalendarEventStatus = 'Pending' | 'In Progress' | 'Completed';

export type RecurrenceFrequency =
  | 'none'
  | 'daily'
  | 'weekly'
  | 'monthly_day'
  | 'monthly_last_weekday'
  | 'yearly'
  | 'custom';

export type RecurrenceEndType = 'never' | 'on_date' | 'after_count';

export type CalendarEventReminder = 'none' | '30m' | '1d' | '3d';

export interface RecurrenceRule {
  frequency: RecurrenceFrequency;
  interval: number;
  days_of_week: number[]; // 0 (Sun) .. 6 (Sat)
  end_type: RecurrenceEndType;
  end_date: string | null;
  count: number | null;
}

export interface CalendarEvent {
  id: string;
  title: string;
  category: CalendarEventCategory;
  color: string;
  start_date: string; // YYYY-MM-DD
  end_date: string;   // YYYY-MM-DD
  is_all_day: boolean;
  start_time: string; // HH:MM
  end_time: string;   // HH:MM
  location: string;
  assigned_to: string;
  status: CalendarEventStatus;
  reminder: CalendarEventReminder;
  description: string;
  recurrence: RecurrenceRule;
  excluded_dates: string[];
  completed_dates: string[];
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface CalendarOccurrence {
  occurrenceKey: string;
  occurrenceDate: string; // YYYY-MM-DD (the date of this calendar cell / instance)
  seriesStartDate: string; // The scheduled start date of this occurrence
  isRecurring: boolean;
  isCompleted: boolean;
  effectiveStatus: CalendarEventStatus;
  event: CalendarEvent;
}

export interface CalendarEventPayload {
  title: string;
  category: CalendarEventCategory;
  color: string;
  start_date: string;
  end_date: string;
  is_all_day: boolean;
  start_time: string;
  end_time: string;
  location: string;
  assigned_to: string;
  status: CalendarEventStatus;
  reminder: CalendarEventReminder;
  description: string;
  recurrence: RecurrenceRule;
  edit_scope?: 'single' | 'series';
  occurrence_date?: string;
}

export interface CalendarCategoryMeta {
  value: CalendarEventCategory;
  label: string;
  defaultColor: string;
  dotClass: string;
  pillBg: string;
  pillText: string;
  pillBorder: string;
}

export const CALENDAR_CATEGORIES: CalendarCategoryMeta[] = [
  {
    value: 'Report Deadline',
    label: 'Report Deadline',
    defaultColor: '#e11d48',
    dotClass: 'bg-rose-600 dark:bg-rose-400',
    pillBg: 'bg-rose-50 dark:bg-rose-500/15',
    pillText: 'text-rose-700 dark:text-rose-300',
    pillBorder: 'border-rose-200 dark:border-rose-500/30',
  },
  {
    value: 'Field Activity',
    label: 'Field Activity',
    defaultColor: '#006784',
    dotClass: 'bg-[#006784] dark:bg-teal-400',
    pillBg: 'bg-teal-50 dark:bg-teal-500/15',
    pillText: 'text-[#004E64] dark:text-teal-300',
    pillBorder: 'border-teal-200 dark:border-teal-500/30',
  },
  {
    value: 'Meeting',
    label: 'Meeting',
    defaultColor: '#4f46e5',
    dotClass: 'bg-indigo-600 dark:bg-indigo-400',
    pillBg: 'bg-indigo-50 dark:bg-indigo-500/15',
    pillText: 'text-indigo-700 dark:text-indigo-300',
    pillBorder: 'border-indigo-200 dark:border-indigo-500/30',
  },
  {
    value: 'Institutional Event',
    label: 'Institutional Event',
    defaultColor: '#d97706',
    dotClass: 'bg-amber-600 dark:bg-amber-400',
    pillBg: 'bg-amber-50 dark:bg-amber-500/15',
    pillText: 'text-amber-800 dark:text-amber-300',
    pillBorder: 'border-amber-200 dark:border-amber-500/30',
  },
  {
    value: 'Submission',
    label: 'Submission',
    defaultColor: '#059669',
    dotClass: 'bg-emerald-600 dark:bg-emerald-400',
    pillBg: 'bg-emerald-50 dark:bg-emerald-500/15',
    pillText: 'text-emerald-700 dark:text-emerald-300',
    pillBorder: 'border-emerald-200 dark:border-emerald-500/30',
  },
];

export const CALENDAR_COLOR_PALETTE = [
  { hex: '#e11d48', name: 'Rose' },
  { hex: '#006784', name: 'SBU Teal' },
  { hex: '#4f46e5', name: 'Indigo' },
  { hex: '#d97706', name: 'Amber' },
  { hex: '#059669', name: 'Emerald' },
  { hex: '#0284c7', name: 'Sky' },
  { hex: '#7c3aed', name: 'Violet' },
  { hex: '#475569', name: 'Slate' },
];

export const CALENDAR_REMINDER_OPTIONS: { value: CalendarEventReminder; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: '30m', label: '30 mins before' },
  { value: '1d', label: '1 day before' },
  { value: '3d', label: '3 days before' },
];

export const DEFAULT_RECURRENCE_RULE: RecurrenceRule = {
  frequency: 'none',
  interval: 1,
  days_of_week: [],
  end_type: 'never',
  end_date: null,
  count: null,
};
