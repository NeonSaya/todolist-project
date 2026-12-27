import { useTaskContext } from "@/components/tasks/taskContext";
import { spotlightCandidates, todayString } from "@/lib/tasks";
import type { Task } from "@/types";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const STORAGE_KEY = "shixu-spotlight";

function selectionKey(task: Task, today: string) {
  return `${today}/${task.id}/${task.createdAt}`;
}

function readSelection() {
  try {
    return sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Keep the selection in the layout so edits from search or another view also release it. */
export function useSpotlightChoice(tasks: Task[] | undefined, today: string) {
  const [key, setKey] = useState(readSelection);
  const revision = useRef(0);
  const chosen = useMemo(
    () =>
      key
        ? tasks?.find(
            (task) =>
              !task.completed &&
              task.date &&
              task.date <= today &&
              selectionKey(task, today) === key,
          )
        : undefined,
    [tasks, today, key],
  );

  useEffect(() => {
    if (tasks && key && !chosen) setKey(null);
  }, [tasks, key, chosen]);

  useEffect(() => {
    try {
      if (key) sessionStorage.setItem(STORAGE_KEY, key);
      else sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // The choice still works in memory when browser storage is unavailable.
    }
  }, [key]);

  const choose = useCallback(
    (next: Task | null) => {
      revision.current++;
      setKey(next && selectionKey(next, today));
    },
    [today],
  );

  // Only an explicit undo may restore a released choice. Never replace a newer choice.
  const remember = useCallback(
    (task: Task) => {
      if (!key || selectionKey(task, today) !== key) return;
      const before = revision.current;
      return () => {
        if (revision.current === before && todayString() === today) setKey(key);
      };
    },
    [key, today],
  );

  return useMemo(
    () => ({ chosen, choose, remember }),
    [chosen, choose, remember],
  );
}

export function useSpotlight(tasks: Task[], today: string) {
  const {
    focus: { chosen, choose },
  } = useTaskContext();
  const candidates = useMemo(
    () => spotlightCandidates(tasks, today),
    [tasks, today],
  );
  return {
    candidates,
    spotlight: chosen ?? candidates[0] ?? null,
    pinned: !!chosen,
    choose,
  };
}
