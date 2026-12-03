import { expect, test } from "@playwright/test";

test("手机可离线按行预览、编辑和批量保存任务", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/smart-add");
  const input = page.getByTestId("smart_add.textarea");
  const review = page.getByTestId("smart_add.suggestions.section");
  await input.fill(
    "• 带充电器\r\n１、续借图书\r\n- [x] 已取快递\r\n\r\n- [ ] 预约体检\r\n1.5L 饮用水",
  );
  await context.setOffline(true);
  await input.dispatchEvent("keydown", {
    key: "Enter",
    ctrlKey: true,
    isComposing: true,
  });
  await expect(review).toBeHidden();
  await input.press("Control+Enter");
  await expect(
    review.getByRole("heading", { name: "预览 5 条任务" }),
  ).toBeVisible();
  await expect(review.getByTestId("smart_add.suggestion.input.1")).toHaveValue(
    "带充电器",
  );
  await expect(review.getByTestId("smart_add.suggestion.input.2")).toHaveValue(
    "续借图书",
  );
  await expect(
    review.getByTestId("smart_add.suggestion.checkbox.3"),
  ).not.toBeChecked();
  await expect(review.getByTestId("smart_add.suggestion.input.5")).toHaveValue(
    "1.5L 饮用水",
  );
  await review.getByTestId("smart_add.suggestion.input.2").fill("周末续借图书");
  await review.getByTestId("smart_add.suggestion.textarea.2").fill("带借书证");
  await review.getByTestId("smart_add.suggestion.checkbox.5").click();

  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name !== "lists") return put.apply(this, args);
      IDBObjectStore.prototype.put = put;
      throw new DOMException("测试批量写入失败", "QuotaExceededError");
    };
  });
  const save = review.getByRole("button", { name: "添加 3 条任务" });
  await save.click();
  await expect(page.getByText(/本地存储空间不足/)).toBeVisible();
  await expect(review.getByTestId("smart_add.suggestion.input.2")).toHaveValue(
    "周末续借图书",
  );
  await expect(
    review.getByTestId("smart_add.suggestion.textarea.2"),
  ).toHaveValue("带借书证");
  await save.click();
  await expect(page.getByTestId("smart_add.success_state")).toBeVisible();
  await page.getByTestId("smart_add.tasks.link").click();
  await expect(
    page.getByRole("button", { name: "带充电器", exact: true }),
  ).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: "周末续借图书", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("带借书证", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "预约体检", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "已取快递", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "1.5L 饮用水", exact: true }),
  ).toHaveCount(0);
});

test("按行预览提示超长标题和过大的批次，并保留原文", async ({ page }) => {
  await page.goto("/smart-add");
  const input = page.getByTestId("smart_add.textarea");
  const preview = page.getByRole("button", { name: "按行预览" });
  const review = page.getByTestId("smart_add.suggestions.section");
  await input.fill("- 续订车票");
  await preview.click();
  await expect(
    review.getByRole("heading", { name: "预览 1 条任务" }),
  ).toBeVisible();

  const tooLong = `正常标题\n${"长".repeat(201)}`;
  await input.fill(tooLong);
  await expect(review).toBeHidden();
  await preview.click();
  await expect(page.getByRole("alert")).toContainText("第 2 行超过 200 字");
  await expect(input).toHaveValue(tooLong);

  const tooMany = Array.from({ length: 101 }, (_, i) => `任务 ${i + 1}`).join(
    "\n",
  );
  await input.fill(tooMany);
  await preview.click();
  await expect(page.getByRole("alert")).toContainText(
    "每次最多预览 100 条任务",
  );
  await expect(input).toHaveValue(tooMany);
  await expect(review).toBeHidden();
});
