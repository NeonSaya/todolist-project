import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cleanStepDraft } from "@/lib/taskSteps";
import { CheckCheck, ListPlus, Loader2, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { SuggestionRow } from "./SuggestionRow";
import type { EditableSuggestion, PreviewSource } from "./types";

interface SuggestionReviewProps {
  items: EditableSuggestion[];
  source: PreviewSource;
  today: string;
  canRepeat: boolean;
  canSteps: boolean;
  saving: boolean;
  onChange: (id: string, patch: Partial<EditableSuggestion>) => void;
  onRemove: (id: string) => void;
  onToggleAll: (checked: boolean) => void;
  onConfirm: () => void;
  onDiscard: () => void;
}

/** Select and edit pasted tasks before saving the batch. */
export function SuggestionReview({
  items,
  source,
  today,
  canRepeat,
  canSteps,
  saving,
  onChange,
  onRemove,
  onToggleAll,
  onConfirm,
  onDiscard,
}: SuggestionReviewProps) {
  const checkedCount = items.filter((i) => i.checked).length;
  const addable = items.filter((i) => i.checked && i.title.trim()).length;
  const recurring = items.filter(
    (i) => i.checked && i.title.trim() && i.repeat,
  ).length;
  const stepCount = canSteps
    ? items.reduce(
        (sum, i) =>
          i.checked && i.title.trim()
            ? sum + cleanStepDraft(i.steps ?? []).length
            : sum,
        0,
      )
    : 0;
  const allChecked = checkedCount === items.length && items.length > 0;
  const someChecked = checkedCount > 0 && !allChecked;
  const toolbar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    toolbar.current?.scrollIntoView({
      block: window.matchMedia("(min-width: 48rem)").matches
        ? "nearest"
        : "start",
    });
  }, []);

  return (
    <fieldset
      disabled={saving}
      data-ocid="smart_add.suggestions.section"
      aria-labelledby="smart-add-review-heading"
      className="min-w-0 space-y-3 motion-safe:animate-fade-up"
    >
      <div
        ref={toolbar}
        className="surface-glass static flex scroll-mb-24 scroll-mt-20 flex-wrap items-center gap-x-3 gap-y-2.5 px-[min(16px,3.5vw)] py-[min(12px,3vw)] transition-theme min-[19rem]:sticky min-[19rem]:top-20 min-[19rem]:z-10 md:top-3 md:scroll-mb-4"
      >
        <label
          htmlFor="smart-add-select-all"
          className="flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap text-sm font-medium text-foreground"
        >
          <Checkbox
            id="smart-add-select-all"
            checked={allChecked ? true : someChecked ? "indeterminate" : false}
            onCheckedChange={() => onToggleAll(!allChecked)}
            data-ocid="smart_add.select_all.checkbox"
            className="h-5 w-5 shrink-0 rounded-md"
          />
          全选
        </label>
        <div className="min-w-0 break-words">
          <h2
            id="smart-add-review-heading"
            className="text-sm font-semibold text-foreground"
          >
            {source === "ai"
              ? "AI 找到"
              : source === "ai-steps"
                ? "AI 建议"
                : "预览"}{" "}
            <span className="tabular">{items.length}</span> 条任务
          </h2>
          <p
            className="text-xs text-muted-foreground"
            data-ocid="smart_add.checked_count"
          >
            已选{" "}
            <span className="tabular font-semibold text-primary">
              {checkedCount}
            </span>{" "}
            / <span className="tabular">{items.length}</span> 条
            {items.length - checkedCount > 0 && (
              <> · 跳过 {items.length - checkedCount} 条</>
            )}
            {recurring > 0 && <> · {recurring} 条重复任务</>}
            {stepCount > 0 && (
              <>
                {" "}
                · 共 <span className="tabular">{stepCount}</span> 个步骤
              </>
            )}
          </p>
        </div>
        <div className="ml-auto flex w-full flex-wrap items-center justify-end gap-2 xs:w-auto xs:max-w-full">
          <Button
            type="button"
            variant="ghost"
            data-ocid="smart_add.discard.secondary_button"
            onClick={onDiscard}
            disabled={saving}
            title="丢弃全部建议，粘贴的内容会保留"
            className="h-auto min-h-11 max-w-full flex-auto gap-[min(8px,2vw)] whitespace-normal rounded-lg px-[min(16px,3.5vw)] py-2 text-center leading-snug text-muted-foreground transition-smooth hover:bg-destructive/10 hover:text-destructive xs:flex-none xs:px-4"
          >
            <X className="h-4 w-4" aria-hidden />
            放弃
          </Button>
          <Button
            type="button"
            data-ocid="smart_add.confirm_button"
            onClick={onConfirm}
            disabled={saving || addable === 0}
            title={addable === 0 ? "请至少勾选一条有标题的任务" : undefined}
            className="h-auto min-h-11 max-w-full flex-auto gap-[min(8px,2vw)] whitespace-normal rounded-xl px-[min(20px,4vw)] py-2 text-center font-semibold leading-snug shadow-xs transition-smooth hover:shadow-subtle active:scale-95 xs:flex-none xs:px-5"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <ListPlus className="h-4 w-4" aria-hidden />
            )}
            {saving ? "添加中…" : `添加 ${addable} 条任务`}
          </Button>
        </div>
      </div>

      {items.length === 0 ? (
        <div
          data-ocid="smart_add.suggestions.empty_state"
          className="surface-card flex flex-col items-center gap-3 px-6 py-12 text-center"
        >
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
            <CheckCheck className="h-5 w-5" aria-hidden />
          </span>
          <p className="text-sm font-medium text-foreground">
            没有可添加的任务
          </p>
          <p className="max-w-sm text-xs text-muted-foreground">
            {source === "ai" || source === "ai-steps"
              ? "补充要做的事，再分析一次。"
              : source === "steps"
                ? "可以修改标题和步骤后重新预览。"
                : "可以粘贴新的清单后重新预览。"}
          </p>
        </div>
      ) : (
        <ul className="space-y-3" data-ocid="smart_add.suggestions.list">
          {items.map((item, i) => (
            <SuggestionRow
              key={item.id}
              item={item}
              index={i + 1}
              today={today}
              canRepeat={canRepeat}
              canSteps={canSteps}
              saving={saving}
              onChange={(patch) => onChange(item.id, patch)}
              onRemove={() => onRemove(item.id)}
            />
          ))}
        </ul>
      )}
    </fieldset>
  );
}
