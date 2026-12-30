import { getTaskStore } from "@/lib/taskStore";
import type {
  InboxPlan,
  TaskBackupRestore,
  TaskCompletion,
  TaskDateChange,
  TaskStepChange,
  TaskStore,
} from "@/lib/taskStore/types";
import { todayString } from "@/lib/tasks";
import type { Task, TaskFields } from "@/types";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

const taskList = queryOptions({
  queryKey: ["tasks"] as const,
  queryFn: async () => {
    const store = await getTaskStore();
    return {
      tasks: await store.list(todayString()),
      canReschedule: typeof store.reschedule === "function",
      canPlanInbox: typeof store.planInbox === "function",
      canBackUp: typeof store.restoreBackup === "function",
      canRepeat: !!store.supportsRepeat,
      canSteps: typeof store.setStep === "function",
    };
  },
});

export function useListTasks() {
  return useQuery(taskList);
}

function useTaskMutation<T, V>(
  run: (store: TaskStore, variables: V) => Promise<T>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (variables: V) => run(await getTaskStore(), variables),
    // A rejected write may mean another window saved a newer version.
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: taskList.queryKey }),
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
    (store, { expected, ...fields }: TaskFields & { expected: Task }) =>
      store.update(expected.id, fields, expected),
  );
}

export function useRescheduleTask() {
  return useTaskMutation((store, change: TaskDateChange) => {
    if (!store.reschedule) throw new Error("请在任务编辑器里调整日期");
    return store.reschedule(change);
  });
}

export function usePlanInbox() {
  return useTaskMutation((store, plan: InboxPlan) => {
    if (!store.planInbox) throw new Error("共享清单暂不支持批量排期");
    return store.planInbox(plan);
  });
}

export function useSetTaskStep() {
  const client = useQueryClient();
  return useTaskMutation(async (store, change: TaskStepChange) => {
    if (!store.setStep) throw new Error("共享清单暂不支持任务步骤");
    const saved = await store.setStep(change);
    // Commit only to the snapshot we wrote. The normal refetch still catches
    // other windows and a failed refetch cannot leave the old controls locked.
    client.setQueryData(
      taskList.queryKey,
      (list) =>
        list && {
          ...list,
          tasks: list.tasks.map((item) =>
            item === change.task ? saved : item,
          ),
        },
    );
    return saved;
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
    (
      store,
      {
        task,
        completed,
        undoNext,
      }: { task: Task; completed: boolean; undoNext?: TaskCompletion["next"] },
    ) => store.complete(task.id, completed, task, undoNext),
  );
}

export function useDeleteTask() {
  return useTaskMutation((store, task: Task) => store.remove(task.id, task));
}
