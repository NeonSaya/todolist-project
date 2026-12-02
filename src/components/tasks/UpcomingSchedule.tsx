import { formatDayHeading, formatWeekday } from "@/lib/tasks";
import type { Task } from "@/types";
import { Link } from "@tanstack/react-router";
import { CalendarRange, ListTodo } from "lucide-react";

interface UpcomingScheduleProps {
  days: string[];
  tasks: Task[];
  selectedDay?: string;
}

export function UpcomingSchedule({
  days,
  tasks,
  selectedDay,
}: UpcomingScheduleProps) {
  const counts = new Map<string, number>();
  for (const { date } of tasks) {
    if (date) counts.set(date, (counts.get(date) ?? 0) + 1);
  }

  return (
    <section
      aria-labelledby="upcoming-schedule-title"
      className="surface-card p-3.5 motion-safe:animate-fade-up sm:p-4 lg:p-5"
    >
      <div className="flex items-center gap-3">
        <span className="pill-date-today grid h-10 w-10 shrink-0 place-items-center rounded-xl">
          <CalendarRange className="h-[18px] w-[18px]" aria-hidden />
        </span>
        <div>
          <h2
            id="upcoming-schedule-title"
            className="text-base font-semibold text-foreground"
          >
            未来 7 天
          </h2>
          <p className="text-xs leading-relaxed text-muted-foreground">
            选一天查看和添加待办
          </p>
        </div>
      </div>

      <nav
        aria-label="按日期查看"
        className="mt-3.5 grid grid-cols-4 gap-1.5 sm:grid-cols-8 sm:gap-2 md:grid-cols-4 lg:grid-cols-8"
      >
        {[undefined, ...days].map((day) => {
          const active = day === selectedDay;
          const count = day ? (counts.get(day) ?? 0) : tasks.length;
          const label = day ? formatDayHeading(day) : "全部日期";
          return (
            <Link
              key={day ?? "all"}
              to="/"
              search={{ view: "upcoming", day }}
              resetScroll={false}
              activeOptions={{ exact: true }}
              aria-current={active ? "true" : undefined}
              aria-label={`${label}，${count} 项待办`}
              className={`focus-ring flex min-h-[5.25rem] min-w-0 flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 transition-smooth motion-safe:hover:-translate-y-px motion-safe:active:scale-[0.98] ${
                active
                  ? "border-primary/40 bg-sidebar-accent text-sidebar-accent-foreground shadow-xs"
                  : "border-border bg-background text-foreground hover:border-primary/30 hover:bg-secondary hover:shadow-xs"
              }`}
            >
              <span className="whitespace-nowrap text-[11px] font-medium leading-4 text-muted-foreground">
                {day ? (day === days[0] ? "明天" : formatWeekday(day)) : label}
              </span>
              {day ? (
                <time
                  dateTime={day}
                  className="tabular font-display text-base font-semibold leading-5"
                >
                  {day.slice(5).replace("-", "/")}
                </time>
              ) : (
                <ListTodo
                  className={`h-5 w-5 ${active ? "text-primary" : "text-muted-foreground"}`}
                  aria-hidden
                />
              )}
              <span
                className={`tabular max-w-full truncate rounded-full px-1.5 text-[11px] leading-[18px] ${
                  count > 0
                    ? "bg-primary/10 font-semibold text-primary"
                    : "text-muted-foreground"
                }`}
              >
                {count} 项
              </span>
            </Link>
          );
        })}
      </nav>
    </section>
  );
}
