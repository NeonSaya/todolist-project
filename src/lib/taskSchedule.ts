import { addDays, parseLocalDate } from "@/lib/tasks";
import type { TaskView } from "@/types";

export interface TaskSearch {
  view: TaskView;
  day?: string;
  /** First date in the visible seven-day window. */
  week?: string;
}

// Dates stored in a task and accepted by the native picker have four-digit years.
const LAST_START = "9999-12-25";

/** Chinese range labels, plus compact endpoints for cross-year weeks on phones. */
export function formatWeekRange(days: string[], today: string) {
  const first = days[0];
  const last = days[days.length - 1];
  const [year, month, day] = first.split("-").map(Number);
  const [endYear, endMonth, endDay] = last.split("-").map(Number);
  const crossYear = year !== endYear;
  const showYear = crossYear || year !== Number(today.slice(0, 4));
  const start = `${showYear ? `${year}年` : ""}${month}月${day}日`;
  const end = crossYear
    ? `${endYear}年${endMonth}月${endDay}日`
    : `${month !== endMonth ? `${endMonth}月` : ""}${endDay}日`;
  return {
    start,
    end,
    compactStart: first.replaceAll("-", "."),
    compactEnd: last.replaceAll("-", "."),
    crossYear,
    full: `${start} – ${end}`,
  };
}

/** Keep a chosen date visible even for old day-only links and across midnight. */
export function upcomingSchedule(today: string, day?: string, week?: string) {
  const tomorrow = addDays(today, 1);
  const selectedDay = day && day > today ? day : undefined;
  const weekSelected = !day && !!week && week > today;
  let start =
    week && week > today && (weekSelected || selectedDay) ? week : tomorrow;

  if (selectedDay && (selectedDay < start || selectedDay > addDays(start, 6))) {
    // Use weekdays instead of milliseconds so DST never shifts a date column.
    const first = parseLocalDate(tomorrow)?.getDay() ?? 0;
    const target = parseLocalDate(selectedDay)?.getDay() ?? 0;
    start = addDays(selectedDay, -((target - first + 7) % 7));
  }
  if (start > LAST_START) start = LAST_START;
  const previous = addDays(start, -7);
  const next = addDays(start, 7);
  return {
    days: Array.from({ length: 7 }, (_, i) => addDays(start, i)),
    selectedDay,
    weekSelected,
    previousWeek:
      start <= tomorrow ? undefined : previous < tomorrow ? tomorrow : previous,
    nextWeek:
      start >= LAST_START ? undefined : next > LAST_START ? LAST_START : next,
  };
}
