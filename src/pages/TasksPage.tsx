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
import { type TaskSearch, upcomingSchedule } from "@/lib/taskSchedule";
import {
  VIEW_DESCRIPTIONS,
  VIEW_LABELS,
  filterTasksByView,
  formatDayHeading,
} from "@/lib/tasks";
import type { TaskView } from "@/types";
import { Link, Navigate, useNavigate } from "@tanstack/react-router";
import { ChevronRight, Inbox } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useMemo, useRef, useState } from "react";

function PageHeader({
  view,
  today,
  count,
  inboxCount,
}: {
  view: TaskView;
  today: string;
  count: number | null;
  inboxCount?: number;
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
        {view !== "today" && view !== "upcoming" && view !== "recurring" && (
          <p className="mt-1 text-sm text-muted-foreground">
            {VIEW_DESCRIPTIONS[view]}
          </p>
        )}
      </div>
      {inboxCount !== undefined ? (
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
  const { tasks, canReschedule, canRepeat } = list ?? {};
  const { today, counts, edit, remove, canSteps } = useTaskContext();
  const reduceMotion = useReducedMotion();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const navigate = useNavigate();
  const [addRequest, setAddRequest] = useState(0);

  const viewTasks = useMemo(
    () => filterTasksByView(tasks ?? [], view, today),
    [tasks, view, today],
  );
  const schedule = useMemo(
    () => (view === "upcoming" ? upcomingSchedule(today, day, week) : null),
    [view, today, day, week],
  );
  const selectedDay = schedule?.selectedDay;
  const selectedWeek = schedule?.weekSelected ? schedule.days[0] : undefined;
  const visibleTasks = useMemo(() => {
    if (selectedDay)
      return viewTasks.filter((task) => task.date === selectedDay);
    if (schedule?.weekSelected) {
      return viewTasks.filter(
        (task) => task.date && schedule.days.includes(task.date),
      );
    }
    return viewTasks;
  }, [schedule, selectedDay, viewTasks]);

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

      {view !== "today" && view !== "recurring" && visibleTasks.length === 0 ? (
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
              key={view}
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
    </section>
  );
}
