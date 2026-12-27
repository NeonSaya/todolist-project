import { canRepeatFrom } from "@/lib/repeat";
import { parseLocalDate, timestampToDate } from "@/lib/tasks";
import { Priority, type Task } from "@/types";

const FORMAT = "shixu-tasks";
const REPEAT_VERSION = 2;

export type BackedUpTask = Omit<Task, "id">;

export interface TaskBackup {
  exportedAt: string;
  tasks: BackedUpTask[];
}

export function serializeTaskBackup(tasks: readonly Task[]): string {
  return JSON.stringify(
    {
      format: FORMAT,
      // Old clients should reject a backup they would silently strip rules from.
      version: tasks.some((task) => task.repeat) ? REPEAT_VERSION : 1,
      exportedAt: new Date().toISOString(),
      tasks: tasks.map(
        ({
          title,
          priority,
          date,
          repeat,
          note,
          completed,
          createdAt,
          completedAt,
        }) => ({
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
        }),
      ),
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
  supportsRepeat: boolean,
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
    if (!supportsRepeat || completed || !canRepeatFrom(repeat, date)) {
      throw new Error(`${label}的重复规则无效`);
    }
    rule = { frequency: repeat.frequency, anchorDay: repeat.anchorDay };
  }

  return {
    title,
    priority,
    date,
    note,
    repeat: rule,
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
  if (value.version !== 1 && value.version !== REPEAT_VERSION) {
    throw new Error("当前版本无法读取这份备份格式");
  }
  if (
    typeof value.exportedAt !== "string" ||
    !Number.isFinite(Date.parse(value.exportedAt)) ||
    !Array.isArray(value.tasks)
  ) {
    throw new Error("备份缺少有效的导出时间或任务清单");
  }
  const supportsRepeat = value.version === REPEAT_VERSION;
  return {
    exportedAt: value.exportedAt,
    tasks: value.tasks.map((entry, index) =>
      readTask(entry, index, supportsRepeat),
    ),
  };
}
