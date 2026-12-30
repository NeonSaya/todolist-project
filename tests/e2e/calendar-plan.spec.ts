import { type Page, expect, test } from "@playwright/test";
import { Priority, type Task, type TaskFields } from "../../src/types";
import { records } from "./taskRecords";

const FIXED_NOW = new Date("2027-02-01T10:00:00+08:00");
const TARGET_DAY = "2027-02-03";
const CALENDAR_URL = `/?view=calendar&day=${TARGET_DAY}`;
const TARGET_LABEL = "2月3日 周三";

const trigger = (page: Page) => page.getByTestId("tasks.calendar.plan.trigger");
const dialog = (page: Page) => page.getByTestId("tasks.calendar.plan.dialog");
const searchInput = (page: Page) =>
  page.getByTestId("tasks.calendar.plan.search");
const selectAll = (page: Page) => page.getByTestId("tasks.calendar.plan.all");
const item = (page: Page, index: number) =>
  page.getByTestId(`tasks.calendar.plan.item.${index}`);
const submit = (page: Page) => page.getByTestId("tasks.calendar.plan.submit");
const errorBox = (page: Page) => page.getByTestId("tasks.calendar.plan.error");
const refreshButton = (page: Page) =>
  page.getByTestId("tasks.calendar.plan.refresh");
const undoButton = (page: Page) =>
  page.getByRole("button", { name: "撤销", exact: true });

async function openCalendar(page: Page) {
  await page.clock.setFixedTime(FIXED_NOW);
  await page.goto(CALENDAR_URL);
  await expect(trigger(page)).toBeVisible();
}

async function seedInbox(page: Page, items: TaskFields[]) {
  await page.evaluate(async (fields) => {
    const modulePath = "/src/lib/taskStore/local.ts";
    const { localTaskStore } = await import(modulePath);
    await localTaskStore.createMany(fields);
  }, items);
  await page.reload();
  await expect(trigger(page)).toBeVisible();
}

test("空待安排打开与 Esc 关闭后焦点回到入口", async ({ page }) => {
  await openCalendar(page);
  await expect(trigger(page)).toContainText("从待安排选");
  await expect(trigger(page)).toContainText("0");

  await trigger(page).click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page)).toContainText(`安排到 ${TARGET_LABEL}`);
  await expect(dialog(page)).toContainText("待安排里暂无任务");
  await expect(submit(page)).toBeDisabled();

  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  await expect(trigger(page)).toBeFocused();

  await seedInbox(page, [
    {
      title: "整理季度账单",
      priority: Priority.high,
      date: null,
      note: null,
    },
    {
      title: "预约保养",
      priority: Priority.low,
      date: null,
      note: null,
    },
  ]);
  await expect(trigger(page)).toContainText("2");

  await trigger(page).click();
  await expect(dialog(page)).toBeVisible();
  await expect(searchInput(page)).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  await expect(trigger(page)).toBeFocused();
});

test("跨搜索多选与全选当前结果不误写，并保留步骤、备注、优先级与撤销", async ({
  page,
}) => {
  await openCalendar(page);
  await seedInbox(page, [
    {
      title: "整理报税发票",
      priority: Priority.high,
      date: null,
      note: "含电子票据",
      steps: [
        { title: "导出流水", completed: true },
        { title: "核对税额", completed: false },
      ],
    },
    {
      title: "预约季度体检",
      priority: Priority.medium,
      date: null,
      note: "本周空腹前往",
      steps: [{ title: "带医保卡", completed: false }],
    },
    {
      title: "采购办公耗材",
      priority: Priority.low,
      date: null,
      note: "本周补充纸张与墨盒",
    },
    {
      title: "归档旧合同",
      priority: Priority.low,
      date: null,
      note: "暂不处理",
    },
  ]);

  const initialRecords = await records(page);
  const untouchedBefore = initialRecords.filter(
    (task) => task.title === "采购办公耗材" || task.title === "归档旧合同",
  );
  const plannedBefore = initialRecords.filter(
    (task) => task.title === "整理报税发票" || task.title === "预约季度体检",
  );

  await expect(page.getByTestId("nav.view.inbox.link")).toContainText("4");
  await expect(page.getByTestId("nav.view.upcoming.link")).toContainText("3");
  await expect(page.getByTestId("tasks.calendar.summary")).toContainText(
    "待办 6",
  );

  await trigger(page).click();
  await searchInput(page).fill("核对税额");
  await expect(item(page, 1)).toContainText("整理报税发票");
  await expect(item(page, 1)).toContainText("第 2 步 · 核对税额");
  await expect(item(page, 1)).toContainText("高");
  await expect(item(page, 1)).toContainText("1/2");
  await item(page, 1).click();

  await searchInput(page).fill("本周");
  await expect(item(page, 1)).toContainText("预约季度体检");
  await expect(item(page, 2)).toContainText("采购办公耗材");
  await expect(dialog(page)).toContainText("已选 1 项（含 1 项未显示）");

  // Select and clear only the current search results without losing the hidden pick.
  await selectAll(page).click();
  await expect(selectAll(page)).toBeChecked();
  await expect(dialog(page)).toContainText("已选 3 项（含 1 项未显示）");
  await selectAll(page).click();
  await expect(selectAll(page)).not.toBeChecked();
  await expect(dialog(page)).toContainText("已选 1 项（含 1 项未显示）");

  await item(page, 1).click();
  const review = page.getByTestId("tasks.calendar.plan.review");
  await review.click();
  await expect(searchInput(page)).toHaveCount(0);
  await expect(item(page, 1)).toContainText("整理报税发票");
  await expect(item(page, 2)).toContainText("预约季度体检");
  await expect(item(page, 3)).toHaveCount(0);
  await item(page, 1).click();
  await expect(submit(page)).toHaveText("安排 1 项");
  await expect(item(page, 1)).not.toBeChecked();
  await item(page, 1).click();
  await review.click();
  await expect(searchInput(page)).toHaveValue("本周");
  await dialog(page).getByRole("button", { name: "清空搜索" }).first().click();
  await expect(selectAll(page)).toHaveAttribute("aria-checked", "mixed");
  await expect(dialog(page)).toContainText("已选 2 项");
  await expect(submit(page)).toContainText("安排 2 项");

  await submit(page).click();
  await expect(dialog(page)).toBeHidden();
  await expect(
    page.getByText(`已安排 2 项到 ${TARGET_LABEL}`, { exact: true }),
  ).toBeVisible();

  await expect(page.getByTestId("nav.view.inbox.link")).toContainText("2");
  await expect(page.getByTestId("nav.view.upcoming.link")).toContainText("5");
  await expect(page.getByTestId("tasks.calendar.summary")).toContainText(
    "待办 8",
  );
  await expect(
    page.getByTestId(`tasks.calendar.day.${TARGET_DAY}`),
  ).toHaveAttribute("aria-label", /待办 2 项/);

  const agenda = page.getByTestId("tasks.calendar.agenda");
  await expect(agenda).toContainText("整理报税发票");
  await expect(agenda).toContainText("含电子票据");
  await expect(agenda).toContainText("预约季度体检");
  await expect(agenda).toContainText("本周空腹前往");
  await expect(
    page.getByRole("button", { name: "步骤进度：整理报税发票" }),
  ).toContainText("1/2");
  await page.getByRole("button", { name: "步骤进度：整理报税发票" }).click();
  await expect(
    page.getByRole("checkbox", { name: "步骤 1：导出流水" }),
  ).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: "步骤 2：核对税额" }),
  ).not.toBeChecked();
  await expect(agenda).not.toContainText("采购办公耗材");
  await expect(agenda).not.toContainText("归档旧合同");

  const afterPlan = await records(page);
  expect(
    afterPlan.filter(
      (task) => task.title === "采购办公耗材" || task.title === "归档旧合同",
    ),
  ).toStrictEqual(untouchedBefore);
  expect(
    afterPlan.filter(
      (task) => task.title === "整理报税发票" || task.title === "预约季度体检",
    ),
  ).toStrictEqual(plannedBefore.map((task) => ({ ...task, date: TARGET_DAY })));

  await undoButton(page).click();
  await expect(page.getByText("已撤销排期", { exact: true })).toBeVisible();
  await expect(page.getByTestId("nav.view.inbox.link")).toContainText("4");
  await expect(page.getByTestId("nav.view.upcoming.link")).toContainText("3");
  await expect(page.getByTestId("tasks.calendar.summary")).toContainText(
    "待办 6",
  );
  await expect(page.getByTestId("tasks.calendar.empty")).toBeVisible();
  expect(await records(page)).toStrictEqual(initialRecords);
});

test("双窗口打开弹窗后另一页更改任务，冲突不误覆盖，刷新重选后保留最新内容", async ({
  context,
  page,
}) => {
  await openCalendar(page);
  await seedInbox(page, [
    {
      title: "对接供应商报价",
      priority: Priority.high,
      date: null,
      note: "原始备注",
    },
    {
      title: "整理会议纪要",
      priority: Priority.medium,
      date: null,
      note: "待发全员",
    },
  ]);

  const other = await context.newPage();
  await openCalendar(other);
  await trigger(page).click();
  await trigger(other).click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(other)).toBeVisible();

  await item(page, 1).click();
  await item(page, 2).click();
  await expect(submit(page)).toContainText("安排 2 项");

  await other.getByTestId("tasks.calendar.plan.cancel").click();
  await other.getByTestId("nav.view.inbox.link").click();
  await other
    .getByRole("button", { name: "对接供应商报价", exact: true })
    .click();
  const edit = other.getByRole("dialog", { name: "编辑任务" });
  await edit.getByLabel(/^备注/).fill("已更新最终报价");
  await edit.getByRole("button", { name: "保存", exact: true }).click();
  await expect(edit).toBeHidden();

  await submit(page).click();
  await expect(errorBox(page)).toBeVisible();
  await expect(errorBox(page)).toContainText("所选任务已更改");
  await expect(refreshButton(page)).toBeVisible();
  await expect(dialog(page)).toBeVisible();

  const afterConflict = await records(page);
  const vendorAfterConflict = afterConflict.find(
    (task) => task.title === "对接供应商报价",
  );
  const notesAfterConflict = afterConflict.find(
    (task) => task.title === "整理会议纪要",
  );
  expect(vendorAfterConflict).toMatchObject({
    date: null,
    note: "已更新最终报价",
  });
  expect(notesAfterConflict).toMatchObject({ date: null, note: "待发全员" });

  await refreshButton(page).click();
  await expect(errorBox(page)).toHaveCount(0);
  await expect(dialog(page)).toContainText(
    "保留 1 项未改动的选择，1 项已变化或移出，请核对",
  );
  await expect(item(page, 1)).toContainText("已更新最终报价");
  await expect(item(page, 1)).not.toBeChecked();
  await expect(item(page, 2)).toBeChecked();

  await item(page, 1).click();
  await expect(submit(page)).toContainText("安排 2 项");
  await submit(page).click();
  await expect(dialog(page)).toBeHidden();
  await expect(
    page.getByText(`已安排 2 项到 ${TARGET_LABEL}`, { exact: true }),
  ).toBeVisible();

  const afterRetry = await records(page);
  expect(
    afterRetry.find((task) => task.title === "对接供应商报价"),
  ).toMatchObject({ date: TARGET_DAY, note: "已更新最终报价" });
  expect(
    afterRetry.find((task) => task.title === "整理会议纪要"),
  ).toMatchObject({ date: TARGET_DAY, note: "待发全员" });
});

test("提交后另一页修改任务，整批撤销失败且不覆盖", async ({
  context,
  page,
}) => {
  await openCalendar(page);
  await seedInbox(page, [
    {
      title: "撰写发版说明",
      priority: Priority.high,
      date: null,
      note: null,
      steps: [{ title: "整理变更", completed: false }],
    },
    {
      title: "确认设计稿",
      priority: Priority.medium,
      date: null,
      note: "确认深色模式",
    },
  ]);

  const other = await context.newPage();
  await openCalendar(other);

  await trigger(page).click();
  await selectAll(page).click();
  await submit(page).click();
  await expect(
    page.getByText(`已安排 2 项到 ${TARGET_LABEL}`, { exact: true }),
  ).toBeVisible();

  await other.reload();
  await other.getByRole("button", { name: "步骤进度：撰写发版说明" }).click();
  await other.getByRole("checkbox", { name: "步骤 1：整理变更" }).click();
  await expect(
    other.getByRole("button", { name: "步骤进度：撰写发版说明" }),
  ).toContainText("1/1");

  await undoButton(page).click();
  await expect(page.getByText("撤销已取消", { exact: true })).toBeVisible();
  await expect(page.getByText(/所选任务已更改/)).toBeVisible();

  const committed = await records(page);
  expect(committed.find((task) => task.title === "撰写发版说明")).toMatchObject(
    {
      date: TARGET_DAY,
      steps: [{ title: "整理变更", completed: true }],
    },
  );
  expect(committed.find((task) => task.title === "确认设计稿")).toMatchObject({
    date: TARGET_DAY,
    note: "确认深色模式",
  });
  await expect(page.getByTestId("nav.view.inbox.link")).not.toContainText("项");
});

test("存储写入失败时保留选择并可原样重试", async ({ page }) => {
  await openCalendar(page);
  await seedInbox(page, [
    {
      title: "核对账单",
      priority: Priority.high,
      date: null,
      note: null,
    },
    {
      title: "备份相册",
      priority: Priority.low,
      date: null,
      note: null,
    },
  ]);

  await trigger(page).click();
  await selectAll(page).click();
  await expect(submit(page)).toContainText("安排 2 项");

  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name !== "lists") return put.apply(this, args);
      IDBObjectStore.prototype.put = put;
      throw new DOMException("测试本地存储写入失败", "QuotaExceededError");
    };
  });

  await submit(page).click();
  await expect(errorBox(page)).toBeVisible();
  await expect(errorBox(page)).toContainText("本地存储空间不足");
  await expect(refreshButton(page)).toHaveCount(0);
  await expect(dialog(page)).toBeVisible();
  await expect(item(page, 1)).toBeChecked();
  await expect(item(page, 2)).toBeChecked();
  await expect(submit(page)).toContainText("安排 2 项");

  const afterFailure = await records(page);
  expect(
    afterFailure.find((task) => task.title === "核对账单")?.date,
  ).toBeNull();
  expect(
    afterFailure.find((task) => task.title === "备份相册")?.date,
  ).toBeNull();

  await submit(page).click();
  await expect(dialog(page)).toBeHidden();
  await expect(
    page.getByText(`已安排 2 项到 ${TARGET_LABEL}`, { exact: true }),
  ).toBeVisible();
  const afterRetry = await records(page);
  expect(afterRetry.find((task) => task.title === "核对账单")?.date).toBe(
    TARGET_DAY,
  );
  expect(afterRetry.find((task) => task.title === "备份相册")?.date).toBe(
    TARGET_DAY,
  );
});

test.describe("手机触屏", () => {
  test.use({
    viewport: { width: 375, height: 667 },
    hasTouch: true,
    isMobile: true,
  });

  test("触屏打开待安排弹窗、单选排期并撤销", async ({ page }) => {
    await openCalendar(page);
    await seedInbox(page, [
      {
        title: "预约洗牙",
        priority: Priority.medium,
        date: null,
        note: "周三下午",
      },
      {
        title: "买猫粮",
        priority: Priority.low,
        date: null,
        note: null,
      },
    ]);

    await trigger(page).tap();
    await expect(dialog(page)).toBeVisible();
    await expect(searchInput(page)).not.toBeFocused();
    const bounds = await dialog(page).boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(375);

    await item(page, 1).tap();
    await expect(submit(page)).toContainText("安排 1 项");
    await submit(page).tap();
    await expect(dialog(page)).toBeHidden();
    await expect(
      page.getByText(`已安排 1 项到 ${TARGET_LABEL}`, { exact: true }),
    ).toBeVisible();
    await expect(trigger(page)).toContainText("1");
    await expect(page.getByTestId("tasks.calendar.agenda")).toContainText(
      "预约洗牙",
    );
    await expect(page.getByTestId("tasks.calendar.agenda")).toContainText(
      "周三下午",
    );

    await undoButton(page).tap();
    await expect(page.getByText("已撤销排期", { exact: true })).toBeVisible();
    await expect(trigger(page)).toContainText("2");
    await expect(page.getByTestId("tasks.calendar.empty")).toBeVisible();
    const restored = await records(page);
    expect(restored.find((task) => task.title === "预约洗牙")?.date).toBeNull();
    expect(restored.find((task) => task.title === "买猫粮")?.date).toBeNull();
  });
});

test("跨午夜后仍按弹窗所选日期排期，告知逾期并可整批撤销", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-31T23:59:30+08:00") });
  await page.goto("/?view=calendar");
  await expect(trigger(page)).toBeVisible();
  await seedInbox(page, [
    { title: "核对年末盘点", priority: Priority.high, date: null, note: null },
  ]);
  await trigger(page).click();
  await searchInput(page).fill("盘点");
  await searchInput(page).press("Escape");
  await expect(searchInput(page)).toHaveValue("");
  await item(page, 1).click();
  await page.clock.fastForward(31000);
  await expect(dialog(page).locator("time")).toHaveAttribute(
    "datetime",
    "2026-12-31",
  );
  await expect(dialog(page)).toContainText("安排后将标为逾期");
  await expect(dialog(page)).toContainText("月历已切换日期");
  await submit(page).click();
  await expect(page.getByText("已列入逾期任务")).toBeVisible();
  const stored = async () =>
    (await records(page)).find((task) => task.title === "核对年末盘点");
  expect((await stored())?.date).toBe("2026-12-31");
  await undoButton(page).click();
  await expect(trigger(page)).toContainText("1");
  expect((await stored())?.date).toBeNull();
});

test("窄屏跨年昨天日期与关闭按钮不重叠", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-01-01T10:00:00+08:00"));
  await page.goto("/?view=calendar&day=2026-12-31");
  await expect(trigger(page)).toBeVisible();

  for (const width of [400, 415]) {
    await page.setViewportSize({ width, height: 800 });
    await trigger(page).click();
    await expect(dialog(page)).toBeVisible();

    const dateText = dialog(page).locator("time");
    const closeButton = dialog(page).locator('[data-slot="dialog-close"]');
    await expect(dateText).toContainText("2026年12月31日");
    await expect(dateText).toContainText("昨天");

    const timeBox = await dateText.boundingBox();
    const closeBox = await closeButton.boundingBox();
    expect(timeBox).not.toBeNull();
    expect(closeBox).not.toBeNull();
    const overlaps =
      timeBox!.x < closeBox!.x + closeBox!.width &&
      timeBox!.x + timeBox!.width > closeBox!.x &&
      timeBox!.y < closeBox!.y + closeBox!.height &&
      timeBox!.y + timeBox!.height > closeBox!.y;
    expect(overlaps, `${width}px 下目标日期 time 与关闭按钮重叠`).toBe(false);

    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();
  }
});

test("长列表仅结果区滚动，弹窗外层不滚动", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openCalendar(page);
  await seedInbox(
    page,
    Array.from({ length: 24 }, (_, index) => ({
      title: `待安排长列表事项 ${index + 1}`,
      priority: Priority.medium,
      date: null,
      note: "用于检查内层滚动容器",
    })),
  );

  await trigger(page).click();
  await expect(dialog(page)).toBeVisible();

  const results = page.getByTestId("tasks.calendar.plan.results");
  const initialMetrics = await page.evaluate(() => {
    const dlg = document.querySelector<HTMLElement>(
      '[data-ocid="tasks.calendar.plan.dialog"]',
    );
    const list = document.querySelector<HTMLElement>(
      '[data-ocid="tasks.calendar.plan.results"]',
    );
    if (!dlg || !list) throw new Error("弹窗或结果区不存在");
    return {
      dialogOverflow: dlg.scrollHeight - dlg.clientHeight,
      resultsOverflow: list.scrollHeight - list.clientHeight,
    };
  });
  expect(initialMetrics.resultsOverflow).toBeGreaterThan(0);
  expect(initialMetrics.dialogOverflow).toBeLessThanOrEqual(1);

  const headingBox = await dialog(page)
    .getByRole("heading", { name: "安排待办" })
    .boundingBox();
  expect(headingBox).not.toBeNull();
  await page.mouse.move(
    headingBox!.x + headingBox!.width / 2,
    headingBox!.y + headingBox!.height / 2,
  );
  await page.mouse.wheel(0, 300);
  expect(await dialog(page).evaluate((el) => el.scrollTop)).toBe(0);

  const resultsBox = await results.boundingBox();
  expect(resultsBox).not.toBeNull();
  await page.mouse.move(
    resultsBox!.x + resultsBox!.width / 2,
    resultsBox!.y + Math.min(80, resultsBox!.height / 2),
  );
  await page.mouse.wheel(0, 300);
  await expect
    .poll(() => results.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  expect(await dialog(page).evaluate((el) => el.scrollTop)).toBe(0);
});

test("清空已选、空核对返回选择与刷新后焦点移至搜索框或空态标题", async ({
  context,
  page,
}) => {
  await openCalendar(page);
  await seedInbox(page, [
    {
      title: "焦点核对甲",
      priority: Priority.high,
      date: null,
      note: "原始说明",
    },
    {
      title: "焦点核对乙",
      priority: Priority.medium,
      date: null,
      note: null,
    },
  ]);

  const titleHeading = dialog(page).getByRole("heading", { name: "安排待办" });
  const clearButton = dialog(page).getByRole("button", { name: "清空已选" });
  const reviewButton = page.getByTestId("tasks.calendar.plan.review");

  await trigger(page).click();
  await expect(searchInput(page)).toBeFocused();

  await item(page, 1).click();
  await clearButton.focus();
  await clearButton.press("Enter");
  await expect(clearButton).toHaveCount(0);
  await expect(searchInput(page)).toBeFocused();

  await item(page, 1).click();
  await reviewButton.click();
  await item(page, 1).click();
  await expect(item(page, 1)).not.toBeChecked();
  await reviewButton.focus();
  await reviewButton.press("Enter");
  await expect(reviewButton).toHaveCount(0);
  await expect(searchInput(page)).toBeFocused();

  // Remote edit makes refresh keep remaining tasks and return focus to search.
  const other = await context.newPage();
  await openCalendar(other);
  await other.evaluate(async () => {
    const modulePath = "/src/lib/taskStore/local.ts";
    const { localTaskStore } = await import(modulePath);
    const list: Task[] = await localTaskStore.list("2027-02-01");
    const target = list.find((task) => task.title === "焦点核对甲");
    if (!target) throw new Error("未找到测试任务");
    await localTaskStore.update(
      target.id,
      { ...target, note: "外部已更新" },
      target,
    );
  });

  await item(page, 1).click();
  await submit(page).click();
  await expect(refreshButton(page)).toBeVisible();
  await refreshButton(page).focus();
  await refreshButton(page).press("Enter");
  await expect(item(page, 1)).toContainText("外部已更新");
  await expect(searchInput(page)).toBeFocused();

  // Remote scheduling empties the inbox, so refresh moves focus to the dialog title.
  await other.evaluate(async () => {
    const modulePath = "/src/lib/taskStore/local.ts";
    const { localTaskStore } = await import(modulePath);
    const list: Task[] = await localTaskStore.list("2027-02-01");
    const inbox = list.filter((task) => !task.completed && task.date === null);
    await localTaskStore.planInbox({ tasks: inbox, date: "2027-02-04" });
  });

  await item(page, 1).click();
  await submit(page).click();
  await expect(refreshButton(page)).toBeVisible();
  await refreshButton(page).focus();
  await refreshButton(page).press("Enter");
  await expect(dialog(page)).toContainText("待安排里暂无任务");
  await expect(titleHeading).toBeFocused();
});

test("存储写入失败后收到其他窗口变更仍可刷新重选", async ({
  context,
  page,
}) => {
  await openCalendar(page);
  await seedInbox(page, [
    {
      title: "核对年度预算",
      priority: Priority.high,
      date: null,
      note: "初稿",
    },
    {
      title: "归档会议录音",
      priority: Priority.low,
      date: null,
      note: null,
    },
  ]);

  await trigger(page).click();
  await selectAll(page).click();

  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name !== "lists") return put.apply(this, args);
      IDBObjectStore.prototype.put = put;
      throw new DOMException("测试本地存储写入失败", "QuotaExceededError");
    };
  });

  await submit(page).click();
  await expect(errorBox(page)).toBeVisible();
  await expect(errorBox(page)).toContainText("本地存储空间不足");
  await expect(refreshButton(page)).toHaveCount(0);

  const other = await context.newPage();
  await openCalendar(other);
  await other.evaluate(async () => {
    const modulePath = "/src/lib/taskStore/local.ts";
    const { localTaskStore } = await import(modulePath);
    const list: Task[] = await localTaskStore.list("2027-02-01");
    const target = list.find((task) => task.title === "核对年度预算");
    if (!target) throw new Error("未找到测试任务");
    await localTaskStore.update(target.id, { ...target, note: "终稿" }, target);
  });

  await page.evaluate(() => {
    document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
  });

  await expect(errorBox(page)).toContainText("本地存储空间不足");
  await expect(refreshButton(page)).toBeVisible();

  await refreshButton(page).click();
  await expect(errorBox(page)).toHaveCount(0);
  await expect(dialog(page)).toContainText(
    "保留 1 项未改动的选择，1 项已变化或移出，请核对",
  );
  await expect(item(page, 1)).toContainText("终稿");
  await expect(item(page, 1)).not.toBeChecked();
  await expect(item(page, 2)).toBeChecked();

  await item(page, 1).click();
  await submit(page).click();
  await expect(dialog(page)).toBeHidden();
  await expect(
    page.getByText(`已安排 2 项到 ${TARGET_LABEL}`, { exact: true }),
  ).toBeVisible();

  const saved = await records(page);
  expect(saved.find((task) => task.title === "核对年度预算")).toMatchObject({
    date: TARGET_DAY,
    note: "终稿",
  });
  expect(saved.find((task) => task.title === "归档会议录音")).toMatchObject({
    date: TARGET_DAY,
  });
});
