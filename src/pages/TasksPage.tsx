import {
  CalendarDayHeader,
  CalendarEmpty,
  CalendarProjections,
  MonthSummary,
} from "@/components/tasks/CalendarAgenda";
import { MonthGrid } from "@/components/tasks/MonthGrid";
import { QuickAddForm } from "@/components/tasks/QuickAddForm";
import { RecurringOverview } from "@/components/tasks/RecurringOverview";
import { TaskList } from "@/components/tasks/TaskList";
import {
  TasksEmpty,
  TasksError,
  TasksSkeleton,
} from "@/components/tasks/TaskStates";
import { TodayOverview } from "@/components/tasks/TodayOverview";
import { UpcomingSchedule } from "@/components/tasks/UpcomingSchedule";
import { useTaskContext } from "@/components/tasks/taskContext";
import { useListTasks } from "@/hooks/useQueries";
import { type CalendarMonth, buildCalendarMonth } from "@/lib/taskCalendar";
import { type TaskSearch, upcomingSchedule } from "@/lib/taskSchedule";
import {
  VIEW_DESCRIPTIONS,
  VIEW_LABELS,
  filterTasksByView,
  formatDayHeading,
} from "@/lib/tasks";
import type { TaskView } from "@/types";
import { Link, Navigate, useNavigate } from "@tanstack/react-router";
import { CalendarDays, ChevronRight, Inbox } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useCallback, useMemo, useRef, useState } from "react";

function PageHeader({
  view,
  today,
  count,
  inboxCount,
  month,
  calendarLink,
}: {
  view: TaskView;
  today: string;
  count: number | null;
  inboxCount?: number;
  month?: CalendarMonth;
  calendarLink?: { day?: string };
}) {
  return (
    <header
      data-ocid="tasks.header.section"
      className="flex flex-wrap items-center justify-between gap-2 px-0.5 motion-safe:animate-fade-up md:gap-x-4"
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 md:gap-x-4">
          <h1 className="font-display text-3xl font-semibold text-foreground md:text-4xl">
            {VIEW_LABELS[view]}
          </h1>
          {view === "today" && (
            <time
              dateTime={today}
              className="tabular text-sm font-medium text-muted-foreground md:text-base"
            >
              {formatDayHeading(today)}
            </time>
          )}
        </div>
        {view !== "today" &&
          view !== "upcoming" &&
          view !== "recurring" &&
          view !== "calendar" && (
            <p className="mt-1 text-sm text-muted-foreground">
              {VIEW_DESCRIPTIONS[view]}
            </p>
          )}
      </div>
      {month ? (
        <MonthSummary month={month} />
      ) : inboxCount !== undefined ? (
        <Link
          to="/"
          search={{ view: "inbox" }}
          data-ocid="tasks.header.inbox.link"
          className="focus-ring inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-border bg-card px-2.5 text-[13px] font-medium text-foreground shadow-xs transition-smooth hover:border-primary/30 hover:bg-secondary hover:text-primary motion-safe:hover:-translate-y-px motion-safe:active:scale-[0.98] md:gap-2 md:px-3 md:text-sm"
        >
          <Inbox className="h-4 w-4 text-primary" aria-hidden />
          待安排
          {inboxCount > 0 && (
            <span className="tabular rounded-full bg-primary/10 px-1.5 text-xs font-semibold text-primary">
              {inboxCount}
              <span className="sr-only">项</span>
            </span>
          )}
          <ChevronRight
            className="hidden h-3.5 w-3.5 text-muted-foreground sm:block"
            aria-hidden
          />
        </Link>
      ) : (
        count !== null && (
          <div className="flex flex-wrap items-center gap-2">
            <span
              data-ocid="tasks.header.count"
              className={`tabular inline-flex h-7 shrink-0 items-center rounded-full px-3 text-xs font-semibold transition-theme ${
                view === "overdue" && count > 0
                  ? "pill-date-overdue"
                  : "border border-border bg-card text-secondary-foreground shadow-xs"
              }`}
            >
              {count} 项
            </span>
            {calendarLink && (
              <Link
                to="/"
                search={{ view: "calendar", ...calendarLink }}
                data-ocid="tasks.header.calendar.link"
                className="focus-ring inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-border bg-card px-2.5 text-[13px] font-medium shadow-xs transition-smooth hover:border-primary/30 hover:bg-secondary hover:text-primary motion-safe:active:scale-[0.98] sm:text-sm"
              >
                <CalendarDays className="size-4 text-primary" aria-hidden />
                {view === "inbox" ? "去月历排期" : "月历"}
              </Link>
            )}
          </div>
        )
      )}
    </header>
  );
}

export default function TasksPage({ view, day, week }: TaskSearch) {
  const {
    data: list,
    isPending,
    isError,
    error,
    refetch,
    isFetching,
  } = useListTasks();
  const { tasks, canReschedule, canRepeat, canPlanInbox } = list ?? {};
  const { today, counts, edit, remove, canSteps } = useTaskContext();
  const reduceMotion = useReducedMotion();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const navigate = useNavigate();
  const [addRequest, setAddRequest] = useState(0);
  const selectCalendarDay = useCallback(
    (target: string, replace = false) => {
      void navigate({
        to: "/",
        search: { view: "calendar", day: target },
        resetScroll: false,
        replace,
      });
    },
    [navigate],
  );

  const viewTasks = useMemo(
    () => filterTasksByView(tasks ?? [], view, today),
    [tasks, view, today],
  );
  const schedule = useMemo(
    () => (view === "upcoming" ? upcomingSchedule(today, day, week) : null),
    [view, today, day, week],
  );
  const selectedDay =
    view === "calendar" ? (day ?? today) : schedule?.selectedDay;
  const monthKey = view === "calendar" ? selectedDay?.slice(0, 7) : undefined;
  const month = useMemo(
    () =>
      monthKey
        ? buildCalendarMonth(viewTasks, `${monthKey}-01`, today)
        : undefined,
    [monthKey, viewTasks, today],
  );
  const calendarDay = month?.days.find((entry) => entry?.day === selectedDay);
  const selectedWeek = schedule?.weekSelected ? schedule.days[0] : undefined;
  const visibleTasks = useMemo(() => {
    if (calendarDay) return [...calendarDay.open, ...calendarDay.completed];
    if (selectedDay)
      return viewTasks.filter((task) => task.date === selectedDay);
    if (schedule?.weekSelected) {
      return viewTasks.filter(
        (task) => task.date && schedule.days.includes(task.date),
      );
    }
    return viewTasks;
  }, [calendarDay, schedule, selectedDay, viewTasks]);

  if (isError && !tasks) {
    return (
      <section data-ocid="tasks.page" className="space-y-6 md:space-y-8">
        <PageHeader view={view} today={today} count={null} />
        <TasksError
          message={error instanceof Error ? error.message : ""}
          onRetry={() => void refetch()}
          retrying={isFetching}
        />
      </section>
    );
  }

  if (isPending || !tasks) {
    return (
      <section data-ocid="tasks.page">
        <TasksSkeleton />
      </section>
    );
  }

  if (view === "recurring" && !canRepeat) {
    return <Navigate to="/" search={{ view: "today" }} replace />;
  }

  const focusAdd = () => {
    // A targeted add action overrides a different date on the current draft.
    setAddRequest((n) => n + 1);
    inputRef.current?.focus();
    inputRef.current?.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "center",
    });
  };

  async function addForDay(target: string) {
    if (!schedule) return;
    await navigate({
      to: "/",
      search: {
        view: "upcoming",
        day: target,
        week: schedule.days.includes(target) ? schedule.days[0] : undefined,
      },
      resetScroll: false,
    });
    focusAdd();
  }

  return (
    <section
      data-ocid="tasks.page"
      className="space-y-4 md:space-y-5 lg:space-y-6"
    >
      <PageHeader
        view={view}
        today={today}
        count={visibleTasks.length}
        inboxCount={view === "today" ? counts.inbox : undefined}
        month={month}
        calendarLink={
          schedule
            ? { day: selectedDay ?? selectedWeek }
            : view === "inbox" && canPlanInbox && counts.inbox
              ? {}
              : undefined
        }
      />

      {view === "today" && (
        <TodayOverview
          tasks={tasks}
          today={today}
          counts={counts}
          canReschedule={!!canReschedule}
          onEdit={edit}
          onFocusAdd={focusAdd}
        />
      )}
      {schedule && (
        <UpcomingSchedule {...schedule} today={today} tasks={viewTasks} />
      )}
      {view === "recurring" && (
        <RecurringOverview
          tasks={viewTasks}
          today={today}
          onEdit={edit}
          onFocusAdd={focusAdd}
        />
      )}

      {/* Keep one draft mounted as the user switches views or dates. */}
      <div
        className={
          month
            ? "grid items-start gap-3.5 sm:gap-5 min-[70rem]:grid-cols-[minmax(0,0.94fr)_minmax(0,1.06fr)] xl:gap-7"
            : undefined
        }
      >
        {month && calendarDay && (
          <div className="min-w-0 min-[70rem]:sticky min-[70rem]:top-6">
            <MonthGrid
              month={month}
              today={today}
              selectedDay={calendarDay.day}
              onSelect={selectCalendarDay}
            />
          </div>
        )}
        <div
          data-ocid={month ? "tasks.calendar.agenda" : undefined}
          className={
            month
              ? "min-w-0 space-y-3 sm:space-y-4"
              : "space-y-4 md:space-y-5 lg:space-y-6"
          }
        >
          {calendarDay && (
            <CalendarDayHeader
              entry={calendarDay}
              today={today}
              tasks={tasks}
              canPlan={!!canPlanInbox}
            />
          )}
          <QuickAddForm
            view={view}
            canRepeat={!!canRepeat}
            canSteps={canSteps}
            today={today}
            selectedDay={selectedDay}
            defaultDay={selectedWeek}
            addRequest={addRequest}
            inputRef={inputRef}
          />

          {view !== "today" &&
          view !== "recurring" &&
          view !== "calendar" &&
          visibleTasks.length === 0 ? (
            <TasksEmpty
              key={view}
              view={view}
              today={today}
              day={selectedDay}
              week={selectedWeek}
              onFocusAdd={focusAdd}
            />
          ) : (
            visibleTasks.length > 0 && (
              <section aria-label={`${VIEW_LABELS[view]}任务`}>
                <TaskList
                  key={calendarDay?.day ?? view}
                  tasks={visibleTasks}
                  view={view}
                  today={today}
                  canReschedule={!!canReschedule}
                  onAddForDay={addForDay}
                  showScheduleActions={Boolean(
                    canReschedule && (view === "overdue" || view === "inbox"),
                  )}
                  onEdit={edit}
                  onDelete={remove}
                />
              </section>
            )
          )}
          {calendarDay &&
            (visibleTasks.length || calendarDay.projected.length ? (
              <CalendarProjections
                entry={calendarDay}
                today={today}
                onEdit={edit}
              />
            ) : (
              <CalendarEmpty
                entry={calendarDay}
                tasks={viewTasks}
                today={today}
                onFocusAdd={focusAdd}
              />
            ))}
        </div>
      </div>
    </section>
  );
}
