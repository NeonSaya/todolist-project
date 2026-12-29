import { DateField } from "@/components/tasks/DateField";
import { PrioritySelect } from "@/components/tasks/PrioritySelect";
import { RepeatField } from "@/components/tasks/RepeatField";
import { StepEditor } from "@/components/tasks/StepEditor";
import { Checkbox } from "@/components/ui/checkbox";
import { repeatAfterMove } from "@/lib/repeat";
import { cleanStepDraft, stepProgress } from "@/lib/taskSteps";
import { TASK_NOTE_MAX_LENGTH, TASK_TITLE_MAX_LENGTH } from "@/types";
import { ChevronDown, ListChecks, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import type { EditableSuggestion } from "./types";

interface SuggestionRowProps {
  item: EditableSuggestion;
  index: number;
  today: string;
  canRepeat: boolean;
  canSteps: boolean;
  saving: boolean;
  onChange: (patch: Partial<EditableSuggestion>) => void;
  onRemove: () => void;
}

/** One editable suggestion. `index` is 1-based for markers. */
export function SuggestionRow({
  item,
  index,
  today,
  canRepeat,
  canSteps,
  saving,
  onChange,
  onRemove,
}: SuggestionRowProps) {
  const titleId = useId();
  const noteId = useId();
  const stepsPanelId = useId();
  const rawSteps = item.steps ?? [];
  const cleanedSteps = cleanStepDraft(rawSteps);
  const { done, total } = stepProgress(cleanedSteps);
  const [stepsOpen, setStepsOpen] = useState(() => rawSteps.length > 0);
  const [focusStepInput, setFocusStepInput] = useState(false);
  const ocid = `smart_add.suggestion.${index}`;
  const emptyTitle = item.title.trim().length === 0;
  const stepsLabel =
    total === 0
      ? "添加步骤"
      : done > 0
        ? `步骤 ${done}/${total}`
        : `步骤 ${total}`;

  const toggleSteps = () => {
    setFocusStepInput(!stepsOpen && total === 0);
    setStepsOpen(!stepsOpen);
  };

  return (
    <li
      data-ocid={`smart_add.suggestion.item.${index}`}
      className={`group relative overflow-hidden rounded-xl border border-border px-[min(12px,3vw)] py-[min(16px,4vw)] transition-theme animate-fade-up sm:pl-5 sm:pr-4 ${
        item.checked
          ? "bg-card shadow-card hover:shadow-elevated"
          : "bg-muted shadow-none"
      }`}
      style={{ animationDelay: `${Math.min(index - 1, 8) * 45}ms` }}
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-2 gap-y-2 xs:gap-x-3">
        <div className="col-start-1 row-start-1 flex items-center gap-2 pt-1 min-[19rem]:pt-2.5 sm:flex-col sm:gap-1.5">
          <Checkbox
            checked={item.checked}
            onCheckedChange={(v) => onChange({ checked: v === true })}
            aria-label={`选择第 ${index} 条：${item.title || "未命名任务"}`}
            data-ocid={`smart_add.suggestion.checkbox.${index}`}
            className="h-5 w-5 shrink-0 rounded-md"
          />
          <span className="tabular text-[11px] font-medium text-muted-foreground">
            {String(index).padStart(2, "0")}
          </span>
        </div>
        <div className="contents min-w-0 sm:col-start-2 sm:row-start-1 sm:block sm:space-y-2.5">
          <div className="col-span-full flex min-w-0 flex-wrap items-center gap-2 min-[19rem]:col-span-1 min-[19rem]:col-start-2 min-[19rem]:row-start-1">
            <label htmlFor={titleId} className="sr-only">
              任务标题
            </label>
            <input
              id={titleId}
              data-ocid={`smart_add.suggestion.input.${index}`}
              value={item.title}
              maxLength={TASK_TITLE_MAX_LENGTH}
              onChange={(e) => onChange({ title: e.target.value })}
              aria-invalid={emptyTitle}
              placeholder="任务标题"
              className={`focus-ring h-10 min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-[min(8px,2vw)] text-base font-semibold transition-smooth placeholder:font-normal placeholder:text-muted-foreground hover:border-border focus:border-input focus:bg-background ${
                item.checked ? "text-foreground" : "text-muted-foreground"
              }`}
            />
            <span
              data-ocid={`smart_add.suggestion.status.${index}`}
              className={`hidden shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium sm:inline-flex ${
                item.checked ? "text-primary" : "text-muted-foreground"
              }`}
            >
              {item.checked ? "将添加" : "已跳过"}
            </span>
          </div>
          {emptyTitle && item.checked && (
            <p
              data-ocid={`smart_add.suggestion.field_error.${index}`}
              className="col-span-full px-2 text-xs font-medium text-destructive"
            >
              标题为空的任务不会被添加
            </p>
          )}
          <div className="col-span-full flex min-w-0 flex-wrap items-center gap-2 px-0.5 xs:px-1">
            <PrioritySelect
              value={item.priority}
              onChange={(priority) => onChange({ priority })}
              ocid={`${ocid}.priority`}
            />
            <DateField
              value={item.date}
              repeat={item.repeat}
              onChange={(date) =>
                onChange({
                  date,
                  repeat:
                    item.repeat && date
                      ? repeatAfterMove(item.repeat, item.date, date)
                      : item.repeat,
                })
              }
              today={today}
              ocid={`${ocid}.date`}
            />
            {canRepeat && (
              <RepeatField
                value={item.repeat ?? null}
                today={today}
                date={item.date}
                ocid={`${ocid}.repeat`}
                onChange={(repeat, resolvedDate) =>
                  onChange({ repeat, date: resolvedDate ?? item.date })
                }
              />
            )}
            {canSteps && (
              <button
                type="button"
                aria-expanded={stepsOpen}
                aria-controls={stepsOpen ? stepsPanelId : undefined}
                data-ocid={`${ocid}.steps.toggle`}
                onClick={toggleSteps}
                className={`focus-ring inline-flex min-h-9 max-w-full items-center gap-[min(6px,1.5vw)] rounded-full px-[min(12px,3vw)] py-1.5 text-left text-xs leading-snug transition-smooth motion-safe:active:scale-95 ${
                  stepsOpen || total > 0
                    ? "border border-primary/35 bg-primary/10 font-semibold text-primary"
                    : "bg-secondary font-medium text-muted-foreground hover:text-foreground"
                }`}
              >
                <ListChecks className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="tabular">{stepsLabel}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 opacity-70 transition-transform ${
                    stepsOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden
                />
              </button>
            )}
          </div>
          <label htmlFor={noteId} className="sr-only">
            备注
          </label>
          <textarea
            id={noteId}
            data-ocid={`smart_add.suggestion.textarea.${index}`}
            value={item.note ?? ""}
            maxLength={TASK_NOTE_MAX_LENGTH}
            rows={1}
            onChange={(e) => onChange({ note: e.target.value || null })}
            placeholder="添加备注（可选）"
            className="focus-ring col-span-full block min-h-9 w-full min-w-0 resize-y rounded-lg border border-transparent bg-transparent px-[min(8px,2vw)] py-2 text-sm text-muted-foreground transition-smooth placeholder:text-muted-foreground hover:border-border focus:border-input focus:bg-background focus:text-foreground"
          />
        </div>
        <button
          type="button"
          aria-label={`移除第 ${index} 条建议`}
          title="移除这条建议"
          data-ocid={`smart_add.suggestion.delete_button.${index}`}
          onClick={onRemove}
          className="focus-ring col-start-3 row-start-1 inline-flex h-[min(2.25rem,44px)] w-[min(2.25rem,44px)] shrink-0 items-center justify-center rounded-full text-muted-foreground transition-smooth hover:bg-destructive/10 hover:text-destructive active:scale-95 xs:mt-1"
        >
          <Trash2 className="h-4 w-4" aria-hidden />
        </button>
      </div>
      {canSteps && stepsOpen && (
        <div
          id={stepsPanelId}
          data-ocid={`${ocid}.steps.panel`}
          className="mt-3 rounded-xl border border-border bg-background p-[min(10px,2.5vw)] sm:ml-8 sm:p-3"
        >
          <StepEditor
            value={rawSteps}
            onChange={(steps) => onChange({ steps })}
            ocid={`${ocid}.steps`}
            disabled={saving}
            autoFocus={focusStepInput}
          />
        </div>
      )}
    </li>
  );
}
