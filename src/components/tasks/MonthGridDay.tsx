import type { CalendarDay } from "@/lib/taskCalendar";
import { Priority } from "@/types";
import { type KeyboardEvent, memo } from "react";

const WEEKDAY_NAMES = ["一", "二", "三", "四", "五", "六", "日"] as const;

export interface MonthGridDayProps {
  entry: CalendarDay;
  today: string;
  selected: boolean;
  outsideMonth: boolean;
  onSelect: (day: string) => void;
  onKeyDown: (
    event: KeyboardEvent<HTMLButtonElement>,
    day: string,
    index: number,
  ) => void;
  index: number;
}

export const MonthGridDay = memo(function MonthGridDay({
  entry,
  today,
  selected,
  outsideMonth,
  onSelect,
  onKeyDown,
  index,
}: MonthGridDayProps) {
  const { day, open, completed, projected } = entry;
  const isToday = day === today;
  const colIndex = index % 7;
  const isWeekend = colIndex >= 5;
  const dayNumber = Number(day.slice(8));
  const highCount = open.reduce(
    (count, task) => count + Number(task.priority === Priority.high),
    0,
  );
  const label = [
    `${day.slice(0, 4)}年${Number(day.slice(5, 7))}月${dayNumber}日 周${WEEKDAY_NAMES[colIndex]}`,
    isToday && "今天",
    outsideMonth && "非本月",
    open.length && `待办 ${open.length} 项`,
    highCount && `含高优先 ${highCount} 项`,
    open.length && day < today && "已逾期",
    completed.length && `已完成 ${completed.length} 项`,
    projected.length && `预计 ${projected.length} 项`,
    !open.length && !completed.length && !projected.length && "无任务",
  ]
    .filter(Boolean)
    .join("，");

  const cellClass = selected
    ? "hover:bg-accent/35"
    : outsideMonth
      ? isWeekend
        ? "bg-muted/20 hover:bg-muted/55"
        : "hover:bg-muted/55"
      : isWeekend
        ? "bg-muted/40 hover:bg-muted/80"
        : "hover:bg-muted/65";

  const numberClass = selected
    ? isToday
      ? "bg-primary text-primary-foreground font-bold shadow-xs ring-2 ring-primary/35 ring-offset-2 ring-offset-card"
      : "bg-primary text-primary-foreground font-bold shadow-xs"
    : isToday
      ? "bg-accent text-accent-foreground font-bold ring-[1.5px] ring-inset ring-primary/55"
      : outsideMonth
        ? "font-normal text-muted-foreground opacity-75"
        : isWeekend
          ? "font-medium text-muted-foreground"
          : "font-medium text-foreground";

  return (
    <td
      aria-selected={selected}
      className="min-w-0 px-px py-px align-top sm:py-[2px]"
    >
      <button
        type="button"
        data-ocid={`tasks.calendar.day.${day}`}
        tabIndex={selected ? 0 : -1}
        aria-label={label}
        title={label}
        aria-current={isToday ? "date" : undefined}
        aria-pressed={selected}
        onClick={() => onSelect(day)}
        onKeyDown={(event) => onKeyDown(event, day, index)}
        className={`focus-ring focus-visible:ring-offset-card flex min-h-[44px] w-full min-w-0 scroll-mt-[5rem] scroll-mb-[calc(6rem+env(safe-area-inset-bottom))] md:scroll-my-4 flex-col items-center justify-center rounded-xl px-0 py-0.5 transition-smooth motion-safe:active:scale-[0.96] sm:py-1 ${cellClass}`}
      >
        <span
          className={`tabular inline-flex size-[min(1.75rem,10.5cqi)] items-center justify-center rounded-full font-display text-[min(0.875rem,5.8cqi)] leading-none tracking-tight transition-smooth sm:size-[min(2rem,10.5cqi)] ${numberClass}`}
        >
          {dayNumber}
        </span>
        <span
          aria-hidden="true"
          className={`mt-[5px] flex h-[7px] items-center justify-center gap-[2px] ${
            outsideMonth && !selected ? "opacity-65" : ""
          }`}
        >
          {open.slice(0, 3).map((task) => (
            <span
              key={String(task.id)}
              className={`size-[5px] shrink-0 rounded-full ${task.priority === Priority.high ? "bg-priority-high" : "bg-primary"}`}
            />
          ))}
          {!open.length && completed.length > 0 && (
            <span className="h-[3px] w-[8px] shrink-0 rounded-full bg-success/75" />
          )}
          {projected.length > 0 && (
            <span className="size-[6px] shrink-0 rounded-full border-[1.5px] border-primary/80 bg-transparent" />
          )}
        </span>
      </button>
    </td>
  );
});
