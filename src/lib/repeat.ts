import { formatWeekday, parseLocalDate } from "@/lib/tasks";
import type { RepeatFrequency, RepeatRule } from "@/types";

export const REPEAT_LABELS: Record<RepeatFrequency, string> = {
  daily: "每天",
  weekdays: "周一至周五",
  weekly: "每周",
  biweekly: "每两周",
  monthly: "每月",
  yearly: "每年",
};

export function makeRepeat(
  frequency: RepeatFrequency,
  date: string,
): RepeatRule {
  return frequency === "monthly" || frequency === "yearly"
    ? { frequency, anchorDay: Number(date.slice(8)) }
    : { frequency };
}

/** Moving the date resets the cadence. Re-selecting a short month's last
 * day must keep the original anchor (e.g. the 31st). */
export function repeatAfterMove(
  rule: RepeatRule,
  previous: string | null,
  date: string,
  originalDate: string | null = null,
  originalRule?: RepeatRule | null,
): RepeatRule {
  if (previous === date) return rule;
  if (date === originalDate && originalRule?.frequency === rule.frequency)
    return originalRule;
  return makeRepeat(rule.frequency, date);
}

export function repeatLabel(rule: RepeatRule, date: string) {
  const { frequency, anchorDay } = rule;
  const day = anchorDay ?? Number(date.slice(8));
  switch (frequency) {
    case "weekly":
      return `每${formatWeekday(date)}`;
    case "biweekly":
      return `每两周 · ${formatWeekday(date)}`;
    case "monthly":
      return `每月${day}日`;
    case "yearly":
      return `每年${Number(date.slice(5, 7))}月${day}日`;
    default:
      return REPEAT_LABELS[frequency];
  }
}

// Dates are local calendar labels. Use UTC only for arithmetic on those labels,
// so 23- and 25-hour days cannot move the weekly cadence.
const DAY_MS = 86_400_000;
const LAST_DATE = "9999-12-31";
const midnight = (day: string) => Date.parse(`${day}T00:00:00Z`);

function calendarDay(year: number, month: number, day: number) {
  // One-based month, day zero of the following month. setUTCFullYear preserves years 1–99.
  const last = new Date(0);
  last.setUTCFullYear(year, month, 0);
  if (last.getUTCFullYear() > 9999) return null;
  last.setUTCDate(Math.min(day, last.getUTCDate()));
  return last.toISOString().slice(0, 10);
}

/** Validate an untrusted backup or submitted rule against its actual due date. */
export function isRepeatRule(
  value: unknown,
  date: string | null,
): value is RepeatRule {
  if (!date || !parseLocalDate(date) || !value || typeof value !== "object")
    return false;
  const { frequency, anchorDay } = value as Partial<RepeatRule>;
  if (typeof frequency !== "string" || !Object.hasOwn(REPEAT_LABELS, frequency))
    return false;
  if (frequency !== "monthly" && frequency !== "yearly")
    return anchorDay === undefined;
  if (
    !anchorDay ||
    !Number.isInteger(anchorDay) ||
    anchorDay < 1 ||
    anchorDay > 31
  )
    return false;
  const [year, month] = date.split("-").map(Number);
  if (
    frequency === "yearly" &&
    Number(calendarDay(2000, month, anchorDay)?.slice(8)) !== anchorDay
  )
    return false;
  return calendarDay(year, month, anchorDay) === date;
}

/** Only a rule with a representable successor can start or restore a series. */
export function canRepeatFrom(
  value: unknown,
  date: string | null,
): value is RepeatRule {
  return (
    !!date && isRepeatRule(value, date) && !!nextRepeatDate(value, date, date)
  );
}

export function sameRepeat(
  a: RepeatRule | null | undefined,
  b: RepeatRule | null | undefined,
) {
  return a?.frequency === b?.frequency && a?.anchorDay === b?.anchorDay;
}

/** Advance directly to the first valid day after both the due date and completion day. */
export function nextRepeatDate(
  rule: RepeatRule,
  date: string,
  today: string,
): string | null {
  const after = date > today ? date : today;
  if (after >= LAST_DATE || !parseLocalDate(date) || !parseLocalDate(today))
    return null;
  const { frequency, anchorDay } = rule;
  if (frequency === "monthly" || frequency === "yearly") {
    const annual = frequency === "yearly";
    const year = Number(after.slice(0, 4));
    const month = Number((annual ? date : after).slice(5, 7));
    const day = anchorDay ?? Number(date.slice(8));
    const current = calendarDay(year, month, day);
    if (current && current > after) return current;
    return annual
      ? calendarDay(year + 1, month, day)
      : calendarDay(year, month + 1, day);
  }

  const end = midnight(after);
  let step = 1;
  if (frequency === "weekdays") {
    const weekday = new Date(end).getUTCDay();
    if (weekday === 5 || weekday === 6) step = 8 - weekday;
  } else if (frequency === "weekly" || frequency === "biweekly") {
    const interval = frequency === "weekly" ? 7 : 14;
    step = interval - (((end - midnight(date)) / DAY_MS) % interval);
  }
  const next = end + step * DAY_MS;
  return next <= midnight(LAST_DATE)
    ? new Date(next).toISOString().slice(0, 10)
    : null;
}

export function repeatDates(
  rule: RepeatRule,
  date: string,
  today: string,
  count: number,
): string[] {
  const dates: string[] = [];
  let current = date;
  for (let i = 0; i < count; i++) {
    const next = nextRepeatDate(rule, current, today);
    if (!next) break;
    dates.push(next);
    current = next;
  }
  return dates;
}
