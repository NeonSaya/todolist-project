import { type Page, expect, test } from "@playwright/test";
import { parseGoalDraft } from "../../src/lib/aiSteps";
import { records } from "./taskRecords";

const KEY = "sk-shixu-test-placeholder";
const MODEL = "test-chat";
const FIXED_TIME = new Date("2026-11-22T14:00:00+08:00");
const GOAL = "准备团队分享";
const TITLE = "提交活动方案";
const id = (page: Page, k: string) => page.getByTestId(`smart_add.${k}`);
const bearer = (h: Record<string, string>) =>
  expect(h.authorization).toBe(`Bearer ${KEY}`);

type StepInput = string | { title: string; completed: boolean };
type Payload = {
  model: string;
  messages?: { content: string }[];
  input?: { content: string }[];
};
const chatWrap = (content: string) => ({ choices: [{ message: { content } }] });

const PROTOCOLS = [
  {
    protocol: "openai-chat" as const,
    basePath: "/fake/v1",
    endpoint: "**/fake/v1/chat/completions",
    steps: ["整理大纲", { title: "制作演示文稿", completed: true }],
    wrap: chatWrap,
    readUser: (p: Payload) => p.messages?.at(-1)?.content,
    checkHeaders: bearer,
  },
  {
    protocol: "openai-responses" as const,
    basePath: "/fake/v1",
    endpoint: "**/fake/v1/responses",
    steps: ["整理大纲", "制作演示文稿"],
    wrap: (c: string) => ({
      output: [
        { type: "reasoning", content: [{ type: "reasoning_text", text: "x" }] },
        { type: "message", content: [{ type: "output_text", text: c }] },
      ],
    }),
    readUser: (p: Payload) => p.input?.at(-1)?.content,
    checkHeaders: bearer,
  },
  {
    protocol: "anthropic-messages" as const,
    basePath: "/fake/anthropic/v1",
    endpoint: "**/fake/anthropic/v1/messages",
    steps: [
      { title: "整理大纲", completed: true },
      { title: "制作演示文稿", completed: false },
    ],
    wrap: (c: string) => ({
      content: [
        { type: "thinking", thinking: "x" },
        { type: "text", text: c },
      ],
    }),
    readUser: (p: Payload) => p.messages?.at(-1)?.content,
    checkHeaders: (h: Record<string, string>) => {
      expect(h["x-api-key"]).toBe(KEY);
      expect(h["anthropic-version"]).toBe("2023-06-01");
      expect(h["anthropic-dangerous-direct-browser-access"]).toBe("true");
      expect(h.authorization).toBeUndefined();
    },
  },
];

const reply = (steps: StepInput[]) => ({
  title: TITLE,
  date: "下周三",
  priority: "high",
  note: "提前订会议室",
  repeat: { frequency: "weekly" },
  completed: true,
  steps,
});

test("整份解析带说明的拆分结果，拒绝截断、嵌套多任务和拼接回复", () => {
  const value = reply(["回顾 [本周] 的记录", "核对 {表格} 和 \\ 符号"]);
  const json = JSON.stringify(value);
  const draft = parseGoalDraft(
    `[建议] 如下\n\`\`\`json\n${json}\n\`\`\`\n完成`,
  );
  expect(draft.steps.map((step) => step.title)).toEqual(value.steps);
  expect(draft.steps.every((step) => !step.completed)).toBe(true);
  expect(draft).not.toHaveProperty("repeat");
  for (const content of [
    json.slice(0, -1),
    `{"tasks":[${json},${json}]}`,
    `\`\`\`json\n${json}\n\`\`\`\n${json}`,
    `[${json},${json}]`,
    JSON.stringify({ ...value, tasks: [value, value] }),
    JSON.stringify(reply(["标题\n换行"])),
    JSON.stringify(reply(["  "])),
  ]) {
    expect(() => parseGoalDraft(content)).toThrow();
  }
});

const seedConfig = (page: Page, protocol: string, baseUrl: string) =>
  page.addInitScript(
    (cfg) => localStorage.setItem("shixu.ai-config.v1", JSON.stringify(cfg)),
    { protocol, baseUrl, apiKey: KEY, model: MODEL },
  );

for (const spec of PROTOCOLS) {
  test(`步骤模式（${spec.protocol}）：快捷键本地预览，按钮才发拆步骤请求`, async ({
    page,
    baseURL,
  }) => {
    await page.clock.setFixedTime(FIXED_TIME);
    await seedConfig(page, spec.protocol, `${baseURL}${spec.basePath}`);
    const sent: string[] = [];
    await page.route(spec.endpoint, async (route) => {
      const req = route.request();
      spec.checkHeaders(req.headers());
      const body = req.postDataJSON() as Payload;
      expect(body.model).toBe(MODEL);
      sent.push(spec.readUser(body) ?? "");
      await route.fulfill({
        json: spec.wrap(JSON.stringify(reply(spec.steps))),
      });
    });

    await page.goto("/smart-add");
    await id(page, "mode.steps.toggle").click();
    const ta = id(page, "textarea");
    const analyze = id(page, "analyze.primary_button");
    const heading = id(page, "suggestions.section").getByRole("heading", {
      name: "预览 1 条任务",
    });
    await expect(analyze).toHaveText("AI 拆步骤");

    await ta.fill("准备露营装备\n检查帐篷\n购买燃气罐");
    await ta.press("Control+Enter");
    await expect(heading).toBeVisible();
    await expect(id(page, "suggestion.1.steps.input.1")).toHaveValue(
      "检查帐篷",
    );
    await id(page, "discard.secondary_button").click();
    await ta.press("Meta+Enter");
    await expect(heading).toBeVisible();
    await id(page, "discard.secondary_button").click();
    await id(page, "preview.button").click();
    await expect(heading).toBeVisible();
    expect(sent).toEqual([]);

    await ta.fill(GOAL);
    await analyze.click();
    await expect(id(page, "suggestion.input.1")).toHaveValue(TITLE);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain(GOAL);
    await expect(
      id(page, "suggestion.1.date.open_modal_button"),
    ).toHaveAccessibleName("日期：11月25日 周三");
    await expect(id(page, "suggestion.1.repeat.trigger")).toHaveAccessibleName(
      "重复：不重复",
    );
    await expect(id(page, "checked_count")).toContainText("共 2 个步骤");

    const step1 = id(page, "suggestion.1.steps.input.1");
    await expect(step1).toHaveValue("整理大纲");
    await expect(id(page, "suggestion.1.steps.input.2")).toHaveValue(
      "制作演示文稿",
    );
    await expect(id(page, "suggestion.1.steps.checkbox.1")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await expect(id(page, "suggestion.1.steps.checkbox.2")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await step1.fill("确认分享大纲");
    expect((await records(page)).some((t) => t.title === TITLE)).toBe(false);

    await id(page, "confirm_button").click();
    await expect(id(page, "success_state")).toBeVisible();
    const saved = (await records(page)).find((t) => t.title === TITLE);
    expect(saved).toMatchObject({
      completed: false,
      date: "2026-11-25",
      priority: "high",
      note: "提前订会议室",
      steps: [
        { title: "确认分享大纲", completed: false },
        { title: "制作演示文稿", completed: false },
      ],
    });
    expect(saved?.repeat ?? null).toBeNull();
  });
}

test("按行模式 AI 分析不导入模型返回的 steps", async ({ page, baseURL }) => {
  await seedConfig(page, "openai-chat", `${baseURL}/fake/v1`);
  await page.route("**/fake/v1/chat/completions", (route) =>
    route.fulfill({
      json: chatWrap(
        JSON.stringify({
          tasks: [{ ...reply(["不应导入"]), title: "整理季度资料" }],
        }),
      ),
    }),
  );

  await page.goto("/smart-add");
  await expect(id(page, "mode.lines.toggle")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(id(page, "analyze.primary_button")).toHaveText("AI 分析");
  await id(page, "textarea").fill("整理季度资料");
  await id(page, "analyze.primary_button").click();
  await expect(id(page, "suggestion.input.1")).toHaveValue("整理季度资料");
  await expect(id(page, "suggestion.1.steps.toggle")).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await expect(id(page, "suggestion.1.steps.panel")).toBeHidden();
  await expect(id(page, "checked_count")).not.toContainText("步骤");

  await id(page, "confirm_button").click();
  await expect(id(page, "success_state")).toBeVisible();
  expect(
    (await records(page)).find((t) => t.title === "整理季度资料")?.steps ?? [],
  ).toEqual([]);
});

test("步骤模式拒绝异常模型响应并保留原文", async ({ page, baseURL }) => {
  await seedConfig(page, "openai-chat", `${baseURL}/fake/v1`);
  const cases: [string, unknown][] = [
    ["空步骤目标", reply([])],
    [
      "超量步骤目标",
      reply(Array.from({ length: 31 }, (_, i) => `步骤 ${i + 1}`)),
    ],
    ["超长步骤目标", reply(["步".repeat(121)])],
    ["非数组步骤目标", { ...reply([]), steps: "第一步" }],
    ["非法元素目标", { ...reply([]), steps: [123] }],
    [
      "多任务响应目标",
      { tasks: [reply(["步骤一"]), { ...reply(["步骤二"]), title: "任务二" }] },
    ],
  ];
  let current = 0;
  let requests = 0;
  await page.route("**/fake/v1/chat/completions", (route) => {
    requests += 1;
    return route.fulfill({ json: chatWrap(JSON.stringify(cases[current][1])) });
  });

  await page.goto("/smart-add");
  await id(page, "mode.steps.toggle").click();
  const ta = id(page, "textarea");
  const err = id(page, "error_state");
  for (let i = 0; i < cases.length; i++) {
    current = i;
    const goal = cases[i][0];
    await ta.fill(goal);
    await expect(err).toBeHidden();
    await id(page, "analyze.primary_button").click();
    await expect(err).toBeVisible();
    expect(requests).toBe(i + 1);
    await expect(ta).toHaveValue(goal);
    await expect(id(page, "suggestions.section")).toBeHidden();
    await expect(id(page, "mode.steps.toggle")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  }
});
