import { AddedBanner } from "@/components/smart-add/AddedBanner";
import { AiSetupPrompt } from "@/components/smart-add/AiSetupPrompt";
import { AnalyzingState } from "@/components/smart-add/AnalyzingState";
import { SmartAddComposer } from "@/components/smart-add/SmartAddComposer";
import { SuggestionReview } from "@/components/smart-add/SuggestionReview";
import {
  type EditableSuggestion,
  type LocalPreviewMode,
  type PreviewSource,
  toEditable,
} from "@/components/smart-add/types";
import { useTaskContext } from "@/components/tasks/taskContext";
import { useCreateTasks } from "@/hooks/useQueries";
import { analyzeGoal, analyzeText } from "@/lib/ai";
import { useAiConfig } from "@/lib/aiConfig";
import { parseTaskLines } from "@/lib/taskLines";
import { cleanStepDraft, parseTaskWithSteps } from "@/lib/taskSteps";
import type { TaskFields } from "@/types";
import { Link } from "@tanstack/react-router";
import { Settings2, Sparkles } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

// Keep the pasted text and preview mode while navigating within this tab.
let pastedDraft = "";
let previewModeDraft: LocalPreviewMode = "lines";

interface Preview {
  source: PreviewSource;
  items: EditableSuggestion[];
}

export default function SmartAddPage() {
  const { config, isConfigured } = useAiConfig();
  const createTasks = useCreateTasks();
  const { today, canRepeat, canSteps } = useTaskContext();
  const [text, setText] = useState(pastedDraft);
  const [previewMode, setPreviewMode] =
    useState<LocalPreviewMode>(previewModeDraft);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<{
    source: PreviewSource;
    message: string;
  } | null>(null);
  const [showSetup, setShowSetup] = useState(false);
  const [previews, setPreviews] = useState<
    Partial<Record<LocalPreviewMode, Preview>>
  >({});
  const [addedCount, setAddedCount] = useState<number | null>(null);
  const requestRef = useRef(0);
  const busy = analyzing || createTasks.isPending;
  const activeMode: LocalPreviewMode = canSteps ? previewMode : "lines";
  const stepsMode = activeMode === "steps";
  const review = previews[activeMode];

  // Switching modes should never submit the wrong draft or discard its edits.
  const setReview = (preview: Preview | undefined) =>
    setPreviews((prev) => ({ ...prev, [activeMode]: preview }));

  const changeText = (value: string) => {
    pastedDraft = value;
    setText(value);
    setError(null);
    setPreviews({});
    setAddedCount(null);
  };

  const changePreviewMode = (mode: LocalPreviewMode) => {
    previewModeDraft = mode;
    setPreviewMode(mode);
    setError(null);
    setShowSetup(false);
  };

  const handlePreview = () => {
    if (busy || (activeMode === "lines" && !text.trim())) return;
    setShowSetup(false);
    setAddedCount(null);
    setError(null);
    try {
      const items = stepsMode
        ? [parseTaskWithSteps(text)]
        : parseTaskLines(text);
      setReview({ source: activeMode, items: toEditable(items) });
    } catch (err) {
      setError({
        source: activeMode,
        message:
          err instanceof Error
            ? err.message
            : activeMode === "steps"
              ? "请检查任务标题和步骤内容"
              : "请检查粘贴的任务清单",
      });
    }
  };

  const handleAnalyze = async () => {
    if (busy || !text.trim()) return;
    setError(null);
    setAddedCount(null);
    if (!isConfigured) {
      setShowSetup(true);
      return;
    }
    setShowSetup(false);
    setAnalyzing(true);
    const source = stepsMode ? "ai-steps" : "ai";
    const requestId = ++requestRef.current;
    try {
      const result = stepsMode
        ? [await analyzeGoal(text, today, config)]
        : await analyzeText(text, today, config);
      if (requestId !== requestRef.current) return;
      setReview({ source, items: toEditable(result) });
    } catch (err) {
      if (requestId !== requestRef.current) return;
      setError({
        source,
        message:
          err instanceof Error && err.message
            ? err.message
            : "AI 分析失败，请稍后重试",
      });
    } finally {
      if (requestId === requestRef.current) setAnalyzing(false);
    }
  };

  const updateItems = (
    update: (items: EditableSuggestion[]) => EditableSuggestion[],
  ) => {
    if (busy) return;
    setPreviews((prev) => {
      const current = prev[activeMode];
      if (!current) return prev;
      return {
        ...prev,
        [activeMode]: { ...current, items: update(current.items) },
      };
    });
  };

  const updateItem = (id: string, patch: Partial<EditableSuggestion>) =>
    updateItems((items) =>
      items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );

  const removeItem = (id: string) =>
    updateItems((items) => items.filter((item) => item.id !== id));

  const toggleAll = (checked: boolean) =>
    updateItems((items) => items.map((item) => ({ ...item, checked })));

  const handleConfirm = () => {
    if (!review || busy) return;
    const selected = review.items.filter((s) => s.checked && s.title.trim());
    if (selected.length === 0) return;
    const payload: TaskFields[] = selected.map((s) => ({
      title: s.title.trim(),
      priority: s.priority,
      date: s.date,
      repeat: canRepeat ? s.repeat : null,
      note: s.note?.trim() || null,
      steps: canSteps && s.steps ? cleanStepDraft(s.steps) : undefined,
    }));
    createTasks.mutate(payload, {
      onSuccess: () => {
        toast.success(`已添加 ${payload.length} 条任务`);
        setPreviews({});
        setError(null);
        setAddedCount(payload.length);
      },
      onError: (err) => {
        toast.error(err.message || "添加失败，建议已保留，请重试");
      },
    });
  };

  return (
    <section data-ocid="smart_add.page" className="space-y-6 pb-10">
      <header className="animate-fade-up">
        <div className="flex items-center gap-3">
          <span className="hidden size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary min-[19rem]:inline-flex">
            <Sparkles className="h-[18px] w-[18px]" aria-hidden />
          </span>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground md:text-4xl">
            智能添加
          </h1>
        </div>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {canSteps
            ? "把清单按行录入，或把一个目标拆成步骤。"
            : "现成的清单可以按行录入。会议纪要和聊天记录可以用 AI 整理成待办。"}
        </p>
      </header>

      {addedCount !== null && (
        <AddedBanner count={addedCount} onDismiss={() => setAddedCount(null)} />
      )}

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 px-1">
          <p className="text-sm font-semibold text-foreground">
            {stepsMode ? "目标或清单" : "粘贴内容"}
          </p>
          {isConfigured ? (
            <span
              data-ocid="smart_add.ai_status.success_state"
              className="pill-success ml-auto inline-flex min-w-0 max-w-[60%] items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold"
            >
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-success"
                aria-hidden
              />
              <span className="truncate">AI 已配置 · {config.model}</span>
            </span>
          ) : (
            <Link
              to="/settings"
              data-ocid="smart_add.ai_status.link"
              className="focus-ring ml-auto inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-muted-foreground transition-smooth hover:text-primary"
            >
              <Settings2 className="h-3.5 w-3.5" aria-hidden />
              配置 AI
            </Link>
          )}
        </div>

        <SmartAddComposer
          text={text}
          onTextChange={changeText}
          previewMode={activeMode}
          onPreviewModeChange={changePreviewMode}
          canSteps={canSteps}
          onPreview={handlePreview}
          onAnalyze={() => void handleAnalyze()}
          preferAi={isConfigured && !stepsMode}
          busy={busy}
          analyzing={analyzing}
          error={error}
          onDismissError={() => setError(null)}
        />
      </div>

      {showSetup && !isConfigured && (
        <AiSetupPrompt onDismiss={() => setShowSetup(false)} />
      )}

      {analyzing ? (
        <AnalyzingState stepsMode={stepsMode} />
      ) : (
        review && (
          <SuggestionReview
            key={review.source}
            items={review.items}
            source={review.source}
            today={today}
            canRepeat={canRepeat}
            canSteps={canSteps}
            saving={createTasks.isPending}
            onChange={updateItem}
            onRemove={removeItem}
            onToggleAll={toggleAll}
            onConfirm={handleConfirm}
            onDiscard={() => setReview(undefined)}
          />
        )
      )}
    </section>
  );
}
