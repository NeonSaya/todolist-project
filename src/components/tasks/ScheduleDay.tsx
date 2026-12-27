import { formatWeekday } from "@/lib/tasks";
import type { ReactNode } from "react";

export const DAY_TILE =
  "focus-ring relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border px-0.5 py-2 transition-smooth motion-safe:hover:-translate-y-px motion-safe:active:scale-[0.98] sm:gap-1 sm:px-1.5 sm:py-2.5";

/** Shared date face. The surrounding link or button controls navigation and selection. */
export function ScheduleDay({
  day,
  today,
  tomorrow,
  active,
  hasTasks,
  children,
}: {
  day: string;
  today: string;
  tomorrow: string;
  active: boolean;
  hasTasks: boolean;
  children: ReactNode;
}) {
  const month = Number(day.slice(5, 7));
  const number = Number(day.slice(8));
  const monthStart = number === 1;
  const label =
    day === today ? "今天" : day === tomorrow ? "明天" : formatWeekday(day);
  return (
    <>
      <span
        className={`whitespace-nowrap text-[11px] leading-4 sm:text-xs ${
          active
            ? "font-semibold text-primary"
            : day === today
              ? "font-semibold text-date-today"
              : day === tomorrow
                ? "font-semibold text-date-tomorrow"
                : "font-medium text-muted-foreground"
        }`}
      >
        {label}
      </span>
      <time
        dateTime={day}
        className={`tabular whitespace-nowrap font-display leading-5 tracking-tight sm:text-[17px] ${
          monthStart && month >= 10
            ? "text-[13px] xs:text-[15px] max-[13rem]:text-[18px]"
            : "text-base max-[13rem]:text-[22px]"
        } ${
          active
            ? "font-bold text-primary"
            : hasTasks || monthStart
              ? "font-semibold text-foreground"
              : "font-medium text-muted-foreground"
        }`}
      >
        {monthStart && (
          <span
            className={active ? "opacity-80" : "font-medium text-primary/85"}
          >
            {month}/
          </span>
        )}
        {number}
      </time>
      {children}
      {active && (
        <span
          className="pointer-events-none absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-primary"
          aria-hidden
        />
      )}
    </>
  );
}
