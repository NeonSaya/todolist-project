import { DeleteTaskDialog } from "@/components/tasks/DeleteTaskDialog";
import { EditTaskDialog } from "@/components/tasks/EditTaskDialog";
import { QuickAddForm } from "@/components/tasks/QuickAddForm";
import { TaskList } from "@/components/tasks/TaskList";
import {
  TasksEmpty,
  TasksError,
  TasksSkeleton,
} from "@/components/tasks/TaskStates";
import { TodayOverview } from "@/components/tasks/TodayOverview";
import { UpcomingSchedule } from "@/components/tasks/UpcomingSchedule";
import { useListTasks } from "@/hooks/useQueries";
import { useToday } from "@/hooks/useToday";
import {
  VIEW_DESCRIPTIONS,
  VIEW_LABELS,
  addDays,
  filterTasksByView,
  formatDayHeading,
  viewCounts,
} from "@/lib/tasks";
import type { Task, TaskView } from "@/types";
import { Link } from "@tanstack/react-router";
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
      className="flex items-end justify-between gap-x-3 px-1 motion-safe:animate-fade-up md:gap-x-4"
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="font-display text-3xl font-semibold text-foreground md:text-4xl">
            {VIEW_LABELS[view]}
          </h1>
          {view === "today" && (
            <span className="tabular text-base font-medium text-muted-foreground md:text-lg">
              {formatDayHeading(today)}
            </span>
          )}
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {VIEW_DESCRIPTIONS[view]}
        </p>
      </div>
      {inboxCount !== undefined ? (
        <Link
          to="/"
          search={{ view: "inbox" }}
          data-ocid="tasks.header.inbox.link"
          className="focus-ring inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border border-border bg-card px-3 text-sm font-medium text-foreground shadow-xs transition-smooth hover:border-primary/30 hover:bg-secondary hover:text-primary motion-safe:hover:-translate-y-px motion-safe:active:scale-[0.98]"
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
            className="h-3.5 w-3.5 text-muted-foreground"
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

export default function TasksPage({
  view,
  day,
}: { view: TaskView; day?: string }) {
  const {
    data: list,
    isPending,
    isError,
    error,
    refetch,
    isFetching,
  } = useListTasks();
  const { tasks, canReschedule } = list ?? {};
  const today = useToday();
  const reduceMotion = useReducedMotion();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [editing, setEditing] = useState<Task | null>(null);
  const [deleting, setDeleting] = useState<Task | null>(null);

  const viewTasks = useMemo(
    () => filterTasksByView(tasks ?? [], view, today),
    [tasks, view, today],
  );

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

  const focusAdd = () => {
    inputRef.current?.focus();
    inputRef.current?.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "center",
    });
  };
  const days =
    view === "upcoming"
      ? Array.from({ length: 7 }, (_, index) => addDays(today, index + 1))
      : [];
  const selectedDay = day && days.includes(day) ? day : undefined;
  const visibleTasks = selectedDay
    ? viewTasks.filter((task) => task.date === selectedDay)
    : viewTasks;
  const todayCounts = view === "today" ? viewCounts(tasks, today) : null;

  return (
    <section data-ocid="tasks.page" className="space-y-6 md:space-y-8">
      <PageHeader
        view={view}
        today={today}
        count={visibleTasks.length}
        inboxCount={todayCounts?.inbox}
      />

      {todayCounts && (
        <TodayOverview
          tasks={tasks}
          today={today}
          counts={todayCounts}
          onEdit={setEditing}
        />
      )}
      {view === "upcoming" && (
        <UpcomingSchedule
          days={days}
          tasks={viewTasks}
          selectedDay={selectedDay}
        />
      )}

      <QuickAddForm
        view={view}
        today={today}
        selectedDay={selectedDay}
        inputRef={inputRef}
      />

      <section aria-label={`${VIEW_LABELS[view]}任务`}>
        {visibleTasks.length === 0 ? (
          <TasksEmpty
            key={view}
            view={view}
            day={selectedDay}
            onFocusAdd={focusAdd}
          />
        ) : (
          <TaskList
            key={view}
            tasks={visibleTasks}
            view={view}
            today={today}
            showScheduleActions={Boolean(
              canReschedule && (view === "overdue" || view === "inbox"),
            )}
            onEdit={setEditing}
            onDelete={setDeleting}
          />
        )}
      </section>

      <EditTaskDialog
        task={editing}
        today={today}
        onClose={() => setEditing(null)}
        onRequestDelete={(task) => {
          setEditing(null);
          setDeleting(task);
        }}
      />
      <DeleteTaskDialog task={deleting} onClose={() => setDeleting(null)} />
    </section>
  );
}
