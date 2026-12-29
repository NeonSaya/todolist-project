import { cleanStepDraft, parseStepLines, stepProgress } from "@/lib/taskSteps";
import {
  TASK_STEPS_MAX_COUNT,
  TASK_STEP_MAX_LENGTH,
  type TaskStep,
} from "@/types";
import {
  type ClipboardEvent,
  type KeyboardEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { StepEditorRow } from "./StepEditorRow";

interface StepEditorProps {
  value: TaskStep[];
  onChange: (steps: TaskStep[]) => void;
  ocid: string;
  disabled?: boolean;
  autoFocus?: boolean;
}

const emptyStep: TaskStep = { title: "", completed: false };
const fullMessage = `每项任务最多添加 ${TASK_STEPS_MAX_COUNT} 个步骤`;

export function StepEditor({
  value,
  onChange,
  ocid,
  disabled = false,
  autoFocus = false,
}: StepEditorProps) {
  const errorId = useId();
  const [error, setError] = useState<string | null>(null);
  const fieldset = useRef<HTMLFieldSetElement>(null);
  const focusAfterChange = useRef<string | null>(null);
  const focusOnOpen = useRef(autoFocus);
  const composing = useRef(false);
  const canAddMore = value.length < TASK_STEPS_MAX_COUNT;
  const rows = canAddMore ? [...value, emptyStep] : value;
  const { done, total } = stepProgress(cleanStepDraft(value));

  function focus(name: string) {
    const target = fieldset.current?.elements.namedItem(name);
    if (target instanceof HTMLElement) {
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }

  // Only focus on explicit expansion, or after the requested edit commits.
  useLayoutEffect(() => {
    if (disabled) return;
    if (focusOnOpen.current) {
      focusOnOpen.current = false;
      const blank = rows.findIndex((step) => !step.title.trim());
      focus(`step-${Math.max(0, blank)}`);
    } else if (focusAfterChange.current) {
      focus(focusAfterChange.current);
      focusAfterChange.current = null;
    }
  });

  function commit(next: TaskStep[], target?: string) {
    if (disabled) return;
    if (next.length > TASK_STEPS_MAX_COUNT) {
      setError(fullMessage);
      return;
    }
    setError(null);
    focusAfterChange.current = target ?? null;
    onChange(next);
  }

  function update(index: number, patch: Partial<TaskStep>) {
    const next = [...value];
    next[index] = { ...rows[index], ...patch };
    commit(next);
  }

  function move(index: number, direction: -1 | 1, keyboard = false) {
    const to = index + direction;
    if (!value[index] || !value[to]) return;
    const next = [...value];
    [next[index], next[to]] = [next[to], next[index]];
    // At an edge the current arrow becomes disabled. Keep an enabled target.
    const control =
      to === 0 || (direction > 0 && to < next.length - 1) ? "down" : "up";
    commit(next, `${keyboard ? "step" : control}-${to}`);
  }

  function remove(index: number) {
    const next = value.filter((_, i) => i !== index);
    const target = Math.max(0, Math.min(index, next.length - 1));
    commit(next, `step-${target}`);
  }

  function handleKey(index: number, event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.nativeEvent.isComposing ||
      composing.current ||
      event.nativeEvent.keyCode === 229
    ) {
      return;
    }
    if (
      event.altKey &&
      (event.key === "ArrowUp" || event.key === "ArrowDown")
    ) {
      event.preventDefault();
      move(index, event.key === "ArrowUp" ? -1 : 1, true);
      return;
    }
    if (event.key !== "Enter") return;
    event.preventDefault();
    if (event.ctrlKey || event.metaKey) {
      event.currentTarget.form?.requestSubmit();
      return;
    }
    if (!value[index]?.title.trim()) return;
    if (index + 1 >= TASK_STEPS_MAX_COUNT) {
      setError(fullMessage);
      return;
    }
    setError(null);
    const target = `step-${index + 1}`;
    if (!value[index + 1]?.title.trim()) {
      focus(target);
      return;
    }
    const next = [...value];
    next.splice(index + 1, 0, emptyStep);
    commit(next, target);
  }

  function handlePaste(
    index: number,
    event: ClipboardEvent<HTMLTextAreaElement>,
  ) {
    const text = event.clipboardData.getData("text/plain");
    if (!/[\r\n\u2028\u2029]/.test(text)) {
      // A native maxLength would truncate a pasted line without warning.
      const {
        value: current,
        selectionStart,
        selectionEnd,
      } = event.currentTarget;
      if (
        current.length - (selectionEnd - selectionStart) + text.length >
        TASK_STEP_MAX_LENGTH
      ) {
        event.preventDefault();
        setError(`每个步骤最多 ${TASK_STEP_MAX_LENGTH} 字，请精简后再粘贴`);
      }
      return;
    }
    event.preventDefault();
    try {
      const parsed = parseStepLines(text);
      // Replace a blank row, otherwise insert after the existing step.
      const blank = !rows[index].title.trim();
      const start = blank ? index : index + 1;
      const next = [...value];
      next.splice(start, blank ? 1 : 0, ...parsed);
      commit(next, `step-${start + parsed.length - 1}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "无法识别粘贴的步骤");
    }
  }

  return (
    <fieldset
      ref={fieldset}
      data-ocid={ocid}
      disabled={disabled}
      aria-label="任务步骤"
      aria-describedby={error ? errorId : undefined}
      className="m-0 w-full min-w-0 space-y-2 border-0 p-0 [&_button]:scroll-my-24"
      onCompositionStart={() => {
        composing.current = true;
      }}
      onCompositionEnd={() => {
        composing.current = false;
      }}
    >
      <ol className="min-w-0 space-y-1">
        {rows.map((step, index) => {
          // The controlled slots stay mounted as the trailing field becomes
          // a real step, including while the user is composing Chinese text.
          const position = index + 1;
          return (
            <StepEditorRow
              key={position}
              index={index}
              step={step}
              count={value.length}
              ocid={ocid}
              onTitleChange={(title) => update(index, { title })}
              onToggleComplete={() =>
                update(index, { completed: !step.completed })
              }
              onMove={(direction) => move(index, direction)}
              onDelete={() => remove(index)}
              onKeyDown={(event) => handleKey(index, event)}
              onPaste={(event) => handlePaste(index, event)}
            />
          );
        })}
      </ol>
      {error && (
        <p
          id={errorId}
          role="alert"
          data-ocid={`${ocid}.error`}
          className="rounded-lg bg-overdue-soft px-2.5 py-1.5 text-xs font-medium leading-snug text-date-overdue [overflow-wrap:anywhere]"
        >
          {error}
        </p>
      )}
      {value.length > 0 && (
        <div
          data-ocid={`${ocid}.count`}
          className="flex flex-wrap items-center justify-between gap-1 px-1 text-xs text-muted-foreground"
        >
          <span>{done ? `已完成 ${done}/${total} 步` : "可粘贴多行清单"}</span>
          <span className="tabular">
            {canAddMore
              ? `${total}/${TASK_STEPS_MAX_COUNT}`
              : `已达 ${TASK_STEPS_MAX_COUNT} 步上限`}
          </span>
        </div>
      )}
    </fieldset>
  );
}
