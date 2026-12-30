import { type Page, expect, test } from "@playwright/test";
import { records } from "./taskRecords";

const today = "2026-12-30";
const input = (page: Page) => page.getByTestId("tasks.add.input");
const addDate = (page: Page) =>
  page.getByTestId("tasks.add.date.open_modal_button");
const day = (page: Page, date: string) =>
  page.getByTestId(`tasks.calendar.day.${date}`);
const title = (page: Page) => page.getByTestId("tasks.calendar.jump");
const summary = (page: Page) => page.getByTestId("tasks.calendar.summary");
const list = (page: Page) => page.getByTestId("tasks.list");

async function open(page: Page, date?: string) {
  await page.clock.setFixedTime(new Date(`${today}T10:00:00+08:00`));
  await page.goto(`/?view=calendar${date ? `&day=${date}` : ""}`);
  await expect(page.getByTestId("tasks.calendar")).toBeVisible();
}

test("跨月补位可点，统计只算当月，前进后退和刷新保留所选日", async ({
  page,
}) => {
  await open(page);
  await expect(page.getByTestId("nav.view.calendar.link")).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(day(page, today)).toHaveAttribute("aria-current", "date");
  await expect(day(page, today)).toHaveAccessibleName(/待办 3 项.*已完成 1 项/);
  await expect(summary(page)).toContainText(/12月.*待办\s*5.*已完成\s*1/);
  await expect(
    list(page).getByRole("button", { name: "晨跑 30 分钟", exact: true }),
  ).toBeVisible();

  const newYear = day(page, "2027-01-02");
  await expect(newYear).toHaveAccessibleName(/非本月.*待办 1 项/);
  await newYear.click();
  await expect(newYear).toHaveAttribute("aria-pressed", "true");
  await expect(summary(page)).toContainText(/1月.*待办\s*2.*已完成\s*0/);
  await expect(title(page)).toHaveText("2027年1月");
  await expect(list(page)).toContainText("准备周五的项目汇报");
  await expect(addDate(page)).toContainText("2027-01-02");
  await page.goBack();
  await expect(day(page, today)).toHaveAttribute("aria-pressed", "true");
  await page.goForward();
  await page.reload();
  await expect(newYear).toHaveAttribute("aria-pressed", "true");
  await expect(list(page)).toContainText("准备周五的项目汇报");
  await page.getByTestId("tasks.calendar.today").click();
  await expect(day(page, today)).toHaveAttribute("aria-pressed", "true");
});

test("从即将到来进入月历后保留草稿，切日后离线保存到新日期", async ({
  page,
  context,
}) => {
  await page.clock.setFixedTime(new Date(`${today}T10:00:00+08:00`));
  await page.goto("/?view=upcoming&day=2027-01-02");
  await input(page).fill("准备访谈");
  await page.getByTestId("tasks.add.priority.high.toggle").click();
  await page.getByTestId("tasks.add.note.toggle").click();
  await page.getByTestId("tasks.add.note.input").fill("访谈记录放在共享盘");
  await page.getByTestId("tasks.add.steps.toggle").click();
  await page.getByTestId("tasks.add.steps.input.1").fill("拟定问题");
  await page.getByTestId("tasks.header.calendar.link").click();
  await expect(day(page, "2027-01-02")).toHaveAttribute("aria-pressed", "true");
  await context.setOffline(true);
  await day(page, "2027-01-03").click();
  await expect(page.getByTestId("tasks.calendar.empty")).toBeVisible();
  await expect(input(page)).toHaveValue("准备访谈");
  await expect(addDate(page)).toContainText("2027-01-03");
  await page.getByTestId("tasks.add.steps.input.1").press("Control+Enter");
  await expect(list(page)).toContainText("准备访谈");
  expect(
    (await records(page)).filter((t) => t.title === "准备访谈"),
  ).toMatchObject([
    {
      date: "2027-01-03",
      note: "访谈记录放在共享盘",
      priority: "high",
      steps: [{ title: "拟定问题", completed: false }],
    },
  ]);
  await page.getByTestId("tasks.steps.toggle_button.1").click();
  await page.getByTestId("tasks.steps.checkbox.1.1").click();
  await expect(page.getByTestId("tasks.steps.toggle_button.1")).toContainText(
    "1/1",
  );
  await context.setOffline(false);
  await page.reload();
  await expect(page.getByTestId("tasks.steps.toggle_button.1")).toContainText(
    "1/1",
  );
});

test("月历只有一个日期停靠点，方向键和翻页跨月后仍能继续选择", async ({
  page,
}) => {
  await open(page, "2027-01-31");
  const grid = page.getByRole("grid");
  await expect(grid.locator("button[tabindex='0']")).toHaveCount(1);
  await day(page, "2027-01-31").focus();
  for (const [key, expected] of [
    ["ArrowRight", "2027-02-01"],
    ["ArrowDown", "2027-02-08"],
    ["End", "2027-02-14"],
    ["Home", "2027-02-08"],
    ["ArrowUp", "2027-02-01"],
    ["ArrowLeft", "2027-01-31"],
    ["PageDown", "2027-02-28"],
    ["Shift+PageDown", "2028-02-28"],
    ["ArrowRight", "2028-02-29"],
    ["PageUp", "2028-01-29"],
  ]) {
    await page.keyboard.press(key);
    await expect(day(page, expected)).toBeFocused();
    await expect(day(page, expected)).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByTestId("tasks.calendar.agenda.header").locator("time"),
    ).toHaveAttribute("datetime", expected);
    await expect(grid.locator("button[tabindex='0']")).toHaveCount(1);
  }
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("tasks.calendar.plan.trigger")).toBeFocused();
});

test("跳转可以取消或按回车确认，非法链接和年份边界不会生成无效日期", async ({
  page,
}) => {
  await open(page, "2027-02-29");
  await expect(day(page, today)).toHaveAttribute("aria-pressed", "true");
  const field = page.getByTestId("tasks.calendar.date.input");
  await title(page).click();
  await field.fill("");
  await expect(page.getByTestId("tasks.calendar.date.apply")).toBeDisabled();
  await field.fill("2028-02-29");
  await field.press("Escape");
  await expect(title(page)).toBeFocused();
  await expect(day(page, today)).toHaveAttribute("aria-pressed", "true");
  for (const [date, control, key] of [
    ["0001-01-01", "prev", "ArrowLeft"],
    ["9999-12-31", "next", "ArrowRight"],
  ]) {
    await title(page).click();
    await field.fill(date);
    await field.press("Enter");
    await expect(day(page, date)).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId(`tasks.calendar.${control}`)).toBeDisabled();
    await day(page, date).press(key);
    await expect(day(page, date)).toBeFocused();
    await expect(addDate(page)).toContainText(date);
    await expect(
      page.getByRole("grid").getByRole("button", { name: /0000年|10000年/ }),
    ).toHaveCount(0);
  }
});

test("月末预计不占待办，编辑定位当前任务，完成和撤销带动月历更新", async ({
  page,
}) => {
  await open(page, "2027-01-31");
  const name = "核对月末账单";
  await input(page).fill(name);
  await page.getByTestId("tasks.add.repeat.trigger").click();
  await page.getByTestId("tasks.add.repeat.monthly").click();
  await page.getByTestId("tasks.add.repeat.apply").click();
  await input(page).press("Enter");
  await expect(list(page)).toContainText(name);
  await page.getByTestId("tasks.calendar.next").click();
  const forecast = page.getByTestId("tasks.calendar.projected");
  await expect(day(page, "2027-02-28")).toHaveAccessibleName(/预计 1 项/);
  await expect(summary(page)).toContainText(/待办\s*0/);
  await expect(list(page)).toHaveCount(0);
  await forecast
    .getByRole("button", { name: /编辑当前任务：核对月末账单/ })
    .click();
  await expect(
    page.getByTestId("tasks.edit.date.open_modal_button"),
  ).toContainText("2027-01-31");
  await page.keyboard.press("Escape");
  await expect(forecast.getByRole("button")).toBeFocused();
  await page.getByTestId("tasks.calendar.prev").click();
  await day(page, "2027-01-31").click();
  await list(page)
    .getByRole("button", { name: `标记为完成：${name}` })
    .click();
  await expect(day(page, "2027-01-31")).toHaveAccessibleName(/已完成 1 项/);
  await page.getByTestId("tasks.calendar.next").click();
  await expect(list(page)).toContainText(name);
  await expect(forecast).toHaveCount(0);
  await expect(summary(page)).toContainText(/待办\s*1/);
  await page.getByRole("button", { name: "撤销", exact: true }).click();
  await expect(forecast).toContainText(name);
  await expect(list(page)).toHaveCount(0);
  expect((await records(page)).filter((t) => t.title === name)).toMatchObject([
    {
      date: "2027-01-31",
      repeat: { frequency: "monthly", anchorDay: 31 },
      completed: false,
    },
  ]);
});

test("默认选日跟随本地午夜，已手选的日期跨天仍保留", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-31T23:59:30+08:00") });
  await page.goto("/?view=calendar");
  await expect(day(page, "2026-12-31")).toHaveAttribute("aria-pressed", "true");
  await input(page).fill("年末回顾");
  await addDate(page).click();
  const dateDraft = page.getByTestId("tasks.add.date.input");
  await expect(dateDraft).toHaveValue("2026-12-31");
  await page.clock.fastForward(31_000);
  await expect(day(page, "2027-01-01")).toHaveAttribute("aria-pressed", "true");
  await expect(dateDraft).toHaveValue("2027-01-01");
  await dateDraft.press("Enter");
  await expect(addDate(page)).toContainText("今天");
  await day(page, "2027-01-03").click();
  await page.clock.fastForward(86_400_000);
  await expect(day(page, "2027-01-02")).toHaveAttribute("aria-current", "date");
  await expect(day(page, "2027-01-03")).toHaveAttribute("aria-pressed", "true");
  await expect(input(page)).toHaveValue("年末回顾");
  await expect(addDate(page)).toContainText("明天");
});

test("后退或前进后，方向键从当前选中日继续，输入焦点不受影响", async ({
  page,
}) => {
  await open(page, "2027-01-20");
  await day(page, "2027-01-12").click();
  await page.goBack();
  await expect(day(page, "2027-01-20")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(day(page, "2027-01-21")).toHaveAttribute("aria-pressed", "true");
  await page.goForward();
  await expect(day(page, "2027-01-12")).toBeFocused();
  await input(page).fill("继续写笔记");
  await page.goBack();
  await expect(day(page, "2027-01-21")).toHaveAttribute("aria-pressed", "true");
  await expect(input(page)).toBeFocused();
  await expect(input(page)).toHaveValue("继续写笔记");
});

test("跨月后退时选日保留焦点，未编辑的快速录入日期跟随后退并写入正确日期", async ({
  page,
}) => {
  await open(page, "2027-01-20");
  await page.getByTestId("tasks.calendar.next").press("Enter");
  await expect(day(page, "2027-02-20")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Tab");
  await expect(day(page, "2027-02-20")).toBeFocused();
  await page.goBack();
  await expect(day(page, "2027-01-20")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(day(page, "2027-01-21")).toBeFocused();
  await input(page).fill("确认计划日期");
  await day(page, "2027-01-22").click();
  await addDate(page).click();
  const dateDraft = page.getByTestId("tasks.add.date.input");
  await expect(dateDraft).toHaveValue("2027-01-22");
  await page.goBack();
  await expect(dateDraft).toHaveValue("2027-01-21");
  await dateDraft.press("Enter");
  await expect(input(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(list(page)).toContainText("确认计划日期");
  expect(
    (await records(page)).find((t) => t.title === "确认计划日期")?.date,
  ).toBe("2027-01-21");
});

test("跳转弹层随历史选日更新，手填的日期则保留到确认", async ({ page }) => {
  await open(page, "2027-01-20");
  await day(page, "2027-01-12").click();
  await title(page).click();
  const field = page.getByTestId("tasks.calendar.date.input");
  await expect(field).toHaveValue("2027-01-12");
  await page.goBack();
  await expect(field).toHaveValue("2027-01-20");
  await field.fill("2028-02-29");
  await page.goForward();
  await expect(day(page, "2027-01-12")).toHaveAttribute("aria-pressed", "true");
  await expect(field).toHaveValue("2028-02-29");
  await field.press("Enter");
  await expect(day(page, "2028-02-29")).toHaveAttribute("aria-pressed", "true");
});

test.describe("触屏月历", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 700 } });
  test("普通手机首屏可查看第一项的备注，日期保持足够的点按高度", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    await page.evaluate(() => document.fonts.ready);
    const first = page.getByTestId("tasks.item.1");
    await expect(first).toContainText("先列出三件最重要的事");
    const firstBottom = await first.evaluate(
      (el) => el.getBoundingClientRect().bottom,
    );
    const navTop = await page
      .getByTestId("nav.tab.smart_add.link")
      .locator("svg")
      .evaluate((el) => el.parentElement!.getBoundingClientRect().top);
    expect(firstBottom).toBeLessThanOrEqual(navTop);
    expect(
      await day(page, today).evaluate(
        (el) => el.getBoundingClientRect().height,
      ),
    ).toBeGreaterThanOrEqual(44);
  });

  test("从更多进入，双倍字号下月份完整、七列不溢出，空日期可直接录入", async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date(`${today}T10:00:00+08:00`));
    await page.goto("/");
    await page.getByTestId("nav.tab.more.dropdown_menu").tap();
    await page.getByTestId("nav.more.calendar.link").tap();
    await expect(title(page)).toHaveText("2026年12月");
    for (const size of [16, 32]) {
      await page.evaluate((n) => {
        document.documentElement.style.fontSize = `${n}px`;
      }, size);
      await expect(page.getByRole("columnheader")).toHaveCount(7);
      const label = title(page).locator("span").first();
      expect(
        await label.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      ).toBeTruthy();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(320);
      await expect(day(page, today)).toBeVisible();
    }
    await day(page, "2026-12-18").tap();
    await page.getByTestId("tasks.calendar.add").tap();
    await expect(input(page)).toBeFocused();
    await input(page).fill("补记送修");
    await page.getByTestId("tasks.add.submit_button").tap();
    await expect(list(page)).toContainText("补记送修");
    expect(
      (await records(page)).find((t) => t.title === "补记送修")?.date,
    ).toBe("2026-12-18");
    await expect(page.getByTestId("tasks.item.1")).toContainText("逾期");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
  });
});
