import { canRepeatFrom } from "@/lib/repeat";
import { readSteps } from "@/lib/taskSteps";
import { parseLocalDate, timestampToDate } from "@/lib/tasks";
import { Priority, type Task } from "@/types";

const FORMAT = "shixu-tasks";
const REPEAT_VERSION = 2;
const STEPS_VERSION = 3;

export type BackedUpTask = Omit<Task, "id">;

export interface TaskBackup {
  exportedAt: string;
  tasks: BackedUpTask[];
}

export function serializeTaskBackup(tasks: readonly Task[]): string {
  const records = tasks.map((task) => {
    const {
      title,
      priority,
      date,
      repeat,
      note,
      completed,
      createdAt,
      completedAt,
    } = task;
    const steps = readSteps(task.steps);
    return {
      title,
      priority,
      date,
      repeat: repeat
        ? { frequency: repeat.frequency, anchorDay: repeat.anchorDay }
        : undefined,
      note,
      completed,
      createdAt: createdAt.toString(),
      completedAt: completedAt?.toString() ?? null,
      steps: steps.length ? steps : undefined,
    };
  });
  // Old clients must reject backups whose data they cannot preserve.
  const version = records.some((task) => task.steps)
    ? STEPS_VERSION
    : records.some((task) => task.repeat)
      ? REPEAT_VERSION
      : 1;
  return JSON.stringify(
    {
      format: FORMAT,
      version,
      exportedAt: new Date().toISOString(),
      tasks: records,
    },
    null,
    2,
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readTimestamp(value: unknown, label: string): bigint {
  if (typeof value === "string" && /^-?\d{1,22}$/.test(value)) {
    const timestamp = BigInt(value);
    if (timestampToDate(timestamp)) return timestamp;
  }
  throw new Error(`${label}无效`);
}

function readTask(
  value: unknown,
  index: number,
  version: number,
): BackedUpTask {
  const label = `第 ${index + 1} 项任务`;
  if (!isRecord(value)) throw new Error(`${label}格式无效`);
  const {
    title,
    priority,
    date,
    note,
    completed,
    createdAt,
    completedAt,
    repeat,
    steps,
  } = value;
  if (typeof title !== "string" || !title.trim()) {
    throw new Error(`${label}的标题无效`);
  }
  if (
    priority !== Priority.high &&
    priority !== Priority.medium &&
    priority !== Priority.low
  ) {
    throw new Error(`${label}的优先级无效`);
  }
  if (date !== null && (typeof date !== "string" || !parseLocalDate(date))) {
    throw new Error(`${label}的日期无效`);
  }
  if (note !== null && typeof note !== "string") {
    throw new Error(`${label}的备注无效`);
  }
  if (typeof completed !== "boolean") {
    throw new Error(`${label}的完成状态无效`);
  }
  let rule: Task["repeat"];
  if (repeat != null) {
    if (version < REPEAT_VERSION || completed || !canRepeatFrom(repeat, date)) {
      throw new Error(`${label}的重复规则无效`);
    }
    rule = { frequency: repeat.frequency, anchorDay: repeat.anchorDay };
  }
  let taskSteps: ReturnType<typeof readSteps>;
  try {
    taskSteps = readSteps(steps);
  } catch (error) {
    if (error instanceof Error) throw new Error(`${label}：${error.message}`);
    throw error;
  }
  if (taskSteps.length && version < STEPS_VERSION) {
    throw new Error(`${label}含有任务步骤，备份版本应为第 ${STEPS_VERSION} 版`);
  }

  return {
    title,
    priority,
    date,
    note,
    repeat: rule,
    ...(taskSteps.length ? { steps: taskSteps } : {}),
    completed,
    createdAt: readTimestamp(createdAt, `${label}的创建时间`),
    completedAt:
      completedAt === null
        ? null
        : readTimestamp(completedAt, `${label}的完成时间`),
  };
}

export function parseTaskBackup(text: string): TaskBackup {
  let value: unknown;
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    throw new Error("无法读取 JSON，请选择完整的拾序备份文件");
  }
  if (!isRecord(value) || value.format !== FORMAT) {
    throw new Error("请选择由拾序导出的任务备份");
  }
  const { version } = value;
  if (
    version !== 1 &&
    version !== REPEAT_VERSION &&
    version !== STEPS_VERSION
  ) {
    throw new Error("当前版本无法读取这份备份格式");
  }
  if (
    typeof value.exportedAt !== "string" ||
    !Number.isFinite(Date.parse(value.exportedAt)) ||
    !Array.isArray(value.tasks)
  ) {
    throw new Error("备份缺少有效的导出时间或任务清单");
  }
  return {
    exportedAt: value.exportedAt,
    tasks: value.tasks.map((entry, index) => readTask(entry, index, version)),
  };
}
