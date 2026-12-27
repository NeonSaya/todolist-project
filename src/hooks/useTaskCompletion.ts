import { useTaskContext } from "@/components/tasks/taskContext";
import { useSetTaskCompleted } from "@/hooks/useQueries";
import type { Task } from "@/types";
import { toast } from "sonner";

/** List rows and the spotlight use the same completion, failure and undo flow. */
export function useTaskCompletion(task: Task) {
  const mutation = useSetTaskCompleted();
  const { focus } = useTaskContext();
  const pending = mutation.isPending && mutation.variables.task.id === task.id;

  async function changeCompletion(
    completed: boolean,
    undo?: { saved: Task; restore?: () => void },
  ) {
    try {
      const restore = completed ? focus.remember(task) : undefined;
      const saved = await mutation.mutateAsync({
        task: undo?.saved ?? task,
        completed,
      });
      if (completed) {
        toast.success("完成一项任务", {
          description: saved.title,
          action: {
            label: "撤销",
            onClick: () => void changeCompletion(false, { saved, restore }),
          },
        });
      } else {
        undo?.restore?.();
        toast.success("已恢复为未完成", { description: saved.title });
      }
    } catch (error) {
      toast.error(undo ? "撤销失败" : "更新失败", {
        description: error instanceof Error ? error.message : "请稍后重试",
      });
    }
  }

  return {
    done: pending ? mutation.variables.completed : task.completed,
    isPending: pending,
    changeCompletion,
  };
}
