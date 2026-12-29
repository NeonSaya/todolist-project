import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useUpdateTask } from "@/hooks/useQueries";
import { nextRepeatDate, repeatAfterMove } from "@/lib/repeat";
import { cleanStepDraft, stepProgress } from "@/lib/taskSteps";
import { formatDayHeading } from "@/lib/tasks";
import {
  type Priority,
  type RepeatRule,
  TASK_NOTE_MAX_LENGTH,
  TASK_TITLE_MAX_LENGTH,
  type Task,
} from "@/types";
import { ChevronDown, ListChecks, Loader2, Trash2 } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { toast } from "sonner";
import { DateField } from "./DateField";
import { PrioritySelect } from "./PrioritySelect";
import { RepeatField } from "./RepeatField";
import { StepEditor } from "./StepEditor";
import { StepHistory } from "./TaskSteps";

interface EditTaskDialogProps {
  task: Task | null;
  stepIndex?: number;
  canRepeat: boolean;
  canSteps: boolean;
  today: string;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
  onRequestDelete: (task: Task) => void;
}

export function EditTaskDialog({
  task,
  stepIndex,
  canRepeat,
  canSteps,
  today,
  onClose,
  onCloseAutoFocus,
  onRequestDelete,
}: EditTaskDialogProps) {
  return (
    <Dialog open={!!task} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        data-ocid="tasks.edit.dialog"
        onOpenAutoFocus={(event) => {
          if (stepIndex === undefined || !(event.target instanceof HTMLElement))
            return;
          const target = event.target.querySelector<HTMLElement>(
            `[data-task-step="${stepIndex}"]`,
          );
          if (!target) return;
          event.preventDefault();
          target.focus({ preventScroll: true });
          target.scrollIntoView({ block: "center" });
        }}
        onCloseAutoFocus={onCloseAutoFocus}
        className="max-h-[calc(100dvh-24px)] max-w-[min(32rem,calc(100vw-24px))] grid-cols-[minmax(0,1fr)] overflow-y-auto [&>[data-slot=dialog-close]]:size-[36px] [&>[data-slot=dialog-close]]:right-[10px] [&>[data-slot=dialog-close]]:top-[10px] rounded-2xl border-border bg-popover p-0 shadow-float sm:max-w-lg"
      >
        {task && (
          <EditForm
            key={task.id.toString()}
            task={task}
            canRepeat={canRepeat}
            canSteps={canSteps}
            today={today}
            onClose={onClose}
            onRequestDelete={onRequestDelete}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function EditForm({
  task,
  canRepeat,
  canSteps,
  today,
  onClose,
  onRequestDelete,
}: Omit<EditTaskDialogProps, "onCloseAutoFocus"> & { task: Task }) {
  const updateTask = useUpdateTask();
  const showRepeat = canRepeat && !task.completed;
  const [title, setTitle] = useState(task.title);
  const [priority, setPriority] = useState<Priority>(task.priority);
  const [date, setDate] = useState<string | null>(task.date ?? null);
  const [repeat, setRepeat] = useState<RepeatRule | null>(
    showRepeat ? (task.repeat ?? null) : null,
  );
  const [note, setNote] = useState(task.note ?? "");
  const [steps, setSteps] = useState(task.steps ?? []);
  const [showSteps, setShowSteps] = useState(steps.length > 0);
  const stepsId = useId();
  const activeSteps = cleanStepDraft(steps);
  const { done, total } = stepProgress(activeSteps);
  const [error, setError] = useState<string | null>(null);

  const handleDateChange = (next: string | null) => {
    if (showRepeat && repeat && next === null) return;
    setDate(next);
    if (showRepeat && repeat && next !== null) {
      setRepeat(repeatAfterMove(repeat, date, next, task.date, task.repeat));
    }
  };

  const handleRepeatChange = (
    nextRule: RepeatRule | null,
    resolvedDate?: string,
  ) => {
    setRepeat(nextRule);
    if (nextRule && !date && resolvedDate) {
      setDate(resolvedDate);
    }
  };

  const nextScheduled =
    showRepeat && repeat && date ? nextRepeatDate(repeat, date, today) : null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (updateTask.isPending) return;
    const trimmed = title.trim();
    if (!trimmed) {
      setError("任务标题不能为空");
      return;
    }
    if (showRepeat && repeat && !nextScheduled) {
      setError("下一次日期超出可用范围，请调整日期或取消重复");
      return;
    }
    setError(null);
    updateTask.mutate(
      {
        title: trimmed,
        priority,
        date,
        note: note.trim() ? note.trim() : null,
        repeat: showRepeat ? repeat : (task.repeat ?? null),
        steps: canSteps && !task.completed ? activeSteps : task.steps,
        expected: task,
      },
      {
        onSuccess: () => {
          toast.success("已保存修改");
          onClose();
        },
        onError: (err) => {
          const message = err.message || "保存失败，请重试";
          setError(message);
          toast.error("保存失败", { description: message });
        },
      },
    );
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex min-h-0 min-w-0 flex-col [@media(min-height:24rem)]:max-h-[calc(100dvh-26px)]"
    >
      <DialogHeader className="shrink-0 px-[min(5vw,24px)] pb-3 pt-4 text-left">
        <DialogTitle className="pr-10 font-display text-xl font-semibold leading-tight">
          编辑任务
        </DialogTitle>
        <DialogDescription className="sr-only">
          修改任务信息，点保存后生效。
        </DialogDescription>
      </DialogHeader>

      <div className="min-w-0 space-y-4 overflow-y-auto overscroll-contain px-[min(5vw,24px)] pb-5 pt-1">
        <div className="space-y-1.5">
          <Label htmlFor="edit-title">标题</Label>
          <Input
            id="edit-title"
            data-ocid="tasks.edit.input"
            value={title}
            maxLength={TASK_TITLE_MAX_LENGTH}
            onChange={(e) => setTitle(e.target.value)}
            className="h-11 rounded-xl border-input bg-background text-[15px] transition-smooth focus-visible:shadow-glow focus-visible:ring-ring/50"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <p className="text-xs font-medium tracking-wider text-muted-foreground">
              优先级
            </p>
            <PrioritySelect
              value={priority}
              onChange={setPriority}
              ocid="tasks.edit.priority"
            />
          </div>
          <div className="min-w-0 space-y-1.5">
            <p className="text-xs font-medium tracking-wider text-muted-foreground">
              日期
            </p>
            <DateField
              value={date}
              onChange={handleDateChange}
              repeat={repeat}
              originalDate={task.date}
              originalRepeat={task.repeat}
              today={today}
              ocid="tasks.edit.date"
            />
          </div>
        </div>

        {showRepeat && (
          <div className="min-w-0 space-y-1.5">
            <p className="text-xs font-medium tracking-wider text-muted-foreground">
              重复
            </p>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <RepeatField
                value={repeat}
                date={date}
                today={today}
                onChange={handleRepeatChange}
                ocid="tasks.edit.repeat"
              />
              {nextScheduled && (
                <span className="tabular text-xs text-muted-foreground">
                  下次 {formatDayHeading(nextScheduled, today)}
                </span>
              )}
            </div>
          </div>
        )}

        {canSteps && (!task.completed || total > 0) && (
          <div className="min-w-0 space-y-2">
            <button
              type="button"
              data-ocid="tasks.edit.steps.toggle"
              aria-expanded={showSteps}
              aria-controls={showSteps ? stepsId : undefined}
              onClick={() => setShowSteps(!showSteps)}
              className="focus-ring flex min-h-9 w-full flex-wrap items-center gap-1.5 rounded-lg text-left text-sm font-medium transition-smooth hover:text-primary"
            >
              <ListChecks className="size-4 text-primary" aria-hidden />
              {total || showSteps ? "任务步骤" : "添加步骤"}
              {total > 0 && (
                <span className="tabular text-xs text-muted-foreground">
                  {done}/{total}
                </span>
              )}
              <ChevronDown
                className={`ml-auto size-4 text-muted-foreground transition-transform ${showSteps ? "rotate-180" : ""}`}
                aria-hidden
              />
            </button>
            {showSteps && (
              <div id={stepsId}>
                {task.completed ? (
                  <StepHistory steps={steps} />
                ) : (
                  <StepEditor
                    value={steps}
                    onChange={setSteps}
                    autoFocus={!task.steps?.length}
                    disabled={updateTask.isPending}
                    ocid="tasks.edit.steps"
                  />
                )}
              </div>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between">
            <Label htmlFor="edit-note">备注（可选）</Label>
            <span className="tabular text-xs text-muted-foreground">
              {note.length}/{TASK_NOTE_MAX_LENGTH}
            </span>
          </div>
          <Textarea
            id="edit-note"
            data-ocid="tasks.edit.textarea"
            value={note}
            maxLength={TASK_NOTE_MAX_LENGTH}
            rows={3}
            placeholder="例如：需要先确认会议室"
            onChange={(e) => setNote(e.target.value)}
            className="resize-none rounded-xl border-input bg-background transition-smooth focus-visible:shadow-glow focus-visible:ring-ring/50"
          />
        </div>
      </div>
      <div className="shrink-0 space-y-2 border-t border-border bg-popover px-[min(5vw,24px)] py-3">
        {error && (
          <p
            role="alert"
            data-ocid="tasks.edit.error_state"
            className="text-sm font-medium text-destructive"
          >
            {error}
          </p>
        )}

        <DialogFooter className="flex-row flex-wrap items-center gap-1 sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            data-ocid="tasks.edit.delete_button"
            onClick={() => onRequestDelete(task)}
            className="mr-auto min-h-10 rounded-lg px-2 text-destructive transition-smooth hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 className="h-4 w-4" aria-hidden />
            删除
          </Button>
          <div className="ml-auto flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              data-ocid="tasks.edit.cancel_button"
              onClick={onClose}
              className="min-h-10 rounded-lg transition-smooth motion-safe:active:scale-95"
            >
              取消
            </Button>
            <Button
              type="submit"
              data-ocid="tasks.edit.save_button"
              disabled={updateTask.isPending}
              className="min-h-10 rounded-lg px-5 font-semibold transition-smooth hover:-translate-y-px hover:shadow-subtle active:translate-y-0 motion-safe:active:scale-95"
            >
              {updateTask.isPending && (
                <Loader2
                  className="h-4 w-4 motion-safe:animate-spin"
                  aria-hidden
                />
              )}
              保存
            </Button>
          </div>
        </DialogFooter>
      </div>
    </form>
  );
}
