import { cn } from "@/lib/utils";
import { TASK_STEP_MAX_LENGTH, type TaskStep } from "@/types";
import { Check, ChevronDown, ChevronUp, Plus, X } from "lucide-react";
import type { ClipboardEvent, KeyboardEvent } from "react";

interface StepEditorRowProps {
  index: number;
  step: TaskStep;
  count: number;
  ocid: string;
  onTitleChange: (title: string) => void;
  onToggleComplete: () => void;
  onMove: (direction: -1 | 1) => void;
  onDelete: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  onPaste: (event: ClipboardEvent<HTMLTextAreaElement>) => void;
}

const iconButton =
  "focus-ring inline-flex h-[min(2.25rem,40px)] w-[min(2rem,40px)] shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-smooth hover:bg-secondary hover:text-foreground disabled:pointer-events-none disabled:opacity-30 motion-safe:active:scale-90 xs:w-9 md:size-8";
const icon = "size-[min(1rem,22px)]";

export function StepEditorRow({
  index,
  step,
  count,
  ocid,
  onTitleChange,
  onToggleComplete,
  onMove,
  onDelete,
  onKeyDown,
  onPaste,
}: StepEditorRowProps) {
  const num = index + 1;
  const isDraft = index === count;
  const label = step.title.trim() || `第 ${num} 步`;
  const placeholder = isDraft
    ? count === 0
      ? "添加步骤，支持多行粘贴"
      : "添加下一步…"
    : "输入步骤内容";
  return (
    <li
      className={cn(
        "group/step flex min-w-0 flex-wrap items-start rounded-lg border transition-colors",
        isDraft
          ? "border-dashed border-input hover:border-primary/40 focus-within:border-primary/50"
          : "border-transparent hover:bg-muted focus-within:bg-muted",
      )}
    >
      <div className="flex min-w-[min(100%,8rem)] flex-1 items-start">
        {isDraft ? (
          <span className={cn(iconButton, "text-primary")} aria-hidden>
            <Plus className={icon} strokeWidth={2.25} />
          </span>
        ) : (
          <button
            type="button"
            data-ocid={`${ocid}.checkbox.${num}`}
            aria-pressed={step.completed}
            aria-label={`${step.completed ? "标记步骤未完成" : "标记步骤完成"}：${label}`}
            onClick={onToggleComplete}
            className={iconButton}
          >
            <span
              className={cn(
                icon,
                "inline-flex items-center justify-center rounded-[5px] border transition-smooth",
                step.completed
                  ? "border-success bg-success text-success-foreground motion-safe:animate-check-pop"
                  : "border-primary/50 bg-card group-hover/step:border-primary",
              )}
            >
              {step.completed && (
                <Check className="size-3" strokeWidth={3} aria-hidden />
              )}
            </span>
          </button>
        )}
        <div className="min-w-0 flex-1">
          <div className="step-text" data-text={step.title || placeholder}>
            <textarea
              rows={1}
              name={`step-${index}`}
              data-task-step={index}
              data-ocid={`${ocid}.input.${num}`}
              value={step.title}
              maxLength={TASK_STEP_MAX_LENGTH}
              autoComplete="off"
              enterKeyHint="next"
              aria-label={isDraft ? `添加第 ${num} 步` : `第 ${num} 步`}
              aria-keyshortcuts={
                isDraft ? undefined : "Alt+ArrowUp Alt+ArrowDown"
              }
              placeholder={placeholder}
              onChange={(event) =>
                onTitleChange(
                  event.target.value.replace(/[\r\n\u2028\u2029]/g, " "),
                )
              }
              onKeyDown={onKeyDown}
              onPaste={onPaste}
              className={cn(
                "focus-ring resize-none rounded-md bg-transparent transition-colors placeholder:text-muted-foreground focus:bg-background",
                step.completed
                  ? "text-muted-foreground line-through"
                  : "text-foreground",
              )}
            />
          </div>
          {step.title.length >= TASK_STEP_MAX_LENGTH - 20 && (
            <div className="tabular px-1 pb-1 text-right text-xs text-muted-foreground">
              {step.title.length}/{TASK_STEP_MAX_LENGTH}
            </div>
          )}
        </div>
      </div>
      {!isDraft && (
        <div className="ml-auto flex flex-wrap justify-end md:opacity-60 md:transition-opacity md:group-hover/step:opacity-100 md:group-focus-within/step:opacity-100">
          <button
            type="button"
            name={`up-${index}`}
            data-ocid={`${ocid}.move_up.${num}`}
            disabled={index === 0}
            aria-label={`上移步骤：${label}`}
            title="上移 (Alt+↑)"
            onClick={() => onMove(-1)}
            className={iconButton}
          >
            <ChevronUp className={icon} aria-hidden />
          </button>
          <button
            type="button"
            name={`down-${index}`}
            data-ocid={`${ocid}.move_down.${num}`}
            disabled={index === count - 1}
            aria-label={`下移步骤：${label}`}
            title="下移 (Alt+↓)"
            onClick={() => onMove(1)}
            className={iconButton}
          >
            <ChevronDown className={icon} aria-hidden />
          </button>
          <button
            type="button"
            data-ocid={`${ocid}.delete_button.${num}`}
            aria-label={`删除步骤：${label}`}
            title="删除步骤"
            onClick={onDelete}
            className={cn(
              iconButton,
              "hover:bg-destructive/10 hover:text-destructive",
            )}
          >
            <X className={icon} aria-hidden />
          </button>
        </div>
      )}
    </li>
  );
}
