import { type Page, expect, test } from "@playwright/test";
import type { Task } from "../../src/types";
import { records } from "./taskRecords";

const JAN_31 = new Date("2027-01-31T12:00:00+08:00");
const DEC_30_9999 = new Date("9999-12-30T12:00:00+08:00");

async function seedTasks(page: Page, tasks: Task[]) {
  await page.evaluate(async (items) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("shixu-tasks", 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains("lists")) {
          request.result.createObjectStore("lists");
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("lists", "readwrite");
      tx.objectStore("lists").put({ nextId: 100n, tasks: items }, "default");
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  }, tasks);
}

test("跳过提示已勾步骤将被重置，普通改期保留进度，撤销可恢复进度", async ({
  context,
  page,
}) => {
  await context.clock.setFixedTime(JAN_31);
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/?view=recurring");
  await seedTasks(page, [
    {
      id: 1n,
      title: "月底账单",
      priority: "high",
      date: "2027-01-31",
      repeat: { frequency: "monthly", anchorDay: 31 },
      note: null,
      completed: false,
      createdAt: 1000000n,
      completedAt: null,
      steps: [
        { title: "核对水费", completed: true },
        { title: "核对电费", completed: true },
        { title: "转账付款", completed: false },
      ],
    },
    {
      id: 2n,
      title: "每日打卡",
      priority: "low",
      date: "2027-01-31",
      repeat: { frequency: "daily" },
      note: null,
      completed: false,
      createdAt: 2000000n,
      completedAt: null,
      steps: [{ title: "签到", completed: false }],
    },
  ]);
  await page.reload();

  // Ordinary move to the same date as nextRepeatDate keeps steps and shifts anchorDay.
  await page.getByRole("button", { name: "改期：月底账单" }).click();
  const popover = page.getByTestId("tasks.row.date.popover");
  const skip = page.getByTestId("tasks.row.date.skip");
  await expect(skip).toHaveAccessibleName(
    "跳过本次，移到2月28日 周日，并重置 2 个已完成步骤",
  );
  await expect(skip).toContainText("重置 2 个已勾步骤");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );

  await page.getByTestId("tasks.row.date.input").fill("2027-02-28");
  await popover.getByRole("button", { name: "应用日期" }).click();
  await expect(page.getByText("已安排到02-28")).toBeVisible();
  await expect(page.getByText("已重置")).toHaveCount(0);
  let saved = (await records(page)).find((task) => task.id === 1n);
  expect(saved).toMatchObject({
    date: "2027-02-28",
    repeat: { frequency: "monthly", anchorDay: 28 },
    steps: [
      { title: "核对水费", completed: true },
      { title: "核对电费", completed: true },
      { title: "转账付款", completed: false },
    ],
  });
  await page
    .locator("[data-sonner-toast]")
    .filter({ hasText: "已安排到02-28" })
    .getByRole("button", { name: "撤销", exact: true })
    .click();
  await expect(page.getByText("已撤销改期")).toBeVisible();

  // Skip resets checked steps, preserves anchorDay, and reports it in the toast.
  await page.getByRole("button", { name: "改期：月底账单" }).click();
  await page.getByTestId("tasks.row.date.skip").click();
  await expect(page.getByText("已跳过本次，下次 02-28")).toBeVisible();
  await expect(page.getByText("已重置 2 个已完成步骤")).toBeVisible();
  saved = (await records(page)).find((task) => task.id === 1n);
  expect(saved).toMatchObject({
    date: "2027-02-28",
    repeat: { frequency: "monthly", anchorDay: 31 },
    steps: [
      { title: "核对水费", completed: false },
      { title: "核对电费", completed: false },
      { title: "转账付款", completed: false },
    ],
  });
  await page
    .locator("[data-sonner-toast]")
    .filter({ hasText: "已跳过本次" })
    .getByRole("button", { name: "撤销", exact: true })
    .click();
  await expect(page.getByText("已恢复 2 个已完成步骤")).toBeVisible();
  saved = (await records(page)).find((task) => task.id === 1n);
  expect(saved).toMatchObject({
    date: "2027-01-31",
    repeat: { frequency: "monthly", anchorDay: 31 },
    steps: [
      { title: "核对水费", completed: true },
      { title: "核对电费", completed: true },
      { title: "转账付款", completed: false },
    ],
  });

  // Skipping a task with zero completed steps omits the reset notice.
  await page.getByRole("button", { name: "改期：每日打卡" }).click();
  await expect(page.getByTestId("tasks.row.date.skip")).toHaveAccessibleName(
    "跳过本次，移到2月1日 周一",
  );
  await expect(page.getByTestId("tasks.row.date.skip")).not.toContainText(
    "重置",
  );
  await page.getByTestId("tasks.row.date.skip").click();
  await expect(page.getByText("已跳过本次，下次 明天")).toBeVisible();
  await expect(page.getByText("已重置")).toHaveCount(0);
});

test("9999-12-30 边界下快捷按钮与手填一致，跳过仍可结束重复并撤销恢复", async ({
  context,
  page,
}) => {
  await context.clock.setFixedTime(DEC_30_9999);
  await page.goto("/?view=overdue");
  await seedTasks(page, [
    {
      id: 1n,
      title: "末日重复",
      priority: "medium",
      date: "9999-12-29",
      repeat: { frequency: "daily" },
      note: null,
      completed: false,
      createdAt: 1000000n,
      completedAt: null,
      steps: [{ title: "核对", completed: true }],
    },
    {
      id: 2n,
      title: "末日一次性",
      priority: "low",
      date: "9999-12-29",
      note: null,
      completed: false,
      createdAt: 2000000n,
      completedAt: null,
    },
  ]);
  await page.reload();

  // Inline quick actions on overdue recurring task disable out-of-range 明天.
  const bar = page.getByRole("group", { name: "快速安排：末日重复" });
  await expect(bar.getByRole("button", { name: "今天" })).toBeEnabled();
  await expect(bar.getByRole("button", { name: /^明天/ })).toBeDisabled();

  // Popover quick choices match manual validation: 明天 and 一周后 disabled, 今天 enabled.
  await bar.getByRole("button", { name: "选日期" }).click();
  const popover = page.getByTestId("tasks.schedule.date.popover");
  await expect(popover.getByRole("button", { name: /^今天/ })).toBeEnabled();
  await expect(popover.getByRole("button", { name: /^明天/ })).toBeDisabled();
  await expect(popover.getByRole("button", { name: /^明天/ })).toContainText(
    "超出范围",
  );
  await expect(popover.getByRole("button", { name: /^一周后/ })).toBeDisabled();
  await expect(popover.getByRole("button", { name: /^一周后/ })).toContainText(
    "超出范围",
  );

  // Skip to 9999-12-31 remains available, explains reset + end of repeat, and undo restores all.
  const skip = page.getByTestId("tasks.schedule.date.skip");
  await expect(skip).toContainText("重置 1 个已勾步骤");
  await skip.click();
  await expect(page.getByText("已跳过本次，下次 明天")).toBeVisible();
  await expect(
    page.getByText("已重置 1 个已完成步骤 · 已抵达最晚日期，重复已结束"),
  ).toBeVisible();
  let [recurring] = await records(page);
  expect(recurring).toMatchObject({
    date: "9999-12-31",
    repeat: null,
    steps: [{ title: "核对", completed: false }],
  });
  await page.getByRole("button", { name: "撤销", exact: true }).click();
  await expect(page.getByText("已恢复 1 个已完成步骤")).toBeVisible();
  [recurring] = await records(page);
  expect(recurring).toMatchObject({
    date: "9999-12-29",
    repeat: { frequency: "daily" },
    steps: [{ title: "核对", completed: true }],
  });

  // Non-recurring task allows 明天 (9999-12-31) but disables 一周后 (year 10000).
  const oneOffBar = page.getByRole("group", { name: "快速安排：末日一次性" });
  await oneOffBar.getByRole("button", { name: "选日期" }).click();
  await expect(popover.getByRole("button", { name: /^明天/ })).toBeEnabled();
  await expect(popover.getByRole("button", { name: /^一周后/ })).toBeDisabled();
  await expect(popover.getByRole("button", { name: /^一周后/ })).toContainText(
    "超出范围",
  );
});
