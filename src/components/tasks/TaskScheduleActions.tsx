import { useRescheduleTask } from "@/hooks/useQueries";
import { isStepPending, usePendingStep } from "@/hooks/useTaskStep";
import { makeRepeat, nextRepeatDate, repeatLabel } from "@/lib/repeat";
import { addDays, formatDateChip, parseLocalDate } from "@/lib/tasks";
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
  const stepPending = usePendingStep(task) !== null;
  const { focus } = useTaskContext();
  const nextDate =
    task.repeat && task.date && nextRepeatDate(task.repeat, task.date, today);
  const completedSteps =
    task.steps?.filter((step) => step.completed).length ?? 0;

  async function saveDate(
    date: string | null,
    previous: Task,
    action: "move" | "skip" | "undo-move" | "undo-skip",
    restore?: () => void,
  ) {
    if (date === previous.date) return;
    const undo = action === "undo-move" || action === "undo-skip";
    if (!undo && isStepPending(previous)) return;
    try {
      const restoreChoice = focus.remember(task);
      const saved = await reschedule.mutateAsync({
        task: previous,
        date,
        stepChange:
          action === "skip"
            ? "reset"
            : action === "undo-skip"
              ? { restore: task.steps }
              : undefined,
        repeat:
          action !== "move"
            ? task.repeat
            : previous.repeat && date
              ? makeRepeat(previous.repeat.frequency, date)
              : null,
      });
      if (undo) {
        restore?.();
        toast.success("已撤销改期", {
          description:
            action === "undo-skip" && completedSteps > 0
              ? `${saved.title} · 已恢复 ${completedSteps} 个已完成步骤`
              : saved.title,
        });
        return;
      }
      const description = [
        saved.repeat && saved.date
          ? `${saved.title} · ${repeatLabel(saved.repeat, saved.date)}`
          : saved.title,
        action === "skip" && completedSteps > 0
          ? `已重置 ${completedSteps} 个已完成步骤`
          : null,
        action === "skip" && previous.repeat && !saved.repeat
          ? "已抵达最晚日期，重复已结束"
          : null,
      ]
        .filter(Boolean)
        .join(" · ");
      toast.success(
        action === "skip" && date
          ? `已跳过本次，下次 ${formatDateChip(date, today)}`
          : date
            ? `已安排到${formatDateChip(date, today)}`
            : "已移入待安排",
        {
          description,
          action: {
            label: "撤销",
            onClick: () =>
              void saveDate(
                task.date,
                saved,
                action === "skip" ? "undo-skip" : "undo-move",
                restoreChoice,
              ),
          },
        },
      );
    } catch (error) {
      toast.error(undo ? "撤销失败" : "改期失败", {
        description: error instanceof Error ? error.message : "请稍后重试",
      });
    }
  }

  function canMoveTo(date: string | null) {
    if (date === null) return !task.repeat;
    if (!parseLocalDate(date)) return false;
    if (!task.repeat) return true;
    return !!nextRepeatDate(
      makeRepeat(task.repeat.frequency, date),
      date,
      today,
    );
  }

  function pickDate(date: string | null) {
    if (!reschedule.isPending && canMoveTo(date)) {
      void saveDate(date, task, "move");
    }
  }

  const skip = nextDate
    ? {
        date: nextDate,
        completedSteps,
        onSelect: () => void saveDate(nextDate, task, "skip"),
      }
    : undefined;
  return {
    pickDate,
    canMoveTo,
    isPending: reschedule.isPending,
    stepPending,
    dateField: {
      open: !!editing,
      onOpenChange: (open: boolean) => setEditing(open ? current : null),
      value: task.date,
      repeat: task.repeat,
      skip,
      onChange: pickDate,
      disabled: reschedule.isPending || stepPending,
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
  const stepPending = usePendingStep(task) !== null;
  const [activated, setActivated] = useState(withLabel);
  const trigger = (
    <button
      type="button"
      disabled={stepPending}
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
  const { pickDate, canMoveTo, isPending, stepPending, dateField } =
    useTaskSchedule(task, today);
  const busy = isPending || stepPending;
  const tomorrow = addDays(today, 1);
  const todayAllowed = canMoveTo(today);
  const tomorrowAllowed = canMoveTo(tomorrow);

  return (
    <fieldset
      aria-label={`快速安排：${task.title}`}
      aria-busy={busy}
      disabled={busy}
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
        disabled={!todayAllowed}
        title={todayAllowed ? undefined : "下一次日期超出可用范围"}
        aria-label={todayAllowed ? undefined : "今天（下一次日期超出可用范围）"}
        onClick={() => pickDate(today)}
        className={`${actionClass} border-primary/20 bg-primary/10 text-primary hover:border-primary/40 hover:bg-primary/20`}
      >
        今天
      </button>
      <button
        type="button"
        disabled={!tomorrowAllowed}
        title={tomorrowAllowed ? undefined : "下一次日期超出可用范围"}
        aria-label={
          tomorrowAllowed ? undefined : "明天（下一次日期超出可用范围）"
        }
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
