import type { useSpotlightChoice } from "@/hooks/useSpotlight";
import type { Task, TaskView } from "@/types";
import { createContext, useContext } from "react";

interface TaskContextValue {
  today: string;
  canRepeat: boolean;
  canSteps: boolean;
  counts: Record<TaskView, number>;
  focus: ReturnType<typeof useSpotlightChoice>;
  edit: (task: Task) => void;
  remove: (task: Task) => void;
  confirmCompletion: (task: Task, confirm: () => void) => void;
}

export const TaskContext = createContext<TaskContextValue | null>(null);

export function useTaskContext() {
  const context = useContext(TaskContext);
  if (!context) throw new Error("The task page requires the app layout");
  return context;
}
