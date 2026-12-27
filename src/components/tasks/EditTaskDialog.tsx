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
import { formatDayHeading } from "@/lib/tasks";
import {
  type Priority,
  type RepeatRule,
  TASK_NOTE_MAX_LENGTH,
  TASK_TITLE_MAX_LENGTH,
  type Task,
} from "@/types";
import { Loader2, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { DateField } from "./DateField";
import { PrioritySelect } from "./PrioritySelect";
import { RepeatField } from "./RepeatField";

interface EditTaskDialogProps {
  task: Task | null;
  canRepeat: boolean;
  today: string;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
  onRequestDelete: (task: Task) => void;
}

export function EditTaskDialog({
  task,
  canRepeat,
  today,
  onClose,
  onCloseAutoFocus,
  onRequestDelete,
}: EditTaskDialogProps) {
  return (
    <Dialog open={!!task} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        data-ocid="tasks.edit.dialog"
        onCloseAutoFocus={onCloseAutoFocus}
        className="max-h-[calc(100dvh-24px)] max-w-[min(28rem,calc(100vw-24px))] grid-cols-[minmax(0,1fr)] overflow-y-auto [&>[data-slot=dialog-close]]:size-[36px] [&>[data-slot=dialog-close]]:right-[8px] [&>[data-slot=dialog-close]]:top-[8px] rounded-2xl border-border bg-popover p-[min(6vw,24px)] shadow-float sm:max-w-md"
      >
        {task && (
          <EditForm
            key={task.id.toString()}
            task={task}
            canRepeat={canRepeat}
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
    <form onSubmit={handleSubmit} className="min-w-0 space-y-5">
      <DialogHeader>
        <DialogTitle className="font-display text-xl font-semibold">
          编辑任务
        </DialogTitle>
        <DialogDescription>
          {showRepeat
            ? "调整标题、优先级、日期或重复规则。"
            : "调整标题、优先级、日期，或补充一句备注。"}
        </DialogDescription>
      </DialogHeader>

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

      {error && (
        <p
          role="alert"
          data-ocid="tasks.edit.error_state"
          className="text-sm font-medium text-destructive"
        >
          {error}
        </p>
      )}

      <DialogFooter className="flex-row flex-wrap items-center gap-2 sm:justify-between">
        <Button
          type="button"
          variant="ghost"
          data-ocid="tasks.edit.delete_button"
          onClick={() => onRequestDelete(task)}
          className="mr-auto rounded-lg text-destructive transition-smooth hover:bg-destructive/10 hover:text-destructive"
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
            className="rounded-lg transition-smooth motion-safe:active:scale-95"
          >
            取消
          </Button>
          <Button
            type="submit"
            data-ocid="tasks.edit.save_button"
            disabled={updateTask.isPending}
            className="rounded-lg px-5 font-semibold transition-smooth hover:-translate-y-px hover:shadow-subtle active:translate-y-0 motion-safe:active:scale-95"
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
    </form>
  );
}
