import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useDeleteTask } from "@/hooks/useQueries";
import type { Task } from "@/types";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { RepeatBadge } from "./RepeatBadge";

interface DeleteTaskDialogProps {
  task: Task | null;
  onClose: (deleted?: boolean) => void;
  onCloseAutoFocus: (event: Event) => void;
}

export function DeleteTaskDialog({
  task,
  onClose,
  onCloseAutoFocus,
}: DeleteTaskDialogProps) {
  const deleteTask = useDeleteTask();
  const activeRepeat = task && !task.completed ? (task.repeat ?? null) : null;

  const confirm = () => {
    if (!task) return;
    deleteTask.mutate(task, {
      onSuccess: () => {
        toast.success("任务已删除", { description: task.title });
        onClose(true);
      },
      onError: (err) =>
        toast.error("删除失败", { description: err.message || "请稍后重试" }),
    });
  };

  return (
    <AlertDialog open={!!task} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent
        data-ocid="tasks.delete.dialog"
        onCloseAutoFocus={onCloseAutoFocus}
        className="max-h-[calc(100dvh-24px)] max-w-[min(24rem,calc(100vw-24px))] grid-cols-[minmax(0,1fr)] overflow-y-auto rounded-2xl border-border bg-popover p-[min(6vw,24px)] shadow-float sm:max-w-sm"
      >
        <AlertDialogHeader>
          <span
            className="mb-1 flex h-11 w-11 items-center justify-center rounded-xl pill-date-overdue max-sm:mx-auto"
            aria-hidden
          >
            <Trash2 className="h-5 w-5" />
          </span>
          <AlertDialogTitle className="font-display text-xl font-semibold">
            删除这个任务？
          </AlertDialogTitle>
          {activeRepeat && (
            <div className="pt-0.5 max-sm:flex max-sm:justify-center">
              <RepeatBadge repeat={activeRepeat} date={task?.date} />
            </div>
          )}
          <AlertDialogDescription className="space-y-1.5 [overflow-wrap:anywhere]">
            {activeRepeat ? (
              <>
                <span className="block">
                  删除「{task?.title}
                  」将移除本次待办并停止后续重复，此操作无法撤销。
                </span>
                <span className="block text-xs text-muted-foreground">
                  此前已完成的历史记录不受影响，仍保留在「已完成」中。
                </span>
              </>
            ) : (
              <>「{task?.title}」将被永久删除，此操作无法撤销。</>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2">
          <AlertDialogCancel
            data-ocid="tasks.delete.cancel_button"
            className="rounded-full transition-smooth active:scale-95"
          >
            取消
          </AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            data-ocid="tasks.delete.confirm_button"
            disabled={deleteTask.isPending}
            onClick={confirm}
            className="rounded-lg px-5 font-semibold transition-smooth hover:-translate-y-px hover:shadow-subtle active:translate-y-0 active:scale-95"
          >
            {deleteTask.isPending && (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            )}
            确认删除
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
