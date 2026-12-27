import { Button } from "@/components/ui/button";
import { useCreateTask } from "@/hooks/useQueries";
import { useQuickAddFocus } from "@/hooks/useQuickAddFocus";
import {
  addDays,
  datePillClass,
  formatDateChip,
  formatDayHeading,
} from "@/lib/tasks";
import {
  Priority,
  TASK_NOTE_MAX_LENGTH,
  TASK_TITLE_MAX_LENGTH,
  type TaskView,
} from "@/types";
import {
  CalendarDays,
  CornerDownLeft,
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

interface QuickAddFormProps {
  view: TaskView;
  today: string;
  selectedDay?: string;
  defaultDay?: string;
  addRequest: number;
  inputRef: RefObject<HTMLInputElement | null>;
}

function defaultDateFor(view: TaskView, today: string): string | null {
  if (view === "today") return today;
  if (view === "upcoming") return addDays(today, 1);
  return null;
}

export function QuickAddForm({
  view,
  today,
  selectedDay,
  defaultDay,
  addRequest,
  inputRef,
}: QuickAddFormProps) {
  const createTask = useCreateTask();
  const inputId = useId();
  const noteId = useId();
  const errorId = useId();
  const formRef = useRef<HTMLFormElement | null>(null);
  const dateContentRef = useRef<HTMLDivElement | null>(null);
  const noteInputRef = useRef<HTMLInputElement | null>(null);
  const isComposingRef = useRef(false);
  const savingRef = useRef(false);

  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [showNote, setShowNote] = useState(false);
  const [priority, setPriority] = useState<Priority>(Priority.medium);
  // undefined = follow the view/day/week default; string | null = explicit override.
  const [customDate, setCustomDate] = useState<string | null | undefined>(
    undefined,
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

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
    setCustomDate(undefined);
    setError(null);
  }

  const { focused, beginSave, requestNoteFocus, formFocusProps } =
    useQuickAddFocus({
      formRef,
      popoverRef: dateContentRef,
      inputRef,
      noteInputRef,
      showNote,
      saving,
    });

  const defaultDate = selectedDay ?? defaultDay ?? defaultDateFor(view, today);
  const effectiveDate = customDate === undefined ? defaultDate : customDate;

  const hasDraft =
    title.length > 0 ||
    note.length > 0 ||
    showNote ||
    priority !== Priority.medium ||
    effectiveDate !== defaultDate ||
    error !== null;
  const expanded = focused || hasDraft;

  const handleDateChange = (next: string | null) => {
    if (savingRef.current) return;
    setCustomDate(next === defaultDate ? undefined : next);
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
      setError("请先输入任务内容");
      inputRef.current?.focus();
      return;
    }

    const restoreFocus = beginSave();
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      await createTask.mutateAsync({
        title: captured,
        priority,
        date: effectiveDate,
        note: capturedNote ? capturedNote : null,
      });
      setTitle("");
      setNote("");
      setShowNote(false);
      setPriority(Priority.medium);
      setCustomDate(undefined);
      toast.success("已添加任务", { description: captured });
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
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            maxLength={TASK_TITLE_MAX_LENGTH}
            onChange={(e) => {
              if (savingRef.current) return;
              setTitle(e.target.value);
              if (error) setError(null);
            }}
            placeholder="添加任务…"
            className="h-9 min-w-0 flex-1 bg-transparent px-1 text-base font-medium text-foreground outline-none placeholder:font-normal placeholder:text-muted-foreground sm:h-10"
          />
        </div>

        <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-1.5 sm:gap-2">
          <DateField
            value={effectiveDate}
            onChange={handleDateChange}
            disabled={saving}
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
          <div className="flex flex-wrap items-center gap-2">
            <fieldset disabled={saving} className="min-w-0 disabled:opacity-60">
              <PrioritySelect
                value={priority}
                onChange={(next) => {
                  if (!savingRef.current) setPriority(next);
                }}
                ocid="tasks.add.priority"
              />
            </fieldset>
            <button
              type="button"
              data-ocid="tasks.add.note.toggle"
              aria-expanded={showNote}
              aria-controls={showNote ? noteId : undefined}
              disabled={saving}
              onClick={toggleNote}
              className={`focus-ring inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-smooth disabled:opacity-50 motion-safe:active:scale-95 ${
                showNote || note
                  ? "border-primary/35 bg-primary/10 text-primary"
                  : "border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground"
              }`}
            >
              <NotebookPen className="size-3.5" aria-hidden />
              备注
            </button>
            <span className="ml-auto hidden text-[11px] text-muted-foreground lg:inline">
              按 Enter 连续添加
            </span>
          </div>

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
                className="h-9 w-full rounded-lg border border-input bg-muted px-3 text-sm text-foreground outline-none transition-smooth placeholder:text-muted-foreground focus:border-primary/45 focus:bg-background focus-visible:ring-2 focus-visible:ring-ring/35"
              />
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
