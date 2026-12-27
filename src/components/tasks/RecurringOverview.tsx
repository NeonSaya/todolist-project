import { Button } from "@/components/ui/button";
import { repeatDates } from "@/lib/repeat";
import { formatWeekRange } from "@/lib/taskSchedule";
import { PRIORITY_META, addDays, formatDayHeading } from "@/lib/tasks";
import { Priority, type Task } from "@/types";
import { Plus, Repeat } from "lucide-react";
import { type KeyboardEvent, useId, useMemo, useRef, useState } from "react";
import {
  type RecurringDayBucket,
  RecurringDayDetail,
} from "./RecurringDayDetail";
import { DAY_TILE, ScheduleDay } from "./ScheduleDay";

export interface RecurringOverviewProps {
  tasks: Task[];
  today: string;
  onEdit: (task: Task) => void;
  onFocusAdd: () => void;
}

const fullDay = (day: string) => `${day.slice(0, 4)}年${formatDayHeading(day)}`;
const PIPS = ["a", "b", "c"] as const;
function buildSchedule(tasks: Task[], days: string[], today: string) {
  const windowEnd = days[6];
  const map = new Map<string, RecurringDayBucket>(
    days.map((day) => [
      day,
      { day, scheduled: [], projected: [], highScheduled: 0 },
    ]),
  );
  let overdueCount = 0;

  for (const task of tasks) {
    if (!task.date) continue;
    if (task.date < today) overdueCount += 1;
    else if (task.date <= windowEnd) {
      const b = map.get(task.date);
      if (b) {
        b.scheduled.push(task);
        if (task.priority === Priority.high) b.highScheduled += 1;
      }
    }
    if (!task.repeat || task.date >= windowEnd) continue;
    for (const nextDate of repeatDates(task.repeat, task.date, today, 6)) {
      if (nextDate > windowEnd) break;
      map.get(nextDate)?.projected.push(task);
    }
  }

  const buckets = days.map((day) => {
    const b = map.get(day)!;
    b.projected.sort(
      (a, c) => PRIORITY_META[a.priority].rank - PRIORITY_META[c.priority].rank,
    );
    return b;
  });
  return {
    buckets,
    overdueCount,
    hasAny: buckets.some((b) => b.scheduled.length || b.projected.length),
  };
}

function EmptyState({ onFocusAdd }: { onFocusAdd: () => void }) {
  return (
    <section
      aria-label="重复任务"
      data-ocid="tasks.recurring.overview"
      className="relative overflow-hidden rounded-2xl border border-primary/20 bg-card shadow-card transition-theme motion-safe:animate-fade-up"
    >
      <div className="relative flex flex-col gap-4 bg-accent/35 p-[min(1rem,5vw)] transition-theme sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <span
          className="absolute inset-y-4 left-0 w-[3px] rounded-r-full bg-primary/60"
          aria-hidden="true"
        />
        <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
          <div
            aria-hidden="true"
            className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary max-[16rem]:hidden sm:size-14"
          >
            <svg viewBox="0 0 56 56" fill="none" className="size-9 sm:size-10">
              <title>拾序循环图形</title>
              <circle
                cx="28"
                cy="28"
                r="21"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeDasharray="3.5 3.5"
                opacity="0.34"
              />
              <path
                d="M14 14A21 21 0 0 1 46.5 18"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <circle cx="46.5" cy="18" r="2.8" fill="currentColor" />
              <path
                d="M15 36h8v-7h8v-7h9"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold leading-snug text-foreground sm:text-xl">
              还没有重复任务
            </h2>
            <p className="mt-1 max-w-md text-[13px] leading-relaxed text-muted-foreground sm:text-sm">
              把每天、每周或每月要做的事记在这里，完成本次后会自动安排下一次。
            </p>
          </div>
        </div>
        <Button
          type="button"
          onClick={onFocusAdd}
          data-ocid="tasks.recurring.start"
          className="h-auto min-h-9 w-fit max-w-full shrink-0 whitespace-normal rounded-lg px-3.5 text-sm font-semibold shadow-xs transition-smooth hover:-translate-y-px hover:shadow-subtle active:translate-y-0 motion-safe:active:scale-[0.98] max-[16rem]:w-full"
        >
          <Plus className="size-4 max-[12rem]:hidden" aria-hidden />
          新建重复任务
        </Button>
      </div>
    </section>
  );
}

function CadenceIndicator({
  scheduled,
  projected,
  highScheduled,
  selected,
}: {
  scheduled: number;
  projected: number;
  highScheduled: number;
  selected: boolean;
}) {
  if (!scheduled && !projected) {
    return (
      <span className="flex h-4 items-center justify-center" aria-hidden="true">
        <span
          className={`size-1 rounded-full ${selected ? "bg-primary/40" : "bg-border"}`}
        />
      </span>
    );
  }
  const maxPips = scheduled && projected ? 2 : 3;
  const ring = `border-[1.5px] bg-transparent ${selected ? "border-primary" : "border-primary/75"}`;
  const counts = [
    scheduled > 0 && {
      key: "s",
      n: scheduled,
      dot: highScheduled ? "bg-priority-high" : "bg-primary",
      text: highScheduled
        ? "font-semibold text-priority-high"
        : selected
          ? "font-semibold text-primary"
          : "font-semibold text-foreground",
    },
    projected > 0 && {
      key: "p",
      n: projected,
      dot: ring,
      text: selected
        ? "font-medium text-primary"
        : "font-medium text-muted-foreground",
    },
  ].filter((x): x is { key: string; n: number; dot: string; text: string } =>
    Boolean(x),
  );

  return (
    <span className="flex h-4 items-center justify-center" aria-hidden="true">
      <span className="inline-flex items-center gap-1 lg:hidden">
        {scheduled > 0 && (
          <span className="inline-flex items-center gap-[2px]">
            {PIPS.slice(0, Math.min(scheduled, maxPips)).map((k, i) => (
              <span
                key={k}
                className={`size-[6px] rounded-full ${i < highScheduled ? "bg-priority-high" : "bg-primary"}`}
              />
            ))}
          </span>
        )}
        {projected > 0 && (
          <span className="inline-flex items-center gap-[2px]">
            {PIPS.slice(0, Math.min(projected, maxPips)).map((k) => (
              <span key={k} className={`size-[6px] rounded-full ${ring}`} />
            ))}
          </span>
        )}
      </span>
      <span className="hidden items-center gap-2 lg:inline-flex">
        {counts.map((c) => (
          <span key={c.key} className="inline-flex items-center gap-1">
            <span className={`size-[6px] shrink-0 rounded-full ${c.dot}`} />
            <span className={`tabular text-[11px] leading-none ${c.text}`}>
              {c.n}
            </span>
          </span>
        ))}
      </span>
    </span>
  );
}

const dayTileClass = (
  active: boolean,
  hasScheduled: boolean,
  projectedOnly: boolean,
) =>
  active
    ? "border-primary bg-accent text-accent-foreground shadow-xs"
    : hasScheduled
      ? "border-border bg-background text-foreground hover:border-primary/35 hover:bg-secondary hover:shadow-xs"
      : projectedOnly
        ? "border-dashed border-primary/35 bg-muted/50 text-foreground hover:border-primary/55 hover:bg-accent/35 hover:shadow-xs"
        : "border-border bg-card text-foreground hover:border-primary/30 hover:bg-secondary";

export function RecurringOverview({
  tasks,
  today,
  onEdit,
  onFocusAdd,
}: RecurringOverviewProps) {
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const detailId = useId();
  const dayRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(today, i)),
    [today],
  );
  const range = formatWeekRange(days, today);
  const { buckets, overdueCount, hasAny } = useMemo(
    () => buildSchedule(tasks, days, today),
    [tasks, days, today],
  );

  if (tasks.length === 0) return <EmptyState onFocusAdd={onFocusAdd} />;

  const tomorrow = days[1];
  const activeIndex = selectedDay ? days.indexOf(selectedDay) : -1;
  const activeBucket = activeIndex >= 0 ? buckets[activeIndex] : null;

  const onDayKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (e.key === "Escape" && activeBucket) {
      e.preventDefault();
      setSelectedDay(null);
      return;
    }
    const moves: Record<string, number> = {
      ArrowRight: (index + 1) % 7,
      ArrowLeft: (index + 6) % 7,
      Home: 0,
      End: 6,
    };
    if (e.key in moves) {
      e.preventDefault();
      dayRefs.current[moves[e.key]]?.focus();
    }
  };

  const closeDetail = () => {
    setSelectedDay(null);
    if (activeIndex >= 0) dayRefs.current[activeIndex]?.focus();
  };

  return (
    <section
      aria-label="未来 7 天重复安排"
      data-ocid="tasks.recurring.overview"
      className="surface-card p-2.5 transition-theme motion-safe:animate-fade-up sm:p-3 lg:p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-0.5">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <h2 className="inline-flex items-center gap-1.5 font-display text-sm font-semibold tracking-tight text-foreground">
            <Repeat className="size-3.5 shrink-0 text-primary" aria-hidden />
            未来 7 天
          </h2>
          {range.crossYear && (
            <span className="tabular text-xs font-medium text-muted-foreground sm:hidden">
              {range.compactStart} – {range.compactEnd}
            </span>
          )}
          <span
            className={`tabular text-xs font-medium text-muted-foreground ${range.crossYear ? "hidden sm:inline" : "inline"}`}
          >
            {range.full}
          </span>
        </div>
        <div
          aria-hidden="true"
          className="flex items-center gap-x-3 text-[11px]"
        >
          <span className="inline-flex items-center gap-1.5 font-medium text-secondary-foreground">
            <span className="size-[7px] rounded-full bg-primary" />
            已安排
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-muted-foreground">
            <span className="size-[7px] rounded-full border-[1.5px] border-primary/80 bg-transparent" />
            预计
          </span>
        </div>
      </div>

      <span aria-live="polite" aria-atomic="true" className="sr-only">
        {activeBucket
          ? `已展开 ${fullDay(activeBucket.day)}，已安排 ${activeBucket.scheduled.length} 项，预计 ${activeBucket.projected.length} 项`
          : ""}
      </span>

      <div className="mt-2.5 grid grid-cols-7 gap-1 max-[18rem]:grid-cols-4 max-[18rem]:gap-1.5 sm:gap-1.5 lg:gap-2">
        {buckets.map((bucket, index) => {
          const { day, scheduled, projected, highScheduled } = bucket;

          const isToday = day === today;
          const isTomorrow = day === tomorrow;

          const active = activeBucket?.day === day;
          const hasScheduled = scheduled.length > 0;
          const projectedOnly = !hasScheduled && projected.length > 0;
          const rel = isToday ? "（今天）" : isTomorrow ? "（明天）" : "";
          const ariaLabel = [
            `${fullDay(day)}${rel}`,
            `已安排 ${scheduled.length} 项`,
            `预计 ${projected.length} 项`,
            highScheduled > 0 ? `含 ${highScheduled} 项高优先` : null,
          ]
            .filter(Boolean)
            .join("，");

          return (
            <button
              key={day}
              ref={(el) => {
                dayRefs.current[index] = el;
              }}
              type="button"
              data-ocid={`tasks.recurring.day.${index + 1}`}
              aria-pressed={active}
              aria-expanded={active}
              aria-controls={active ? detailId : undefined}
              aria-label={ariaLabel}
              onClick={() => setSelectedDay(active ? null : day)}
              onKeyDown={(e) => onDayKeyDown(e, index)}
              className={`${DAY_TILE} ${dayTileClass(active, hasScheduled, projectedOnly)}`}
            >
              <ScheduleDay
                day={day}
                today={today}
                tomorrow={tomorrow}
                active={active}
                hasTasks={hasScheduled || projectedOnly}
              >
                <CadenceIndicator
                  scheduled={scheduled.length}
                  projected={projected.length}
                  highScheduled={highScheduled}
                  selected={active}
                />
              </ScheduleDay>
            </button>
          );
        })}
      </div>

      {!activeBucket && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-0.5 text-[11px] leading-relaxed text-muted-foreground">
          <p className="min-w-0">
            {hasAny
              ? "每次完成后，只生成下一次待办。"
              : "这 7 天没有重复任务。"}
          </p>
          {overdueCount > 0 && (
            <span className="pill-date-overdue tabular shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium leading-none">
              另有 {overdueCount} 项已逾期
            </span>
          )}
        </div>
      )}

      {activeBucket && (
        <RecurringDayDetail
          id={detailId}
          bucket={activeBucket}
          today={today}
          tomorrow={tomorrow}
          onEdit={onEdit}
          onClose={closeDetail}
        />
      )}
    </section>
  );
}
