import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { Task } from "@/types";
import { ListChecks } from "lucide-react";
import { useState } from "react";

interface CompleteTaskDialogProps {
  action: { task: Task; confirm: () => void } | null;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
}

export function CompleteTaskDialog({
  action,
  onClose,
  onCloseAutoFocus,
}: CompleteTaskDialogProps) {
  // Radix keeps the content mounted for the closing animation.
  const [task, setTask] = useState(action?.task);
  if (action && action.task !== task) setTask(action.task);
  const pending = task?.steps?.filter((step) => !step.completed) ?? [];
  return (
    <AlertDialog open={!!action} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent
        data-ocid="tasks.complete.dialog"
        onCloseAutoFocus={onCloseAutoFocus}
        className="max-h-[calc(100dvh-24px)] max-w-[min(26rem,calc(100vw-24px))] grid-cols-[minmax(0,1fr)] overflow-y-auto rounded-2xl border-border bg-popover p-[min(6vw,24px)] shadow-float sm:max-w-md"
      >
        <AlertDialogHeader className="text-left">
          <span className="mb-1 inline-flex size-10 items-center justify-center rounded-xl bg-accent text-primary">
            <ListChecks className="size-5" aria-hidden />
          </span>
          <AlertDialogTitle className="font-display text-xl">
            还有 {pending.length} 个步骤未完成
          </AlertDialogTitle>
          <AlertDialogDescription className="leading-relaxed [overflow-wrap:anywhere]">
            完成「{task?.title}」后，会保留当前的勾选进度。
            {task?.repeat && "下一次任务会从第一步开始。"}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ul
          aria-label="未完成的步骤"
          className="space-y-2 rounded-xl bg-muted p-3 text-sm"
        >
          {pending.slice(0, 3).map((step, index) => (
            <li
              key={`${step.title}-${index}`}
              className="flex items-start gap-2"
            >
              <span
                aria-hidden
                className="mt-1 size-3 shrink-0 rounded-[3px] border border-muted-foreground/60"
              />
              <span className="line-clamp-2 [overflow-wrap:anywhere]">
                {step.title}
              </span>
            </li>
          ))}
          {pending.length > 3 && (
            <li className="pl-5 text-xs text-muted-foreground">
              另有 {pending.length - 3} 个步骤
            </li>
          )}
        </ul>
        <AlertDialogFooter className="gap-2">
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction onClick={action?.confirm} disabled={!action}>
            仍然完成
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
