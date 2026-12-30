import { Button } from "@/components/ui/button";
import { stepProgress } from "@/lib/taskSteps";
import { PRIORITY_META, type TaskMatch } from "@/lib/tasks";
import type { Task } from "@/types";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Check, Inbox, ListChecks, Minus } from "lucide-react";
import { StepProgress } from "./TaskSteps";
import { PRIORITY_STYLE } from "./priorityStyles";

export function CheckMark({ state }: { state: boolean | "indeterminate" }) {
  return (
    <span
      aria-hidden
      className={`inline-flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-smooth ${
        state === false
          ? "border-input bg-card"
          : "border-primary bg-primary text-primary-foreground"
      }`}
    >
      <CheckboxPrimitive.Indicator className="flex items-center justify-center text-current">
        {state === "indeterminate" ? (
          <Minus className="size-[13px]" strokeWidth={3} />
        ) : (
          <Check className="size-[13px]" strokeWidth={3} />
        )}
      </CheckboxPrimitive.Indicator>
    </span>
  );
}

export function InboxPlanResults({
  empty,
  visibleMatches,
  selected,
  busy,
  onToggle,
  onClearSearch,
}: {
  empty: boolean;
  visibleMatches: readonly TaskMatch[];
  selected: ReadonlyMap<Task["id"], Task>;
  busy: boolean;
  onToggle: (task: Task) => void;
  onClearSearch: () => void;
}) {
  return (
    <div
      data-ocid="tasks.calendar.plan.results"
      className="relative min-h-[120px] flex-1 overflow-y-auto overscroll-contain px-[12px] py-[8px] sm:px-[18px] sm:py-[10px]"
    >
      {empty ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-input bg-card px-4 py-8 text-center">
          <span
            aria-hidden
            className="pill-date-today flex size-12 items-center justify-center rounded-2xl border border-border shadow-xs"
          >
            <Inbox className="size-5" />
          </span>
          <h3 className="mt-3 font-display text-base font-semibold text-foreground">
            待安排里暂无任务
          </h3>
          <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
            没有未设日期的待办，先记下想法再来排期。
          </p>
        </div>
      ) : visibleMatches.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-input bg-card px-4 py-8 text-center">
          <p className="text-sm font-semibold text-foreground">
            没有找到匹配的任务
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            试试其他关键词，或清空搜索查看全部待安排任务。
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClearSearch}
            className="mt-3 rounded-lg"
          >
            清空搜索
          </Button>
        </div>
      ) : (
        <ul aria-label="待安排任务" className="space-y-2">
          {visibleMatches.map(({ task, stepIndex }, index) => {
            const checked = selected.has(task.id);
            const meta = PRIORITY_META[task.priority];
            const style = PRIORITY_STYLE[task.priority];
            const progress = task.steps?.length
              ? stepProgress(task.steps)
              : null;
            const matchedStepTitle =
              stepIndex !== undefined
                ? task.steps?.[stepIndex]?.title
                : undefined;

            return (
              <li key={task.id.toString()}>
                <CheckboxPrimitive.Root
                  data-ocid={`tasks.calendar.plan.item.${index + 1}`}
                  checked={checked}
                  disabled={busy}
                  onCheckedChange={() => onToggle(task)}
                  className={`focus-ring flex min-h-[40px] w-full min-w-0 items-start gap-[8px] rounded-xl border px-[10px] py-[8px] text-left transition-smooth disabled:pointer-events-none disabled:opacity-60 sm:gap-[10px] sm:px-[12px] sm:py-[10px] ${
                    checked
                      ? "border-primary/45 bg-accent/60 shadow-xs"
                      : "border-border bg-card hover:border-primary/30 hover:bg-secondary"
                  }`}
                >
                  <span className="mt-[2px] shrink-0">
                    <CheckMark state={checked} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="min-w-0 max-w-full break-words text-sm font-semibold leading-snug text-foreground [overflow-wrap:anywhere]">
                      {task.title}
                    </span>
                    <span className="inline-flex max-w-full flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none ${style.pill}`}
                      >
                        <span className="sr-only">优先级：</span>
                        {meta.label}
                      </span>
                      {progress && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium leading-none text-muted-foreground">
                          <ListChecks
                            className="size-[12px] shrink-0"
                            aria-hidden
                          />
                          <StepProgress
                            done={progress.done}
                            total={progress.total}
                          />
                        </span>
                      )}
                    </span>
                    {(matchedStepTitle || task.note) && (
                      <span className="line-clamp-1 min-w-0 basis-full text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
                        {matchedStepTitle
                          ? `第 ${stepIndex! + 1} 步 · ${matchedStepTitle}`
                          : task.note}
                      </span>
                    )}
                  </span>
                </CheckboxPrimitive.Root>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
