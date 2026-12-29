import { useSetTaskStep } from "@/hooks/useQueries";
import type { Task } from "@/types";
import { useState, useSyncExternalStore } from "react";

// Rows and the spotlight share the same immutable query snapshot. On success
// it stays locked until React renders the new one. On failure it is reusable.
const pendingSteps = new WeakMap<Task, number>();
const listeners = new WeakMap<Task, Set<() => void>>();

export function isStepPending(task: Task) {
  return pendingSteps.has(task);
}

export function usePendingStep(task: Task) {
  return useSyncExternalStore(
    (listener) => {
      if (!task.steps?.length) return () => {};
      const subscribers = listeners.get(task) ?? new Set<() => void>();
      listeners.set(task, subscribers);
      subscribers.add(listener);
      return () => subscribers.delete(listener);
    },
    () => pendingSteps.get(task) ?? null,
  );
}

function notify(task: Task) {
  for (const listener of listeners.get(task) ?? []) listener();
}

/** The list and spotlight can both be open on the same task. */
export function useTaskStep(task: Task, blocked: boolean) {
  const mutation = useSetTaskStep();
  const pendingIndex = usePendingStep(task);
  const [error, setError] = useState("");

  async function setCompleted(index: number, completed: boolean) {
    const step = task.steps?.[index];
    if (
      blocked ||
      task.completed ||
      !step ||
      step.completed === completed ||
      isStepPending(task)
    ) {
      return;
    }

    pendingSteps.set(task, index);
    notify(task);
    setError("");
    try {
      await mutation.mutateAsync({ task, index, completed });
    } catch (err) {
      pendingSteps.delete(task);
      notify(task);
      setError(
        err instanceof Error && err.message ? err.message : "请稍后重试",
      );
    }
  }

  return { pendingIndex, error, setCompleted };
}
