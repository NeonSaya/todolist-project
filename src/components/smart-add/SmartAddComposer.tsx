import { Button } from "@/components/ui/button";
import { AlertCircle, ListPlus, Loader2, Sparkles, X } from "lucide-react";
import { useId } from "react";
import type { PreviewSource } from "./types";

const MAX_LENGTH = 12000;

interface SmartAddComposerProps {
  text: string;
  onTextChange: (value: string) => void;
  onPreview: () => void;
  onAnalyze: () => void;
  preferAi: boolean;
  busy: boolean;
  analyzing: boolean;
  error: { source: PreviewSource; message: string } | null;
  onDismissError: () => void;
}

/** Shared paste area for line-by-line entry and AI analysis. */
export function SmartAddComposer({
  text,
  onTextChange,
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
  const empty = text.trim().length === 0;

  return (
    <div
      data-ocid="smart_add.composer.panel"
      className="surface-card overflow-hidden focus-within:border-primary/40 focus-within:shadow-xs"
    >
      <label htmlFor={textareaId} className="sr-only">
        要整理的文字
      </label>
      <textarea
        id={textareaId}
        data-ocid="smart_add.textarea"
        aria-describedby={hintId}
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
            if (!busy && !empty) {
              if (preferAi) onAnalyze();
              else onPreview();
            }
          }
        }}
        placeholder={
          "每行写一件待办，例如：\n\n- 续借图书\n- 预约体检\n- 确认周五的行程"
        }
        className="relative block min-h-48 w-full resize-y bg-transparent px-4 pb-3 pt-4 text-base leading-relaxed text-foreground outline-none placeholder:text-muted-foreground disabled:opacity-70 md:min-h-56 md:px-5"
      />
      <div className="relative flex flex-col gap-2 border-t border-border px-3 py-3 sm:px-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-h-9 items-center justify-between gap-2">
          <p id={hintId} className="text-xs text-muted-foreground">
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
              className="h-9 px-3 text-muted-foreground transition-smooth hover:text-foreground"
            >
              清空
            </Button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2 lg:flex lg:shrink-0 lg:items-center">
          <Button
            type="button"
            variant={preferAi ? "outline" : "default"}
            data-ocid="smart_add.preview.button"
            disabled={busy || empty}
            onClick={onPreview}
            className="h-11 rounded-xl px-3 font-semibold sm:px-4"
          >
            <ListPlus className="h-4 w-4" aria-hidden />
            按行预览
          </Button>
          <Button
            type="button"
            variant={preferAi ? "default" : "outline"}
            data-ocid="smart_add.analyze.primary_button"
            disabled={busy || empty}
            onClick={onAnalyze}
            className="h-11 rounded-xl px-3 font-semibold sm:px-4"
          >
            {analyzing ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Sparkles className="h-4 w-4" aria-hidden />
            )}
            {analyzing ? "分析中…" : "AI 分析"}
          </Button>
        </div>
      </div>
      {error && (
        <div
          role="alert"
          data-ocid="smart_add.error_state"
          className="relative flex items-start gap-2.5 border-t border-border bg-destructive/10 px-4 py-3 text-sm text-destructive animate-fade-up"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              {error.source === "ai" ? "分析没有成功" : "预览没有成功"}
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
