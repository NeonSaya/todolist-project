export const Priority = { high: "high", medium: "medium", low: "low" } as const;
export type Priority = (typeof Priority)[keyof typeof Priority];
export type TaskId = bigint;
export const TASK_TITLE_MAX_LENGTH = 200;
export const TASK_NOTE_MAX_LENGTH = 1000;
export const TASK_STEP_MAX_LENGTH = 120;
export const TASK_STEPS_MAX_COUNT = 30;

export interface TaskStep {
  title: string;
  completed: boolean;
}

export type RepeatFrequency =
  | "daily"
  | "weekdays"
  | "weekly"
  | "biweekly"
  | "monthly"
  | "yearly";

export interface RepeatRule {
  frequency: RepeatFrequency;
  /** Keeps Jan 31 → Feb 28 → Mar 31 and leap birthdays on their original day. */
  anchorDay?: number;
}

/** Views shown in the sidebar and kept in the URL as `?view=`. */
export type TaskView =
  | "today"
  | "upcoming"
  | "calendar"
  | "overdue"
  | "inbox"
  | "recurring"
  | "all"
  | "completed";

/** Form-level task fields; empty date/note are `null`. */
export interface TaskFields {
  title: string;
  priority: Priority;
  date: string | null;
  note: string | null;
  repeat?: RepeatRule | null;
  steps?: TaskStep[];
}

export interface Task extends TaskFields {
  id: TaskId;
  completed: boolean;
  createdAt: bigint;
  completedAt: bigint | null;
}

export interface TaskDateGroup {
  date: string | null;
  tasks: Task[];
}
