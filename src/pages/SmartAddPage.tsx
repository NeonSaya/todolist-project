import { AddedBanner } from "@/components/smart-add/AddedBanner";
import { AiSetupPrompt } from "@/components/smart-add/AiSetupPrompt";
import { AnalyzingState } from "@/components/smart-add/AnalyzingState";
import { SmartAddComposer } from "@/components/smart-add/SmartAddComposer";
import { SuggestionReview } from "@/components/smart-add/SuggestionReview";
import {
  type EditableSuggestion,
  type PreviewSource,
  toEditable,
} from "@/components/smart-add/types";
import { useTaskContext } from "@/components/tasks/taskContext";
import { useCreateTasks } from "@/hooks/useQueries";
import { analyzeText } from "@/lib/ai";
import { useAiConfig } from "@/lib/aiConfig";
import { parseTaskLines } from "@/lib/taskLines";
import type { TaskFields } from "@/types";
import { Link } from "@tanstack/react-router";
import { Settings2, Sparkles } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

// Keep the pasted text while navigating within this tab.
let pastedDraft = "";

export default function SmartAddPage() {
  const { config, isConfigured } = useAiConfig();
  const createTasks = useCreateTasks();
  const { today, canRepeat } = useTaskContext();
  const [text, setText] = useState(pastedDraft);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<{
    source: PreviewSource;
    message: string;
  } | null>(null);
  const [showSetup, setShowSetup] = useState(false);
  const [review, setReview] = useState<{
    source: PreviewSource;
    items: EditableSuggestion[];
  } | null>(null);
  const [addedCount, setAddedCount] = useState<number | null>(null);
  const requestRef = useRef(0);
  const busy = analyzing || createTasks.isPending;

  const changeText = (value: string) => {
    pastedDraft = value;
    setText(value);
    setError(null);
    setReview(null);
    setAddedCount(null);
  };

  const handlePreview = () => {
    if (busy || !text.trim()) return;
    setShowSetup(false);
    setAddedCount(null);
    setError(null);
    try {
      setReview({ source: "lines", items: toEditable(parseTaskLines(text)) });
    } catch (err) {
      setReview(null);
      setError({
        source: "lines",
        message: err instanceof Error ? err.message : "请检查粘贴的任务清单",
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
    setReview(null);
    setAnalyzing(true);
    const requestId = ++requestRef.current;
    try {
      const result = await analyzeText(text, today, config);
      if (requestId !== requestRef.current) return;
      setReview({ source: "ai", items: toEditable(result) });
    } catch (err) {
      if (requestId !== requestRef.current) return;
      setError({
        source: "ai",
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
    if (!busy)
      setReview((prev) => prev && { ...prev, items: update(prev.items) });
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
      note: s.note?.trim() ? s.note.trim() : null,
    }));
    createTasks.mutate(payload, {
      onSuccess: () => {
        toast.success(`已添加 ${payload.length} 条任务`);
        setReview(null);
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
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Sparkles className="h-[18px] w-[18px]" aria-hidden />
          </span>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground md:text-4xl">
            智能添加
          </h1>
        </div>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          现成的清单可以按行录入。会议纪要和聊天记录可以用 AI 整理成待办。
        </p>
      </header>

      {addedCount !== null && (
        <AddedBanner count={addedCount} onDismiss={() => setAddedCount(null)} />
      )}

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 px-1">
          <p className="text-sm font-semibold text-foreground">粘贴内容</p>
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
          onPreview={handlePreview}
          onAnalyze={() => void handleAnalyze()}
          preferAi={isConfigured}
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
        <AnalyzingState />
      ) : (
        review && (
          <SuggestionReview
            items={review.items}
            source={review.source}
            today={today}
            canRepeat={canRepeat}
            saving={createTasks.isPending}
            onChange={updateItem}
            onRemove={removeItem}
            onToggleAll={toggleAll}
            onConfirm={handleConfirm}
            onDiscard={() => setReview(null)}
          />
        )
      )}
    </section>
  );
}
