import { PRIORITY_META, datePillClass, formatDateChip } from "@/lib/tasks";
import type { Task } from "@/types";
import { RepeatBadge } from "./RepeatBadge";
import { PRIORITY_STYLE } from "./priorityStyles";

interface SpotlightMetaProps {
  task: Pick<Task, "priority" | "date" | "repeat">;
  today: string;
  done?: boolean;
  compact?: boolean;
}

/** Shared priority, due-date and repeat pills for the spotlight card and picker. */
export function SpotlightMeta({
  task,
  today,
  done = false,
  compact = false,
}: SpotlightMetaProps) {
  const overdue = !!task.date && task.date < today && !done;
  const pillBase = `inline-flex items-center rounded-full font-semibold leading-none ${
    compact ? "h-[18px] px-1.5 text-[10px]" : "h-5 px-2 text-[11px]"
  }`;

  return (
    <>
      <span
        className={`${pillBase} ${
          done ? "pill-date-neutral" : PRIORITY_STYLE[task.priority].pill
        }`}
      >
        {PRIORITY_META[task.priority].label}优先
      </span>
      {task.date && (
        <span
          className={`tabular ${pillBase} ${datePillClass(task.date, today, done)}`}
        >
          {overdue && "逾期 · "}
          {formatDateChip(task.date, today)}
        </span>
      )}
      <RepeatBadge
        repeat={task.repeat}
        date={task.date}
        done={done}
        compact={compact}
        className={compact ? "font-semibold" : "min-h-5 font-semibold"}
      />
    </>
  );
}
