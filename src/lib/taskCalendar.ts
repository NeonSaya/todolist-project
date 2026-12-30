import { nextRepeatDate } from "@/lib/repeat";
import { PRIORITY_META, compareTasks } from "@/lib/tasks";
import type { Task } from "@/types";

export interface CalendarDay {
  day: string;
  open: Task[];
  completed: Task[];
  projected: Task[];
}

export interface CalendarMonth {
  days: (CalendarDay | null)[];
  start: string;
  end: string;
}

const DAY_MS = 86_400_000;
const FIRST_DAY_MS = Date.parse("0001-01-01T00:00:00Z");
const LAST_DAY_MS = Date.parse("9999-12-31T00:00:00Z");

const dayLabel = (date: Date) => date.toISOString().slice(0, 10);
const mondayIndex = (date: Date) => (date.getUTCDay() + 6) % 7;

function parseCalendarDay(day: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day.startsWith("0000")) return null;
  const date = new Date(`${day}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && dayLabel(date) === day
    ? date
    : null;
}

function endOfMonth(year: number, monthIndex: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, monthIndex + 1, 0);
  return date;
}

/** Move within the same four-digit calendar used by the grid, including across DST. */
export function shiftCalendarDay(day: string, delta: number): string | null {
  const source = parseCalendarDay(day);
  if (!source || !Number.isInteger(delta)) return null;
  const next = source.getTime() + delta * DAY_MS;
  return next >= FIRST_DAY_MS && next <= LAST_DAY_MS
    ? dayLabel(new Date(next))
    : null;
}

export function shiftCalendarMonth(day: string, delta: number): string | null {
  const source = parseCalendarDay(day);
  if (!source || !Number.isInteger(delta)) return null;

  const index =
    (source.getUTCFullYear() - 1) * 12 + source.getUTCMonth() + delta;
  if (index < 0 || index >= 9999 * 12) return null;

  const target = endOfMonth(Math.floor(index / 12) + 1, index % 12);
  target.setUTCDate(Math.min(source.getUTCDate(), target.getUTCDate()));
  return dayLabel(target);
}

function compareCompletion(a: Task, b: Task): number {
  const first = a.completedAt ?? 0n;
  const second = b.completedAt ?? 0n;
  return first > second ? -1 : first < second ? 1 : 0;
}

function comparePriority(a: Task, b: Task): number {
  return PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank;
}

export function buildCalendarMonth(
  tasks: readonly Task[],
  selectedDay: string,
  today: string,
): CalendarMonth {
  const first = parseCalendarDay(selectedDay);
  if (!first) throw new RangeError("Invalid selected calendar day");

  first.setUTCDate(1);
  const last = endOfMonth(first.getUTCFullYear(), first.getUTCMonth());
  const start = dayLabel(first);
  const end = dayLabel(last);
  // UTC arithmetic keeps calendar labels independent of local clock changes.
  const gridStart = first.getTime() - mondayIndex(first) * DAY_MS;
  const gridEnd = last.getTime() + (6 - mondayIndex(last)) * DAY_MS;
  const days: CalendarMonth["days"] = [];
  const byDay = new Map<string, CalendarDay>();
  for (let time = gridStart; time <= gridEnd; time += DAY_MS) {
    if (time < FIRST_DAY_MS || time > LAST_DAY_MS) {
      days.push(null);
      continue;
    }
    const day = dayLabel(new Date(time));
    const bucket: CalendarDay = { day, open: [], completed: [], projected: [] };
    days.push(bucket);
    byDay.set(day, bucket);
  }

  const visibleEnd = dayLabel(new Date(Math.min(gridEnd, LAST_DAY_MS)));
  // nextRepeatDate is exclusive, so starting one day before the grid includes its first cell.
  const beforeGrid = gridStart - DAY_MS;
  const forecastAfter =
    beforeGrid >= FIRST_DAY_MS ? dayLabel(new Date(beforeGrid)) : today;
  const projectionStart = forecastAfter > today ? forecastAfter : today;

  for (const task of tasks) {
    const { date, repeat, completed } = task;
    if (!date) continue;
    const bucket = byDay.get(date);
    if (bucket) (completed ? bucket.completed : bucket.open).push(task);

    if (completed || !repeat || date >= visibleEnd) continue;
    // Keep the saved date as the recurrence anchor for every projected occurrence.
    for (let after = projectionStart; after < visibleEnd; ) {
      const next = nextRepeatDate(repeat, date, after);
      if (!next || next > visibleEnd) break;
      byDay.get(next)?.projected.push(task);
      after = next;
    }
  }

  for (const { open, completed, projected } of byDay.values()) {
    if (open.length > 1) open.sort(compareTasks);
    if (completed.length > 1) completed.sort(compareCompletion);
    if (projected.length > 1) projected.sort(comparePriority);
  }

  return { start, end, days };
}
