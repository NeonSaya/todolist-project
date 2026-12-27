import { type Page, expect, test } from "@playwright/test";

const SUNDAY = new Date("2026-11-22T14:00:00+08:00");
const title = "缴纳本月水电费";
const taskButton = (page: Page) =>
  page.getByRole("button", { name: title, exact: true });
const scheduleActions = (page: Page) =>
  page.getByRole("group", { name: `快速安排：${title}` });

test("离线快速改期，写入失败可重试并撤销", async ({ context, page }) => {
  await page.clock.setFixedTime(SUNDAY);
  await page.goto("/?view=overdue");
  const actions = scheduleActions(page);
  const today = actions.getByRole("button", { name: "今天", exact: true });
  await expect(today).toBeVisible();
  await context.setOffline(true);
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name !== "lists") return put.apply(this, args);
      IDBObjectStore.prototype.put = put;
      throw new DOMException("测试本地存储写入失败", "QuotaExceededError");
    };
  });

  await today.click();
  await expect(page.getByText("改期失败", { exact: true })).toBeVisible();
  await expect(taskButton(page)).toBeVisible();
  await today.click();
  await expect(page.getByText("已安排到今天", { exact: true })).toBeVisible();
  await expect(taskButton(page)).toHaveCount(0);
  await page.getByRole("button", { name: "撤销", exact: true }).click();
  await expect(taskButton(page)).toBeVisible();
  await expect(page.getByText("逾期 · 昨天", { exact: true })).toBeVisible();

  await actions.getByRole("button", { name: "明天", exact: true }).click();
  await expect(page.getByText("已安排到明天", { exact: true })).toBeVisible();
  await page.getByTestId("nav.view.upcoming.link").click();
  await context.setOffline(false);
  await page.reload();
  await expect(taskButton(page)).toBeVisible();
  await expect(
    page.getByText("已经逾期，尽快处理", { exact: true }),
  ).toBeVisible();
});

test("手机可把逾期任务移回待安排，再选择具体日期", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(SUNDAY);
  await page.goto("/?view=overdue");
  const chooseDate = scheduleActions(page).getByRole("button", {
    name: "选日期",
  });
  await chooseDate.click();
  await page.getByRole("button", { name: /^无日期/ }).click();
  await expect(page.getByText("已移入待安排", { exact: true })).toBeVisible();
  await expect(taskButton(page)).toHaveCount(0);

  await page.getByTestId("nav.tab.more.dropdown_menu").click();
  await page.getByTestId("nav.more.inbox.link").click();
  await chooseDate.click();
  await page.getByLabel("选择具体日期").fill("2026-11-24");
  await page.getByRole("button", { name: "应用日期" }).click();
  await expect(page.getByText("已安排到11-24", { exact: true })).toBeVisible();
  await expect(taskButton(page)).toHaveCount(0);

  await page.getByTestId("nav.tab.upcoming.link").click();
  await page.getByRole("link", { name: "11月24日 周二，1 项待办" }).click();
  await expect(taskButton(page)).toBeVisible();
});

test("另一窗口改期后，旧撤销不会覆盖新日期", async ({ context, page }) => {
  await page.clock.setFixedTime(SUNDAY);
  await page.goto("/?view=overdue");

  const other = await context.newPage();
  await other.clock.setFixedTime(SUNDAY);
  await scheduleActions(page).getByRole("button", { name: "今天" }).click();
  await expect(page.getByText("已安排到今天", { exact: true })).toBeVisible();

  // The second edit must start from the first window's saved date. A stale
  // editor would correctly be rejected before we get to test the old undo.
  await other.goto("/?view=all");
  await taskButton(other).click();
  const edit = other.getByRole("dialog", { name: "编辑任务" });
  await expect(
    edit.getByTestId("tasks.edit.date.open_modal_button"),
  ).toHaveText("今天");
  await edit.getByLabel(/^备注/).fill("已核对账单金额");
  await edit.getByTestId("tasks.edit.date.open_modal_button").click();
  await other.getByRole("button", { name: /^明天/ }).click();

  await edit.getByRole("button", { name: "保存", exact: true }).click();
  await expect(edit).toBeHidden();

  await page.getByRole("button", { name: "撤销", exact: true }).click();
  await expect(page.getByText("撤销失败", { exact: true })).toBeVisible();
  await page.getByTestId("nav.view.upcoming.link").click();
  await page.getByRole("link", { name: "11月23日 周一，2 项待办" }).click();
  await expect(taskButton(page)).toBeVisible();
  await expect(page.getByText("已核对账单金额", { exact: true })).toBeVisible();
});
