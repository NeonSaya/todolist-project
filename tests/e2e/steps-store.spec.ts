import { type Page, expect, test } from "@playwright/test";
import { parseTaskBackup, serializeTaskBackup } from "../../src/lib/taskBackup";
import type { TaskStore } from "../../src/lib/taskStore/types";
import { Priority, type Task, type TaskFields } from "../../src/types";

const today = "2027-01-31";
const nextDay = "2027-02-01";
const steps = [
  { title: "准备材料", completed: true },
  { title: "提交申请", completed: false },
];
const fields = {
  title: "办理续签",
  date: today,
  note: null,
  priority: Priority.medium,
} satisfies TaskFields;

declare global {
  interface Window {
    stepsTestStore: Required<TaskStore>;
  }
}

async function openStore(page: Page) {
  await page.route("**/steps-store-test", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<script type="module">
        import { localTaskStore } from "/src/lib/taskStore/local.ts";
        window.stepsTestStore = localTaskStore;
      </script>`,
    }),
  );
  await page.goto("/steps-store-test");
  await page.waitForFunction(() => Boolean(window.stepsTestStore));
}

test("有步骤的备份使用第 3 版，旧版可读且不能静默丢弃步骤", () => {
  const task: Task = {
    ...fields,
    id: 1n,
    createdAt: 1000000n,
    completed: false,
    completedAt: null,
  };
  const repeat = { frequency: "monthly", anchorDay: 31 } as const;
  const fixture = {
    ...task,
    repeat,
    steps: [
      { ...steps[0], title: "  准备材料  ", extra: "不要导出" },
      steps[1],
    ],
    extra: "不要导出",
  };
  const backup = serializeTaskBackup([fixture, task]);
  const raw = JSON.parse(backup);
  expect(raw.version).toBe(3);
  expect(raw.tasks[0]).toMatchObject({ repeat, steps });
  expect(raw.tasks[1]).not.toHaveProperty("steps");
  expect(backup).not.toContain("不要导出");
  expect(parseTaskBackup(backup).tasks[0]).toMatchObject({ repeat, steps });
  for (const version of [1, 2]) {
    expect(() =>
      parseTaskBackup(
        JSON.stringify({
          ...raw,
          version,
          tasks: [{ ...raw.tasks[1], steps }],
        }),
      ),
    ).toThrow("备份版本应为第 3 版");
  }
  for (const invalid of [
    null,
    "准备材料",
    [{ ...steps[0], title: " " }],
    [{ ...steps[0], title: "准备\n材料" }],
    [{ ...steps[0], title: "字".repeat(121) }],
    [{ ...steps[0], completed: "true" }],
    Array.from({ length: 31 }, () => steps[0]),
  ]) {
    expect(() =>
      parseTaskBackup(
        JSON.stringify({
          ...raw,
          tasks: [{ ...raw.tasks[0], steps: invalid }],
        }),
      ),
    ).toThrow(/第 1 项任务.*步骤/);
  }
  for (const [record, version] of [
    [{ ...task, steps: [] }, 1],
    [{ ...task, repeat, steps: [] }, 2],
  ] satisfies [Task, number][]) {
    const copy = serializeTaskBackup([record]);
    expect(JSON.parse(copy).version).toBe(version);
    expect(parseTaskBackup(copy).tasks[0]).not.toHaveProperty("steps");
  }
});

test("跨窗口勾选、编辑、删除和恢复都检查最新步骤", async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  await Promise.all([openStore(page), openStore(other)]);
  await expect(
    page.evaluate(
      (draft) =>
        window.stepsTestStore.createMany([
          draft,
          { ...draft, steps: [{ title: "", completed: false }] },
        ]),
      fields,
    ),
  ).rejects.toThrow("步骤无效");

  const draft = { ...fields, steps };
  const task = await page.evaluate(
    (input) => window.stepsTestStore.create(input),
    draft,
  );
  const [snapshot] = await other.evaluate(
    (date) => window.stepsTestStore.list(date),
    today,
  );
  expect(snapshot).toEqual(task);
  expect(snapshot.steps).toEqual(steps);

  const result = await Promise.allSettled(
    [page, other].map((tab) =>
      tab.evaluate(
        (task) =>
          window.stepsTestStore.setStep({ task, index: 1, completed: true }),
        snapshot,
      ),
    ),
  );
  expect(
    result.filter((outcome) => outcome.status === "fulfilled"),
  ).toHaveLength(1);
  const rejected = result.find((outcome) => outcome.status === "rejected");
  expect(rejected?.reason.message).toContain("请核对后再勾选步骤");

  await expect(
    other.evaluate(
      ({ task, fields }) => window.stepsTestStore.update(task.id, fields, task),
      { task, fields },
    ),
  ).rejects.toThrow("重新打开后再编辑");
  await expect(
    other.evaluate((task) => window.stepsTestStore.remove(task.id, task), task),
  ).rejects.toThrow("重新确认删除");
  await expect(
    other.evaluate(
      (task) => window.stepsTestStore.complete(task.id, true, task),
      task,
    ),
  ).rejects.toThrow("请核对后重试");
  const parsed = parseTaskBackup(serializeTaskBackup([task]));
  // Read the custom Error in-page. Its task snapshot contains bigint fields.
  const conflict = await other.evaluate(
    async ({ task, tasks }) => {
      try {
        await window.stepsTestStore.restoreBackup({
          tasks,
          expectedTasks: [task],
        });
      } catch (error) {
        if (error instanceof Error && "currentTasks" in error) {
          return { message: error.message, currentTasks: error.currentTasks };
        }
        throw error;
      }
    },
    { task, tasks: parsed.tasks },
  );
  expect(conflict?.message).toContain("当前清单有新改动");
  expect(conflict?.currentTasks).toEqual([
    { ...task, steps: steps.map((step) => ({ ...step, completed: true })) },
  ]);

  const moved = await other.evaluate(
    ({ task, date }) =>
      window.stepsTestStore.reschedule({ task, date, repeat: null }),
    { task, date: nextDay },
  );
  expect(moved.steps?.map((step) => step.completed)).toEqual([true, true]);

  const edited = await page.evaluate(
    async ({ today, fields }) => {
      const store = window.stepsTestStore;
      const [saved] = await store.list(today);
      return store.update(
        saved.id,
        { ...fields, date: saved.date, note: "带上原件" },
        saved,
      );
    },
    { today, fields },
  );
  expect(edited.steps?.map((step) => step.completed)).toEqual([true, true]);
  const reordered = await page.evaluate(
    ({ task, fields }) =>
      window.stepsTestStore.update(
        task.id,
        {
          ...fields,
          note: task.note,
          date: task.date,
          steps: task.steps?.slice().reverse(),
        },
        task,
      ),
    { task: edited, fields },
  );
  await expect(
    other.evaluate(
      (task) =>
        window.stepsTestStore.setStep({ task, index: 0, completed: false }),
      edited,
    ),
  ).rejects.toThrow("请核对后再勾选步骤");
  const [restored] = await page.evaluate(
    async ({ expected, tasks, today }) => {
      const store = window.stepsTestStore;
      await store.restoreBackup({ tasks, expectedTasks: [expected] });
      return store.list(today);
    },
    { expected: reordered, tasks: parsed.tasks, today },
  );
  expect(restored.id).not.toBe(task.id);
  expect(restored.steps).toEqual(steps);
  await expect(
    other.evaluate(
      (task) =>
        window.stepsTestStore.setStep({ task, index: 0, completed: false }),
      reordered,
    ),
  ).rejects.toThrow("任务不存在或已被删除");
});

test("改期保留步骤，跳过和下次任务重置进度，撤销检查后续变更", async ({
  page,
  context,
}) => {
  await context.clock.setFixedTime(new Date("2027-01-31T12:00:00+08:00"));
  await openStore(page);
  const result = await page.evaluate(
    async ({ fields, steps, nextDay }) => {
      const store = window.stepsTestStore;
      const base = await store.create({
        ...fields,
        steps,
        repeat: { frequency: "daily" },
      });
      const moved = await store.reschedule({
        task: base,
        date: nextDay,
        repeat: base.repeat,
      });
      const skipped = await store.reschedule({
        task: moved,
        date: "2027-02-02",
        repeat: moved.repeat,
        stepChange: "reset",
      });
      const unskipped = await store.reschedule({
        task: skipped,
        date: moved.date,
        repeat: moved.repeat,
        stepChange: { restore: moved.steps },
      });
      const complete = await store.complete(unskipped.id, true, unskipped);
      const reopened = await store.complete(
        complete.task.id,
        false,
        complete.task,
        complete.next,
      );
      return { moved, skipped, unskipped, complete, reopened };
    },
    { fields, steps, nextDay },
  );

  const reset = steps.map((step) => ({ ...step, completed: false }));
  expect(result.moved.steps).toEqual(steps);
  expect(result.skipped.steps).toEqual(reset);
  expect(result.unskipped.steps).toEqual(steps);
  expect(result.complete.task.steps).toEqual(steps);
  expect(result.complete.next?.task.steps).toEqual(reset);
  expect(result.reopened.task.steps).toEqual(steps);

  const other = await context.newPage();
  await openStore(other);
  const skipped = await page.evaluate(
    (task) =>
      window.stepsTestStore.reschedule({
        task,
        date: "2027-02-02",
        repeat: task.repeat,
        stepChange: "reset",
      }),
    result.reopened.task,
  );
  await expect(
    other.evaluate(
      (task) =>
        window.stepsTestStore.setStep({ task, index: 1, completed: true }),
      result.reopened.task,
    ),
  ).rejects.toThrow("请核对后再勾选步骤");
  const progressed = await other.evaluate(
    (task) =>
      window.stepsTestStore.setStep({ task, index: 1, completed: true }),
    skipped,
  );
  await expect(
    page.evaluate(
      ({ skipped, previous }) =>
        window.stepsTestStore.reschedule({
          task: skipped,
          date: previous.date,
          repeat: previous.repeat,
          stepChange: { restore: previous.steps },
        }),
      { skipped, previous: result.reopened.task },
    ),
  ).rejects.toThrow("请按当前任务重新安排");
  const completion = await page.evaluate(
    (task) => window.stepsTestStore.complete(task.id, true, task),
    progressed,
  );
  await expect(
    other.evaluate(
      (task) =>
        window.stepsTestStore.setStep({ task, index: 1, completed: false }),
      completion.task,
    ),
  ).rejects.toThrow("已完成任务不能勾选步骤");
  expect(completion.task.steps?.map((step) => step.completed)).toEqual([
    false,
    true,
  ]);
  if (!completion.next) throw new Error("缺少下次任务");
  await other.evaluate(
    (task) =>
      window.stepsTestStore.setStep({ task, index: 0, completed: true }),
    completion.next.task,
  );
  await expect(
    page.evaluate(
      ({ task, next }) =>
        window.stepsTestStore.complete(task.id, false, task, next),
      completion,
    ),
  ).rejects.toThrow("下一次任务已更改");

  // Historical step progress cannot be overwritten via update, while metadata edits stay allowed.
  await expect(
    page.evaluate(
      ({ task, fields }) =>
        window.stepsTestStore.update(
          task.id,
          {
            ...fields,
            date: task.date,
            steps: [{ title: "改写历史", completed: true }],
          },
          task,
        ),
      { task: completion.task, fields },
    ),
  ).rejects.toThrow("已完成的记录不能修改步骤");
  const updatedHistory = await page.evaluate(
    ({ task, fields }) =>
      window.stepsTestStore.update(
        task.id,
        { ...fields, date: task.date, note: "补充历史备注" },
        task,
      ),
    { task: completion.task, fields },
  );
  expect(updatedHistory.note).toBe("补充历史备注");
  expect(updatedHistory.steps).toEqual(completion.task.steps);

  // Non-recurring tasks cannot use skip reset or restore step changes.
  const oneOff = await page.evaluate(
    (input) => window.stepsTestStore.create(input),
    { ...fields, steps },
  );
  await expect(
    page.evaluate(
      ({ task, nextDay }) =>
        window.stepsTestStore.reschedule({
          task,
          date: nextDay,
          repeat: null,
          stepChange: "reset",
        }),
      { task: oneOff, nextDay },
    ),
  ).rejects.toThrow("只有重复任务才能跳过本次");
  await expect(
    page.evaluate(
      ({ task, nextDay, steps }) =>
        window.stepsTestStore.reschedule({
          task,
          date: nextDay,
          repeat: null,
          stepChange: { restore: steps },
        }),
      { task: oneOff, nextDay, steps },
    ),
  ).rejects.toThrow("只有重复任务才能恢复跳过前的步骤");

  // Skip/undo-skip at 9999-12-30 -> 9999-12-31 must still restore repeat and steps.
  const lastDay = await page.evaluate(
    (input) => window.stepsTestStore.create(input),
    {
      ...fields,
      date: "9999-12-30",
      repeat: { frequency: "daily" as const },
      steps,
    },
  );
  await expect(
    page.evaluate(
      (task) =>
        window.stepsTestStore.reschedule({
          task,
          date: "9999-12-31",
          repeat: task.repeat,
        }),
      lastDay,
    ),
  ).rejects.toThrow("下一次日期超出可用范围");
  const lastSkipped = await page.evaluate(
    (task) =>
      window.stepsTestStore.reschedule({
        task,
        date: "9999-12-31",
        repeat: task.repeat,
        stepChange: "reset",
      }),
    lastDay,
  );
  expect(lastSkipped.repeat).toBeNull();
  expect(lastSkipped.steps).toEqual(reset);
  const lastRestored = await page.evaluate(
    ({ skipped, previous }) =>
      window.stepsTestStore.reschedule({
        task: skipped,
        date: previous.date,
        repeat: previous.repeat,
        stepChange: { restore: previous.steps },
      }),
    { skipped: lastSkipped, previous: lastDay },
  );
  expect(lastRestored.date).toBe("9999-12-30");
  expect(lastRestored.repeat).toEqual({ frequency: "daily" });
  expect(lastRestored.steps).toEqual(steps);
});
