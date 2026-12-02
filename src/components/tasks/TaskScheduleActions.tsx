import { useRescheduleTask } from "@/hooks/useQueries";
import { addDays, formatDateChip } from "@/lib/tasks";
import type { Task } from "@/types";
import { CalendarClock, ChevronDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { DateField } from "./DateField";

const actionClass =
  "focus-ring inline-flex h-11 shrink-0 items-center justify-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition-smooth motion-safe:active:scale-95 disabled:opacity-50 md:h-9";
const neutralAction =
  "border-border bg-card text-foreground hover:border-primary/30 hover:bg-secondary hover:text-primary";

export function TaskScheduleActions({
  task,
  today,
}: { task: Task; today: string }) {
  const reschedule = useRescheduleTask();
  const tomorrow = addDays(today, 1);

  async function saveDate(
    date: string | null,
    expectedDate: string | null,
    undo = false,
  ) {
    if (date === expectedDate) return;
    try {
      const saved = await reschedule.mutateAsync({
        id: task.id,
        date,
        expectedDate,
      });
      if (undo) {
        toast.success("已撤销改期", { description: saved.title });
        return;
      }
      toast.success(
        date ? `已安排到${formatDateChip(date, today)}` : "已移入待安排",
        {
          description: saved.title,
          action: {
            label: "撤销",
            onClick: () => void saveDate(expectedDate, date, true),
          },
        },
      );
    } catch (error) {
      toast.error(undo ? "撤销失败" : "改期失败", {
        description: error instanceof Error ? error.message : "请稍后重试",
      });
    }
  }

  function pickDate(date: string | null) {
    if (!reschedule.isPending) void saveDate(date, task.date ?? null);
  }

  return (
    <fieldset
      aria-label={`快速安排：${task.title}`}
      aria-busy={reschedule.isPending}
      disabled={reschedule.isPending}
      className="col-span-full flex min-w-0 flex-wrap items-center gap-1.5 border-t border-border pt-2.5 md:ml-9"
    >
      <span className="mr-1 inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
        {reschedule.isPending ? (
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
        value={task.date ?? null}
        onChange={pickDate}
        today={today}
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
}
