import { Button } from "@/components/ui/button";
import {
  AlertCircle,
  ListChecks,
  ListPlus,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
import { useId } from "react";
import type { LocalPreviewMode, PreviewSource } from "./types";

const MAX_LENGTH = 12000;

interface SmartAddComposerProps {
  text: string;
  onTextChange: (value: string) => void;
  previewMode: LocalPreviewMode;
  onPreviewModeChange: (mode: LocalPreviewMode) => void;
  canSteps: boolean;
  onPreview: () => void;
  onAnalyze: () => void;
  preferAi: boolean;
  busy: boolean;
  analyzing: boolean;
  error: { source: PreviewSource; message: string } | null;
  onDismissError: () => void;
}

const PREVIEW_MODES: {
  value: LocalPreviewMode;
  label: string;
  icon: typeof ListPlus;
}[] = [
  { value: "lines", label: "按行整理", icon: ListPlus },
  { value: "steps", label: "按步骤整理", icon: ListChecks },
];

/** Shared paste area for line-by-line entry, single-task steps, and AI analysis. */
export function SmartAddComposer({
  text,
  onTextChange,
  previewMode,
  onPreviewModeChange,
  canSteps,
  onPreview,
  onAnalyze,
  preferAi,
  busy,
  analyzing,
  error,
  onDismissError,
}: SmartAddComposerProps) {
  const textareaId = useId();
  const hintId = useId();
  const modeHintId = useId();
  const empty = text.trim().length === 0;
  const activeMode: LocalPreviewMode = canSteps ? previewMode : "lines";
  const isStepsMode = activeMode === "steps";

  return (
    <div
      data-ocid="smart_add.composer.panel"
      className="surface-card overflow-hidden focus-within:border-primary/40 focus-within:shadow-xs"
    >
      {canSteps && (
        <div className="flex flex-col gap-2 border-b border-border px-[min(12px,3vw)] py-[min(10px,2.5vw)] sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-4">
          <fieldset
            data-ocid="smart_add.preview_mode"
            className="flex w-full min-w-0 max-w-full flex-wrap gap-1 rounded-2xl bg-secondary p-1 transition-theme sm:w-auto sm:shrink-0 sm:flex-nowrap sm:rounded-full sm:p-0.5"
          >
            <legend className="sr-only">本地预览方式</legend>
            {PREVIEW_MODES.map(({ value, label, icon: Icon }) => {
              const active = activeMode === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={active}
                  data-ocid={`smart_add.mode.${value}.toggle`}
                  disabled={busy}
                  onClick={() => onPreviewModeChange(value)}
                  className={`focus-ring inline-flex min-h-9 max-w-full flex-auto items-center justify-center gap-[min(6px,1.5vw)] whitespace-nowrap rounded-xl px-[min(12px,3vw)] py-1.5 text-center text-xs leading-snug transition-smooth disabled:opacity-50 motion-safe:active:scale-95 sm:min-h-8 sm:flex-none sm:rounded-full sm:px-3 sm:py-1 ${
                    active
                      ? "bg-card font-semibold text-foreground shadow-xs"
                      : "font-medium text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  <span>{label}</span>
                </button>
              );
            })}
          </fieldset>
          <p
            id={modeHintId}
            data-ocid="smart_add.preview_mode.hint"
            className="min-w-0 break-words px-0.5 text-xs leading-relaxed text-muted-foreground sm:text-right"
          >
            {isStepsMode ? (
              <>
                首行写标题，之后每行一步。用{" "}
                <span className="whitespace-nowrap">- [x]</span> 标记已完成。
              </>
            ) : (
              "每行一项待办，自动跳过空行。"
            )}
          </p>
        </div>
      )}
      <label htmlFor={textareaId} className="sr-only">
        要整理的文字
      </label>
      <textarea
        id={textareaId}
        data-ocid="smart_add.textarea"
        aria-describedby={canSteps ? `${hintId} ${modeHintId}` : hintId}
        value={text}
        maxLength={MAX_LENGTH}
        disabled={busy}
        onChange={(e) => onTextChange(e.target.value)}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            (e.metaKey || e.ctrlKey) &&
            !e.nativeEvent.isComposing
          ) {
            e.preventDefault();
            if (busy) return;
            if (preferAi) {
              if (!empty) onAnalyze();
            } else if (isStepsMode || !empty) {
              onPreview();
            }
          }
        }}
        placeholder={
          isStepsMode
            ? "粘贴清单在本地预览，或写一句目标让 AI 拆步骤。\n\n周末去山里露营\n- [x] 借好双人帐篷\n- [ ] 查看天气预报"
            : "每行写一件待办，例如：\n\n- 续借图书\n- 预约体检\n- 确认周五的行程"
        }
        className="relative block min-h-[min(12rem,40dvh)] w-full resize-y bg-transparent px-[min(16px,4vw)] pb-3 pt-4 text-base leading-relaxed text-foreground outline-none placeholder:text-muted-foreground disabled:opacity-70 md:min-h-56 md:px-5"
      />
      <div className="relative flex flex-col gap-2 border-t border-border px-[min(12px,3vw)] py-[min(12px,3vw)] sm:px-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <p
            id={hintId}
            className="min-w-0 break-words text-xs text-muted-foreground"
          >
            <span className="tabular">{text.length.toLocaleString()}</span> /{" "}
            <span className="tabular">{MAX_LENGTH.toLocaleString()}</span> 字
            <span className="ml-2 hidden whitespace-nowrap sm:inline">
              · Ctrl / ⌘ + Enter {preferAi ? "分析" : "预览"}
            </span>
          </p>
          {!empty && !busy && (
            <Button
              type="button"
              variant="ghost"
              data-ocid="smart_add.clear_button"
              onClick={() => onTextChange("")}
              className="h-auto min-h-9 px-[min(12px,3vw)] py-1.5 text-muted-foreground transition-smooth hover:text-foreground"
            >
              清空
            </Button>
          )}
        </div>
        <div className="flex flex-wrap gap-2 lg:shrink-0 lg:flex-nowrap lg:items-center">
          <Button
            type="button"
            variant={preferAi ? "outline" : "default"}
            data-ocid="smart_add.preview.button"
            disabled={busy || (!isStepsMode && empty)}
            onClick={onPreview}
            className="h-auto min-h-11 max-w-full flex-auto gap-[min(8px,2vw)] whitespace-normal rounded-xl px-[min(16px,3.5vw)] py-2 text-center font-semibold leading-snug sm:px-4"
          >
            {isStepsMode ? (
              <ListChecks className="h-4 w-4" aria-hidden />
            ) : (
              <ListPlus className="h-4 w-4" aria-hidden />
            )}
            {isStepsMode ? "按步骤预览" : "按行预览"}
          </Button>
          <Button
            type="button"
            variant={preferAi ? "default" : "outline"}
            data-ocid="smart_add.analyze.primary_button"
            disabled={busy || empty}
            onClick={onAnalyze}
            className="h-auto min-h-11 max-w-full flex-auto gap-[min(8px,2vw)] whitespace-normal rounded-xl px-[min(16px,3.5vw)] py-2 text-center font-semibold leading-snug sm:px-4"
          >
            {analyzing ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Sparkles className="h-4 w-4" aria-hidden />
            )}
            {analyzing ? "分析中…" : isStepsMode ? "AI 拆步骤" : "AI 分析"}
          </Button>
        </div>
      </div>
      {error && (
        <div
          role="alert"
          data-ocid="smart_add.error_state"
          className="relative flex items-start gap-[min(10px,2.5vw)] border-t border-border bg-destructive/10 px-[min(16px,4vw)] py-[min(12px,3vw)] text-sm text-destructive animate-fade-up"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              {error.source === "ai-steps"
                ? "AI 拆分没有成功"
                : error.source === "ai"
                  ? "分析没有成功"
                  : error.source === "steps"
                    ? "步骤预览没有成功"
                    : "预览没有成功"}
            </p>
            <p className="mt-0.5 break-words text-destructive/90">
              {error.message}
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭错误提示"
            data-ocid="smart_add.error.close_button"
            onClick={onDismissError}
            className="focus-ring inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-smooth hover:bg-destructive/15"
          >
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
