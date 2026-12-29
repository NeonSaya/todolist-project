import { readFile } from "node:fs/promises";
import { type Locator, type Page, expect, test } from "@playwright/test";

const title = "准备新年家宴";
const step1 = "列出菜单";
const step2 = "核对采购清单";
const fixed = new Date("2026-12-29T10:00:00+08:00");
const field = (page: Page, i: number, form = "add") =>
  page.getByTestId(`tasks.${form}.steps.input.${i}`);
const row = (page: Page) =>
  page.getByRole("button", { name: title, exact: true });
const progress = (page: Page) =>
  page.getByRole("button", { name: `步骤进度：${title}` });
const check = (page: Page, n: number) =>
  page.getByRole("checkbox", { name: `步骤 ${n}：${n === 1 ? step1 : step2}` });
const finish = (page: Page) =>
  page.getByRole("button", { name: `标记为完成：${title}` });
const undo = (page: Page) =>
  page.getByRole("button", { name: "撤销", exact: true });

async function paste(input: Locator, text: string) {
  await input.evaluate((element, content) => {
    const data = new DataTransfer();
    data.setData("text/plain", content);
    element.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData: data,
        bubbles: true,
        cancelable: true,
      }),
    );
  }, text);
}

async function addWithSteps(page: Page, recurring = false) {
  await page.goto(recurring ? "/?view=recurring" : "/");
  const input = page.getByTestId("tasks.add.input");
  await input.fill(title);
  if (recurring) {
    await page.getByTestId("tasks.add.repeat.trigger").click();
    await page.getByTestId("tasks.add.repeat.weekly").click();
    await page.getByTestId("tasks.add.repeat.apply").click();
  }
  await page.getByTestId("tasks.add.steps.toggle").click();
  await expect(field(page, 1)).toBeFocused();
  await paste(field(page, 1), `- [x] ${step1}\r\n- [ ] ${step2}`);
  await expect(field(page, 1)).toBeVisible();
  await expect(field(page, 2)).toBeFocused();
  await page.getByTestId("tasks.add.submit_button").click();
  await expect(progress(page)).toContainText("1/2");
  await expect(field(page, 1)).toHaveCount(0);
}

test.beforeEach(async ({ context }) => {
  await context.clock.setFixedTime(fixed);
});

test.describe("触屏清单", () => {
  test.use({
    viewport: { width: 375, height: 667 },
    hasTouch: true,
    isMobile: true,
  });

  test("连续录入、换行和添加备注时，输入位置都避开手机导航", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByTestId("tasks.add.input").fill(title);
    await page.getByTestId("tasks.add.steps.toggle").tap();
    const expectVisibleInput = async (input: Locator) => {
      await expect(input).toBeFocused();
      await expect
        .poll(() =>
          input.evaluate((el) => {
            const r = el.getBoundingClientRect();
            return (
              r.width > 0 &&
              r.height > 0 &&
              document.elementFromPoint(r.x + r.width / 2, r.bottom - 3) === el
            );
          }),
        )
        .toBe(true);
    };
    for (let i = 1; i <= 4; i++) {
      await expectVisibleInput(field(page, i));
      await page.keyboard.insertText(`第 ${i} 项采购准备`);
      await page.keyboard.press("Enter");
    }
    await expectVisibleInput(field(page, 5));
    await page.getByTestId("tasks.add.note.toggle").tap();
    await expectVisibleInput(page.getByTestId("tasks.add.note.input"));
    await page.getByTestId("tasks.add.submit_button").tap();
    await expect(progress(page)).toContainText("0/4");
  });
});

test("逐字录步骤不丢焦点，输入法回车不换行，键盘排序和收起后仍保留草稿", async ({
  page,
}) => {
  await page.goto("/");
  const input = page.getByTestId("tasks.add.input");
  const toggle = page.getByTestId("tasks.add.steps.toggle");
  await input.fill(title);
  await toggle.press("Enter");
  const first = field(page, 1);
  const second = field(page, 2);
  await expect(first).toBeFocused();
  await first.pressSequentially("Table 1");
  await expect(first).toBeVisible();
  await expect(first).toHaveValue("Table 1");
  await expect(first).toBeFocused();
  await first.dispatchEvent("compositionstart");
  await first.press("Enter");
  await first.dispatchEvent("compositionend");
  await expect(first).toBeFocused();
  await expect(row(page)).toHaveCount(0);
  await first.fill(step2);
  await first.press("Enter");
  await expect(second).toBeFocused();
  await page.keyboard.insertText(step1);
  await second.press("Alt+ArrowUp");
  await expect(first).toBeFocused();
  await expect(first).toHaveValue(step1);
  await expect(second).toHaveValue(step2);
  await toggle.click();
  await expect(first).toBeHidden();
  await expect(input).toBeFocused();
  await toggle.click();
  await expect(field(page, 3)).toBeFocused();
  await expect(first).toHaveValue(step1);
  await page.getByTestId("tasks.add.steps.checkbox.1").click();
  await input.press("Enter");
  await expect(progress(page)).toContainText("1/2");
  await expect(input).toBeFocused();
  await expect(input).toBeEmpty();
  await toggle.click();
  await expect(first).toHaveValue("");
  await expect(second).toHaveCount(0);
});

test("多行粘贴保留已有文字和勾选，超限不截断，编辑取消不误存，可移除全部步骤", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/?view=inbox");
  await page.getByTestId("tasks.add.input").fill(title);
  await page.getByTestId("tasks.add.steps.toggle").click();
  const first = field(page, 1);
  await first.fill("保留这一步");
  await paste(first, `１、${step1}\n- [X] ${step2}`);
  await expect(first).toHaveValue("保留这一步");
  await expect(field(page, 2)).toHaveValue(step1);
  await expect(field(page, 3)).toHaveValue(step2);
  await expect(page.getByTestId("tasks.add.steps.checkbox.3")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const draft = field(page, 4);
  await paste(draft, "超".repeat(121));
  await expect(page.getByTestId("tasks.add.steps.error")).toContainText("120");
  await expect(draft).toHaveValue("");
  await paste(draft, Array(28).fill("多一条").join("\n"));
  await expect(page.getByTestId("tasks.add.steps.error")).toContainText("30");
  await expect(field(page, 5)).toHaveCount(0);
  await page.getByTestId("tasks.add.steps.delete_button.1").click();
  await expect(first).toBeFocused();
  await expect(first).toHaveValue(step1);
  await page.getByTestId("tasks.add.submit_button").click();
  await expect(progress(page)).toContainText("1/2");
  await row(page).click();
  const original = field(page, 1, "edit");
  await original.fill("不应保存");
  await page.getByTestId("tasks.edit.cancel_button").click();
  await row(page).click();
  await expect(original).toHaveValue(step1);
  await page.getByTestId("tasks.edit.steps.delete_button.1").click();
  await expect(original).toHaveValue(step2);
  await page.getByTestId("tasks.edit.steps.delete_button.1").click();
  await page.getByTestId("tasks.edit.save_button").click();
  await expect(page.getByTestId("tasks.edit.dialog")).toBeHidden();
  await page.reload();
  await expect(row(page)).toBeVisible();
  await expect(progress(page)).toHaveCount(0);
});

test("今日卡和列表同步勾选，步骤不计为独立任务，全部做完后手动完成", async ({
  page,
  context,
}) => {
  await addWithSteps(page);
  await page.getByTestId("tasks.spotlight.switch_button").click();
  await page
    .getByRole("dialog")
    .getByRole("button")
    .filter({ hasText: title })
    .click();
  const next = page.getByTestId("tasks.spotlight.steps.next_title");
  const complete = page.getByTestId("tasks.spotlight.steps.complete_button");
  const today = page.getByTestId("tasks.overview.progress");
  await expect(next).toHaveText(step2);
  await progress(page).click();
  await expect(check(page, 1)).toBeChecked();
  await context.setOffline(true);
  await check(page, 1).press("Space");
  await expect(next).toHaveText(step1);
  await expect(check(page, 1)).toBeFocused();
  await complete.press("Enter");
  await expect(next).toHaveText(step2);
  await expect(complete).toBeFocused();
  await complete.press("Enter");
  const all = page.getByTestId("tasks.spotlight.steps.success_state");
  await expect(all).toBeFocused();
  await expect(check(page, 2)).toBeChecked();
  await expect(progress(page)).toContainText("2/2");
  await expect(today).toHaveAccessibleName(/20%/);
  await page.getByTestId("tasks.spotlight.complete_button").click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(today).toHaveAccessibleName(/40%/);
  await undo(page).click();
  await expect(all).toBeVisible();
  await expect(today).toHaveAccessibleName(/20%/);
  await context.setOffline(false);
  await page.reload();
  await expect(all).toBeVisible();
  await expect(progress(page)).toContainText("2/2");
});

test("未做完的步骤需确认，取消回焦，历史保留进度且只读，重新打开仍可勾选", async ({
  page,
}) => {
  await addWithSteps(page);
  await finish(page).press("Enter");
  const confirm = page.getByRole("alertdialog", {
    name: "还有 1 个步骤未完成",
  });
  await expect(confirm.getByRole("button", { name: "取消" })).toBeFocused();
  await expect(confirm).toContainText(step2);
  await expect(confirm).not.toContainText(step1);
  await page.keyboard.press("Escape");
  await expect(finish(page)).toBeFocused();
  await finish(page).press("Space");
  await confirm.getByRole("button", { name: "仍然完成" }).click();
  await page.getByTestId("nav.view.completed.link").click();
  await progress(page).click();
  await expect(progress(page)).toContainText("1/2");
  await expect(page.getByRole("list", { name: "任务步骤" })).toContainText(
    step2,
  );
  await expect(check(page, 2)).toHaveCount(0);
  await row(page).click();
  const dialog = page.getByTestId("tasks.edit.dialog");
  await expect(dialog.getByRole("list", { name: "任务步骤" })).toContainText(
    step1,
  );
  await expect(field(page, 1, "edit")).toHaveCount(0);
  await page.getByTestId("tasks.edit.cancel_button").click();
  await page.getByRole("button", { name: `标记为未完成：${title}` }).click();
  await page.getByTestId("nav.view.today.link").click();
  await progress(page).click();
  await expect(check(page, 1)).toBeChecked();
  await expect(check(page, 2)).not.toBeChecked();
});

test("重复任务跳过、完成与两种撤销正确继承步骤，改过下一次后拒绝覆盖", async ({
  page,
}) => {
  await addWithSteps(page, true);
  await page.getByRole("button", { name: `改期：${title}` }).press("Enter");
  await page.getByTestId("tasks.row.date.skip").click();
  await expect(progress(page)).toContainText("0/2");
  await undo(page).click();
  await expect(progress(page)).toContainText("1/2");
  await expect(undo(page)).toHaveCount(0);
  await finish(page).click();
  await page.getByRole("button", { name: "仍然完成" }).click();
  await expect(progress(page)).toContainText("0/2");
  await undo(page).click();
  await expect(progress(page)).toContainText("1/2");
  await expect(undo(page)).toHaveCount(0);
  await finish(page).click();
  await page.getByRole("button", { name: "仍然完成" }).click();
  await expect(progress(page)).toContainText("0/2");
  await progress(page).click();
  await check(page, 2).click();
  await expect(progress(page)).toContainText("1/2");
  await undo(page).click();
  await expect(
    page.getByText("下一次任务已更改，已保留两条记录"),
  ).toBeVisible();
  await page.reload();
  await progress(page).click();
  await expect(check(page, 2)).toBeChecked();
  await page.getByTestId("nav.view.completed.link").click();
  await expect(progress(page)).toContainText("1/2");
});

test("搜索可组合标题、备注和步骤关键词，编辑后可迁移和恢复完整进度", async ({
  page,
}) => {
  await addWithSteps(page);
  await page.keyboard.press("Control+k");
  const search = page.getByRole("searchbox");
  await search.fill("家宴 采购");
  const results = page.getByRole("list", { name: "搜索结果" });
  await expect(results).toContainText(`第 2 步 · ${step2}`);
  await search.press("Enter");
  await expect(field(page, 2, "edit")).toHaveValue(step2);
  await expect(field(page, 2, "edit")).toBeFocused();
  await field(page, 2, "edit").fill("确认食材 ＡＬＰＨＡ");
  await page.getByTestId("tasks.edit.textarea").fill("六人份");
  await page.getByTestId("tasks.edit.save_button").click();
  await expect(page.getByTestId("tasks.edit.dialog")).toBeHidden();
  await page.goto("/settings?section=backup");
  await expect(page.getByText(/含步骤的备份需使用拾序 v0.7.0/)).toBeVisible();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "下载备份" }).click();
  const buffer = await readFile(await (await pending).path());
  expect(JSON.parse(buffer.toString()).version).toBe(3);

  await page.goto("/");
  await progress(page).click();
  await check(page, 1).click();
  await expect(progress(page)).toContainText("0/2");
  await page.goto("/settings?section=backup");
  await page.getByTestId("settings.backup.file.input").setInputFiles({
    name: "家宴备份.json",
    mimeType: "application/json",
    buffer,
  });
  const restore = page.getByRole("alertdialog");
  await expect(restore).toContainText("2 个步骤");
  await restore.getByRole("button", { name: "替换并恢复" }).click();
  await expect(restore).toBeHidden();
  await page.reload();
  await page.getByTestId("nav.search.button").click();
  await search.fill("家宴  六人 菜单 alpha");
  await expect(results.getByRole("button")).toHaveCount(1);
  await search.press("Enter");
  await expect(page.getByTestId("tasks.edit.steps.checkbox.1")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(field(page, 2, "edit")).toHaveValue("确认食材 ＡＬＰＨＡ");
});

test("其它窗口改变进度后，旧完成确认和旧编辑草稿都不会覆盖新步骤", async ({
  page,
  context,
}) => {
  await addWithSteps(page);
  await finish(page).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText(step2);
  const other = await context.newPage();
  await other.goto("/");
  await progress(other).click();
  await check(other, 1).click();
  await expect(progress(other)).toContainText("0/2");
  await dialog.getByRole("button", { name: "仍然完成" }).click();
  await expect(page.getByText(/任务已更改，请核对后重试/)).toBeVisible();
  await expect(progress(page)).toContainText("0/2");
  await expect(finish(page)).toBeEnabled();

  await row(page).click();
  await field(page, 2, "edit").fill("这是我的草稿");
  await check(other, 2).click();
  await expect(progress(other)).toContainText("1/2");
  await page.getByTestId("tasks.edit.save_button").click();
  await expect(page.getByTestId("tasks.edit.error_state")).toContainText(
    "其他窗口",
  );
  await expect(field(page, 2, "edit")).toHaveValue("这是我的草稿");
  await page.reload();
  await progress(page).click();
  await expect(check(page, 2)).toBeChecked();
});

test("写入失败时步骤勾选不会假成功，重试后只更新目标步骤", async ({ page }) => {
  await addWithSteps(page);
  await progress(page).click();
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name !== "lists") return put.apply(this, args);
      IDBObjectStore.prototype.put = put;
      throw new DOMException("模拟磁盘空间不足", "QuotaExceededError");
    };
  });
  await check(page, 2).click();
  await expect(page.getByText(/步骤更新失败.*存储空间不足/)).toBeVisible();
  await expect(check(page, 1)).toBeChecked();
  await expect(check(page, 2)).not.toBeChecked();
  await check(page, 2).click();
  await expect(progress(page)).toContainText("2/2");
  await expect(page.getByText(/步骤更新失败/)).toHaveCount(0);
  await page.reload();
  await expect(progress(page)).toContainText("2/2");
});

test("同步锁定主任务，焦点卡和列表在进度刷新后才允许下一次操作", async ({
  page,
}) => {
  await addWithSteps(page);
  await page.getByTestId("tasks.spotlight.switch_button").click();
  await page
    .getByRole("dialog")
    .getByRole("button")
    .filter({ hasText: title })
    .click();
  await progress(page).click();
  await check(page, 1).press("Space");
  await expect(progress(page)).toContainText("0/2");
  const button = page.getByTestId("tasks.spotlight.steps.complete_button");
  await expect(button).toHaveAttribute("aria-disabled", "false");
  // Observe the first frame in which the UI allows another click. A polling
  // assertion alone can miss a one-frame gap before the next title renders.
  const next = await button.evaluate((el) => {
    const complete = document.querySelector<HTMLButtonElement>(
      '[data-ocid="tasks.spotlight.complete_button"]',
    );
    const subtitle = document.querySelector(
      '[data-ocid="tasks.spotlight.steps.next_title"]',
    );
    return new Promise((resolve) => {
      const observer = new MutationObserver(() => {
        if (el.getAttribute("aria-disabled") !== "false") return;
        observer.disconnect();
        const title = subtitle?.textContent;
        (el as HTMLButtonElement).click();
        resolve(title);
      });
      observer.observe(el, {
        attributes: true,
        attributeFilter: ["aria-disabled"],
      });
      (el as HTMLButtonElement).click();
      complete?.click();
    });
  });
  expect(next).toBe(step2);
  await expect(progress(page)).toContainText("2/2");
  await expect(check(page, 2)).toBeChecked();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(page.getByText(/步骤更新失败/)).toHaveCount(0);
  await expect(finish(page)).toBeEnabled();
});

test("未完成步骤的确认按钮连续触发只完成一次", async ({ page }) => {
  await addWithSteps(page);
  await finish(page).click();
  await page.getByRole("button", { name: "仍然完成" }).evaluate((button) => {
    (button as HTMLButtonElement).click();
    (button as HTMLButtonElement).click();
  });
  await expect(
    page.getByRole("button", { name: `标记为未完成：${title}` }),
  ).toBeVisible();
  await expect(undo(page)).toHaveCount(1);
  await undo(page).click();
  await expect(finish(page)).toBeEnabled();
  await expect(page.getByText("更新失败", { exact: true })).toHaveCount(0);
});

test("三十步长清单支持键盘提交，小屏编辑滚到底仍可保存，长步骤自动换行", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await page.getByTestId("tasks.add.input").fill(title);
  await page.getByTestId("tasks.add.steps.toggle").click();
  const lines = Array.from({ length: 30 }, (_, i) => `计划第 ${i + 1} 步`);
  await paste(field(page, 1), lines.join("\n"));
  await expect(field(page, 30)).toBeFocused();
  await expect(field(page, 31)).toHaveCount(0);
  await field(page, 30).press("Control+Enter");
  await expect(progress(page)).toContainText("0/30");
  await row(page).click();
  const last = field(page, 30, "edit");
  await expect(last).toHaveValue("计划第 30 步");
  const save = page.getByTestId("tasks.edit.save_button");
  await expect(save).toBeInViewport({ ratio: 1 });
  await last.fill("长".repeat(120));
  await last.scrollIntoViewIfNeeded();
  expect(
    await last.evaluate((el) => el.scrollHeight - el.clientHeight),
  ).toBeLessThanOrEqual(1);
  await expect(save).toBeInViewport({ ratio: 1 });
  await save.click();
  await expect(page.getByTestId("tasks.edit.dialog")).toBeHidden();
  await page.reload();
  await expect(row(page)).toBeVisible();
  await page.keyboard.press("Control+k");
  const search = page.getByRole("searchbox");
  await search.fill("长长长");
  await search.press("Enter");
  await expect(last).toBeFocused();
  await expect(last).toBeInViewport();
  await expect(last).toHaveValue("长".repeat(120));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
