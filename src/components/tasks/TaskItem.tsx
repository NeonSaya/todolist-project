import { useTaskCompletion } from "@/hooks/useTaskCompletion";
import { nextRepeatDate } from "@/lib/repeat";
import {
  PRIORITY_META,
  datePillClass,
  dateState,
  formatDateChip,
  formatWeekday,
  parseLocalDate,
} from "@/lib/tasks";
import { Priority, type RepeatRule, type Task } from "@/types";
import { ArrowRight, Check, NotebookPen, Pencil, Trash2 } from "lucide-react";
import { memo, useId, useState } from "react";
import { RepeatBadge } from "./RepeatBadge";
import { TaskDateAction, TaskScheduleActions } from "./TaskScheduleActions";
import { StepHistory, StepList, StepToggle } from "./TaskSteps";
import { PRIORITY_STYLE } from "./priorityStyles";

interface TaskItemProps {
  task: Task;
  index: number;
  today: string;
  showDate: boolean;
  showScheduleActions: boolean;
  canReschedule: boolean;
  recurringView?: boolean;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
}

const chip =
  "tabular inline-flex min-h-[1.1875rem] items-center gap-1 rounded-full py-0.5 text-[0.6875rem] leading-none transition-smooth";

function revealSteps(panel: HTMLDivElement | null) {
  if (!panel) return;
  // Keep a short checklist above the mobile bar. For long lists show the
  // start without scrolling the parent task off the screen.
  const target =
    panel.offsetHeight < window.innerHeight / 2
      ? panel
      : panel.querySelector("li");
  target?.scrollIntoView({ block: "nearest" });
}

function nextScheduleTitle({
  validDate,
  overdue,
  nextDate,
  nextLabel,
  repeat,
}: {
  validDate: string | null;
  overdue: boolean;
  nextDate: string | null;
  nextLabel: string;
  repeat: RepeatRule;
}): string {
  if (!validDate) return "请先设置日期，完成本次后才会自动生成下一次";
  if (!nextDate) return "下次日期超出范围，请先关闭重复再完成";
  if (overdue) {
    return `已逾期，完成本次后跳过错过周期，下次为 ${nextLabel}`;
  }
  const nextDay = Number(nextDate.slice(8));
  if (typeof repeat.anchorDay === "number" && nextDay < repeat.anchorDay) {
    return `完成本次后生成下一次 ${nextLabel}（当月不足 ${repeat.anchorDay} 日，顺调至月末）`;
  }
  return `完成本次后生成下一次：${nextLabel}`;
}

export const TaskItem = memo(function TaskItem({
  task,
  index,
  today,
  showDate,
  showScheduleActions,
  canReschedule,
  recurringView = false,
  onEdit,
  onDelete,
}: TaskItemProps) {
  const { done, isPending, stepPending, changeCompletion } =
    useTaskCompletion(task);
  const [stepsOpen, setStepsOpen] = useState(false);
  const panelId = useId();
  const meta = PRIORITY_META[task.priority];
  const style = PRIORITY_STYLE[task.priority];
  const repeat = task.repeat ?? null;
  const showRecurringDetail = Boolean(recurringView && repeat);
  const validDate = task.date && parseLocalDate(task.date) ? task.date : null;
  const state = dateState(task.date, today, done);
  const overdue = state === "overdue";
  const showDateChip =
    !showRecurringDetail && !!task.date && (showDate || overdue);
  const showQuickDateAction = canReschedule && !showScheduleActions && !done;
  const nextDate =
    showRecurringDetail && repeat && validDate && !done
      ? nextRepeatDate(repeat, validDate, today)
      : null;
  const nextWeekday = nextDate ? formatWeekday(nextDate) : "";
  const nextLabel = nextDate
    ? `${formatDateChip(nextDate, today)}${nextWeekday ? ` ${nextWeekday}` : ""}`
    : "";
  const scheduleTitle =
    showRecurringDetail && repeat && !done
      ? nextScheduleTitle({ validDate, overdue, nextDate, nextLabel, repeat })
      : undefined;

  return (
    <div
      className={`group relative grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2 gap-y-1.5 overflow-hidden rounded-xl border px-3 py-2.5 transition-smooth md:gap-x-3 md:px-3.5 ${
        showRecurringDetail
          ? "xs:grid-cols-[auto_minmax(0,1fr)_auto] xs:gap-y-2 lg:grid-cols-[auto_minmax(0,1fr)_auto_auto]"
          : "xs:grid-cols-[auto_minmax(0,1fr)_auto] xs:gap-y-2.5"
      } ${
        done
          ? "border-border bg-muted shadow-none"
          : "surface-card surface-card-hover"
      }`}
    >
      {overdue && (
        <span
          className="absolute inset-y-2.5 left-0 w-[3px] rounded-r-full bg-destructive"
          aria-hidden
        />
      )}

      <button
        type="button"
        data-ocid={`tasks.checkbox.${index}`}
        aria-pressed={done}
        aria-label={`${done ? "标记为未完成" : "标记为完成"}：${task.title}`}
        onClick={() => void changeCompletion(!done)}
        disabled={isPending || stepPending}
        className="focus-ring col-start-1 row-start-1 -my-[7px] -ml-1.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full transition-smooth motion-safe:active:scale-90"
      >
        <span
          className={`inline-flex size-[18px] items-center justify-center rounded-full border-2 transition-smooth ${
            done
              ? "border-success bg-success text-success-foreground motion-safe:animate-check-pop"
              : `${style.ring} group-hover:bg-secondary`
          }`}
        >
          {done && <Check className="size-3" strokeWidth={3.5} aria-hidden />}
        </span>
      </button>

      <div className="col-start-2 row-start-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <button
          type="button"
          onClick={() => onEdit(task)}
          data-ocid={`tasks.title_button.${index}`}
          className={`focus-ring -my-[5px] min-h-[32px] min-w-[24px] max-w-full rounded-md py-[5px] text-left text-[0.9375rem] font-semibold leading-snug text-foreground transition-smooth hover:text-primary md:my-0 md:min-h-0 md:py-0 ${
            task.note ? "basis-full xs:basis-auto" : ""
          }`}
        >
          <span
            className={`box-decoration-clone break-words [overflow-wrap:anywhere] bg-[linear-gradient(currentColor,currentColor)] bg-[length:0%_1.5px] bg-[position:0_55%] bg-no-repeat transition-colors duration-300 ${
              done
                ? "font-medium text-muted-foreground motion-safe:animate-strike motion-reduce:line-through"
                : ""
            }`}
          >
            {task.title}
          </span>
        </button>

        <span className="inline-flex max-w-full flex-wrap items-center gap-1.5">
          <span
            className={`${chip} px-1.5 ${
              done
                ? "pill-date-neutral font-medium opacity-75"
                : `${style.pill} ${
                    task.priority === Priority.high
                      ? "font-semibold"
                      : "font-medium"
                  }`
            }`}
          >
            <span className="sr-only">优先级：</span>
            {meta.label}
          </span>
          {showDateChip && task.date && (
            <span
              className={`${chip} px-2 ${
                done
                  ? "pill-date-neutral font-medium opacity-75"
                  : `${datePillClass(task.date, today, done)} ${
                      overdue ? "font-semibold" : "font-medium"
                    }`
              }`}
            >
              {overdue && "逾期 · "}
              {formatDateChip(task.date, today)}
            </span>
          )}
          {!showRecurringDetail && (
            <RepeatBadge repeat={repeat} date={task.date} done={done} />
          )}
          {!!task.steps?.length && (
            <StepToggle
              task={task}
              index={index}
              steps={task.steps}
              panelId={panelId}
              expanded={stepsOpen}
              onToggle={() => setStepsOpen(!stepsOpen)}
            />
          )}
        </span>

        {task.note && (
          <p className="flex min-w-0 flex-1 items-center gap-1 text-xs leading-relaxed text-muted-foreground xs:mt-0.5 xs:basis-full xs:gap-1.5">
            <NotebookPen className="size-3 shrink-0 opacity-75" aria-hidden />
            <span className="line-clamp-1 break-all">{task.note}</span>
          </p>
        )}
      </div>

      {showRecurringDetail && repeat && (
        <div
          title={scheduleTitle}
          className="col-start-2 row-start-2 flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 gap-y-1 xs:col-[2/-1] lg:col-span-1 lg:col-start-3 lg:row-start-1 lg:self-center lg:justify-end lg:pl-2"
        >
          <RepeatBadge repeat={repeat} date={task.date} done={done} />

          <span
            className={`${chip} px-2 ${
              done || !task.date
                ? "pill-date-neutral font-medium opacity-75"
                : `${datePillClass(task.date, today, done)} ${
                    overdue ? "font-semibold" : "font-medium"
                  }`
            }`}
          >
            <span className="sr-only">当前日期：</span>
            {overdue && "逾期 · "}
            {task.date ? formatDateChip(task.date, today) : "无日期"}
          </span>

          {nextDate ? (
            <span className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-x-1 gap-y-0.5 text-xs text-muted-foreground">
              <ArrowRight
                className="size-3 shrink-0 text-primary/70"
                aria-hidden
              />
              <span className="sr-only">下次：</span>
              <time
                dateTime={nextDate}
                className="tabular whitespace-nowrap font-medium text-foreground"
              >
                {formatDateChip(nextDate, today)}
              </time>
              {nextWeekday && (
                <span className="shrink-0 whitespace-nowrap text-[0.6875rem] text-muted-foreground">
                  {nextWeekday}
                </span>
              )}
            </span>
          ) : (
            !done && (
              <span className="text-[0.6875rem] text-muted-foreground">
                {!validDate ? "需先设日期" : "需先关闭重复再完成"}
              </span>
            )
          )}
        </div>
      )}

      <div
        className={`task-row-actions col-span-full ${
          showRecurringDetail
            ? "row-start-3 lg:col-start-4 lg:self-center"
            : "row-start-2"
        } -mb-1.5 -mr-1.5 -mt-1 flex max-w-full flex-wrap items-center justify-end transition-smooth xs:col-span-1 xs:col-start-3 xs:row-start-1 xs:-my-[7px] xs:flex-nowrap xs:justify-start md:-my-[5px] md:-mr-1`}
      >
        {showQuickDateAction && <TaskDateAction task={task} today={today} />}
        <button
          type="button"
          data-ocid={`tasks.edit_button.${index}`}
          aria-label={`编辑：${task.title}`}
          title="编辑"
          onClick={() => onEdit(task)}
          className="focus-ring inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-smooth hover:bg-secondary hover:text-primary motion-safe:active:scale-90 md:size-8"
        >
          <Pencil className="size-4 md:size-3.5" aria-hidden />
        </button>
        <span
          className="mx-0.5 hidden h-3.5 w-px shrink-0 bg-border xs:inline-block"
          aria-hidden
        />
        <button
          type="button"
          data-ocid={`tasks.delete_button.${index}`}
          aria-label={`删除：${task.title}`}
          title="删除"
          onClick={() => onDelete(task)}
          className="focus-ring ml-2 inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-smooth hover:bg-destructive/10 hover:text-destructive motion-safe:active:scale-90 xs:ml-0 md:size-8"
        >
          <Trash2 className="size-4 md:size-3.5" aria-hidden />
        </button>
      </div>

      {stepsOpen && !!task.steps?.length && (
        <div
          id={panelId}
          ref={revealSteps}
          data-ocid={`tasks.steps.panel.${index}`}
          className="col-span-full min-w-0 scroll-mb-[calc(96px+env(safe-area-inset-bottom))] border-t border-border pt-1.5 motion-safe:animate-fade-up xs:col-start-2 xs:col-end-[-1] md:scroll-mb-3 [&_li]:scroll-mb-24 md:[&_li]:scroll-mb-3"
        >
          {task.completed || done ? (
            <StepHistory steps={task.steps} />
          ) : (
            <StepList
              task={task}
              steps={task.steps}
              index={index}
              blocked={isPending}
            />
          )}
        </div>
      )}

      {showScheduleActions && !done && (
        <TaskScheduleActions task={task} today={today} />
      )}
    </div>
  );
});
