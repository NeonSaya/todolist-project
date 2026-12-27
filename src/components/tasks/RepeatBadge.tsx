import { REPEAT_LABELS, repeatLabel } from "@/lib/repeat";
import { parseLocalDate } from "@/lib/tasks";
import type { RepeatRule } from "@/types";
import { Repeat } from "lucide-react";

interface RepeatBadgeProps {
  repeat?: RepeatRule | null;
  date?: string | null;
  done?: boolean;
  compact?: boolean;
  className?: string;
}

/** Human-readable repeat label with safe fallback when date is missing or invalid. */
export function formatRepeatText(
  repeat: RepeatRule,
  date?: string | null,
): string {
  if (date && parseLocalDate(date)) {
    const label = repeatLabel(repeat, date).trim();
    if (label) return label;
  }
  return REPEAT_LABELS[repeat.frequency] ?? "重复";
}

/** Shared jade repeat indicator used across task rows, spotlight, picker, search and dialogs. */
export function RepeatBadge({
  repeat,
  date,
  done = false,
  compact = false,
  className = "",
}: RepeatBadgeProps) {
  if (!repeat) return null;
  const label = formatRepeatText(repeat, date);

  return (
    <span
      title={`重复：${label}`}
      className={`inline-flex max-w-full items-center rounded-full leading-none transition-smooth ${
        compact
          ? "min-h-[1.125rem] gap-1 px-1.5 py-0.5 text-[0.625rem]"
          : "min-h-[1.1875rem] gap-1 px-2 py-0.5 text-[0.6875rem]"
      } ${
        done
          ? "pill-date-neutral font-medium opacity-75"
          : "bg-primary/10 font-medium text-primary ring-1 ring-inset ring-primary/20 dark:bg-primary/15 dark:ring-primary/25"
      } ${className}`}
    >
      <Repeat
        className={compact ? "size-2.5 shrink-0" : "size-3 shrink-0"}
        strokeWidth={2.25}
        aria-hidden
      />
      <span className="sr-only">重复：</span>
      <span className="min-w-0 truncate">{label}</span>
    </span>
  );
}
