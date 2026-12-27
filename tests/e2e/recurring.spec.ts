import { readFile } from "node:fs/promises";
import { type Page, expect, test } from "@playwright/test";
import { parseTaskBackup } from "../../src/lib/taskBackup";
import type { RepeatFrequency, Task } from "../../src/types";

const JAN_31 = new Date("2027-01-31T12:00:00+08:00");
const title = "核对家庭账单";
const task = (date: string, repeat: unknown) => ({
  title,
  date,
  repeat,
  priority: "high",
  note: "核对水电明细",
  completed: false,
  createdAt: "1000000",
  completedAt: null,
});
const monthly = { frequency: "monthly", anchorDay: 31 };
const trigger = (page: Page, source = "tasks.add") =>
  page.getByTestId(`${source}.repeat.trigger`);
const input = (page: Page) => page.getByTestId("tasks.add.input");
const list = (page: Page) => page.getByTestId("tasks.list");
const undo = (page: Page) =>
  page.getByRole("button", { name: "撤销", exact: true });
const check = (page: Page, name = title) =>
  list(page).getByRole("button", { name: `标记为完成：${name}`, exact: true });
const header = (page: Page) => page.getByTestId("tasks.header.count");
const button = (page: Page, name = title) =>
  list(page).getByRole("button", { name, exact: true });
const upload = (page: Page) => page.getByTestId("settings.backup.file.input");

async function setRepeat(
  page: Page,
  frequency: RepeatFrequency | "none",
  source = "tasks.add",
) {
  await trigger(page, source).click();
  await page.getByTestId(`${source}.repeat.${frequency}`).click();
  await page.getByTestId(`${source}.repeat.apply`).click();
}

function backupFile(tasks: unknown[], version = 2) {
  return {
    name: "重复任务.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        format: "shixu-tasks",
        version,
        exportedAt: JAN_31.toISOString(),
        tasks,
      }),
    ),
  };
}

async function restore(page: Page, tasks: unknown[]) {
  await page.goto("/settings?section=backup");
  await upload(page).setInputFiles(backupFile(tasks));
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("项重复任务");
  await dialog.getByRole("button", { name: "替换并恢复" }).click();
  await expect(page.getByText(`已恢复 ${tasks.length} 项任务`)).toBeVisible();
  await page.getByTestId("nav.view.recurring.link").click();
  await expect(
    page.getByRole("heading", { name: "重复任务", exact: true }),
  ).toBeVisible();
}

async function exported(page: Page) {
  await page.goto("/settings?section=backup");
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "下载备份" }).click();
  const data = await readFile(await (await downloading).path(), "utf8");
  return JSON.parse(data);
}

// Read what was committed, independently of optimistic UI and date filtering.
async function records(page: Page) {
  return page.evaluate(
    () =>
      new Promise<Task[]>((resolve, reject) => {
        const request = indexedDB.open("shixu-tasks");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const get = db
            .transaction("lists", "readonly")
            .objectStore("lists")
            .get("default");
          get.onsuccess = () => {
            db.close();
            resolve(get.result.tasks);
          };
          get.onerror = () => {
            db.close();
            reject(get.error);
          };
        };
      }),
  );
}

test.beforeEach(async ({ context }) => {
  await context.clock.setFixedTime(JAN_31);
});

test("折叠录入栏的重复按钮可直接键盘打开，并紧跟标题的 Tab 顺序", async ({
  page,
}) => {
  await page.goto("/?view=recurring");
  await trigger(page).press("Enter");
  const panel = page.getByTestId("tasks.add.repeat.popover");
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(trigger(page)).toBeFocused();
  await input(page).fill(title);
  await page.keyboard.press("Tab");
  await expect(trigger(page)).toBeFocused();
  await page.keyboard.press("Space");
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(trigger(page)).toBeFocused();
  await expect(input(page)).toHaveValue(title);
});

test("重复任务页只接受有效频率，键盘应用后可直接按回车保存", async ({
  page,
}) => {
  await page.goto("/?view=recurring");
  await input(page).fill(title);
  await trigger(page).press("Enter");
  const apply = page.getByTestId("tasks.add.repeat.apply");
  await expect(apply).toBeDisabled();
  await expect(page.getByTestId("tasks.add.repeat.none")).toHaveCount(0);
  await page.getByTestId("tasks.add.repeat.weekly").press("Enter");
  await apply.press("Enter");
  await expect(input(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(check(page)).toBeVisible();
  await expect(header(page)).toHaveText("1 项");
  await trigger(page).press("Enter");
  await page.keyboard.press("Escape");
  await expect(trigger(page)).toBeFocused();
});

test("应用日期和频率后立即回到标题，弹层不会抢走回车键", async ({ page }) => {
  await page.goto("/?view=upcoming");
  await input(page).fill(title);
  await setRepeat(page, "monthly");
  await expect(input(page)).toBeFocused();
  await page.getByTestId("tasks.add.date.open_modal_button").click();
  await page.getByTestId("tasks.add.date.input").fill("2027-02-15");
  const picker = page.getByTestId("tasks.add.date.popover");
  await expect(picker).toContainText("每月15日 · 下次 3月15日 周一");
  await picker.getByRole("button", { name: "应用日期" }).click();
  await expect(picker).toHaveCount(0);
  await expect(input(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(button(page)).toBeVisible();
  expect((await records(page)).find((t) => t.title === title)).toMatchObject({
    date: "2027-02-15",
    repeat: { frequency: "monthly", anchorDay: 15 },
  });
});

test("用回车确认日期或点快捷日期后，再按回车可直接保存标题", async ({
  page,
}) => {
  await page.goto("/?view=upcoming");
  const date = page.getByTestId("tasks.add.date.open_modal_button");
  const panel = page.getByTestId("tasks.add.date.popover");
  for (const [name, day] of [
    ["整理单据", "2027-02-16"],
    ["提交发票", "2027-02-01"],
  ]) {
    await input(page).fill(name);
    await date.click();
    if (name === "整理单据") {
      await page.getByTestId("tasks.add.date.input").fill(day);
      await page.keyboard.press("Enter");
    } else {
      await panel.getByRole("button", { name: /^明天/ }).click();
    }
    await expect(panel).toHaveCount(0);
    await expect(input(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(button(page, name)).toBeVisible();
    expect((await records(page)).find((t) => t.title === name)?.date).toBe(day);
  }
});

test("恢复确认期间切换窗口，自动刷新不会放行覆盖新建的重复任务", async ({
  page,
  context,
}) => {
  await page.goto("/settings?section=backup");
  await upload(page).setInputFiles(backupFile([], 1));
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("当前的 8 项任务");

  const other = await context.newPage();
  await other.goto("/");
  await input(other).fill(title);
  await setRepeat(other, "monthly");
  await other.getByTestId("tasks.add.submit_button").click();
  await expect(check(other)).toBeVisible();

  // React Query refetches when returning to the tab, even with a dialog open.
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange", { bubbles: true })),
  );
  await expect(page.getByTestId("nav.view.recurring.link")).toContainText("1");
  await dialog.getByRole("button", { name: "替换并恢复" }).click();
  await expect(dialog.getByRole("alert")).toContainText("当前清单有新改动");
  await expect(dialog).toContainText("当前的 9 项任务");
  expect((await records(page)).find((t) => t.title === title)?.repeat).toEqual(
    monthly,
  );
  await dialog.getByRole("button", { name: "取消" }).click();
  await page.reload();
  await expect(page.getByTestId("nav.view.recurring.link")).toContainText("1");
});

test("月末重复任务只安排一次，完成与撤销会一起更新本次记录和下次安排", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await input(page).fill(title);
  await page.getByRole("button", { name: "高优先级" }).click();
  await setRepeat(page, "monthly");
  await page.getByTestId("tasks.add.note.toggle").click();
  await page.getByTestId("tasks.add.note.input").fill("核对水电明细");
  await context.setOffline(true);
  await page.getByTestId("tasks.add.submit_button").click();
  await expect(check(page)).toBeVisible();
  await expect(page.getByTestId("nav.view.recurring.link")).toContainText("1");
  await check(page).click();
  await expect(page.getByText(/已完成，下次 2月28日/)).toBeVisible();
  const entries = (await records(page)).filter((t) => t.title === title);
  expect(entries).toHaveLength(2);
  expect(entries[0]).toMatchObject({
    completed: true,
    date: "2027-01-31",
    repeat: null,
  });
  expect(entries[1]).toMatchObject({
    completed: false,
    date: "2027-02-28",
    repeat: monthly,
    priority: "high",
    note: "核对水电明细",
  });
  await undo(page).click();
  await expect(page.getByText("已撤销完成和下次安排")).toBeVisible();
  const restored = (await records(page)).filter((t) => t.title === title);
  expect(restored).toHaveLength(1);
  expect(restored[0]).toMatchObject({
    completed: false,
    date: "2027-01-31",
    repeat: monthly,
  });
  await context.setOffline(false);
  await page.reload();
  await expect(check(page)).toBeVisible();
});

test("短月只改标题仍保留每月 31 日，改期撤销后规则随备份无损迁移", async ({
  page,
}) => {
  await restore(page, [task("2027-02-28", monthly)]);
  await button(page).click();
  const name = "更新后的账单";
  await page.getByTestId("tasks.edit.input").fill(name);
  await page.getByTestId("tasks.edit.save_button").click();
  await expect(button(page, name)).toBeVisible();
  await list(page)
    .getByRole("button", { name: `改期：${name}` })
    .press("Enter");
  await expect(page.getByRole("button", { name: /^无日期/ })).toHaveCount(0);
  await page.getByTestId("tasks.row.date.input").fill("2027-02-15");
  await page.getByRole("button", { name: "应用日期" }).click();
  await expect(page.getByText("已安排到02-15")).toBeVisible();
  expect((await records(page))[0].repeat).toEqual({
    frequency: "monthly",
    anchorDay: 15,
  });
  await undo(page).click();
  await expect(page.getByText("已撤销改期")).toBeVisible();
  const copy = await exported(page);
  expect(copy.version).toBe(2);
  expect(copy.tasks[0]).toMatchObject({
    title: name,
    repeat: monthly,
    date: "2027-02-28",
  });
  await restore(page, copy.tasks);
  await check(page, name).click();
  await expect(page.getByText(/已完成，下次 3月31日/)).toBeVisible();
  await page.reload();
  await expect(header(page)).toHaveText("1 项");
  expect(
    (await records(page)).filter((t) => !t.completed).map((t) => t.date),
  ).toEqual(["2027-03-31"]);
});

test("编辑时改回原来的二月底，预览和保存都保留每月 31 日", async ({ page }) => {
  await restore(page, [task("2027-02-28", monthly)]);
  await button(page).click();
  const date = page.getByTestId("tasks.edit.date.open_modal_button");
  const field = page.getByTestId("tasks.edit.date.input");
  await date.click();
  await field.fill("2027-02-15");
  await field.press("Enter");
  await expect(trigger(page, "tasks.edit")).toHaveAccessibleName("重复：每月15日");
  await date.click();
  await field.fill("2027-02-28");
  await expect(page.getByTestId("tasks.edit.date.popover")).toContainText(
    "每月31日 · 下次 3月31日 周三",
  );
  await field.press("Enter");
  await page.getByTestId("tasks.edit.save_button").click();
  await expect(page.getByTestId("tasks.edit.dialog")).toBeHidden();
  await check(page).click();
  await expect(page.getByText(/已完成，下次 3月31日/)).toBeVisible();
});

test("另一窗口跳过本次后，旧改期弹层不能覆盖已经续排的日期", async ({
  page,
  context,
}) => {
  await restore(page, [task("2027-02-28", monthly)]);
  const reschedule = (p: Page) =>
    list(p).getByRole("button", { name: `改期：${title}` });
  await reschedule(page).press("Enter");
  const field = page.getByTestId("tasks.row.date.input");
  await field.fill("2027-03-15");
  const other = await context.newPage();
  await other.goto("/?view=recurring");
  await reschedule(other).press("Enter");
  await other.getByRole("button", { name: /^跳过本次/ }).click();
  await expect(other.getByText("已跳过本次，下次 03-31")).toBeVisible();

  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange", { bubbles: true })),
  );
  await expect(list(page)).toContainText("04-30");
  await field.press("Enter");
  await expect(page.getByText("改期失败", { exact: true })).toBeVisible();
  await page.reload();
  await expect(list(page)).toContainText("每月31日");
  await reschedule(page).press("Enter");
  await expect(field).toHaveValue("2027-03-31");
});

test("两个窗口同时补做逾期任务不会重复生成，修改了下一次再撤销不能覆盖新数据", async ({
  page,
  context,
}) => {
  await restore(page, [task("2026-01-01", { frequency: "daily" })]);
  const other = await context.newPage();
  await other.goto("/?view=recurring");
  await expect(check(other)).toBeVisible();
  await Promise.all(
    [page, other].map((p) =>
      p.evaluate(() => {
        document
          .querySelector<HTMLButtonElement>('[data-ocid="tasks.checkbox.1"]')
          ?.click();
      }),
    ),
  );
  await expect
    .poll(async () =>
      [await undo(page).count(), await undo(other).count()].sort(),
    )
    .toEqual([0, 1]);
  const [winner, second] = (await undo(page).count())
    ? [page, other]
    : [other, page];
  await expect(
    second.getByText("完成记录已变化，已保留最新状态"),
  ).toBeVisible();
  await expect(button(second)).toBeVisible();
  await button(second).click();
  await second.getByTestId("tasks.edit.input").fill("变更后的账单");
  await second.getByTestId("tasks.edit.save_button").click();
  await expect(button(second, "变更后的账单")).toBeVisible();
  await undo(winner).click();
  await expect(winner.getByText("撤销失败")).toBeVisible();
  const saved = await records(winner);
  expect(saved).toHaveLength(2);
  expect(saved[0].completed).toBe(true);
  expect(saved[1]).toMatchObject({
    title: "变更后的账单",
    date: "2027-02-01",
    completed: false,
    repeat: { frequency: "daily" },
  });
});

test("续排写入失败不产生半条记录，重开历史不会复制重复规则", async ({
  page,
}) => {
  await restore(page, [task("2027-01-31", { frequency: "weekly" })]);
  await page.getByTestId("nav.view.today.link").click();
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name !== "lists") return put.apply(this, args);
      IDBObjectStore.prototype.put = put;
      throw new DOMException("测试续排失败", "QuotaExceededError");
    };
  });
  const complete = page.getByTestId("tasks.spotlight.complete_button");
  await complete.click();
  await expect(page.getByText("更新失败")).toBeVisible();
  expect(await records(page)).toMatchObject([
    { title, completed: false, repeat: { frequency: "weekly" } },
  ]);
  await complete.click();
  await expect(page.getByText(/已完成，下次 2月7日/)).toBeVisible();
  await list(page)
    .getByRole("button", { name: `标记为未完成：${title}` })
    .click();
  await expect(check(page)).toBeEnabled();
  await check(page).click();
  await expect(page.getByText("完成一项任务")).toBeVisible();
  const all = await records(page);
  expect(all).toHaveLength(2);
  expect(all.filter((t) => t.repeat)).toHaveLength(1);
  expect(all.find((t) => t.repeat)?.date).toBe("2027-02-07");
});

test("含非法重复规则的备份在确认前拒绝，原有任务保持不变", async ({ page }) => {
  await page.goto("/settings?section=backup");
  await upload(page).setInputFiles(backupFile([task("2027-02-15", monthly)]));
  await expect(page.getByRole("alert")).toContainText(
    "第 1 项任务的重复规则无效",
  );
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await upload(page).setInputFiles(
    backupFile([task("2027-01-31", monthly)], 1),
  );
  await expect(page.getByRole("alert")).toContainText("重复规则无效");
  const copy = await exported(page);
  expect(copy.version).toBe(1);
  expect(copy.tasks).toHaveLength(8);
});

test("跳过本次只向前移动，不记完成，撤销后仍按月底安排", async ({ page }) => {
  await restore(page, [task("2027-01-31", monthly)]);
  const skip = async () => {
    await list(page)
      .getByRole("button", { name: `改期：${title}` })
      .press("Enter");
    await page.getByRole("button", { name: /^跳过本次/ }).click();
    await expect(page.getByText("已跳过本次，下次 02-28")).toBeVisible();
  };
  await skip();
  expect(await records(page)).toMatchObject([
    { completed: false, date: "2027-02-28", repeat: monthly },
  ]);
  await undo(page).click();
  await expect(page.getByText("已撤销改期")).toBeVisible();
  expect(await records(page)).toMatchObject([
    { completed: false, date: "2027-01-31", repeat: monthly },
  ]);
  await page.reload();
  await skip();
  await check(page).click();
  await expect(page.getByText(/已完成，下次 3月31日/)).toBeVisible();
  const saved = await records(page);
  expect(saved.map((t) => t.date)).toEqual(["2027-02-28", "2027-03-31"]);
});

test("日历范围内最后一次可独立完成，撤销可恢复重复规则", async ({ page }) => {
  await restore(page, [task("9999-12-30", { frequency: "daily" })]);
  await check(page).click();
  await expect(page.getByText(/已完成，下次 9999年12月31日/)).toBeVisible();
  await expect(header(page)).toHaveText("0 项");
  await undo(page).click();
  await expect(check(page)).toBeVisible();
  await expect(list(page)).toContainText("每天");
  await button(page).hover();
  await list(page)
    .getByRole("button", { name: `改期：${title}` })
    .click();
  await page.getByRole("button", { name: /^跳过本次/ }).click();
  await expect(page.getByText("已跳过本次，下次 9999-12-31")).toBeVisible();
  await expect(header(page)).toHaveText("0 项");
  await undo(page).click();
  await expect(list(page)).toContainText("每天");
  await check(page).click();
  await expect(header(page)).toHaveText("0 项");
  const copy = parseTaskBackup(JSON.stringify(await exported(page)));
  expect(copy.tasks).toMatchObject([
    { date: "9999-12-30", completed: true },
    { date: "9999-12-31", completed: false },
  ]);
  await page.getByTestId("nav.view.upcoming.link").click();
  await check(page).click();
  await expect(header(page)).toHaveText("0 项");
});

test("无日期任务可从今天开始，取消重复后可以清除日期", async ({ page }) => {
  await page.goto("/?view=inbox");
  await input(page).fill(title);
  await input(page).press("Enter");
  await button(page).click();
  await trigger(page, "tasks.edit").click();
  await page.getByTestId("tasks.edit.repeat.weekdays").click();
  await expect(page.getByTestId("tasks.edit.repeat.preview")).toContainText(
    "今天",
  );
  await expect(page.getByTestId("tasks.edit.repeat.apply")).toContainText(
    "今天",
  );
  await page.getByTestId("tasks.edit.repeat.apply").click();
  await expect(
    page.getByTestId("tasks.edit.date.open_modal_button"),
  ).toHaveAccessibleName("日期：1月31日 周日");
  await page.getByTestId("tasks.edit.save_button").click();
  await expect(page.getByTestId("tasks.edit.dialog")).toBeHidden();
  await page.getByTestId("nav.view.recurring.link").click();
  await expect(button(page)).toBeVisible();
  await button(page).click();
  await setRepeat(page, "none", "tasks.edit");
  await page.getByTestId("tasks.edit.date.open_modal_button").click();
  await page.getByRole("button", { name: /^无日期/ }).click();
  await page.getByTestId("tasks.edit.save_button").click();
  await expect(page.getByTestId("tasks.recurring.start")).toBeVisible();
  await page.getByTestId("nav.view.inbox.link").click();
  await expect(button(page)).toBeVisible();
  expect((await records(page)).find((t) => t.title === title)).toMatchObject({
    date: null,
    repeat: null,
  });
});

test("七日预计项不会写入清单，键盘打开的是当前任务", async ({ page }) => {
  await restore(page, [task("2027-01-31", { frequency: "daily" })]);
  await expect(header(page)).toHaveText("1 项");
  const first = page.getByTestId("tasks.recurring.day.1");
  const second = page.getByTestId("tasks.recurring.day.2");
  await expect(first).toHaveAccessibleName(/1月31日.*已安排 1 项/);
  await expect(second).toHaveAccessibleName(/2月1日.*预计 1 项/);
  await first.press("ArrowRight");
  await expect(second).toBeFocused();
  await second.press("Enter");
  const detail = page.getByTestId("tasks.recurring.detail");
  await expect(detail).toContainText(title);
  await detail.getByRole("button", { name: /编辑当前任务/ }).press("Enter");
  await expect(
    page.getByTestId("tasks.edit.date.open_modal_button"),
  ).toHaveAccessibleName("日期：1月31日 周日");
  await page.keyboard.press("Escape");
  await detail.getByRole("button", { name: "收起当天明细" }).click();
  await expect(second).toBeFocused();
  await expect(detail).toHaveCount(0);
  expect(await records(page)).toHaveLength(1);
  await page.getByTestId("nav.view.upcoming.link").click();
  await expect(header(page)).toHaveText("0 项");
});

test("离线按行预览可逐项选重复，未选择的任务保持一次性", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/smart-add");
  await context.setOffline(true);
  const text = page.getByTestId("smart_add.textarea");
  await text.fill("换滤芯\n整理照片");
  await text.press("Control+Enter");
  await setRepeat(page, "biweekly", "smart_add.suggestion.1");
  await expect(page.getByTestId("smart_add.checked_count")).toContainText(
    "1 条重复任务",
  );
  await page.getByTestId("smart_add.confirm_button").click();
  await expect(page.getByTestId("smart_add.success_state")).toBeVisible();
  const saved = await records(page);
  expect(saved.find((t) => t.title === "换滤芯")).toMatchObject({
    date: "2027-01-31",
    repeat: { frequency: "biweekly" },
  });
  expect(saved.find((t) => t.title === "整理照片")?.repeat).toBeFalsy();
  await page.getByTestId("nav.tab.more.dropdown_menu").click();
  await page.getByTestId("nav.more.recurring.link").click();
  await expect(header(page)).toHaveText("1 项");
  await expect(button(page, "换滤芯")).toBeVisible();
});

test("批量预览和任务行改期都拒绝无法续排的日期，修正后按新日期重复", async ({
  page,
}) => {
  await page.goto("/smart-add");
  const text = page.getByTestId("smart_add.textarea");
  await text.fill(title);
  await text.press("Control+Enter");
  const row = "smart_add.suggestion.1";
  await setRepeat(page, "monthly", row);
  const changeDay = async (source: string, day: string, preview: string) => {
    const panel = page.getByTestId(`${source}.popover`);
    const date = page.getByTestId(`${source}.input`);
    const apply = panel.getByRole("button", { name: "应用日期" });
    await date.fill("9999-12-31");
    await expect(apply).toBeDisabled();
    await expect(panel.getByRole("alert")).toContainText("下一次日期");
    await date.press("Enter");
    await expect(panel).toBeVisible();
    await date.fill(day);
    await expect(panel.getByRole("alert")).toHaveCount(0);
    await expect(panel).toContainText(preview);
    await apply.click();
  };
  await page.getByTestId(`${row}.date.open_modal_button`).click();
  await changeDay(`${row}.date`, "2027-02-12", "每月12日 · 下次 3月12日 周五");
  await expect(trigger(page, row)).toHaveAccessibleName("重复：每月12日");
  await page.getByTestId("smart_add.confirm_button").click();
  await expect(page.getByTestId("smart_add.success_state")).toBeVisible();
  await page.getByTestId("nav.view.recurring.link").click();
  await list(page)
    .getByRole("button", { name: `改期：${title}` })
    .press("Enter");
  await changeDay(
    "tasks.row.date",
    "2027-03-21",
    "每月21日 · 下次 4月21日 周三",
  );
  await expect(page.getByText("已安排到03-21")).toBeVisible();
  await check(page).click();
  await expect(page.getByText(/已完成，下次 4月21日/)).toBeVisible();
});

test.describe("手机重复任务", () => {
  test.use({
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    colorScheme: "dark",
  });
  test("320px 和双倍字号下新建按钮完整可见，能先选频率再填标题", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Page.setFontSizes", {
      fontSizes: { standard: 32, fixed: 26 },
    });
    await page.goto("/?view=recurring");
    const start = page.getByTestId("tasks.recurring.start");
    await expect(start).toBeVisible();
    expect(
      await start.evaluate((button) => {
        const bounds = button.getBoundingClientRect();
        const panel = button.closest("section")?.getBoundingClientRect();
        return (
          panel &&
          bounds.right <= panel.right &&
          bounds.left >= panel.left &&
          button.scrollWidth <= button.clientWidth + 1
        );
      }),
    ).toBe(true);
    await trigger(page).tap();
    await page.getByTestId("tasks.add.repeat.monthly").tap();
    await page.getByTestId("tasks.add.repeat.apply").tap();
    await expect(input(page)).toBeFocused();
    await input(page).fill(title);
    await input(page).press("Enter");
    await expect(check(page)).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
  });

  test("新建时先选频率，退出选择不落库，删除前清楚说明影响", async ({
    page,
  }) => {
    await page.goto("/?view=recurring");
    await page.getByTestId("tasks.recurring.start").tap();
    await expect(input(page)).toBeFocused();
    await input(page).fill(title);
    await input(page).press("Enter");
    await expect(page.getByTestId("tasks.add.field_error")).toContainText(
      "频率",
    );
    await trigger(page).tap();
    await page.getByTestId("tasks.add.repeat.monthly").tap();
    await expect(page.getByTestId("tasks.add.repeat.preview")).toContainText(
      "2月28日",
    );
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("tasks.add.repeat.popover")).toBeHidden();
    expect((await records(page)).filter((t) => t.repeat)).toHaveLength(0);
    await setRepeat(page, "weekly");
    await page.getByTestId("tasks.add.submit_button").tap();
    await expect(check(page)).toBeVisible();
    await expect(page.getByTestId("tasks.recurring.day.7")).toBeVisible();
    await list(page)
      .getByRole("button", { name: `删除：${title}` })
      .tap();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText("停止");
    await dialog.getByRole("button", { name: "取消" }).tap();
    await expect(check(page)).toBeVisible();
    await page.getByTestId("nav.search_mobile.button").tap();
    await page.getByRole("searchbox").fill(title);
    await expect(page.getByRole("list", { name: "搜索结果" })).toContainText(
      "每周日",
    );
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 320, height: 720 });
    await expect(check(page)).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
  });
});
