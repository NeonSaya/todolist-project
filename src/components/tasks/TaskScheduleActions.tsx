import { useRescheduleTask } from "@/hooks/useQueries";
import { makeRepeat, nextRepeatDate, repeatLabel } from "@/lib/repeat";
import { addDays, formatDateChip } from "@/lib/tasks";
import type { Task } from "@/types";
import { CalendarClock, ChevronDown, Loader2 } from "lucide-react";
import { type ReactElement, cloneElement, memo, useState } from "react";
import { toast } from "sonner";
import { DateField } from "./DateField";
import { useTaskContext } from "./taskContext";

const actionClass =
  "focus-ring inline-flex h-11 shrink-0 items-center justify-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition-smooth motion-safe:active:scale-95 disabled:opacity-50 md:h-9";
const neutralAction =
  "border-border bg-card text-foreground hover:border-primary/30 hover:bg-secondary hover:text-primary";

function useTaskSchedule(current: Task, today: string, initiallyOpen = false) {
  // Keep the draft and the write precondition on the same snapshot. A refetch
  // while the picker is open must not approve a different date or cadence.
  const [editing, setEditing] = useState(initiallyOpen ? current : null);
  const task = editing ?? current;
  const reschedule = useRescheduleTask();
  const { focus } = useTaskContext();
  const nextDate =
    task.repeat && task.date && nextRepeatDate(task.repeat, task.date, today);

  async function saveDate(
    date: string | null,
    previous: Task,
    action: "move" | "skip" | "undo",
    restore?: () => void,
  ) {
    if (date === previous.date) return;
    try {
      const restoreChoice = focus.remember(task);
      const saved = await reschedule.mutateAsync({
        id: task.id,
        date,
        expectedDate: previous.date,
        expectedRepeat: previous.repeat,
        repeat:
          action !== "move"
            ? task.repeat
            : previous.repeat && date
              ? makeRepeat(previous.repeat.frequency, date)
              : null,
      });
      if (action === "undo") {
        restore?.();
        toast.success("已撤销改期", { description: saved.title });
        return;
      }
      toast.success(
        action === "skip" && date
          ? `已跳过本次，下次 ${formatDateChip(date, today)}`
          : date
            ? `已安排到${formatDateChip(date, today)}`
            : "已移入待安排",
        {
          description:
            saved.repeat && saved.date
              ? `${saved.title} · ${repeatLabel(saved.repeat, saved.date)}`
              : saved.title,
          action: {
            label: "撤销",
            onClick: () =>
              void saveDate(task.date, saved, "undo", restoreChoice),
          },
        },
      );
    } catch (error) {
      toast.error(action === "undo" ? "撤销失败" : "改期失败", {
        description: error instanceof Error ? error.message : "请稍后重试",
      });
    }
  }

  function pickDate(date: string | null) {
    if (!reschedule.isPending) void saveDate(date, task, "move");
  }

  const skip = nextDate
    ? { date: nextDate, onSelect: () => void saveDate(nextDate, task, "skip") }
    : undefined;
  return {
    pickDate,
    isPending: reschedule.isPending,
    dateField: {
      open: !!editing,
      onOpenChange: (open: boolean) => setEditing(open ? current : null),
      value: task.date,
      repeat: task.repeat,
      skip,
      onChange: pickDate,
      disabled: reschedule.isPending,
      today,
    },
  };
}

/** A compact rescheduling shortcut for regular rows and the spotlight. */
export const TaskDateAction = memo(function TaskDateAction({
  task,
  today,
  withLabel = false,
}: {
  task: Task;
  today: string;
  withLabel?: boolean;
}) {
  // Lists can contain hundreds of unvisited date buttons. Only mount the
  // popover and its mutation on first use. Keep the trigger for focus return.
  const [activated, setActivated] = useState(withLabel);
  const trigger = (
    <button
      type="button"
      aria-label={`${withLabel ? "改期下一件事" : "改期"}：${task.title}`}
      title="改期"
      className={`focus-ring inline-flex shrink-0 items-center justify-center rounded-lg transition-smooth hover:bg-secondary hover:text-primary active:scale-95 disabled:opacity-50 ${
        withLabel
          ? "h-9 gap-1.5 border border-border bg-card px-3 text-sm font-medium text-foreground shadow-xs"
          : "size-9 text-muted-foreground md:size-8"
      }`}
    >
      <CalendarClock className="size-4" aria-hidden />
      {withLabel && "改期"}
    </button>
  );
  if (!activated) {
    return cloneElement(trigger, {
      "aria-haspopup": "dialog",
      "aria-expanded": false,
      onClick: () => setActivated(true),
    });
  }
  return (
    <TaskDatePopover
      key={task.id.toString()}
      task={task}
      today={today}
      trigger={trigger}
      withLabel={withLabel}
    />
  );
});

function TaskDatePopover({
  task,
  today,
  trigger,
  withLabel,
}: {
  task: Task;
  today: string;
  trigger: ReactElement;
  withLabel: boolean;
}) {
  const { dateField } = useTaskSchedule(task, today, !withLabel);
  return (
    <DateField
      {...dateField}
      ocid={withLabel ? "tasks.spotlight.date" : "tasks.row.date"}
      trigger={trigger}
    />
  );
}

export const TaskScheduleActions = memo(function TaskScheduleActions({
  task,
  today,
}: { task: Task; today: string }) {
  const { pickDate, isPending, dateField } = useTaskSchedule(task, today);
  const tomorrow = addDays(today, 1);

  return (
    <fieldset
      aria-label={`快速安排：${task.title}`}
      aria-busy={isPending}
      disabled={isPending}
      className="col-span-full flex min-w-0 flex-wrap items-center gap-1.5 border-t border-border pt-2.5 md:ml-9"
    >
      <span className="mr-1 inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
        {isPending ? (
          <Loader2
            className="size-3.5 text-primary motion-safe:animate-spin"
            aria-hidden
          />
        ) : (
          <CalendarClock className="size-3.5 text-primary" aria-hidden />
        )}
        {task.date ? "改到" : "安排到"}
      </span>
      <button
        type="button"
        onClick={() => pickDate(today)}
        className={`${actionClass} border-primary/20 bg-primary/10 text-primary hover:border-primary/40 hover:bg-primary/20`}
      >
        今天
      </button>
      <button
        type="button"
        onClick={() => pickDate(tomorrow)}
        className={`${actionClass} ${neutralAction}`}
      >
        明天
      </button>
      <DateField
        {...dateField}
        ocid="tasks.schedule.date"
        trigger={
          <button type="button" className={`${actionClass} ${neutralAction}`}>
            选日期
            <ChevronDown
              className="size-3.5 text-muted-foreground"
              aria-hidden
            />
          </button>
        }
      />
    </fieldset>
  );
});
