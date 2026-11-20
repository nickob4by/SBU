import {
  CalendarEvent,
  CalendarEventStatus,
  CalendarOccurrence,
  RecurrenceRule,
} from '../types/calendar';

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const WEEKDAY_SINGLE = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;
export const WEEKDAY_FULL = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/** Parse YYYY-MM-DD into a local Date (noon to avoid DST edge cases). */
export function parseYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

/** Format a Date into YYYY-MM-DD in local time. */
export function formatYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayYmd(): string {
  return formatYmd(new Date());
}

export function addDaysYmd(ymd: string, days: number): string {
  const d = parseYmd(ymd);
  d.setDate(d.getDate() + days);
  return formatYmd(d);
}

export function getDaysInMonth(year: number, monthIndex0: number): number {
  return new Date(year, monthIndex0 + 1, 0).getDate();
}

/** Get the YYYY-MM-DD of the last occurrence of `targetWeekday` (0..6) in (year, monthIndex0). */
export function getLastWeekdayOfMonth(
  year: number,
  monthIndex0: number,
  targetWeekday: number
): string {
  const lastDay = getDaysInMonth(year, monthIndex0);
  const d = new Date(year, monthIndex0, lastDay, 12, 0, 0, 0);
  const diff = (d.getDay() - targetWeekday + 7) % 7;
  d.setDate(lastDay - diff);
  return formatYmd(d);
}

/** Format HH:MM (24h) into compact 12h display like "9:00 AM". */
export function formatTime12h(hhmm: string): string {
  if (!hhmm || !hhmm.includes(':')) return '';
  const [hStr, mStr] = hhmm.split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

/** Compact pill time label like "9:00a" or "2:30p". */
export function formatCompactTime(hhmm: string): string {
  if (!hhmm || !hhmm.includes(':')) return '';
  const [hStr, mStr] = hhmm.split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? 'p' : 'a';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')}${suffix}`;
}

export interface EventColorClasses {
  pillClass: string;
  dotClass: string;
  dotHex: string;
}

export function getEventColorClasses(hex: string): EventColorClasses {
  const normalized = (hex || '#006784').toLowerCase();
  const map: Record<string, EventColorClasses> = {
    '#e11d48': {
      pillClass:
        'bg-rose-500/15 border border-rose-500/25 border-l-2 border-l-rose-500 text-rose-900 dark:bg-rose-500/20 dark:border-rose-500/30 dark:border-l-rose-400 dark:text-rose-200',
      dotClass: 'bg-rose-600 dark:bg-rose-400',
      dotHex: '#e11d48',
    },
    '#006784': {
      pillClass:
        'bg-teal-500/15 border border-teal-500/25 border-l-2 border-l-teal-600 text-teal-950 dark:bg-teal-500/20 dark:border-teal-500/30 dark:border-l-teal-400 dark:text-teal-200',
      dotClass: 'bg-teal-600 dark:bg-teal-400',
      dotHex: '#006784',
    },
    '#4f46e5': {
      pillClass:
        'bg-indigo-500/15 border border-indigo-500/25 border-l-2 border-l-indigo-500 text-indigo-900 dark:bg-indigo-500/20 dark:border-indigo-500/30 dark:border-l-indigo-400 dark:text-indigo-200',
      dotClass: 'bg-indigo-600 dark:bg-indigo-400',
      dotHex: '#4f46e5',
    },
    '#d97706': {
      pillClass:
        'bg-amber-500/15 border border-amber-500/25 border-l-2 border-l-amber-500 text-amber-950 dark:bg-amber-500/20 dark:border-amber-500/30 dark:border-l-amber-400 dark:text-amber-200',
      dotClass: 'bg-amber-600 dark:bg-amber-400',
      dotHex: '#d97706',
    },
    '#059669': {
      pillClass:
        'bg-emerald-500/15 border border-emerald-500/25 border-l-2 border-l-emerald-500 text-emerald-900 dark:bg-emerald-500/20 dark:border-emerald-500/30 dark:border-l-emerald-400 dark:text-emerald-200',
      dotClass: 'bg-emerald-600 dark:bg-emerald-400',
      dotHex: '#059669',
    },
    '#0284c7': {
      pillClass:
        'bg-sky-500/15 border border-sky-500/25 border-l-2 border-l-sky-500 text-sky-900 dark:bg-sky-500/20 dark:border-sky-500/30 dark:border-l-sky-400 dark:text-sky-200',
      dotClass: 'bg-sky-600 dark:bg-sky-400',
      dotHex: '#0284c7',
    },
    '#7c3aed': {
      pillClass:
        'bg-violet-500/15 border border-violet-500/25 border-l-2 border-l-violet-500 text-violet-900 dark:bg-violet-500/20 dark:border-violet-500/30 dark:border-l-violet-400 dark:text-violet-200',
      dotClass: 'bg-violet-600 dark:bg-violet-400',
      dotHex: '#7c3aed',
    },
    '#475569': {
      pillClass:
        'bg-slate-500/15 border border-slate-500/25 border-l-2 border-l-slate-500 text-slate-900 dark:bg-slate-500/20 dark:border-slate-500/30 dark:border-l-slate-400 dark:text-slate-200',
      dotClass: 'bg-slate-600 dark:bg-slate-400',
      dotHex: '#475569',
    },
  };
  return (
    map[normalized] || {
      pillClass:
        'bg-teal-500/15 border border-teal-500/25 border-l-2 border-l-teal-600 text-teal-950 dark:bg-teal-500/20 dark:border-teal-500/30 dark:border-l-teal-400 dark:text-teal-200',
      dotClass: 'bg-teal-600 dark:bg-teal-400',
      dotHex: normalized,
    }
  );
}

export function getRecurrenceSummaryLabel(rule: RecurrenceRule, startDateYmd: string): string {
  const start = parseYmd(startDateYmd);
  const weekdayName = WEEKDAY_FULL[start.getDay()];
  const dayNum = start.getDate();
  const monthName = MONTH_NAMES[start.getMonth()];

  switch (rule.frequency) {
    case 'none':
      return 'Does not repeat';
    case 'daily':
      return rule.interval > 1 ? `Every ${rule.interval} days` : 'Daily';
    case 'weekly':
      return rule.interval > 1
        ? `Every ${rule.interval} weeks on ${weekdayName}`
        : `Weekly on ${weekdayName}`;
    case 'monthly_day':
      return rule.interval > 1
        ? `Every ${rule.interval} months on day ${dayNum}`
        : `Monthly on day ${dayNum}`;
    case 'monthly_last_weekday':
      return `Monthly on last ${weekdayName}`;
    case 'yearly':
      return `Annually on ${monthName.slice(0, 3)} ${dayNum}`;
    case 'custom': {
      const days =
        rule.days_of_week && rule.days_of_week.length > 0
          ? rule.days_of_week
              .slice()
              .sort((a, b) => a - b)
              .map((d) => WEEKDAY_SHORT[d])
              .join(', ')
          : weekdayName;
      const base =
        rule.interval > 1 ? `Every ${rule.interval} weeks on ${days}` : `Weekly on ${days}`;
      if (rule.end_type === 'on_date' && rule.end_date) {
        return `${base} until ${rule.end_date}`;
      }
      if (rule.end_type === 'after_count' && rule.count) {
        return `${base} (${rule.count} times)`;
      }
      return base;
    }
    default:
      return 'Does not repeat';
  }
}

/**
 * Expand all CalendarEvents into concrete calendar occurrences for [rangeStart, rangeEnd] inclusive.
 * Ensures `excluded_dates` are strictly omitted so split single-occurrences never duplicate.
 */
export function expandCalendarEventsInRange(
  events: CalendarEvent[],
  rangeStartYmd: string,
  rangeEndYmd: string
): CalendarOccurrence[] {
  const results: CalendarOccurrence[] = [];

  for (const ev of events) {
    if (!ev.start_date) continue;
    const excludedSet = new Set(ev.excluded_dates || []);
    const completedSet = new Set(ev.completed_dates || []);
    const rule = ev.recurrence || {
      frequency: 'none',
      interval: 1,
      days_of_week: [],
      end_type: 'never',
      end_date: null,
      count: null,
    };

    const isRecurring = rule.frequency !== 'none';

    const buildOccurrence = (dateYmd: string, seriesStartYmd: string): CalendarOccurrence => {
      const isCompleted =
        ev.status === 'Completed' || (isRecurring && completedSet.has(seriesStartYmd));
      const effectiveStatus: CalendarEventStatus = isCompleted
        ? 'Completed'
        : ev.status === 'In Progress'
          ? 'In Progress'
          : 'Pending';

      return {
        occurrenceKey: `${ev.id}::${dateYmd}`,
        occurrenceDate: dateYmd,
        seriesStartDate: seriesStartYmd,
        isRecurring,
        isCompleted,
        effectiveStatus,
        event: ev,
      };
    };

    if (!isRecurring) {
      const evStart = ev.start_date;
      const evEnd = ev.end_date && ev.end_date >= evStart ? ev.end_date : evStart;
      if (evEnd < rangeStartYmd || evStart > rangeEndYmd) continue;

      let cursor = evStart < rangeStartYmd ? rangeStartYmd : evStart;
      const stop = evEnd > rangeEndYmd ? rangeEndYmd : evEnd;
      let guard = 0;
      while (cursor <= stop && guard < 366) {
        if (!excludedSet.has(cursor)) {
          results.push(buildOccurrence(cursor, evStart));
        }
        cursor = addDaysYmd(cursor, 1);
        guard++;
      }
      continue;
    }

    const interval = Math.max(1, rule.interval || 1);
    const maxEndYmd =
      rule.end_type === 'on_date' && rule.end_date && rule.end_date < rangeEndYmd
        ? rule.end_date
        : rangeEndYmd;

    if (maxEndYmd < ev.start_date || rangeStartYmd > maxEndYmd) continue;

    const maxCount =
      rule.end_type === 'after_count' && rule.count && rule.count > 0 ? rule.count : Infinity;

    const startDt = parseYmd(ev.start_date);
    const startWeekday = startDt.getDay();
    const startDayOfMonth = startDt.getDate();
    const startMonth = startDt.getMonth();

    const emitIfValid = (occYmd: string, emittedCount: number): number => {
      const nextCount = emittedCount + 1;
      if (occYmd >= rangeStartYmd && occYmd <= maxEndYmd && !excludedSet.has(occYmd)) {
        results.push(buildOccurrence(occYmd, occYmd));
      }
      return nextCount;
    };

    if (rule.frequency === 'daily') {
      let cur = ev.start_date;
      let count = 0;
      let guard = 0;
      while (cur <= maxEndYmd && count < maxCount && guard < 2000) {
        count = emitIfValid(cur, count);
        cur = addDaysYmd(cur, interval);
        guard++;
      }
    } else if (rule.frequency === 'weekly' || rule.frequency === 'custom') {
      const targetDays =
        rule.days_of_week && rule.days_of_week.length > 0
          ? Array.from(new Set(rule.days_of_week)).sort((a, b) => a - b)
          : [startWeekday];

      const weekSunday = addDaysYmd(ev.start_date, -startWeekday);
      let weekIndex = 0;
      let count = 0;
      let guard = 0;

      while (count < maxCount && guard < 520) {
        const currentWeekStart = addDaysYmd(weekSunday, weekIndex * interval * 7);
        if (currentWeekStart > maxEndYmd) break;

        for (const wd of targetDays) {
          const candidate = addDaysYmd(currentWeekStart, wd);
          if (candidate < ev.start_date) continue;
          if (candidate > maxEndYmd) break;
          if (count >= maxCount) break;
          count = emitIfValid(candidate, count);
        }
        weekIndex++;
        guard++;
      }
    } else if (rule.frequency === 'monthly_day') {
      let monthOffset = 0;
      let count = 0;
      let guard = 0;
      while (count < maxCount && guard < 240) {
        const targetYear = startDt.getFullYear() + Math.floor((startMonth + monthOffset) / 12);
        const targetMonth = (startMonth + monthOffset) % 12;
        const maxDay = getDaysInMonth(targetYear, targetMonth);
        const clampedDay = Math.min(startDayOfMonth, maxDay);
        const candidate = formatYmd(new Date(targetYear, targetMonth, clampedDay, 12, 0, 0, 0));
        if (candidate > maxEndYmd) break;
        if (candidate >= ev.start_date) {
          count = emitIfValid(candidate, count);
        }
        monthOffset += interval;
        guard++;
      }
    } else if (rule.frequency === 'monthly_last_weekday') {
      let monthOffset = 0;
      let count = 0;
      let guard = 0;
      while (count < maxCount && guard < 240) {
        const targetYear = startDt.getFullYear() + Math.floor((startMonth + monthOffset) / 12);
        const targetMonth = (startMonth + monthOffset) % 12;
        const candidate = getLastWeekdayOfMonth(targetYear, targetMonth, startWeekday);
        if (candidate > maxEndYmd) break;
        if (candidate >= ev.start_date) {
          count = emitIfValid(candidate, count);
        }
        monthOffset += interval;
        guard++;
      }
    } else if (rule.frequency === 'yearly') {
      let yearOffset = 0;
      let count = 0;
      let guard = 0;
      while (count < maxCount && guard < 50) {
        const targetYear = startDt.getFullYear() + yearOffset;
        const maxDay = getDaysInMonth(targetYear, startMonth);
        const clampedDay = Math.min(startDayOfMonth, maxDay);
        const candidate = formatYmd(new Date(targetYear, startMonth, clampedDay, 12, 0, 0, 0));
        if (candidate > maxEndYmd) break;
        if (candidate >= ev.start_date) {
          count = emitIfValid(candidate, count);
        }
        yearOffset += interval;
        guard++;
      }
    }
  }

  return results.sort((a, b) => {
    if (a.occurrenceDate !== b.occurrenceDate) {
      return a.occurrenceDate.localeCompare(b.occurrenceDate);
    }
    if (a.event.is_all_day !== b.event.is_all_day) {
      return a.event.is_all_day ? -1 : 1;
    }
    const ta = a.event.start_time || '';
    const tb = b.event.start_time || '';
    if (ta !== tb) return ta.localeCompare(tb);
    return a.event.title.localeCompare(b.event.title);
  });
}

export interface UpcomingEventsGroups {
  today: CalendarOccurrence[];
  thisWeek: CalendarOccurrence[];
  upcoming: CalendarOccurrence[];
}

/** Group events for the next 30 days starting at `todayYmd` into Today / This Week / Upcoming. */
export function groupUpcomingOccurrences(
  events: CalendarEvent[],
  todayYmd: string
): UpcomingEventsGroups {
  const horizonEnd = addDaysYmd(todayYmd, 30);
  const all = expandCalendarEventsInRange(events, todayYmd, horizonEnd);

  const todayDt = parseYmd(todayYmd);
  const daysUntilSaturday = 6 - todayDt.getDay();
  const endOfThisWeek = addDaysYmd(todayYmd, daysUntilSaturday);

  const today: CalendarOccurrence[] = [];
  const thisWeek: CalendarOccurrence[] = [];
  const upcoming: CalendarOccurrence[] = [];

  for (const occ of all) {
    if (occ.occurrenceDate === todayYmd) {
      today.push(occ);
    } else if (occ.occurrenceDate <= endOfThisWeek) {
      thisWeek.push(occ);
    } else {
      upcoming.push(occ);
    }
  }

  return { today, thisWeek, upcoming };
}

/** Build the 6x7 (42-day) calendar matrix starting on Sunday for a given year & month (0..11). */
export function buildMonthGridDays(year: number, monthIndex0: number): string[] {
  const firstOfMonth = new Date(year, monthIndex0, 1, 12, 0, 0, 0);
  const startOffset = firstOfMonth.getDay(); // 0=Sun
  const gridStart = formatYmd(new Date(year, monthIndex0, 1 - startOffset, 12, 0, 0, 0));
  const days: string[] = [];
  for (let i = 0; i < 42; i++) {
    days.push(addDaysYmd(gridStart, i));
  }
  return days;
}

/** Build the 7-day Sunday-to-Saturday week array containing `anchorYmd`. */
export function buildWeekDays(anchorYmd: string): string[] {
  const dt = parseYmd(anchorYmd);
  const sunday = addDaysYmd(anchorYmd, -dt.getDay());
  const days: string[] = [];
  for (let i = 0; i < 7; i++) {
    days.push(addDaysYmd(sunday, i));
  }
  return days;
}
