import { type Page, expect, test } from "@playwright/test";
import type { InboxPlan, TaskStore } from "../../src/lib/taskStore/types";
import { Priority, type Task, type TaskFields } from "../../src/types";

const date = "2027-02-01";
const nextDate = "2027-02-02";
const fields = {
  title: "办理续签",
  date: null,
  note: "带上原件",
  priority: Priority.high,
  steps: [
    { title: "准备材料", completed: true },
    { title: "提交申请", completed: false },
  ],
} satisfies TaskFields;

type PlanResult =
  | { ok: true; tasks: Task[] }
  | { ok: false; conflict: boolean; message: string };

declare global {
  interface Window {
    calendarTestStore: Required<TaskStore>;
    calendarPlanResult: (plan: InboxPlan) => Promise<PlanResult>;
  }
}

async function openStore(page: Page) {
  await page.route("**/calendar-store-test", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<script type="module">
        import { localTaskStore } from "/src/lib/taskStore/local.ts";
        import { InboxPlanConflictError } from "/src/lib/taskStore/types.ts";
        window.calendarTestStore = localTaskStore;
        window.calendarPlanResult = async (plan) => {
          try {
            return { ok: true, tasks: await localTaskStore.planInbox(plan) };
          } catch (error) {
            return {
              ok: false,
              conflict: error instanceof InboxPlanConflictError,
              message: error.message,
            };
          }
        };
      </script>`,
    }),
  );
  await page.goto("/calendar-store-test");
  await page.waitForFunction(() => Boolean(window.calendarPlanResult));
}

function createTasks(page: Page, tasks: TaskFields[]) {
  return page.evaluate(
    (input) => window.calendarTestStore.createMany(input),
    tasks,
  );
}

function readTasks(page: Page) {
  return page.evaluate((day) => window.calendarTestStore.list(day), date);
}

function plan(page: Page, input: InboxPlan) {
  return page.evaluate((input) => window.calendarPlanResult(input), input);
}

test("批量排期按选择顺序返回快照，撤销只还原日期", async ({ page }) => {
  await openStore(page);
  const [first, second, unrelated] = await createTasks(page, [
    fields,
    {
      ...fields,
      title: "预约复诊",
      note: null,
      repeat: null,
      steps: undefined,
    },
    { ...fields, title: "整理书桌" },
  ]);
  const planned = await plan(page, { tasks: [second, first], date });
  expect(planned).toStrictEqual({
    ok: true,
    tasks: [
      { ...second, date },
      { ...first, date },
    ],
  });
  if (!planned.ok) throw new Error(planned.message);
  expect(await readTasks(page)).toStrictEqual([
    { ...first, date },
    { ...second, date },
    unrelated,
  ]);

  expect(await plan(page, { tasks: planned.tasks, date: null })).toStrictEqual({
    ok: true,
    tasks: [second, first],
  });
  expect(await readTasks(page)).toStrictEqual([first, second, unrelated]);
});

test("跨窗口同时安排重叠批次时，只写入成功批次", async ({ page, context }) => {
  const other = await context.newPage();
  await Promise.all([openStore(page), openStore(other)]);
  const [left, shared, right] = await createTasks(page, [
    fields,
    { ...fields, title: "预约复诊" },
    { ...fields, title: "整理书桌" },
  ]);
  const [otherLeft, otherShared, otherRight] = await readTasks(other);
  expect([otherLeft, otherShared, otherRight]).toStrictEqual([
    left,
    shared,
    right,
  ]);

  const [first, second] = await Promise.all([
    plan(page, { tasks: [left, shared], date }),
    plan(other, { tasks: [otherRight, otherShared], date: nextDate }),
  ]);
  expect(first.ok).not.toBe(second.ok);
  const rejected = first.ok ? second : first;
  expect(rejected).toMatchObject({
    ok: false,
    conflict: true,
    message: expect.stringContaining("所选任务已更改"),
  });
  expect(await readTasks(other)).toStrictEqual(
    first.ok
      ? [{ ...left, date }, { ...shared, date }, right]
      : [left, { ...shared, date: nextDate }, { ...right, date: nextDate }],
  );
});

test("另一窗口只改标题或备注也会拒绝整个排期批次", async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  await Promise.all([openStore(page), openStore(other)]);
  const [untouched, original] = await createTasks(page, [
    fields,
    { ...fields, title: "预约复诊" },
  ]);
  let snapshot = original;
  for (const edits of [{ title: "改约复诊" }, { note: "携带检查报告" }]) {
    const changed = await other.evaluate(
      ({ expected, edits }) =>
        window.calendarTestStore.update(
          expected.id,
          { ...expected, ...edits },
          expected,
        ),
      { expected: snapshot, edits },
    );
    expect(
      await plan(page, { tasks: [untouched, snapshot], date }),
    ).toMatchObject({
      ok: false,
      conflict: true,
    });
    expect(await readTasks(page)).toStrictEqual([untouched, changed]);
    snapshot = changed;
  }
});

test("另一窗口变更步骤后撤销冲突，保留整批日期和最新进度", async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  await Promise.all([openStore(page), openStore(other)]);
  const tasks = await createTasks(page, [
    fields,
    { ...fields, title: "预约复诊" },
  ]);
  const planned = await plan(page, { tasks, date });
  if (!planned.ok) throw new Error(planned.message);
  const [unchanged, progressed] = await readTasks(other);
  const updated = await other.evaluate(
    (task) =>
      window.calendarTestStore.setStep({ task, index: 1, completed: true }),
    progressed,
  );

  expect(await plan(page, { tasks: planned.tasks, date: null })).toMatchObject({
    ok: false,
    conflict: true,
    message: expect.stringContaining("所选任务已更改"),
  });
  expect(await readTasks(page)).toStrictEqual([unchanged, updated]);
  expect(updated.steps?.map((step) => step.completed)).toEqual([true, true]);
});

test("空批次、重复选择和无效日期或任务状态均不会写入", async ({ page }) => {
  await openStore(page);
  const [inbox, dated, otherDate, repeating, open] = await createTasks(page, [
    fields,
    { ...fields, title: "取书", date },
    { ...fields, title: "还书", date: nextDate },
    { ...fields, title: "读书", date, repeat: { frequency: "daily" } },
    { ...fields, title: "借书" },
  ]);
  const completed = await page.evaluate(
    async (task) =>
      (await window.calendarTestStore.complete(task.id, true, task)).task,
    open,
  );
  const before = [inbox, dated, otherDate, repeating, completed];
  const rejected = [
    [{ tasks: [], date }, "至少选择一项"],
    [{ tasks: [inbox, inbox], date }, "重复项"],
    [{ tasks: [inbox], date: "2027-02-29" }, "日期「2027-02-29」无效"],
    [{ tasks: [inbox, dated], date }, "没有日期"],
    [{ tasks: [inbox, completed], date }, "尚未完成"],
    [{ tasks: [dated, otherDate], date: null }, "同一天"],
    [{ tasks: [dated, repeating], date: null }, "非重复任务"],
    [{ tasks: [inbox], date: null }, "同一天"],
    [{ tasks: [inbox, { ...inbox, id: 999n }], date }, "所选任务已更改"],
  ] satisfies [InboxPlan, string][];
  for (const [attempt, message] of rejected) {
    expect(await plan(page, attempt)).toMatchObject({
      ok: false,
      message: expect.stringContaining(message),
    });
    expect(await readTasks(page)).toStrictEqual(before);
  }
});

test("数据库中止整批写入时可原样重试", async ({ page }) => {
  await openStore(page);
  const tasks = await createTasks(page, [
    fields,
    { ...fields, title: "预约复诊" },
  ]);
  const attempt = { tasks, date };
  const aborted = await page.evaluate(async (input) => {
    const originalPut = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const request = originalPut.apply(this, args);
      this.transaction.abort();
      return request;
    };
    try {
      return await window.calendarPlanResult(input);
    } finally {
      IDBObjectStore.prototype.put = originalPut;
    }
  }, attempt);
  expect(aborted).toEqual({
    ok: false,
    conflict: false,
    message: "无法写入本地任务库，请重试",
  });
  expect(await readTasks(page)).toStrictEqual(tasks);
  expect(await plan(page, attempt)).toStrictEqual({
    ok: true,
    tasks: tasks.map((task) => ({ ...task, date })),
  });
});
