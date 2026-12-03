import type { Task } from "@/types";
import { createContext, useContext } from "react";

interface TaskActions {
  edit: (task: Task) => void;
  remove: (task: Task) => void;
}

export const TaskActionsContext = createContext<TaskActions | null>(null);

export function useTaskActions() {
  const actions = useContext(TaskActionsContext);
  if (!actions) throw new Error("Task actions require the app layout");
  return actions;
}
