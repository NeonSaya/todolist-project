import type { CalendarDay, CalendarMonth } from "@/lib/taskCalendar";
import {
  addDays,
  filterTasksByView,
  formatDateChip,
  formatDayHeading,
  formatWeekday,
} from "@/lib/tasks";
import type { Task } from "@/types";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, CalendarPlus, Check } from "lucide-react";
import { useMemo } from "react";
import { InboxPlanner } from "./InboxPlanner";
import { RecurringDetailRow } from "./RecurringDayDetail";

export function MonthSummary({ month }: { month: CalendarMonth }) {
  let open = 0;
  let done = 0;
  for (const entry of month.days) {
    if (!entry || entry.day < month.start || entry.day > month.end) continue;
    open += entry.open.length;
    done += entry.completed.length;
  }
  return (
    <p
      data-ocid="tasks.calendar.summary"
      className="tabular flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground sm:text-sm"
    >
      <span className="font-semibold text-foreground">
        {Number(month.start.slice(5, 7))}月
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="size-1.5 rounded-full bg-primary" aria-hidden />
        待办 <strong className="font-semibold text-foreground">{open}</strong>
      </span>
      <span className="inline-flex items-center gap-1">
        <Check
          className="size-3.5 text-success"
          aria-hidden
          strokeWidth={2.5}
        />
        已完成 <strong className="font-semibold text-foreground">{done}</strong>
      </span>
    </p>
  );
}

interface DayProps {
  entry: CalendarDay;
  today: string;
  tasks: Task[];
}

export function CalendarDayHeader({
  entry,
  today,
  tasks,
  canPlan,
}: DayProps & { canPlan: boolean }) {
  const inbox = useMemo(
    () => (canPlan ? filterTasksByView(tasks, "inbox", today) : []),
    [tasks, today, canPlan],
  );
  const { day, open, completed, projected } = entry;
  const [label, weekday] = formatDayHeading(day, today).split(" ");
  const relative =
    day === today ? "今天" : day === addDays(today, 1) ? "明天" : "";
  return (
    <header
      data-ocid="tasks.calendar.agenda.header"
      className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 px-0.5"
    >
      <div aria-live="polite" aria-atomic="true">
        <h2 className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <time
            dateTime={day}
            className="tabular text-lg font-semibold sm:text-xl"
          >
            {label}
          </time>
          <span className="text-sm font-medium text-muted-foreground">
            {weekday}
          </span>
          {relative && (
            <span className="text-xs font-semibold text-primary">
              {relative}
            </span>
          )}
        </h2>
        <span className="sr-only">
          {open.length} 项待办，已完成 {completed.length} 项，预计{" "}
          {projected.length} 项
        </span>
      </div>
      {canPlan && <InboxPlanner tasks={inbox} day={day} today={today} />}
    </header>
  );
}

export function CalendarProjections({
  entry,
  today,
  onEdit,
}: Pick<DayProps, "entry" | "today"> & { onEdit: (task: Task) => void }) {
  if (!entry.projected.length) return null;
  const heading = formatDayHeading(entry.day, today);
  return (
    <section
      aria-label="预计重复"
      data-ocid="tasks.calendar.projected"
      className="space-y-2"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold">
          <span
            className="size-2 rounded-full border-[1.5px] border-primary"
            aria-hidden
          />
          预计重复
          <span className="tabular text-xs font-medium text-muted-foreground">
            {entry.projected.length} 项
          </span>
        </h2>
        <p className="text-xs text-muted-foreground">
          不计入待办，点击可编辑当前任务
        </p>
      </div>
      <ul className="space-y-2">
        {entry.projected.map((task) => (
          <RecurringDetailRow
            key={task.id.toString()}
            task={task}
            projected
            heading={heading}
            today={today}
            onEdit={onEdit}
          />
        ))}
      </ul>
    </section>
  );
}

export function CalendarEmpty({
  entry: { day },
  tasks,
  today,
  onFocusAdd,
}: DayProps & { onFocusAdd: () => void }) {
  let before: string | undefined;
  let after: string | undefined;
  for (const { date, completed } of tasks) {
    if (!date || completed) continue;
    if (date < day && (!before || date > before)) before = date;
    if (date > day && (!after || date < after)) after = date;
  }
  return (
    <section
      data-ocid="tasks.calendar.empty"
      className="flex flex-col items-center rounded-2xl border border-dashed border-input bg-card px-3 py-6 text-center transition-theme sm:py-10"
    >
      <CalendarPlus
        aria-hidden
        className="size-7 text-primary"
        strokeWidth={1.5}
      />
      <h2 className="mt-3 text-base font-semibold">这一天还没有安排</h2>
      <button
        type="button"
        data-ocid="tasks.calendar.add"
        onClick={onFocusAdd}
        className="focus-ring mt-1 min-h-9 rounded-lg px-3 text-sm font-semibold text-primary transition-smooth hover:bg-accent"
      >
        添加当天任务
      </button>
      {(before || after) && (
        <div className="mt-4 flex w-full flex-wrap justify-center gap-x-3 gap-y-1 border-t border-border pt-3">
          {[before, after].map((target) => {
            if (!target) return null;
            const earlier = target < day;
            return (
              <Link
                key={target}
                to="/"
                search={{ view: "calendar", day: target }}
                resetScroll={false}
                className="focus-ring tabular inline-flex min-h-9 flex-wrap items-center justify-center gap-1 rounded-lg px-1 text-xs font-medium text-muted-foreground transition-smooth hover:bg-secondary hover:text-primary"
                aria-label={`${earlier ? "上" : "下"}一个有待办的日期，${formatDayHeading(target, today)}`}
              >
                {earlier && <ArrowLeft aria-hidden className="size-3.5" />}
                {earlier ? "上个待办" : "下个待办"}
                <span className="text-foreground">
                  {formatDateChip(target, today)} {formatWeekday(target)}
                </span>
                {!earlier && <ArrowRight aria-hidden className="size-3.5" />}
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
