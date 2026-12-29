import { Button } from "@/components/ui/button";
import { useCreateTask } from "@/hooks/useQueries";
import { useQuickAddFocus } from "@/hooks/useQuickAddFocus";
import { makeRepeat, nextRepeatDate, repeatLabel } from "@/lib/repeat";
import { cleanStepDraft } from "@/lib/taskSteps";
import {
  addDays,
  datePillClass,
  formatDateChip,
  formatDayHeading,
} from "@/lib/tasks";
import {
  Priority,
  type RepeatFrequency,
  type RepeatRule,
  TASK_NOTE_MAX_LENGTH,
  TASK_TITLE_MAX_LENGTH,
  type TaskStep,
  type TaskView,
} from "@/types";
import { useNavigate } from "@tanstack/react-router";
import {
  CalendarDays,
  CornerDownLeft,
  ListChecks,
  Loader2,
  NotebookPen,
  Plus,
} from "lucide-react";
import {
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
  useId,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { DateField } from "./DateField";
import { PrioritySelect } from "./PrioritySelect";
import { RepeatField } from "./RepeatField";
import { StepEditor } from "./StepEditor";

interface QuickAddFormProps {
  view: TaskView;
  canRepeat: boolean;
  canSteps: boolean;
  today: string;
  selectedDay?: string;
  defaultDay?: string;
  addRequest: number;
  inputRef: RefObject<HTMLInputElement | null>;
}

function defaultDateFor(view: TaskView, today: string): string | null {
  if (view === "today" || view === "recurring") return today;
  if (view === "upcoming") return addDays(today, 1);
  return null;
}

export function QuickAddForm({
  view,
  canRepeat,
  canSteps,
  today,
  selectedDay,
  defaultDay,
  addRequest,
  inputRef,
}: QuickAddFormProps) {
  const createTask = useCreateTask();
  const navigate = useNavigate();
  const inputId = useId();
  const noteId = useId();
  const stepsId = useId();
  const errorId = useId();
  const formRef = useRef<HTMLFormElement | null>(null);
  const dateContentRef = useRef<HTMLDivElement | null>(null);
  const repeatContentRef = useRef<HTMLDivElement | null>(null);
  const repeatTriggerRef = useRef<HTMLButtonElement | null>(null);
  const noteInputRef = useRef<HTMLInputElement | null>(null);
  const isComposingRef = useRef(false);
  const savingRef = useRef(false);

  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [showNote, setShowNote] = useState(false);
  const [steps, setSteps] = useState<TaskStep[]>([]);
  const [showSteps, setShowSteps] = useState(false);
  const activeSteps = cleanStepDraft(steps);
  const [priority, setPriority] = useState<Priority>(Priority.medium);
  // undefined = follow the view/day/week default; string | null = explicit override.
  const [customDate, setCustomDate] = useState<string | null | undefined>(
    undefined,
  );
  const [frequency, setFrequency] = useState<RepeatFrequency | null>(null);
  const [repeatOpen, setRepeatOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [repeatError, setRepeatError] = useState(false);
  const [saving, setSaving] = useState(false);

  const defaultDate = selectedDay ?? defaultDay ?? defaultDateFor(view, today);

  // Reset only the manual date override when the view, target day/week, or add request changes.
  const [prevContext, setPrevContext] = useState({
    view,
    selectedDay,
    defaultDay,
    addRequest,
  });
  if (
    prevContext.view !== view ||
    prevContext.selectedDay !== selectedDay ||
    prevContext.defaultDay !== defaultDay ||
    prevContext.addRequest !== addRequest
  ) {
    setPrevContext({ view, selectedDay, defaultDay, addRequest });
    // A draft with an explicit frequency still needs a date in undated views.
    const previousDate =
      customDate ??
      prevContext.selectedDay ??
      prevContext.defaultDay ??
      defaultDateFor(prevContext.view, today);
    setCustomDate(
      frequency && !defaultDate ? (previousDate ?? today) : undefined,
    );
    setRepeatOpen(false);
    setError(null);
    setRepeatError(false);
  }

  const { focused, beginSave, requestNoteFocus, formFocusProps } =
    useQuickAddFocus({
      formRef,
      popoverRef: dateContentRef,
      extraPopoverRef: repeatContentRef,
      inputRef,
      noteInputRef,
      showNote,
      saving,
    });

  const effectiveDate = customDate === undefined ? defaultDate : customDate;
  // Derive anchorDay from effectiveDate so midnight rollovers keep draft monthly/yearly rules valid.
  const activeRepeat =
    canRepeat && frequency && effectiveDate
      ? makeRepeat(frequency, effectiveDate)
      : null;
  const requireRepeat = canRepeat && view === "recurring";

  const hasDraft =
    title.length > 0 ||
    note.length > 0 ||
    showNote ||
    showSteps ||
    activeSteps.length > 0 ||
    priority !== Priority.medium ||
    effectiveDate !== defaultDate ||
    activeRepeat !== null ||
    error !== null;
  const expanded = focused || hasDraft || repeatOpen;

  // Let Enter save a filled draft after a choice. Avoid reopening the
  // on-screen keyboard on touch devices unless a title is still needed.
  const focusDraft = () => {
    if (!title.trim() || !window.matchMedia("(pointer: coarse)").matches) {
      inputRef.current?.focus();
    }
  };

  const handleDateChange = (next: string | null) => {
    if (savingRef.current) return;
    if (activeRepeat && next === null) return;
    setCustomDate(next === defaultDate ? undefined : next);
    if (repeatError && activeRepeat) {
      setRepeatError(false);
      setError(null);
    }
    if (title.trim()) focusDraft();
  };

  const handleRepeatChange = (
    nextRule: RepeatRule | null,
    resolvedDate?: string,
  ) => {
    if (savingRef.current) return;
    setFrequency(nextRule?.frequency ?? null);
    if (nextRule && !effectiveDate && resolvedDate) {
      setCustomDate(resolvedDate === defaultDate ? undefined : resolvedDate);
    }
    if (repeatError) {
      setRepeatError(false);
      setError(null);
    }
    focusDraft();
  };

  const handleKeyDownCapture = (event: KeyboardEvent<HTMLFormElement>) => {
    if (
      event.key === "Enter" &&
      event.target instanceof HTMLInputElement &&
      (event.nativeEvent.isComposing ||
        isComposingRef.current ||
        event.nativeEvent.keyCode === 229)
    ) {
      event.preventDefault();
    }
  };

  const toggleNote = () => {
    if (savingRef.current) return;
    requestNoteFocus();
    setShowNote((open) => !open);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (savingRef.current) return;
    const captured = title.trim();
    const capturedNote = note.trim();
    if (!captured) {
      setRepeatError(false);
      setError("请先输入任务内容");
      inputRef.current?.focus();
      return;
    }
    if (requireRepeat && !activeRepeat) {
      setRepeatError(true);
      setError("请先选择重复频率，再保存重复任务");
      repeatTriggerRef.current?.focus();
      return;
    }
    if (
      activeRepeat &&
      effectiveDate &&
      !nextRepeatDate(activeRepeat, effectiveDate, today)
    ) {
      setRepeatError(true);
      setError("下一次日期超出可用范围，请调整日期或重复频率");
      repeatTriggerRef.current?.focus();
      return;
    }

    const restoreFocus = beginSave();
    savingRef.current = true;
    setSaving(true);
    setError(null);
    setRepeatError(false);
    try {
      await createTask.mutateAsync({
        title: captured,
        priority,
        date: effectiveDate,
        note: capturedNote ? capturedNote : null,
        repeat: activeRepeat,
        steps: canSteps && activeSteps.length ? activeSteps : undefined,
      });
      setTitle("");
      setNote("");
      setShowNote(false);
      setSteps([]);
      setShowSteps(false);
      setPriority(Priority.medium);
      setCustomDate(undefined);
      setFrequency(null);
      setRepeatOpen(false);
      if (activeRepeat && effectiveDate) {
        toast.success("已添加重复任务", {
          description: `${captured} · ${repeatLabel(activeRepeat, effectiveDate)}`,
          action:
            view !== "recurring"
              ? {
                  label: "查看重复任务",
                  onClick: () =>
                    void navigate({ to: "/", search: { view: "recurring" } }),
                }
              : undefined,
        });
      } else {
        toast.success("已添加任务", { description: captured });
      }
      restoreFocus();
    } catch (err) {
      const message =
        err instanceof Error && err.message ? err.message : "添加失败，请重试";
      setError(message);
      toast.error("添加失败", { description: message });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  // Keep the required picker mounted between the title and date. Moving a
  // focused trigger while expanding the form would drop keyboard activation.
  const repeatField = canRepeat && (
    <RepeatField
      compact
      value={activeRepeat}
      date={effectiveDate}
      today={today}
      onChange={handleRepeatChange}
      open={repeatOpen}
      onOpenChange={setRepeatOpen}
      disabled={saving}
      required={requireRepeat}
      errorId={repeatError && error ? errorId : undefined}
      ocid="tasks.add.repeat"
      triggerRef={repeatTriggerRef}
      contentRef={repeatContentRef}
    />
  );

  return (
    <form
      ref={formRef}
      aria-label="快速添加任务"
      aria-busy={saving}
      data-ocid="tasks.add.panel"
      onSubmit={(event) => void handleSubmit(event)}
      onCompositionStartCapture={() => {
        isComposingRef.current = true;
      }}
      onCompositionEndCapture={() => {
        isComposingRef.current = false;
      }}
      onKeyDownCapture={handleKeyDownCapture}
      {...formFocusProps}
      className="surface-card group/add transition-smooth focus-within:border-primary/45 focus-within:shadow-elevated motion-safe:animate-fade-up"
    >
      <div className="flex flex-wrap items-center gap-1.5 px-2 py-1.5 sm:gap-2 sm:px-2.5">
        <div className="flex min-w-[min(100%,7rem)] flex-1 items-center gap-1.5 sm:gap-2">
          <span
            className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary transition-smooth group-focus-within/add:bg-primary/15"
            aria-hidden
          >
            <Plus className="size-4" strokeWidth={2.25} />
          </span>

          <label htmlFor={inputId} className="sr-only">
            新任务标题
          </label>
          <input
            ref={inputRef}
            id={inputId}
            data-ocid="tasks.add.input"
            value={title}
            readOnly={saving}
            aria-invalid={error && !repeatError ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            maxLength={TASK_TITLE_MAX_LENGTH}
            onChange={(e) => {
              if (savingRef.current) return;
              setTitle(e.target.value);
              if (error && !repeatError) setError(null);
            }}
            placeholder={requireRepeat ? "添加重复任务…" : "添加任务…"}
            className="h-9 min-w-0 flex-1 scroll-my-24 bg-transparent px-1 text-base font-medium text-foreground outline-none placeholder:font-normal placeholder:text-muted-foreground sm:h-10"
          />
        </div>

        <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-1.5 sm:gap-2">
          {requireRepeat && repeatField}

          <DateField
            value={effectiveDate}
            onChange={handleDateChange}
            disabled={saving}
            repeat={activeRepeat}
            today={today}
            ocid="tasks.add.date"
            contentRef={dateContentRef}
            trigger={
              <button
                type="button"
                data-ocid="tasks.add.date.open_modal_button"
                aria-label={`日期：${effectiveDate ? formatDayHeading(effectiveDate, today) : "无日期"}`}
                className={`focus-ring inline-flex h-9 max-w-full shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium transition-smooth hover:shadow-xs disabled:opacity-50 motion-safe:active:scale-95 sm:gap-1.5 sm:px-2.5 ${
                  effectiveDate
                    ? datePillClass(effectiveDate, today)
                    : "bg-secondary text-muted-foreground hover:text-foreground"
                }`}
              >
                <CalendarDays className="size-3.5 shrink-0" aria-hidden />
                <span className="tabular whitespace-nowrap">
                  {effectiveDate
                    ? formatDateChip(effectiveDate, today)
                    : "无日期"}
                </span>
              </button>
            }
          />

          <Button
            type="submit"
            data-ocid="tasks.add.submit_button"
            disabled={saving}
            className="h-9 max-w-full shrink-0 gap-1 rounded-lg px-3 text-xs font-semibold transition-smooth hover:-translate-y-px hover:shadow-subtle active:translate-y-0 motion-safe:active:scale-95 sm:gap-1.5 sm:px-3.5 sm:text-sm"
          >
            {saving ? (
              <Loader2
                className="size-3.5 motion-safe:animate-spin sm:size-4"
                aria-hidden
              />
            ) : (
              <CornerDownLeft
                className="hidden size-3.5 sm:inline"
                aria-hidden
              />
            )}
            添加
          </Button>
        </div>
      </div>

      {expanded && (
        <div
          onMouseDown={(event) => {
            if (
              event.target instanceof Element &&
              event.target.closest("button")
            ) {
              event.preventDefault();
            }
          }}
          className="space-y-2 border-t border-border px-2.5 pb-2.5 pt-2 motion-safe:animate-fade-up sm:px-3"
        >
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <fieldset disabled={saving} className="min-w-0 disabled:opacity-60">
              <PrioritySelect
                compact
                value={priority}
                onChange={(next) => {
                  if (!savingRef.current) setPriority(next);
                }}
                ocid="tasks.add.priority"
              />
            </fieldset>

            {!requireRepeat && repeatField}

            <div className="flex max-w-full flex-wrap items-center gap-1.5 sm:gap-2">
              {canSteps && (
                <button
                  type="button"
                  data-ocid="tasks.add.steps.toggle"
                  aria-expanded={showSteps}
                  aria-controls={showSteps ? stepsId : undefined}
                  disabled={saving}
                  onClick={() => {
                    if (showSteps) inputRef.current?.focus();
                    setShowSteps(!showSteps);
                  }}
                  className={`focus-ring inline-flex h-8 items-center gap-1 rounded-full border px-2 text-xs font-medium transition-smooth disabled:opacity-50 motion-safe:active:scale-95 sm:px-2.5 ${
                    showSteps || activeSteps.length
                      ? "border-primary/35 bg-primary/10 text-primary"
                      : "border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground"
                  }`}
                >
                  <ListChecks className="size-3.5" aria-hidden />
                  步骤
                  {!showSteps && activeSteps.length > 0 && (
                    <span className="tabular">{activeSteps.length}</span>
                  )}
                </button>
              )}

              <button
                type="button"
                data-ocid="tasks.add.note.toggle"
                aria-expanded={showNote}
                aria-controls={showNote ? noteId : undefined}
                disabled={saving}
                onClick={toggleNote}
                className={`focus-ring inline-flex h-8 items-center gap-1 rounded-full border px-2 text-xs font-medium transition-smooth disabled:opacity-50 motion-safe:active:scale-95 sm:px-2.5 ${
                  showNote || note
                    ? "border-primary/35 bg-primary/10 text-primary"
                    : "border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground"
                }`}
              >
                <NotebookPen className="size-3.5" aria-hidden />
                备注
              </button>
            </div>
            <span className="ml-auto hidden text-[11px] text-muted-foreground lg:inline">
              {showSteps
                ? "Enter 下一步 · Ctrl / ⌘ + Enter 保存"
                : "按 Enter 连续添加"}
            </span>
          </div>

          {canSteps && showSteps && (
            <div id={stepsId} className="min-w-0 pt-1">
              <StepEditor
                value={steps}
                onChange={setSteps}
                ocid="tasks.add.steps"
                disabled={saving}
                autoFocus
              />
            </div>
          )}

          {showNote && (
            <div>
              <label htmlFor={noteId} className="sr-only">
                备注
              </label>
              <input
                ref={noteInputRef}
                id={noteId}
                data-ocid="tasks.add.note.input"
                value={note}
                readOnly={saving}
                maxLength={TASK_NOTE_MAX_LENGTH}
                onChange={(e) => {
                  if (!savingRef.current) setNote(e.target.value);
                }}
                placeholder="补充一句备注（可选）"
                className="h-9 w-full scroll-my-24 rounded-lg border border-input bg-muted px-3 text-sm text-foreground outline-none transition-smooth placeholder:text-muted-foreground focus:border-primary/45 focus:bg-background focus-visible:ring-2 focus-visible:ring-ring/35"
              />
            </div>
          )}
          {showSteps && activeSteps.length > 4 && (
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-2">
              <span className="min-w-0 flex-1 truncate px-1 text-xs text-muted-foreground">
                {title.trim()}
              </span>
              <Button
                type="submit"
                disabled={saving}
                className="min-h-10 text-sm font-semibold"
              >
                <Plus aria-hidden />
                添加任务
              </Button>
            </div>
          )}
        </div>
      )}

      {error && (
        <p
          id={errorId}
          role="alert"
          data-ocid="tasks.add.field_error"
          className="px-3 pb-2 pt-0.5 text-xs font-medium text-destructive"
        >
          {error}
        </p>
      )}
    </form>
  );
}
