import {
  canRepeatFrom,
  isRepeatRule,
  nextRepeatDate,
  sameRepeat,
} from "@/lib/repeat";
import { sameSteps, sameTask } from "@/lib/taskSnapshot";
import { readSteps } from "@/lib/taskSteps";
import { addDays, parseLocalDate, todayString } from "@/lib/tasks";
import { Priority, type Task, type TaskFields } from "@/types";
import {
  type DBSchema,
  type IDBPDatabase,
  type IDBPTransaction,
  openDB,
} from "idb";
import {
  BackupConflictError,
  InboxPlanConflictError,
  TASK_NOT_FOUND,
  type TaskCompletion,
  type TaskStore,
} from "./types";

interface TaskList {
  nextId: bigint;
  tasks: Task[];
  lastCompletion?: bigint;
}

interface Database extends DBSchema {
  lists: { key: string; value: TaskList };
}

const LIST = "default";
let database: Promise<IDBPDatabase<Database>> | undefined;

function getDatabase() {
  database ??= openDB<Database>("shixu-tasks", 1, {
    upgrade(db) {
      db.createObjectStore("lists");
    },
    terminated() {
      database = undefined;
    },
  }).catch((error) => {
    database = undefined;
    throw error;
  });
  return database;
}

function now() {
  return BigInt(Date.now()) * 1_000_000n;
}

// Date.now() has millisecond resolution. Break ties in the existing nanosecond
// field so a later completion never shares an undo token in the same clock tick.
function completionTime(list: TaskList) {
  const timestamp = now();
  const last = list.lastCompletion;
  list.lastCompletion =
    last !== undefined && last >= timestamp && last < timestamp + 1_000_000n
      ? last + 1n
      : timestamp;
  return list.lastCompletion;
}

function append(list: TaskList, fields: TaskFields, createdAt: bigint): Task {
  const task: Task = {
    ...fields,
    id: list.nextId++,
    createdAt,
    completed: false,
    completedAt: null,
  };
  list.tasks.push(task);
  return task;
}

function newList(today?: string): TaskList {
  const list: TaskList = { nextId: 1n, tasks: [] };
  if (!today) return list;

  const samples = [
    ["整理本周的工作计划", Priority.high, 0, "先列出三件最重要的事"],
    ["回复客户的邮件", Priority.medium, 0, null],
    ["去超市采购日用品", Priority.low, 0, "牛奶、鸡蛋、纸巾"],
    ["晨跑 30 分钟", Priority.low, 0, null, true],
    ["缴纳本月水电费", Priority.high, -1, "已经逾期，尽快处理"],
    ["预约牙医复诊", Priority.medium, 1, null],
    ["准备周五的项目汇报", Priority.high, 3, "整理数据并做好演示文稿"],
    ["给家人打个电话", Priority.low, 5, null],
  ] as const;
  const createdAt = now();
  for (const [title, priority, offset, note, completed] of samples) {
    const task = append(
      list,
      { title, priority, date: addDays(today, offset), note },
      createdAt,
    );
    if (completed) {
      task.completed = true;
      task.completedAt = createdAt;
    }
  }
  return list;
}

function validateDate(date: string | null, position = "") {
  if (date !== null && !parseLocalDate(date)) {
    throw new Error(`${position}日期「${date}」无效，应为 YYYY-MM-DD 格式`);
  }
}

function validate({ steps, ...fields }: TaskFields, position = ""): TaskFields {
  const title = fields.title.trim();
  if (!title) throw new Error(`${position}标题不能为空`);
  validateDate(fields.date, position);
  if (fields.repeat != null && !canRepeatFrom(fields.repeat, fields.date)) {
    throw new Error(`${position}请检查重复规则和首次日期`);
  }
  return steps === undefined
    ? { ...fields, title }
    : { ...fields, title, steps: readSteps(steps) };
}

// Updates share a read/write transaction so simultaneous saves always start from the latest list.
async function change<T>(
  update: (list: TaskList) => T,
  seedDate?: string,
): Promise<T> {
  let transaction:
    | IDBPTransaction<Database, ["lists"], "readwrite">
    | undefined;
  try {
    const db = await getDatabase();
    transaction = db.transaction("lists", "readwrite", {
      durability: "strict",
    });
    const list = (await transaction.store.get(LIST)) ?? newList(seedDate);
    const result = update(list);
    await Promise.all([transaction.store.put(list, LIST), transaction.done]);
    return result;
  } catch (error) {
    await transaction?.done.catch(() => {});
    if (error instanceof DOMException) {
      throw new Error(
        error.name === "QuotaExceededError"
          ? "本地存储空间不足，请腾出空间后重试"
          : "无法写入本地任务库，请重试",
      );
    }
    throw error;
  }
}

function findTask(list: TaskList, id: Task["id"]): Task {
  const task = list.tasks.find((item) => item.id === id);
  if (!task) throw new Error(TASK_NOT_FOUND);
  return task;
}

function resetSteps(steps: TaskFields["steps"]): TaskFields["steps"] {
  return steps?.map(({ title }) => ({ title, completed: false }));
}

export const localTaskStore: TaskStore = {
  supportsRepeat: true,
  async list(today) {
    try {
      const db = await getDatabase();
      const list = await db.get("lists", LIST);
      return list?.tasks ?? (await change((initial) => initial.tasks, today));
    } catch {
      throw new Error("无法打开本地任务库，请检查磁盘空间或浏览器存储权限");
    }
  },
  async create(fields) {
    const clean = validate(fields);
    return change((list) => append(list, clean, now()));
  },
  async createMany(fields) {
    const clean = fields.map((task, index) =>
      validate(task, `第 ${index + 1} 项：`),
    );
    if (clean.length === 0) return [];
    return change((list) => {
      const createdAt = now();
      return clean.map((task) => append(list, task, createdAt));
    });
  },
  async update(id, fields, expected) {
    const clean = validate(fields);
    return change((list) => {
      const task = findTask(list, id);
      // The editor saves all fields, including ones the user didn't touch.
      if (!sameTask(task, expected)) {
        throw new Error("任务已在其他窗口更改，请重新打开后再编辑");
      }
      if (task.completed && clean.repeat)
        throw new Error("已完成的记录不能设置重复");
      if (
        task.completed &&
        clean.steps !== undefined &&
        !sameSteps(task.steps, clean.steps)
      ) {
        throw new Error("已完成的记录不能修改步骤");
      }
      return Object.assign(task, clean);
    });
  },
  async setStep({ task: expected, index, completed }) {
    return change((list) => {
      const task = findTask(list, expected.id);
      if (task.completed) throw new Error("已完成任务不能勾选步骤");
      if (!sameTask(task, expected)) {
        throw new Error("任务已更改，请核对后再勾选步骤");
      }
      const step = Number.isInteger(index) ? task.steps?.[index] : undefined;
      if (!step || typeof completed !== "boolean") {
        throw new Error("任务步骤或完成状态无效");
      }
      step.completed = completed;
      return task;
    });
  },
  async reschedule({ task: expected, date, repeat, stepChange }) {
    validateDate(date);
    return change((list) => {
      const task = findTask(list, expected.id);
      if (
        task.completed ||
        (task.date ?? null) !== expected.date ||
        !sameRepeat(task.repeat, expected.repeat)
      ) {
        throw new Error("任务日期或完成状态已变化，请按当前任务重新安排");
      }
      // Regular moves leave concurrent edits intact. A skip or its undo may
      // overwrite progress, so require the complete snapshot in those cases.
      if (stepChange && !sameTask(task, expected)) {
        throw new Error("任务已更改，请按当前任务重新安排");
      }
      if (stepChange === "reset" && !task.repeat) {
        throw new Error("只有重复任务才能跳过本次");
      }
      if (stepChange && stepChange !== "reset" && !task.repeat && !repeat) {
        throw new Error("只有重复任务才能恢复跳过前的步骤");
      }
      if (
        task.repeat &&
        (!date || task.repeat.frequency !== repeat?.frequency)
      ) {
        throw new Error("请先在编辑中关闭重复，再移除日期");
      }
      if (repeat && !isRepeatRule(repeat, date)) {
        throw new Error("请检查重复规则和日期");
      }
      const canContinue = canRepeatFrom(repeat, date);
      if (repeat && !canContinue && stepChange !== "reset") {
        throw new Error("下一次日期超出可用范围，请改选更早的日期");
      }
      task.date = date;
      // A skip can reach the last possible date; undo can restore its rule.
      task.repeat = canContinue ? repeat : null;
      if (stepChange === "reset") {
        task.steps = resetSteps(task.steps);
      } else if (stepChange) {
        task.steps =
          stepChange.restore === undefined
            ? undefined
            : readSteps(stepChange.restore);
      }
      return task;
    });
  },
  async planInbox({ tasks, date }) {
    if (!tasks.length) throw new Error("请至少选择一项任务");
    validateDate(date);
    const selectedIds = new Set(tasks.map((task) => task.id));
    if (selectedIds.size !== tasks.length) {
      throw new Error("所选任务中有重复项，请重新选择");
    }

    const expectedDate = date === null ? tasks[0].date : null;
    const invalidUndoDate =
      date === null && (expectedDate === null || !parseLocalDate(expectedDate));
    return change((list) => {
      const selected = new Map<Task["id"], Task>();
      for (const task of list.tasks) {
        if (selectedIds.has(task.id)) selected.set(task.id, task);
      }
      const saved = tasks.map((expected) => {
        const task = selected.get(expected.id);
        if (!task || !sameTask(task, expected)) {
          throw new InboxPlanConflictError();
        }
        if (
          task.completed ||
          task.repeat != null ||
          task.date !== expectedDate ||
          invalidUndoDate
        ) {
          throw new InboxPlanConflictError(
            date === null
              ? "只能撤销安排在同一天且尚未完成的非重复任务"
              : "批量排期要求任务尚未完成、没有日期且未设置重复",
          );
        }
        return task;
      });
      for (const task of saved) task.date = date;
      return saved;
    });
  },
  async restoreBackup({ tasks, expectedTasks }) {
    await change((list) => {
      if (
        list.tasks.length !== expectedTasks.length ||
        !list.tasks.every((task, index) => sameTask(task, expectedTasks[index]))
      ) {
        throw new BackupConflictError(list.tasks);
      }
      // Fresh IDs keep actions from other windows tied to the old tasks.
      list.tasks = tasks.map(({ steps, ...task }) => ({
        ...task,
        ...(steps === undefined ? {} : { steps: readSteps(steps) }),
        id: list.nextId++,
      }));
    });
  },
  async complete(id, completed, expected, undoNext) {
    return change((list) => {
      const task = findTask(list, id);
      if (
        task.completed !== expected.completed ||
        task.completedAt !== expected.completedAt
      ) {
        throw new Error("完成记录已变化，已保留最新状态");
      }
      if (task.completed === completed) return { task };
      if (
        (task.repeat ||
          expected.repeat ||
          undoNext ||
          task.steps?.length ||
          expected.steps?.length) &&
        !sameTask(task, expected)
      ) {
        throw new Error("任务已更改，请核对后重试");
      }
      let next: TaskCompletion["next"];
      if (completed && task.repeat) {
        const { title, note, priority, repeat } = task;
        const date =
          task.date && nextRepeatDate(repeat, task.date, todayString());
        if (!date) throw new Error("下次日期超出范围，请先关闭重复");
        // Transfer the rule to exactly one new pending occurrence. Manually
        // reopening the completed record must not create a parallel series.
        const nextRule = canRepeatFrom(repeat, date) ? repeat : null;
        next = {
          task: append(
            list,
            {
              title,
              note,
              priority,
              date,
              repeat: nextRule,
              steps: resetSteps(task.steps),
            },
            now(),
          ),
          rule: repeat,
        };
        task.repeat = null;
      } else if (!completed && undoNext) {
        const index = list.tasks.findIndex(
          (item) => item.id === undoNext.task.id,
        );
        if (index < 0 || !sameTask(list.tasks[index], undoNext.task)) {
          throw new Error("下一次任务已更改，已保留两条记录");
        }
        list.tasks.splice(index, 1);
        task.repeat = undoNext.rule;
      }
      task.completed = completed;
      task.completedAt = completed ? completionTime(list) : null;
      return { task, next };
    });
  },
  async remove(id, expected) {
    await change((list) => {
      const index = list.tasks.findIndex((task) => task.id === id);
      if (index < 0) throw new Error(TASK_NOT_FOUND);
      if (!sameTask(list.tasks[index], expected))
        throw new Error("任务已更改，请重新确认删除");
      list.tasks.splice(index, 1);
    });
  },
};
