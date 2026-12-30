import { repeatLabel } from "@/lib/repeat";
import {
  PRIORITY_META,
  dateTextClass,
  formatDateChip,
  formatDayHeading,
} from "@/lib/tasks";
import { Priority, type Task } from "@/types";
import { ChevronRight, Repeat, X } from "lucide-react";
import { PRIORITY_STYLE } from "./priorityStyles";

export interface RecurringDayBucket {
  day: string;
  scheduled: Task[];
  projected: Task[];
  highScheduled: number;
}

interface RecurringDayDetailProps {
  id: string;
  bucket: RecurringDayBucket;
  today: string;
  tomorrow: string;
  onEdit: (task: Task) => void;
  onClose: () => void;
}

export function RecurringDetailRow({
  task,
  projected,
  heading,
  today,
  onEdit,
}: {
  task: Task;
  projected: boolean;
  heading: string;
  today: string;
  onEdit: (task: Task) => void;
}) {
  const style = PRIORITY_STYLE[task.priority];
  const cadence =
    task.repeat && task.date ? repeatLabel(task.repeat, task.date) : null;
  const overdue = projected && !!task.date && task.date < today;
  const current =
    projected && task.date
      ? `${overdue ? "当前逾期 · " : "当前："}${formatDateChip(task.date, today)}`
      : null;
  const ariaLabel = projected
    ? `编辑当前任务：${task.title}（预计 ${heading}，完成本次后才安排下一次${current ? `，${current}` : ""}${cadence ? `，${cadence}` : ""}）`
    : `编辑当前任务：${task.title}，已安排在 ${heading}${cadence ? `，${cadence}` : ""}`;

  return (
    <li>
      <button
        type="button"
        onClick={() => onEdit(task)}
        aria-label={ariaLabel}
        className={`focus-ring group/row flex min-h-10 w-full min-w-0 items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-smooth motion-safe:active:scale-[0.99] ${
          projected
            ? "border-dashed border-input bg-muted/50 hover:border-primary/45 hover:bg-accent/35"
            : "border-border bg-background hover:border-primary/35 hover:bg-secondary/60"
        }`}
      >
        {projected ? (
          <Repeat className="size-3.5 shrink-0 text-primary/75" aria-hidden />
        ) : (
          <span
            className={`size-2 shrink-0 rounded-full ${style.dot}`}
            aria-hidden="true"
          />
        )}
        <span className="min-w-0 flex-1">
          <span
            className={`line-clamp-2 break-words [overflow-wrap:anywhere] text-sm leading-snug text-foreground transition-colors group-hover/row:text-primary ${
              projected ? "font-medium" : "font-semibold"
            }`}
          >
            {task.title}
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] leading-none text-muted-foreground">
            {!projected && (
              <span
                className={`inline-flex items-center rounded-full px-1.5 py-0.5 leading-none ${style.pill} ${
                  task.priority === Priority.high
                    ? "font-semibold"
                    : "font-medium"
                }`}
              >
                {PRIORITY_META[task.priority].label}
              </span>
            )}
            {cadence && (
              <span className="inline-flex items-center gap-1 font-medium text-secondary-foreground">
                {!projected && (
                  <Repeat
                    className="size-2.5 shrink-0 text-primary"
                    aria-hidden
                  />
                )}
                {cadence}
              </span>
            )}
            {current && (
              <span
                className={`tabular ${
                  overdue
                    ? "font-medium text-date-overdue"
                    : dateTextClass(task.date, today)
                }`}
              >
                {current}
              </span>
            )}
          </span>
        </span>
        <ChevronRight
          className="size-4 shrink-0 text-muted-foreground transition-transform group-hover/row:text-primary motion-safe:group-hover/row:translate-x-0.5"
          aria-hidden
        />
      </button>
    </li>
  );
}

export function RecurringDayDetail({
  id,
  bucket,
  today,
  tomorrow,
  onEdit,
  onClose,
}: RecurringDayDetailProps) {
  const { day, scheduled, projected } = bucket;
  const heading = formatDayHeading(day, today);
  const sections = [
    {
      projected: false,
      title: "已安排",
      dot: "bg-primary",
      hint: null,
      items: scheduled,
    },
    {
      projected: true,
      title: "预计",
      dot: "border-[1.5px] border-primary/80 bg-transparent",
      hint: "完成本次后才安排下一次",
      items: projected,
    },
  ].filter((s) => s.items.length > 0);

  return (
    <div
      id={id}
      data-ocid="tasks.recurring.detail"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose();
        }
      }}
      className="mt-2.5 border-t border-border pt-2.5 motion-safe:animate-fade-up sm:mt-3 sm:pt-3"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 pt-0.5">
          <h3 className="font-display text-sm font-semibold tracking-tight text-foreground">
            {heading}
          </h3>
          {day === today && (
            <span className="pill-date-today shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold leading-none">
              今天
            </span>
          )}
          {day === tomorrow && (
            <span className="pill-date-tomorrow shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold leading-none">
              明天
            </span>
          )}
          {sections.length > 0 && (
            <span className="tabular text-xs font-medium text-muted-foreground">
              {sections.map((s) => `${s.title} ${s.items.length}`).join(" · ")}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="收起当天明细"
          className="focus-ring inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-muted-foreground transition-smooth hover:bg-secondary hover:text-foreground motion-safe:active:scale-95"
        >
          <span className="hidden xs:inline">收起</span>
          <X className="size-3.5" aria-hidden />
        </button>
      </div>

      {sections.length === 0 ? (
        <p className="mt-2 rounded-xl border border-dashed border-border bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground">
          这一天没有已安排或预计的重复任务。
        </p>
      ) : (
        <div className="mt-2.5 space-y-3">
          {sections.map((s) => (
            <div key={s.title} className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 px-0.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <span
                    className={`size-2 shrink-0 rounded-full ${s.dot}`}
                    aria-hidden="true"
                  />
                  {s.title}
                </span>
                {s.hint && (
                  <span className="text-[11px] text-muted-foreground">
                    {s.hint}
                  </span>
                )}
              </div>
              <ul className="space-y-1.5">
                {s.items.map((task) => (
                  <RecurringDetailRow
                    key={task.id.toString()}
                    task={task}
                    projected={s.projected}
                    heading={heading}
                    today={today}
                    onEdit={onEdit}
                  />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
