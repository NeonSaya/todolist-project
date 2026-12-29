import { type Page, expect, test } from "@playwright/test";
import { records } from "./taskRecords";

const TEST_KEY = "sk-shixu-test-placeholder";
const TEST_MODEL = "test-chat";

test("按行与按步骤预览各自保留修改，切换后只保存当前这份清单", async ({
  page,
}) => {
  await page.goto("/smart-add");
  const preview = page.getByTestId("smart_add.preview.button");
  const lineMode = page.getByTestId("smart_add.mode.lines.toggle");
  const stepsMode = page.getByTestId("smart_add.mode.steps.toggle");
  const first = page.getByTestId("smart_add.suggestion.input.1");
  const step = page.getByTestId("smart_add.suggestion.1.steps.input.1");
  await page.getByTestId("smart_add.textarea").fill("采购\n购入面粉\n购入鸡蛋");
  await preview.click();
  await first.fill("按行预览的草稿");
  await stepsMode.click();
  await expect(first).toHaveCount(0);
  await preview.click();
  await step.fill("购入高筋面粉");
  await lineMode.click();
  await expect(first).toHaveValue("按行预览的草稿");
  await expect(step).toHaveCount(0);
  await stepsMode.click();
  await expect(step).toHaveValue("购入高筋面粉");
  await page.getByTestId("smart_add.confirm_button").click();
  await expect(page.getByTestId("smart_add.success_state")).toBeVisible();
  const saved = await records(page);
  expect(saved.some((task) => task.title === "按行预览的草稿")).toBe(false);
  expect(saved.find((task) => task.title === "采购")?.steps?.[0].title).toBe(
    "购入高筋面粉",
  );
});

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test("320px 手机可离线按步骤预览、编辑并保存任务", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/smart-add");

  const linesToggle = page.getByTestId("smart_add.mode.lines.toggle");
  const stepsToggle = page.getByTestId("smart_add.mode.steps.toggle");
  const previewButton = page.getByTestId("smart_add.preview.button");
  const textarea = page.getByTestId("smart_add.textarea");
  const review = page.getByTestId("smart_add.suggestions.section");

  await expect(linesToggle).toHaveAttribute("aria-pressed", "true");
  await expect(previewButton).toHaveText("按行预览");
  await expectNoHorizontalOverflow(page);

  await stepsToggle.click();
  await expect(stepsToggle).toHaveAttribute("aria-pressed", "true");
  await expect(previewButton).toHaveText("按步骤预览");
  await expect(page.getByTestId("smart_add.preview_mode.hint")).toContainText(
    "首行写标题",
  );
  await expectNoHorizontalOverflow(page);

  await textarea.fill(
    "\n准备露营装备\r\n- [x] 检查帐篷\r\n- [ ] 购买燃气罐\r\n• 确认天气",
  );
  await context.setOffline(true);

  await textarea.dispatchEvent("keydown", {
    key: "Enter",
    ctrlKey: true,
    isComposing: true,
  });
  await expect(review).toBeHidden();

  await textarea.press("Control+Enter");
  await expect(
    review.getByRole("heading", { name: "预览 1 条任务" }),
  ).toBeVisible();
  await expect(page.getByTestId("smart_add.checked_count")).toContainText(
    "共 3 个步骤",
  );
  await expect(review.getByTestId("smart_add.suggestion.input.1")).toHaveValue(
    "准备露营装备",
  );
  await expect(textarea).toBeFocused();

  const row = "smart_add.suggestion.1";
  const panel = review.getByTestId(`${row}.steps.panel`);
  await expect(panel).toBeVisible();
  await expect(review.getByTestId(`${row}.steps.toggle`)).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expectNoHorizontalOverflow(page);

  await expect(panel.getByTestId(`${row}.steps.input.1`)).toHaveValue(
    "检查帐篷",
  );
  await expect(panel.getByTestId(`${row}.steps.checkbox.1`)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(panel.getByTestId(`${row}.steps.input.2`)).toHaveValue(
    "购买燃气罐",
  );
  await expect(panel.getByTestId(`${row}.steps.checkbox.2`)).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(panel.getByTestId(`${row}.steps.input.3`)).toHaveValue(
    "确认天气",
  );

  await panel.getByTestId(`${row}.steps.input.2`).fill("购买两罐燃气");
  await panel.getByTestId(`${row}.steps.checkbox.3`).click();
  await panel.getByTestId(`${row}.steps.input.4`).fill("带充电宝");
  await panel.getByTestId(`${row}.steps.move_up.4`).click();
  await panel.getByTestId(`${row}.steps.delete_button.1`).click();
  await expect(page.getByTestId("smart_add.checked_count")).toContainText(
    "共 3 个步骤",
  );

  // Insert an empty draft row between steps and verify save strips blank drafts.
  await panel.getByTestId(`${row}.steps.input.1`).press("Enter");
  await expect(panel.getByTestId(`${row}.steps.input.2`)).toHaveValue("");
  await expect(page.getByTestId("smart_add.checked_count")).toContainText(
    "共 3 个步骤",
  );

  await page.getByTestId("smart_add.confirm_button").click();
  await expect(page.getByTestId("smart_add.success_state")).toBeVisible();

  const saved = await records(page);
  const camping = saved.find((t) => t.title === "准备露营装备");
  expect(camping?.steps).toEqual([
    { title: "购买两罐燃气", completed: false },
    { title: "带充电宝", completed: false },
    { title: "确认天气", completed: true },
  ]);
});

test("按步骤预览反馈空内容与超限错误，并保留原文和模式", async ({ page }) => {
  await page.goto("/smart-add");
  const stepsToggle = page.getByTestId("smart_add.mode.steps.toggle");
  const previewButton = page.getByTestId("smart_add.preview.button");
  const textarea = page.getByTestId("smart_add.textarea");
  const alert = page.getByRole("alert");
  const review = page.getByTestId("smart_add.suggestions.section");

  await stepsToggle.click();

  await previewButton.click();
  await expect(alert).toContainText("请在第一行填写任务标题");
  await expect(stepsToggle).toHaveAttribute("aria-pressed", "true");
  await expect(review).toBeHidden();

  const whitespace = "   \n  ";
  await textarea.fill(whitespace);
  await previewButton.click();
  await expect(alert).toContainText("请在第一行填写任务标题");
  await expect(textarea).toHaveValue(whitespace);
  await expect(stepsToggle).toHaveAttribute("aria-pressed", "true");

  const titleOnly = "只有任务标题";
  await textarea.fill(titleOnly);
  await previewButton.click();
  await expect(alert).toContainText("请至少填写一个步骤。");
  await expect(textarea).toHaveValue(titleOnly);
  await expect(stepsToggle).toHaveAttribute("aria-pressed", "true");

  const longTitle = `${"标".repeat(201)}\n第一步`;
  await textarea.fill(longTitle);
  await previewButton.click();
  await expect(alert).toContainText("第 1 行超过 200 字");
  await expect(textarea).toHaveValue(longTitle);
  await expect(stepsToggle).toHaveAttribute("aria-pressed", "true");

  const longStep = `标题\n${"步".repeat(121)}`;
  await textarea.fill(longStep);
  await previewButton.click();
  await expect(alert).toContainText("第 2 行超过 120 字");
  await expect(textarea).toHaveValue(longStep);
  await expect(stepsToggle).toHaveAttribute("aria-pressed", "true");

  const tooMany = [
    "批量任务",
    ...Array.from({ length: 31 }, (_, i) => `步骤 ${i + 1}`),
  ].join("\n");
  await textarea.fill(tooMany);
  await previewButton.click();
  await expect(alert).toContainText("每项任务最多添加 30 个步骤");
  await expect(textarea).toHaveValue(tooMany);
  await expect(stepsToggle).toHaveAttribute("aria-pressed", "true");
  await expect(review).toBeHidden();
});

test("按行预览与 AI 预览均可手动展开并保存步骤", async ({ page, baseURL }) => {
  await page.goto("/smart-add");
  const textarea = page.getByTestId("smart_add.textarea");
  await textarea.fill("整理发票\n寄回合同");
  await page.getByRole("button", { name: "按行预览" }).click();

  const row1Toggle = page.getByTestId("smart_add.suggestion.1.steps.toggle");
  await expect(row1Toggle).toHaveAttribute("aria-expanded", "false");
  await row1Toggle.click();
  const row1Input = page.getByTestId("smart_add.suggestion.1.steps.input.1");
  await expect(row1Input).toBeFocused();
  await row1Input.fill("按月份归档");
  await expect(page.getByTestId("smart_add.checked_count")).toContainText(
    "共 1 个步骤",
  );
  await page.getByTestId("smart_add.confirm_button").click();
  await expect(page.getByTestId("smart_add.success_state")).toBeVisible();

  await page.addInitScript(
    (config) => {
      window.localStorage.setItem("shixu.ai-config.v1", JSON.stringify(config));
    },
    {
      protocol: "openai-chat",
      baseUrl: `${baseURL}/fake/v1`,
      apiKey: TEST_KEY,
      model: TEST_MODEL,
    },
  );
  await page.route("**/fake/v1/chat/completions", async (route) => {
    await route.fulfill({
      json: {
        choices: [
          {
            message: {
              content: JSON.stringify({
                tasks: [
                  {
                    title: "准备月度汇报",
                    date: null,
                    priority: "high",
                    note: null,
                  },
                ],
              }),
            },
          },
        ],
      },
    });
  });

  await page.goto("/smart-add");
  await page.getByTestId("smart_add.textarea").fill("准备月度汇报");
  await page.getByTestId("smart_add.analyze.primary_button").click();
  await expect(
    page.getByRole("heading", { name: "AI 找到 1 条任务" }),
  ).toBeVisible();
  await page.getByTestId("smart_add.suggestion.1.steps.toggle").click();
  const aiStepInput = page.getByTestId("smart_add.suggestion.1.steps.input.1");
  await expect(aiStepInput).toBeFocused();
  await aiStepInput.fill("汇总关键指标");
  await page.getByTestId("smart_add.confirm_button").click();
  await expect(page.getByTestId("smart_add.success_state")).toBeVisible();

  const saved = await records(page);
  expect(saved.find((t) => t.title === "整理发票")?.steps).toEqual([
    { title: "按月份归档", completed: false },
  ]);
  expect(saved.find((t) => t.title === "寄回合同")?.steps ?? []).toEqual([]);
  expect(saved.find((t) => t.title === "准备月度汇报")?.steps).toEqual([
    { title: "汇总关键指标", completed: false },
  ]);
});

test("320px 大字号（32px）下布局不溢出、不截断且工具条不遮挡输入", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const cdp = await context.newCDPSession(page);
  await cdp.send("Page.setFontSizes", {
    fontSizes: { standard: 32, fixed: 26 },
  });
  await page.addInitScript(() => {
    window.localStorage.setItem("shixu-theme", "dark");
  });

  const assertSmartAddLayout = async (expectStaticToolbar: boolean) => {
    const result = await page.evaluate(() => {
      const vw = window.innerWidth;
      const root = document.querySelector('[data-ocid="smart_add.page"]');
      const offenders: string[] = [];
      for (const el of root?.querySelectorAll("*") ?? []) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.right > vw + 1 || r.left < -1) {
          offenders.push(
            `${el.getAttribute("data-ocid") || el.tagName}:${Math.round(r.left)}..${Math.round(r.right)}`,
          );
        }
      }
      const truncated: string[] = [];
      for (const el of root?.querySelectorAll(
        "button, button span, label, h2, p",
      ) ?? []) {
        if (el.classList.contains("sr-only")) continue;
        const cs = getComputedStyle(el);
        if (
          (cs.overflow === "hidden" || cs.overflowX === "hidden") &&
          el.scrollWidth > el.clientWidth + 1
        ) {
          truncated.push((el.textContent || "").trim());
        }
      }
      const overlaps: string[] = [];
      for (const [aId, bId] of [
        ["smart_add.mode.lines.toggle", "smart_add.mode.steps.toggle"],
        ["smart_add.preview.button", "smart_add.analyze.primary_button"],
        ["smart_add.discard.secondary_button", "smart_add.confirm_button"],
      ]) {
        const a = document.querySelector(`[data-ocid="${aId}"]`);
        const b = document.querySelector(`[data-ocid="${bId}"]`);
        if (!a || !b) continue;
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
        const oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
        if (ox > 1 && oy > 1) overlaps.push(`${aId}<->${bId}`);
      }
      const toolbar = document
        .getElementById("smart-add-review-heading")
        ?.closest(".surface-glass");
      return {
        vw,
        scrollWidth: document.documentElement.scrollWidth,
        offenders,
        truncated,
        overlaps,
        toolbarPosition: toolbar ? getComputedStyle(toolbar).position : null,
      };
    });
    expect(result.scrollWidth).toBeLessThanOrEqual(result.vw);
    expect(result.offenders).toEqual([]);
    expect(result.truncated).toEqual([]);
    expect(result.overlaps).toEqual([]);
    if (expectStaticToolbar) {
      expect(result.toolbarPosition).toBe("static");
    }
  };

  await page.goto("/smart-add");
  await expect(page.getByTestId("smart_add.mode.lines.toggle")).toBeVisible();
  await assertSmartAddLayout(false);

  const textarea = page.getByTestId("smart_add.textarea");
  await textarea.fill("整理发票\n寄回合同");
  await page.getByTestId("smart_add.preview.button").click();
  await expect(page.getByTestId("smart_add.suggestions.section")).toBeVisible();
  await assertSmartAddLayout(true);
  await page.getByTestId("smart_add.select_all.checkbox").click();
  await page.getByTestId("smart_add.select_all.checkbox").click();
  await page.getByTestId("smart_add.suggestion.delete_button.2").click();
  await expect(
    page.getByRole("heading", { name: "预览 1 条任务" }),
  ).toBeVisible();

  await page.getByTestId("smart_add.mode.steps.toggle").click();
  await textarea.fill(
    "周末海边露营\n- [x] 借好双人帐篷\n- [ ] 查看天气和潮汐表\n- [ ] 准备露营灯",
  );
  await assertSmartAddLayout(false);
  await page.getByTestId("smart_add.preview.button").click();
  await expect(page.getByTestId("smart_add.checked_count")).toContainText(
    "共 3 个步骤",
  );
  await assertSmartAddLayout(true);
  await expect(
    page.getByTestId("smart_add.suggestion.1.steps.toggle"),
  ).toBeVisible();
  await page.getByTestId("smart_add.confirm_button").click();
  await expect(page.getByTestId("smart_add.success_state")).toBeVisible();
});
