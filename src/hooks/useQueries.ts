import { getTaskStore } from "@/lib/taskStore";
import type {
  TaskBackupRestore,
  TaskDateChange,
  TaskStore,
} from "@/lib/taskStore/types";
import { todayString } from "@/lib/tasks";
import type { Task, TaskFields, TaskId } from "@/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

const tasksKey = ["tasks"] as const;

export function useListTasks() {
  return useQuery({
    queryKey: tasksKey,
    queryFn: async () => {
      const store = await getTaskStore();
      return {
        tasks: await store.list(todayString()),
        canReschedule: typeof store.reschedule === "function",
        canBackUp: typeof store.restoreBackup === "function",
      };
    },
  });
}

function useTaskMutation<T, V>(
  run: (store: TaskStore, variables: V) => Promise<T>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (variables: V) => run(await getTaskStore(), variables),
    // A rejected write may mean another window saved a newer version.
    onSettled: () => queryClient.invalidateQueries({ queryKey: tasksKey }),
  });
}

export function useCreateTask() {
  return useTaskMutation((store, fields: TaskFields) => store.create(fields));
}

export function useCreateTasks() {
  return useTaskMutation((store, fields: TaskFields[]) =>
    store.createMany(fields),
  );
}

export function useUpdateTask() {
  return useTaskMutation(
    (store, { id, ...fields }: TaskFields & { id: TaskId }) =>
      store.update(id, fields),
  );
}

export function useRescheduleTask() {
  return useTaskMutation((store, change: TaskDateChange) => {
    if (!store.reschedule) throw new Error("请在任务编辑器里调整日期");
    return store.reschedule(change);
  });
}

export function useRestoreTaskBackup() {
  return useTaskMutation((store, backup: TaskBackupRestore) => {
    if (!store.restoreBackup) throw new Error("请选择本地任务清单恢复备份");
    return store.restoreBackup(backup);
  });
}

export function useSetTaskCompleted() {
  return useTaskMutation(
    (store, { task, completed }: { task: Task; completed: boolean }) =>
      store.complete(task.id, completed, task),
  );
}

export function useDeleteTask() {
  return useTaskMutation((store, id: TaskId) => store.remove(id));
}
