import type { BackedUpTask } from "@/lib/taskBackup";
import type { RepeatRule, Task, TaskFields, TaskId } from "@/types";

export interface TaskDateChange {
  task: Task;
  date: TaskFields["date"];
  repeat: TaskFields["repeat"];
  stepChange?: "reset" | { restore: TaskFields["steps"] };
}

export interface TaskStepChange {
  task: Task;
  index: number;
  completed: boolean;
}

export interface TaskCompletion {
  task: Task;
  /** Keep the original rule for undo even if the next occurrence is the last. */
  next?: { task: Task; rule: RepeatRule };
}

export interface TaskBackupRestore {
  tasks: readonly BackedUpTask[];
  expectedTasks: readonly Task[];
}

/** The exact list seen by the failed write, for the next confirmation. */
export class BackupConflictError extends Error {
  readonly currentTasks: readonly Task[];

  constructor(tasks: readonly Task[]) {
    super("当前清单有新改动，请核对后再确认恢复");
    this.currentTasks = tasks;
  }
}

export interface TaskStore {
  supportsRepeat?: boolean;
  list(today: string): Promise<Task[]>;
  create(fields: TaskFields): Promise<Task>;
  createMany(fields: TaskFields[]): Promise<Task[]>;
  update(id: TaskId, fields: TaskFields, expected: Task): Promise<Task>;
  /** Moves an open task; stepChange resets or restores steps when skipping a recurring task. */
  reschedule?(change: TaskDateChange): Promise<Task>;
  setStep?(change: TaskStepChange): Promise<Task>;
  restoreBackup?(backup: TaskBackupRestore): Promise<void>;
  /** The local store checks the previous completion inside the write transaction. */
  complete(
    id: TaskId,
    completed: boolean,
    expected: Task,
    undoNext?: TaskCompletion["next"],
  ): Promise<TaskCompletion>;
  remove(id: TaskId, expected: Task): Promise<void>;
}

export const TASK_NOT_FOUND = "任务不存在或已被删除";
