import { type Page, expect, test } from "@playwright/test";

const SUNDAY = new Date("2026-12-27T14:00:00+08:00");
const titleInput = (page: Page) =>
  page.getByRole("textbox", { name: "新任务标题" });
const addDate = (page: Page) =>
  page.getByTestId("tasks.add.date.open_modal_button");
const schedule = (page: Page) =>
  page.getByRole("navigation", { name: "按日期查看" });
const spotlight = (page: Page) =>
  page.getByTestId("tasks.spotlight.edit_button");
const undo = (page: Page) =>
  page.getByRole("button", { name: "撤销", exact: true });

async function chooseFocus(page: Page, title: string) {
  const picker = page.getByRole("button", { name: "换一项", exact: true });
  await picker.press("Enter");
  const panel = page.getByRole("dialog");
  await expect(panel.getByText("晨跑 30 分钟")).toHaveCount(0);
  await expect(panel.getByText("预约牙医复诊")).toHaveCount(0);
  await panel.getByRole("button").filter({ hasText: title }).press("Enter");
  await expect(spotlight(page)).toHaveText(title);
  await expect(picker).toBeFocused();
}

test("下一件事可以手选，完成和撤销后进度与焦点一致", async ({ page }) => {
  await page.clock.setFixedTime(SUNDAY);
  await page.goto("/");
  const initial = "缴纳本月水电费";
  const chosen = "回复客户的邮件";
  await expect(spotlight(page)).toHaveText(initial);
  await chooseFocus(page, chosen);
  await page.reload();
  await expect(spotlight(page)).toHaveText(chosen);
  const progress = page.getByTestId("tasks.overview.progress");
  await expect(progress).toHaveAccessibleName(/25%/);
  await page.getByTestId("tasks.spotlight.complete_button").click();
  await expect(spotlight(page)).toHaveText(initial);
  await expect(progress).toHaveAccessibleName(/50%/);
  await expect(
    page.getByRole("button", { name: `标记为未完成：${chosen}` }),
  ).toBeVisible();
  await undo(page).click();
  await expect(spotlight(page)).toHaveText(chosen);
  await expect(progress).toHaveAccessibleName(/25%/);
  await expect(
    page.getByRole("button", { name: `标记为完成：${chosen}` }),
  ).toBeVisible();
});

test("焦点改期可撤销，跨过本地午夜恢复自动推荐", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-27T23:59:30+08:00") });
  await page.goto("/");
  const chosen = "去超市采购日用品";
  await chooseFocus(page, chosen);
  const card = page.getByTestId("tasks.spotlight.card");
  await card.getByRole("button", { name: /改期/ }).click();
  await page.getByRole("button", { name: /^明天/ }).click();
  await expect(spotlight(page)).toHaveText("缴纳本月水电费");
  await expect(
    page.getByRole("button", { name: chosen, exact: true }),
  ).toHaveCount(0);
  await undo(page).click();
  await expect(spotlight(page)).toHaveText(chosen);
  await page.clock.fastForward(31_000);
  await expect(spotlight(page)).toHaveText("缴纳本月水电费");
  await expect(
    page.getByRole("button", { name: "预约牙医复诊", exact: true }),
  ).toBeVisible();
});

test("另一窗口重新完成后，旧的撤销不会抹掉新完成记录", async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  // Both tabs intentionally share the same millisecond clock.
  await context.clock.setFixedTime(SUNDAY);
  await page.goto("/");
  await other.goto("/?view=completed");
  const name = "整理本周的工作计划";
  const completed = (tab: Page) =>
    tab.getByRole("button", { name: `标记为未完成：${name}` });
  await chooseFocus(page, name);
  await page.getByTestId("tasks.spotlight.complete_button").click();
  await expect(completed(page)).toBeEnabled();
  await other.getByTestId("nav.view.today.link").click();
  await other.reload();
  await completed(other).click();
  await other.getByRole("button", { name: `标记为完成：${name}` }).click();
  await expect(completed(other)).toBeEnabled();
  await undo(page).click();
  await expect(page.getByText("完成记录已变化，已保留最新状态")).toBeVisible();
  await page.reload();
  await expect(completed(page)).toBeVisible();
  await expect(spotlight(page)).toHaveText("缴纳本月水电费");
});

test("选定空日的添加按钮覆盖草稿中手选的其他日期", async ({ page }) => {
  await page.clock.setFixedTime(SUNDAY);
  await page.goto("/?view=upcoming&day=2026-12-29");
  await titleInput(page).fill("确认出发时间");
  await addDate(page).click();
  await page.getByRole("button", { name: /^无日期/ }).click();
  await expect(addDate(page)).toContainText("无日期");
  await page.getByRole("button", { name: "添加当天任务" }).click();
  await expect(titleInput(page)).toHaveValue("确认出发时间");
  await expect(addDate(page)).toHaveAttribute(
    "aria-label",
    "日期：12月29日 周二",
  );
  await titleInput(page).press("Enter");
  await expect(
    page.getByRole("button", { name: "确认出发时间", exact: true }),
  ).toBeVisible();
});

test("跨年翻周、选日、返回和刷新，保留录入草稿并跟随选择改期", async ({
  page,
}) => {
  await page.clock.setFixedTime(SUNDAY);
  await page.goto("/?view=upcoming");
  const previous = page.getByRole("button", { name: "上一周" });
  const next = page.getByRole("button", { name: "下一周" });
  await expect(previous).toBeDisabled();
  await next.press("Enter");
  await expect(page).toHaveURL(/week=2027-01-04/);
  await expect(
    page.getByRole("heading", { name: "这 7 天暂无安排" }),
  ).toBeVisible();
  await expect(page.getByTestId("tasks.header.count")).toHaveText("0 项");
  await expect(addDate(page)).toContainText("2027-01-04");

  await titleInput(page).fill("新年体检");
  await page.getByRole("button", { name: "高优先级" }).click();
  await page.getByRole("button", { name: "备注", exact: true }).click();
  await page.getByRole("textbox", { name: "备注" }).fill("带证件");
  await addDate(page).click();
  await page.getByRole("button", { name: /^无日期/ }).click();
  const wednesday = schedule(page).getByRole("link", { name: /1月6日 周三/ });
  await wednesday.click();
  await expect(addDate(page)).toContainText("2027-01-06");
  await expect(titleInput(page)).toHaveValue("新年体检");
  await expect(page.getByRole("button", { name: "高优先级" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await titleInput(page).press("Enter");
  await expect(wednesday).toHaveAccessibleName(/1月6日 周三，1 项待办/);
  await page.reload();
  await expect(wednesday).toHaveAttribute("aria-current", /^(true|page)$/);
  await expect(page.getByText("带证件", { exact: true })).toBeVisible();
  await previous.click();
  await expect(page.getByTestId("tasks.header.count")).toHaveText("3 项");
  await expect(
    page.getByRole("button", { name: "新年体检", exact: true }),
  ).toHaveCount(0);
  await page.goBack();
  await expect(wednesday).toHaveAttribute("aria-current", /^(true|page)$/);
  await schedule(page)
    .getByRole("link", { name: /^全部日期/ })
    .click();
  await expect(page.getByTestId("tasks.header.count")).toHaveText("4 项");
  await expect(page.getByText("带证件", { exact: true })).toBeVisible();
});

test("远期日期链接自动定位闰日，任务行可改到今天再撤销", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(SUNDAY);
  await page.goto("/?view=upcoming&day=2028-02-29");
  const leapDay = schedule(page).getByRole("link", { name: /2月29日 周二/ });
  await expect(leapDay).toHaveAttribute("aria-current", /^(true|page)$/);
  await expect(addDate(page)).toContainText("2028-02-29");
  await titleInput(page).fill("四年一次的纪念日");
  await titleInput(page).press("Enter");
  await expect(leapDay).toHaveAccessibleName(/1 项待办/);
  await page.getByRole("button", { name: "改期：四年一次的纪念日" }).click();
  await page.getByRole("button", { name: /^今天/ }).click();
  await expect(leapDay).toHaveAccessibleName(/0 项待办/);
  await undo(page).click();
  await expect(leapDay).toHaveAccessibleName(/1 项待办/);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "四年一次的纪念日", exact: true }),
  ).toBeVisible();
});

test("分组添加定位到七天以外的日期，周计数只含该周未完成任务", async ({
  page,
}) => {
  await page.clock.setFixedTime(SUNDAY);
  await page.goto("/?view=upcoming");
  const title = "假期后寄回资料";
  await titleInput(page).fill(title);
  await addDate(page).click();
  await page.getByTestId("tasks.add.date.input").fill("2027-01-13");
  await page.getByRole("button", { name: "应用日期" }).click();
  await titleInput(page).press("Enter");
  const group = page.getByRole("region", { name: /1月13日 周三/ });
  await expect(
    group.getByRole("button", { name: title, exact: true }),
  ).toBeVisible();
  await page.getByTestId("tasks.upcoming.week.button").click();
  await expect(page.getByTestId("tasks.header.count")).toHaveText("3 项");
  await expect(group).toHaveCount(0);
  await schedule(page)
    .getByRole("link", { name: /^全部日期/ })
    .click();
  await titleInput(page).fill("检查寄件单");
  await group.getByRole("button", { name: /添加到这天/ }).click();
  await expect(titleInput(page)).toBeFocused();
  await expect(titleInput(page)).toHaveValue("检查寄件单");
  await expect(addDate(page)).toContainText("2027-01-13");
  await expect(page.getByTestId("tasks.header.count")).toHaveText("1 项");
  await titleInput(page).press("Enter");
  await expect(page.getByTestId("tasks.header.count")).toHaveText("2 项");
  await group.getByRole("button", { name: `标记为完成：${title}` }).click();
  await expect(page.getByTestId("tasks.header.count")).toHaveText("1 项");
  await page.getByTestId("tasks.upcoming.week.button").click();
  await expect(page.getByTestId("tasks.header.count")).toHaveText("1 项");
  await expect(group.getByText("检查寄件单", { exact: true })).toBeVisible();
  await expect(page.getByTestId("tasks.upcoming.week.button")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("空白录入区失焦时，原位单击任务仍能编辑，输入法确认不会误添加", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const input = titleInput(page);
  await input.focus();
  await expect(page.getByTestId("tasks.add.priority")).toBeVisible();
  await page
    .getByRole("button", { name: "整理本周的工作计划", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "编辑任务" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await input.fill("拼音候选");
  await input.dispatchEvent("compositionstart");
  await input.press("Enter");
  await input.dispatchEvent("compositionend");
  await expect(input).toHaveValue("拼音候选");
  await input.press("Enter");
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
  await expect(
    page.getByRole("button", { name: "拼音候选", exact: true }),
  ).toHaveCount(1);
});

test("窄屏日程一行看完七天，首屏可见三个示例任务", async ({ page }) => {
  await page.clock.setFixedTime(SUNDAY);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/?view=upcoming");
  const dates = schedule(page).locator("time");
  await expect(dates).toHaveCount(7);
  const rows = await dates.evaluateAll(
    (elements) =>
      new Set(elements.map((el) => Math.round(el.getBoundingClientRect().top)))
        .size,
  );
  expect(rows).toBe(1);
  const item = await page.getByTestId("tasks.item.3").boundingBox();
  const nav = await page.getByTestId("nav.bottom.panel").boundingBox();
  expect(item!.y + item!.height).toBeLessThanOrEqual(nav!.y);
  await page.setViewportSize({ width: 320, height: 680 });
  await page.getByRole("button", { name: "下一周" }).click();
  await titleInput(page).fill("给家人寄新年礼物");
  await expect(page.getByTestId("tasks.add.priority")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("跳转到指定日期会拒绝今天和空日期，回车查看有效日期", async ({ page }) => {
  await page.clock.setFixedTime(SUNDAY);
  await page.goto("/?view=upcoming");
  const trigger = page.getByRole("button", { name: "跳转到日期" });
  await trigger.click();
  const jump = page.getByRole("dialog", { name: "跳转到日期" });
  const date = jump.getByLabel("选择具体日期");
  const apply = jump.getByRole("button", { name: "查看当天" });
  await expect(date).toHaveAttribute("min", "2026-12-28");
  await expect(jump.getByRole("button", { name: /^明天/ })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await date.fill("");
  await expect(apply).toBeDisabled();
  await date.fill("2026-12-27");
  await date.press("Enter");
  await expect(jump.getByRole("alert")).toHaveText("请选择明天或以后的日期");
  await expect(apply).toBeDisabled();
  await date.fill("2027-06-03");
  await date.press("Enter");
  await expect(jump).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(page).toHaveURL(/day=2027-06-03/);
  await expect(addDate(page)).toContainText("2027-06-03");
  await expect(
    schedule(page).getByRole("link", { name: /6月3日 周四/ }),
  ).toHaveAttribute("aria-current", /^(true|page)$/);
  await page.goBack();
  await expect(page.getByTestId("tasks.upcoming.all.link")).toHaveAttribute(
    "aria-current",
    /^(true|page)$/,
  );
});

test("连续添加期间锁定提交，再次可输入时草稿不会被清空", async ({ page }) => {
  await page.goto("/?view=inbox");
  const field = titleInput(page);
  const save = page.getByTestId("tasks.add.submit_button");
  for (let i = 1; i <= 6; i++) {
    await field.fill(`待办第 ${i} 项`);
    await save.click();
  }
  await field.fill("还没写完的事");
  await expect(page.getByTestId("tasks.header.count")).toHaveText("6 项");
  await expect(field).toHaveValue("还没写完的事");
  await expect(page.getByRole("button", { name: /^待办第/ })).toHaveCount(6);
  await expect(page.getByTestId("tasks.add.field_error")).toHaveCount(0);
});

test.describe("触屏任务操作", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("点选焦点后可恢复推荐，收起录入区时点一次就能完成任务", async ({
    page,
  }) => {
    await page.clock.setFixedTime(SUNDAY);
    await page.goto("/");
    const picker = page.getByTestId("tasks.spotlight.switch_button");
    await picker.tap();
    await page.getByRole("dialog").getByText("回复客户的邮件").tap();
    await expect(spotlight(page)).toHaveText("回复客户的邮件");
    await picker.tap();
    await page.getByRole("button", { name: "恢复自动推荐" }).tap();
    await expect(spotlight(page)).toHaveText("缴纳本月水电费");
    await titleInput(page).tap();
    await page
      .getByRole("button", { name: "标记为完成：整理本周的工作计划" })
      .tap();
    await expect(
      page.getByTestId("tasks.overview.progress"),
    ).toHaveAccessibleName(/50%/);
    await undo(page).tap();
    await expect(
      page.getByTestId("tasks.overview.progress"),
    ).toHaveAccessibleName(/25%/);
  });
});

test("用键盘关闭编辑和删除弹窗后，焦点回到原任务", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const trigger = spotlight(page);
  await trigger.press("Enter");
  await expect(page.getByTestId("tasks.edit.input")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await trigger.press("Enter");
  await page.getByTestId("tasks.edit.delete_button").press("Enter");
  await expect(page.getByTestId("tasks.delete.cancel_button")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});

test("删除成功后不把焦点还给正在离场的任务行", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/?view=all");
  const trigger = page.getByRole("button", { name: "删除：回复客户的邮件" });
  await trigger.press("Enter");
  await page.getByRole("button", { name: "确认删除" }).click();
  await expect(trigger).toHaveCount(0);
  await expect(page.getByRole("main")).toBeFocused();
});

test("操作日期弹层不收起录入栏，选回默认日期后失焦可收起", async ({ page }) => {
  await page.clock.setFixedTime(SUNDAY);
  await page.goto("/");
  const priority = page.getByTestId("tasks.add.priority");
  await titleInput(page).focus();
  await expect(priority).toBeVisible();
  await addDate(page).click();
  const field = page.getByTestId("tasks.add.date.input");
  await field.click({ position: { x: 22, y: 20 } });
  await expect(field).toBeFocused();
  await expect(priority).toBeVisible();
  await page.getByRole("button", { name: /^今天/ }).click();
  await expect(addDate(page)).toBeFocused();
  await page.getByRole("heading", { name: "今天", exact: true }).click();
  await expect(priority).toBeHidden();
});

test("任务行首次和再次打开改期均显示原日期，Escape 返回操作按钮", async ({
  page,
}) => {
  await page.clock.setFixedTime(SUNDAY);
  await page.goto("/?view=upcoming");
  const reschedule = page.getByRole("button", { name: "改期：预约牙医复诊" });
  const date = page.getByTestId("tasks.row.date.input");
  for (let i = 0; i < 2; i++) {
    await reschedule.press("Enter");
    await expect(date).toHaveValue("2026-12-28");
    await date.fill("2027-01-02");
    await page.keyboard.press("Escape");
    await expect(date).toHaveCount(0);
    await expect(reschedule).toBeFocused();
  }
});

test("清空日期输入不能意外移除日期，需明确选择无日期", async ({ page }) => {
  await page.clock.setFixedTime(SUNDAY);
  await page.goto("/");
  const card = page.getByTestId("tasks.spotlight.card");
  await card.getByRole("button", { name: /改期/ }).click();
  const panel = page.getByTestId("tasks.spotlight.date.popover");
  const date = panel.getByLabel("选择具体日期");
  await date.fill("");
  await expect(panel.getByRole("button", { name: "应用日期" })).toBeDisabled();
  await date.press("Enter");
  await expect(panel).toBeVisible();
  await expect(spotlight(page)).toHaveText("缴纳本月水电费");
  await panel.getByRole("button", { name: /^无日期/ }).click();
  await expect(page.getByTestId("tasks.header.inbox.link")).toContainText("1");
  await expect(spotlight(page)).toHaveText("整理本周的工作计划");
});

test("重开已完成任务不会抢回手选，空标题校验跟随当前视图", async ({ page }) => {
  await page.clock.setFixedTime(SUNDAY);
  await page.goto("/");
  const chosen = "去超市采购日用品";
  await chooseFocus(page, chosen);
  await page.getByTestId("tasks.spotlight.complete_button").click();
  await expect(spotlight(page)).toHaveText("缴纳本月水电费");
  await page.getByRole("button", { name: `标记为未完成：${chosen}` }).click();
  await expect(
    page.getByTestId("tasks.overview.progress"),
  ).toHaveAccessibleName(/25%/);
  await expect(spotlight(page)).toHaveText("缴纳本月水电费");
  await expect(page.getByTestId("tasks.spotlight.pinned_badge")).toHaveCount(0);
  await page.getByTestId("tasks.add.submit_button").click();
  await expect(page.getByTestId("tasks.add.field_error")).toBeVisible();
  await page.getByTestId("nav.view.upcoming.link").click();
  await expect(page.getByTestId("tasks.add.field_error")).toHaveCount(0);
  await expect(page.getByTestId("tasks.add.priority")).toHaveCount(0);
});

test("手选只剩一个候选时，恢复自动推荐会聚焦同一项标题", async ({ page }) => {
  await page.clock.setFixedTime(SUNDAY);
  await page.goto("/");
  await chooseFocus(page, "回复客户的邮件");
  await page.getByTestId("nav.view.all.link").click();
  for (const title of [
    "缴纳本月水电费",
    "整理本周的工作计划",
    "去超市采购日用品",
  ]) {
    await page.getByRole("button", { name: `标记为完成：${title}` }).click();
    await expect(
      page.getByRole("button", { name: `标记为未完成：${title}` }),
    ).toBeEnabled();
  }
  await page.getByTestId("nav.view.today.link").click();
  await page.getByTestId("tasks.spotlight.switch_button").press("Enter");
  await page.getByTestId("tasks.spotlight.reset_button").press("Enter");
  await expect(page.getByTestId("tasks.spotlight.switch_button")).toHaveCount(
    0,
  );
  await expect(spotlight(page)).toBeFocused();
});

test("双倍字号下日程、编辑弹窗和操作按钮仍在手机宽度内", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.clock.setFixedTime(SUNDAY);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Page.setFontSizes", {
    fontSizes: { standard: 32, fixed: 26 },
  });
  await page.goto("/?view=upcoming");
  await expect(schedule(page)).toBeVisible();
  const range = page.getByTestId("tasks.upcoming.jump.open_modal_button");
  await expect(range).toBeVisible();
  expect(
    await range.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  ).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await page.getByRole("button", { name: "预约牙医复诊", exact: true }).click();
  const dialog = page.getByTestId("tasks.edit.dialog");
  await expect(dialog).toBeVisible();
  expect(
    await dialog.evaluate(
      (el) => el.scrollWidth <= el.clientWidth && el.clientHeight < innerHeight,
    ),
  ).toBe(true);
  await page.getByTestId("tasks.edit.input").fill("预约周一的牙医复诊");
  await page.getByTestId("tasks.edit.save_button").click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("button", { name: "预约周一的牙医复诊", exact: true }),
  ).toBeVisible();
});
