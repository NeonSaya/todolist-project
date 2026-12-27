import { addDays, formatDayHeading, formatWeekday } from "@/lib/tasks";
import { Priority, type Task } from "@/types";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { useMemo } from "react";
import { DateField } from "./DateField";

interface UpcomingScheduleProps {
  days: string[];
  tasks: Task[];
  today: string;
  selectedDay?: string;
  weekSelected: boolean;
  previousWeek?: string;
  nextWeek?: string;
}

const STEP_BUTTON =
  "focus-ring inline-flex size-9 items-center justify-center rounded-lg border border-border bg-background text-foreground transition-smooth hover:border-primary/35 hover:bg-secondary hover:text-primary motion-safe:active:scale-95 disabled:pointer-events-none disabled:opacity-35";

const scopeClass = (active: boolean) =>
  `focus-ring inline-flex min-h-9 items-center justify-center gap-[6px] whitespace-nowrap rounded-full px-[6px] xs:px-3 text-xs transition-smooth motion-safe:active:scale-[0.98] ${
    active
      ? "bg-card font-semibold text-foreground shadow-xs"
      : "font-medium text-muted-foreground hover:text-foreground"
  }`;

const splitDate = (date: string) => ({
  year: date.slice(0, 4),
  month: Number(date.slice(5, 7)),
  dateNum: Number(date.slice(8, 10)),
});

function formatWeekRange(days: string[], today: string) {
  const first = days[0];
  const last = days[days.length - 1];
  if (!first || !last) return null;
  const s = splitDate(first);
  const e = splitDate(last);
  const crossYear = s.year !== e.year;
  const yearPrefix =
    !crossYear && s.year !== today.slice(0, 4) ? `${s.year}年` : "";
  const start = crossYear
    ? `${s.year}年${s.month}月${s.dateNum}日`
    : `${yearPrefix}${s.month}月${s.dateNum}日`;
  const end = crossYear
    ? `${e.year}年${e.month}月${e.dateNum}日`
    : s.month !== e.month
      ? `${e.month}月${e.dateNum}日`
      : `${e.dateNum}日`;
  return {
    start,
    end,
    compactStart: first.replace(/-/g, "."),
    compactEnd: last.replace(/-/g, "."),
    crossYear,
    full: `${start} – ${end}`,
  };
}

function RangeSpan({
  start,
  end,
  className,
}: { start: string; end: string; className: string }) {
  return (
    <span
      aria-hidden="true"
      className={`tabular min-w-0 flex-wrap items-baseline gap-x-1 ${className}`}
    >
      <span className="whitespace-nowrap">{start} –</span>
      <span className="whitespace-nowrap">{end}</span>
    </span>
  );
}

function DayIndicator({
  count,
  highCount,
  selected,
}: { count: number; highCount: number; selected: boolean }) {
  if (count === 0) {
    return (
      <span className="flex h-4 items-center justify-center" aria-hidden="true">
        <span
          className={`h-1 w-1 rounded-full ${
            selected ? "bg-primary/40" : "bg-border"
          }`}
        />
      </span>
    );
  }

  const highDots = Math.min(highCount, 3);
  const otherDots = Math.min(count - highCount, 3 - highDots);
  const dots = [
    ...Array.from({ length: highDots }, (_, i) => `h-${i}`),
    ...Array.from({ length: otherDots }, (_, i) => `o-${i}`),
  ];

  return (
    <span
      className="flex h-4 items-center justify-center gap-1"
      aria-hidden="true"
    >
      <span className="inline-flex items-center gap-[2px]">
        {dots.map((key, index) => (
          <span
            key={key}
            className={`size-[6px] rounded-full ${
              key.startsWith("h") ? "bg-priority-high" : "bg-primary"
            } ${count > 3 && index > 0 ? "hidden lg:inline-block" : ""}`}
          />
        ))}
      </span>
      {count > 3 && (
        <span
          className={`tabular text-[11px] font-semibold leading-none lg:hidden ${
            highCount > 0
              ? "text-priority-high"
              : selected
                ? "text-primary"
                : "text-foreground"
          }`}
        >
          {count}
        </span>
      )}
      <span
        className={`tabular hidden text-[11px] font-semibold leading-none lg:inline ${
          selected ? "text-primary" : "text-muted-foreground"
        }`}
      >
        {count} 项
      </span>
    </span>
  );
}

export function UpcomingSchedule({
  days,
  tasks,
  today,
  selectedDay,
  weekSelected,
  previousWeek,
  nextWeek,
}: UpcomingScheduleProps) {
  const navigate = useNavigate();
  const tomorrow = addDays(today, 1);
  const todayYear = today.slice(0, 4);
  const allSelected = !selectedDay && !weekSelected;
  const weekStart = days[0];

  const summaries = useMemo(() => {
    const byDate = new Map<string, { count: number; highCount: number }>();
    for (const task of tasks) {
      if (!task.date) continue;
      const entry = byDate.get(task.date) ?? { count: 0, highCount: 0 };
      entry.count += 1;
      if (task.priority === Priority.high) entry.highCount += 1;
      byDate.set(task.date, entry);
    }
    return byDate;
  }, [tasks]);

  const weekCount = days.reduce(
    (sum, day) => sum + (summaries.get(day)?.count ?? 0),
    0,
  );
  const range = formatWeekRange(days, today);

  const goUpcoming = (search: { day?: string; week?: string }) => {
    void navigate({
      to: "/",
      search: { view: "upcoming", ...search },
      resetScroll: false,
    });
  };

  return (
    <section
      aria-label="未来日程"
      data-ocid="tasks.upcoming.schedule"
      className="surface-card p-2.5 transition-theme motion-safe:animate-fade-up sm:p-3 lg:p-3.5"
    >
      <nav aria-label="按日期查看" className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="grid w-full grid-cols-2 items-center gap-0.5 rounded-full bg-secondary p-0.5 transition-theme max-[14rem]:grid-cols-1 max-[14rem]:rounded-2xl sm:inline-flex sm:w-auto md:grid md:w-full lg:inline-flex lg:w-auto">
            <Link
              to="/"
              search={{ view: "upcoming" }}
              resetScroll={false}
              activeOptions={{ exact: true }}
              aria-current={allSelected ? "true" : undefined}
              aria-label={`全部日期，${tasks.length} 项待办`}
              data-ocid="tasks.upcoming.all.link"
              className={scopeClass(allSelected)}
            >
              <span>全部日期</span>
              <span
                aria-hidden="true"
                className={`tabular text-[11px] ${
                  allSelected
                    ? "font-semibold text-primary"
                    : "text-muted-foreground"
                }`}
              >
                {tasks.length}
              </span>
            </Link>

            <button
              type="button"
              disabled={!weekStart}
              aria-pressed={weekSelected}
              aria-current={weekSelected ? "true" : undefined}
              data-ocid="tasks.upcoming.week.button"
              onClick={() => weekStart && goUpcoming({ week: weekStart })}
              className={`${scopeClass(weekSelected)} disabled:pointer-events-none disabled:opacity-50`}
            >
              <span>这 7 天</span>
              <span
                aria-hidden="true"
                className={`tabular text-[11px] ${
                  weekSelected
                    ? "font-semibold text-primary"
                    : "text-muted-foreground"
                }`}
              >
                {weekCount}
              </span>
            </button>
          </div>

          <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-1 xs:gap-1.5 sm:w-auto sm:justify-end md:w-full md:justify-between lg:w-auto lg:justify-end">
            <span aria-live="polite" aria-atomic="true" className="sr-only">
              {range?.full ?? ""}
            </span>
            <DateField
              purpose="jump"
              value={selectedDay ?? null}
              today={today}
              ocid="tasks.upcoming.jump"
              onChange={(date) => date && goUpcoming({ day: date })}
              trigger={
                <button
                  type="button"
                  aria-label="跳转到日期"
                  data-ocid="tasks.upcoming.jump.open_modal_button"
                  className={`focus-ring group/jump inline-flex min-h-9 min-w-0 max-w-full items-center gap-1 rounded-lg border px-1.5 py-1 text-left font-display text-[0.6875rem] font-semibold leading-snug tracking-tight transition-smooth hover:border-primary/35 hover:bg-secondary hover:text-primary motion-safe:active:scale-[0.98] xs:gap-1.5 xs:px-2 xs:text-xs sm:px-2.5 sm:text-sm ${
                    weekSelected
                      ? "border-primary/30 bg-accent/40 text-primary"
                      : "border-border bg-background text-foreground"
                  }`}
                >
                  <CalendarDays
                    className={`h-3.5 w-3.5 shrink-0 transition-smooth ${
                      weekSelected
                        ? "text-primary"
                        : "text-muted-foreground group-hover/jump:text-primary"
                    }`}
                    aria-hidden
                  />
                  {range && (
                    <>
                      {range.crossYear && (
                        <RangeSpan
                          start={range.compactStart}
                          end={range.compactEnd}
                          className="flex sm:hidden"
                        />
                      )}
                      <RangeSpan
                        start={range.start}
                        end={range.end}
                        className={range.crossYear ? "hidden sm:flex" : "flex"}
                      />
                    </>
                  )}
                  <ChevronDown
                    className="h-3.5 w-3.5 shrink-0 opacity-60 transition-smooth group-hover/jump:opacity-100"
                    aria-hidden
                  />
                </button>
              }
            />

            <div className="ml-auto inline-flex shrink-0 items-center gap-1">
              {(
                [
                  ["上一周", previousWeek, "prev_week", ChevronLeft],
                  ["下一周", nextWeek, "next_week", ChevronRight],
                ] as const
              ).map(([label, target, ocid, Icon]) => (
                <button
                  key={ocid}
                  type="button"
                  aria-label={label}
                  disabled={!target}
                  data-ocid={`tasks.upcoming.${ocid}.button`}
                  onClick={() => target && goUpcoming({ week: target })}
                  className={STEP_BUTTON}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-2.5 grid grid-cols-7 gap-1 max-[17rem]:grid-cols-4 max-[17rem]:gap-1.5 sm:gap-1.5 lg:gap-2">
          {days.map((day) => {
            const { year, month, dateNum } = splitDate(day);
            const active = day === selectedDay;
            const isTomorrow = day === tomorrow;
            const isMonthStart = dateNum === 1;
            const { count, highCount } = summaries.get(day) ?? {
              count: 0,
              highCount: 0,
            };
            const label = formatDayHeading(day);
            const details: string[] = [];
            if (year !== todayYear) details.push(`${year}年`);
            if (highCount > 0) details.push(`含 ${highCount} 项高优先`);
            const detail = details.length > 0 ? details.join("，") : undefined;

            return (
              <Link
                key={day}
                to="/"
                search={{ view: "upcoming", day, week: weekStart }}
                resetScroll={false}
                activeOptions={{ exact: true }}
                aria-current={active ? "true" : undefined}
                aria-label={`${label}，${count} 项待办`}
                aria-description={detail}
                title={detail ? `${label} · ${detail}` : undefined}
                className={`focus-ring relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border px-0.5 py-2 transition-smooth motion-safe:hover:-translate-y-px motion-safe:active:scale-[0.98] sm:gap-1 sm:px-1.5 sm:py-2.5 ${
                  active
                    ? "border-primary bg-accent text-accent-foreground shadow-xs"
                    : weekSelected
                      ? "border-primary/25 bg-accent/25 text-foreground hover:border-primary/45 hover:bg-accent/55 hover:shadow-xs"
                      : "border-border bg-background text-foreground hover:border-primary/30 hover:bg-secondary hover:shadow-xs"
                }`}
              >
                <span
                  className={`whitespace-nowrap text-[11px] font-medium leading-4 sm:text-xs ${
                    active
                      ? "font-semibold text-primary"
                      : isTomorrow
                        ? "font-semibold text-date-tomorrow"
                        : "text-muted-foreground"
                  }`}
                >
                  {isTomorrow ? "明天" : formatWeekday(day)}
                </span>

                <time
                  dateTime={day}
                  className={`tabular whitespace-nowrap font-display leading-5 tracking-tight sm:text-[17px] ${
                    isMonthStart && month >= 10
                      ? "text-[13px] xs:text-[15px] max-[13rem]:text-[18px]"
                      : "text-base max-[13rem]:text-[22px]"
                  } ${
                    active
                      ? "font-bold text-primary"
                      : count > 0 || isMonthStart
                        ? "font-semibold text-foreground"
                        : "font-medium text-foreground"
                  }`}
                >
                  {isMonthStart ? (
                    <>
                      <span
                        className={
                          active ? "opacity-80" : "font-medium text-primary/85"
                        }
                      >
                        {month}/
                      </span>
                      {dateNum}
                    </>
                  ) : (
                    dateNum
                  )}
                </time>

                <DayIndicator
                  count={count}
                  highCount={highCount}
                  selected={active}
                />

                {active && (
                  <span
                    className="pointer-events-none absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-primary"
                    aria-hidden="true"
                  />
                )}
              </Link>
            );
          })}
        </div>
      </nav>
    </section>
  );
}
