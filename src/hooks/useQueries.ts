import { getTaskStore } from "@/lib/taskStore";
import type {
  TaskBackupRestore,
  TaskDateChange,
  TaskStore,
} from "@/lib/taskStore/types";
import { todayString } from "@/lib/tasks";
import type { TaskFields, TaskId } from "@/types";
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
    onSuccess: () => queryClient.invalidateQueries({ queryKey: tasksKey }),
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
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (change: TaskDateChange) => {
      const store = await getTaskStore();
      if (!store.reschedule) throw new Error("请在任务编辑器里调整日期");
      return store.reschedule(change);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: tasksKey }),
  });
}

export function useRestoreTaskBackup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (backup: TaskBackupRestore) => {
      const store = await getTaskStore();
      if (!store.restoreBackup) throw new Error("请选择本地任务清单恢复备份");
      await store.restoreBackup(backup);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: tasksKey }),
  });
}

export function useSetTaskCompleted() {
  return useTaskMutation(
    (store, { id, completed }: { id: TaskId; completed: boolean }) =>
      store.complete(id, completed),
  );
}

export function useDeleteTask() {
  return useTaskMutation((store, id: TaskId) => store.remove(id));
}
