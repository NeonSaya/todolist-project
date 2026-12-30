import { sameRepeat } from "@/lib/repeat";
import type { Task, TaskFields } from "@/types";

export function sameSteps(
  a: TaskFields["steps"],
  b: TaskFields["steps"],
): boolean {
  const left = a ?? [];
  const right = b ?? [];
  return (
    left.length === right.length &&
    left.every(
      (step, index) =>
        step.title === right[index].title &&
        step.completed === right[index].completed,
    )
  );
}

/** Compare visible data, treating missing optional fields like their empty values. */
export function sameTask(task: Task, expected: Task): boolean {
  return (
    task.id === expected.id &&
    task.title === expected.title &&
    task.priority === expected.priority &&
    task.date === expected.date &&
    sameRepeat(task.repeat, expected.repeat) &&
    task.note === expected.note &&
    task.completed === expected.completed &&
    task.createdAt === expected.createdAt &&
    task.completedAt === expected.completedAt &&
    sameSteps(task.steps, expected.steps)
  );
}
