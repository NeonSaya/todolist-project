import { useTaskStep } from "@/hooks/useTaskStep";
import { stepProgress } from "@/lib/taskSteps";
import type { Task, TaskStep } from "@/types";
import { Check, ChevronDown, Loader2 } from "lucide-react";
import { useId } from "react";

export function StepProgress({
  done,
  total,
}: Pick<ReturnType<typeof stepProgress>, "done" | "total">) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5">
      <span className="sr-only">
        已完成 {done} 个步骤，共 {total} 个
      </span>
      <span aria-hidden className="tabular whitespace-nowrap font-semibold">
        {done}/{total}
      </span>
      <span
        aria-hidden
        className="h-[3px] w-6 overflow-hidden rounded-full bg-border"
      >
        <span
          className={`block h-full rounded-full transition-smooth ${
            done === total ? "bg-success" : "bg-primary"
          }`}
          style={{ width: `${(done / total) * 100}%` }}
        />
      </span>
    </span>
  );
}

export function StepFeedback({ error, ocid }: { error: string; ocid: string }) {
  return (
    <div aria-live="polite">
      {error && (
        <p
          data-ocid={ocid}
          className="rounded-lg bg-overdue-soft px-2 py-1.5 text-xs leading-relaxed text-date-overdue [overflow-wrap:anywhere]"
        >
          步骤更新失败：{error}
        </p>
      )}
    </div>
  );
}

function StepMark({
  checked,
  pending = false,
}: { checked: boolean; pending?: boolean }) {
  return (
    <span
      aria-hidden
      className={`mt-px inline-flex size-4 shrink-0 items-center justify-center rounded-[5px] border transition-smooth ${
        checked
          ? "border-success bg-success text-success-foreground"
          : "border-primary/50 bg-card text-primary"
      }`}
    >
      {pending ? (
        <Loader2 className="size-3 motion-safe:animate-spin" />
      ) : (
        checked && <Check className="size-3" strokeWidth={3} />
      )}
    </span>
  );
}

const rowClass =
  "flex min-h-10 w-full min-w-0 items-start gap-2 rounded-lg px-2 py-2 text-left text-[13px] leading-snug md:min-h-8 md:py-1.5";

function StepLabel({ step, pending }: { step: TaskStep; pending?: boolean }) {
  return (
    <>
      <StepMark checked={step.completed} pending={pending} />
      <span
        className={`min-w-0 [overflow-wrap:anywhere] ${
          step.completed
            ? "text-muted-foreground line-through"
            : "text-foreground"
        }`}
      >
        {step.title}
      </span>
    </>
  );
}

export function StepHistory({ steps }: { steps: TaskStep[] }) {
  return (
    <ul aria-label="任务步骤" className="space-y-0.5">
      {steps.map((step, i) => (
        <li
          key={`${i + 1}.${step.title}`}
          tabIndex={-1}
          data-task-step={i}
          className={`focus-ring focus:bg-accent ${rowClass}`}
        >
          <span className="sr-only">
            {step.completed ? "已完成：" : "未完成："}
          </span>
          <StepLabel step={step} />
        </li>
      ))}
    </ul>
  );
}

export function StepList({
  task,
  steps,
  index,
  blocked,
}: {
  task: Task;
  steps: TaskStep[];
  index: number;
  blocked: boolean;
}) {
  const { pendingIndex, error, setCompleted } = useTaskStep(task, blocked);
  const busy = pendingIndex !== null;

  return (
    <>
      <ul aria-label="任务步骤" className="space-y-0.5">
        {steps.map((step, stepIndex) => {
          const position = stepIndex + 1;
          return (
            // Step position is the persisted identity, including repeated titles.
            <li key={position}>
              <div className="relative">
                <input
                  type="checkbox"
                  checked={step.completed}
                  aria-disabled={busy || blocked}
                  aria-label={`步骤 ${position}：${step.title}`}
                  data-ocid={`tasks.steps.checkbox.${index}.${position}`}
                  onClick={(event) => {
                    if (busy || blocked) event.preventDefault();
                  }}
                  onChange={(event) =>
                    void setCompleted(stepIndex, event.currentTarget.checked)
                  }
                  className="peer absolute inset-0 size-full cursor-pointer opacity-0 aria-disabled:cursor-wait"
                />
                <span
                  className={`${rowClass} transition-smooth peer-hover:bg-secondary peer-focus-visible:ring-2 peer-focus-visible:ring-ring/60 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background`}
                >
                  <StepLabel step={step} pending={pendingIndex === stepIndex} />
                </span>
              </div>
            </li>
          );
        })}
      </ul>
      <StepFeedback error={error} ocid={`tasks.steps.error_state.${index}`} />
    </>
  );
}

export function StepToggle({
  task,
  index,
  steps,
  panelId,
  expanded,
  onToggle,
}: {
  task: Task;
  index: number;
  steps: TaskStep[];
  panelId: string;
  expanded: boolean;
  onToggle: () => void;
}) {
  const { done, total } = stepProgress(steps);
  const progressId = useId();
  return (
    <button
      type="button"
      aria-label={`步骤进度：${task.title}`}
      aria-describedby={progressId}
      aria-expanded={expanded}
      aria-controls={expanded ? panelId : undefined}
      data-ocid={`tasks.steps.toggle_button.${index}`}
      onClick={onToggle}
      className={`focus-ring inline-flex min-h-8 max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-lg px-2 text-xs font-medium transition-smooth hover:bg-accent hover:text-primary md:min-h-6 ${
        expanded
          ? "bg-accent text-accent-foreground"
          : "bg-muted text-muted-foreground"
      }`}
    >
      步骤
      <span id={progressId}>
        <StepProgress done={done} total={total} />
      </span>
      <ChevronDown
        aria-hidden
        className={`size-3.5 shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`}
      />
    </button>
  );
}
