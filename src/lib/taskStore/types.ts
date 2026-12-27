import type { BackedUpTask } from "@/lib/taskBackup";
import type { Task, TaskFields, TaskId } from "@/types";

export interface TaskDateChange {
  id: TaskId;
  expectedDate: TaskFields["date"];
  date: TaskFields["date"];
}

export interface TaskBackupRestore {
  tasks: readonly BackedUpTask[];
  expectedTasks: readonly Task[];
}

export interface TaskStore {
  list(today: string): Promise<Task[]>;
  create(fields: TaskFields): Promise<Task>;
  createMany(fields: TaskFields[]): Promise<Task[]>;
  update(id: TaskId, fields: TaskFields): Promise<Task>;
  /** Updates only the date of an open task when its current date matches. */
  reschedule?(change: TaskDateChange): Promise<Task>;
  restoreBackup?(backup: TaskBackupRestore): Promise<void>;
  /** The local store checks the previous completion inside the write transaction. */
  complete(
    id: TaskId,
    completed: boolean,
    expected?: Pick<Task, "completed" | "completedAt">,
  ): Promise<Task>;
  remove(id: TaskId): Promise<void>;
}

export const TASK_NOT_FOUND = "任务不存在或已被删除";
