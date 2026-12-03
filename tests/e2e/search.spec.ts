import { type Page, expect, test } from "@playwright/test";

const searchDialog = (page: Page) =>
  page.getByRole("dialog", { name: "搜索任务", exact: true });

async function addTask(page: Page, title: string, note: string) {
  await page.getByRole("textbox", { name: "新任务标题" }).fill(title);
  await page.getByRole("button", { name: "备注", exact: true }).click();
  await page.getByRole("textbox", { name: "备注", exact: true }).fill(note);
  await page.getByRole("button", { name: "添加", exact: true }).click();
  await expect(
    page.getByRole("button", { name: title, exact: true }),
  ).toBeVisible();
}

test("从设置页离线搜索标题和备注，按回车编辑结果并保留草稿", async ({
  context,
  page,
}) => {
  await page.goto("/?view=all");
  await addTask(page, "ＡＬＰＨＡ 报销", "附上地铁发票");
  await addTask(page, "准备资料", "ALPHA 项目的报销表");
  await page
    .getByRole("button", { name: "标记为完成：ＡＬＰＨＡ 报销", exact: true })
    .click();
  await expect(
    page.getByRole("button", {
      name: "标记为未完成：ＡＬＰＨＡ 报销",
      exact: true,
    }),
  ).toBeVisible();

  await page.getByTestId("nav.settings.link").click();
  const model = page.getByLabel("模型名称");
  await model.fill("unsaved-model");
  await context.setOffline(true);
  await page.keyboard.press("Control+k");
  const search = searchDialog(page);
  const input = search.getByRole("searchbox");
  await expect(input).toBeFocused();
  await input.fill("  alpha    报销 ");
  const results = search
    .getByRole("list", { name: "搜索结果" })
    .getByRole("button");
  await expect(results).toHaveCount(2);
  await expect(results.first()).toContainText("已完成");
  await expect(results.last()).toContainText("准备资料");

  await input.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  await expect(search).toBeVisible();
  await input.press("Enter");
  const edit = page.getByRole("dialog", { name: "编辑任务" });
  await expect(search).toBeHidden();
  await expect(edit.getByLabel("标题", { exact: true })).toHaveValue(
    "ＡＬＰＨＡ 报销",
  );
  await edit.getByLabel(/^备注/).fill("地铁 行程已经核对");
  await edit.getByRole("button", { name: "保存", exact: true }).click();
  await expect(edit).toBeHidden();
  await expect(model).toHaveValue("unsaved-model");

  await page.getByTestId("nav.search.button").click();
  await input.fill("地铁 行程");
  await expect(results).toHaveCount(1);
  await expect(results.first()).toContainText("ＡＬＰＨＡ 报销");
});

test("窄屏可以清空查询，并从搜索结果打开任务操作", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const trigger = page.getByTestId("nav.search_mobile.button");
  const search = searchDialog(page);
  await trigger.click();
  const input = search.getByRole("searchbox");
  await input.fill("没有这个标题");
  await expect(search.getByText("没有找到匹配的任务")).toBeVisible();
  await search.getByRole("button", { name: "清空搜索" }).click();
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
  await input.press("Escape");
  await expect(search).toBeHidden();
  await expect(trigger).toBeFocused();

  await trigger.click();
  await input.fill("水电费");
  await search.getByRole("button", { name: /缴纳本月水电费/ }).click();
  const edit = page.getByRole("dialog", { name: "编辑任务" });
  await edit.getByRole("button", { name: "删除", exact: true }).click();
  const remove = page.getByRole("alertdialog", { name: "删除这个任务？" });
  await expect(remove).toBeVisible();
  await remove.getByRole("button", { name: "取消", exact: true }).click();
  await expect(remove).toBeHidden();
  await expect(
    page.getByRole("heading", { name: "今天", exact: true }),
  ).toBeVisible();
});
