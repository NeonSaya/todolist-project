import { type Page, expect, test } from "@playwright/test";

const FIXED_TIME = new Date("2026-12-01T10:00:00+08:00");
const CANISTER_ID = "aaaaa-aa";
const INITIAL_TITLE = "核对本周行程";
const EDITED_TITLE = "核对本周日程";
const QUICK_ADD_TITLE = "预约复诊";
const BATCH_INPUT = "购买牛奶\n- 寄出回执";
const BATCH_TITLES = ["购买牛奶", "寄出回执"];

interface WriteRecord {
  op: "create" | "createMany" | "update";
  canisterId: string;
  fields: {
    title: string;
    date: string | null;
    repeat: unknown;
    steps: unknown;
  }[];
}

// Return just the shared-store capabilities. Record the unsanitized writes
// so the test sees accidental local-only fields even if the mock drops them.
const CANISTER_MOCK_SOURCE = `
export async function createCanisterTaskStore(canisterId) {
  const tasks = [];
  const insert = (fields) => {
    const task = {
      ...fields, id: BigInt(tasks.length + 1), completed: false,
      createdAt: BigInt(Date.now()) * 1000000n, completedAt: null,
    };
    tasks.push(task);
    return task;
  };
  async function record(op, fields) {
    await window.__recordSharedWrite({ op, canisterId, fields });
  }
  return {
    async list(today) {
      if (!tasks.length) insert({
        title: ${JSON.stringify(INITIAL_TITLE)}, priority: "high",
        note: "确认会议安排", date: today,
      });
      return structuredClone(tasks);
    },
    async create(fields) {
      await record("create", [fields]);
      return insert(fields);
    },
    async createMany(items) {
      await record("createMany", items);
      return items.map(insert);
    },
    async update(id, fields) {
      await record("update", [fields]);
      return Object.assign(tasks.find((task) => task.id === id), fields);
    },
  };
}
`;

async function mockSharedStore(page: Page, baseURL: string | undefined) {
  const origin = baseURL ? new URL(baseURL).origin : "";
  const writes: WriteRecord[] = [];
  const intercepted = { env: false, canister: false };
  const externalRequests: string[] = [];

  await page.exposeFunction("__recordSharedWrite", (entry: WriteRecord) => {
    writes.push(entry);
  });

  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (!/^https?:$/.test(url.protocol)) return route.continue();
    if (origin && url.origin !== origin) {
      externalRequests.push(url.href);
      return route.abort();
    }
    if (url.pathname.endsWith("/env.json")) {
      intercepted.env = true;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "cache-control": "no-store" },
        body: JSON.stringify({ backend_canister_id: CANISTER_ID }),
      });
    }
    if (url.pathname.endsWith("/src/lib/taskStore/canister.ts")) {
      intercepted.canister = true;
      return route.fulfill({
        status: 200,
        contentType: "text/javascript; charset=utf-8",
        headers: { "cache-control": "no-store" },
        body: CANISTER_MOCK_SOURCE,
      });
    }
    return route.continue();
  });

  return { writes, intercepted, externalRequests };
}

async function assertNoRecurringNav(page: Page, mobile: boolean) {
  if (!mobile) {
    const sidebar = page.getByTestId("nav.sidebar.panel");
    await expect(sidebar.getByTestId("nav.view.today.link")).toBeVisible();
    await expect(sidebar.getByTestId("nav.view.recurring.link")).toHaveCount(0);
    await expect(sidebar).not.toContainText("重复任务");
    return null;
  }

  await page.getByTestId("nav.tab.more.dropdown_menu").click();
  const menu = page.getByRole("menu");
  await expect(menu.getByTestId("nav.more.inbox.link")).toBeVisible();
  await expect(menu.getByTestId("nav.more.recurring.link")).toHaveCount(0);
  await expect(menu).not.toContainText("重复任务");
  return menu;
}

const VIEWPORTS = [
  { name: "desktop", width: 1200, height: 820, mobile: false },
  { name: "mobile", width: 390, height: 844, mobile: true },
] as const;

for (const { name, width, height, mobile } of VIEWPORTS) {
  test(`${name} 共享清单隐藏本地功能并保持普通读写可用`, async ({
    page,
    baseURL,
  }) => {
    await page.setViewportSize({ width, height });
    await page.clock.setFixedTime(FIXED_TIME);
    const { writes, intercepted, externalRequests } = await mockSharedStore(
      page,
      baseURL,
    );

    await page.goto("/");
    const list = page.getByTestId("tasks.list");
    await expect(list).toContainText(INITIAL_TITLE);
    await expect(
      page.getByRole("heading", { name: "今天", exact: true }),
    ).toBeVisible();

    const navMenu = await assertNoRecurringNav(page, mobile);
    if (navMenu) await page.keyboard.press("Escape");

    const spotlight = page.getByTestId("tasks.spotlight.card");
    await expect(
      spotlight.getByTestId("tasks.spotlight.complete_button"),
    ).toBeVisible();
    await expect(
      spotlight.getByRole("button", { name: /^改期下一件事/ }),
    ).toHaveCount(0);
    await expect(
      spotlight.getByTestId("tasks.spotlight.steps.complete_button"),
    ).toHaveCount(0);
    await expect(
      spotlight.getByTestId("tasks.spotlight.steps.progress"),
    ).toHaveCount(0);
    await expect(spotlight).not.toContainText("完成此步");

    await expect(list.getByRole("button", { name: /^改期/ })).toHaveCount(0);
    await expect(list.locator('[data-ocid^="tasks.steps."]')).toHaveCount(0);
    await expect(list.locator('[data-ocid*="repeat"]')).toHaveCount(0);

    const addInput = page.getByTestId("tasks.add.input");
    await expect(addInput).toHaveAttribute("placeholder", "添加任务…");
    await addInput.click();
    await expect(page.getByTestId("tasks.add.note.toggle")).toBeVisible();
    await expect(page.getByTestId("tasks.add.repeat.trigger")).toHaveCount(0);
    await expect(page.getByTestId("tasks.add.steps.toggle")).toHaveCount(0);
    await addInput.fill(QUICK_ADD_TITLE);
    await page.getByTestId("tasks.add.submit_button").click();
    await expect(list).toContainText(QUICK_ADD_TITLE);

    await list.getByTestId("tasks.title_button.1").click();
    const editDialog = page.getByTestId("tasks.edit.dialog");
    await expect(editDialog).toBeVisible();
    await expect(
      editDialog.getByTestId("tasks.edit.repeat.trigger"),
    ).toHaveCount(0);
    await expect(editDialog.getByTestId("tasks.edit.steps.toggle")).toHaveCount(
      0,
    );
    await editDialog.getByTestId("tasks.edit.input").fill(EDITED_TITLE);
    await editDialog.getByTestId("tasks.edit.save_button").click();
    await expect(editDialog).toBeHidden();
    await expect(list).toContainText(EDITED_TITLE);

    if (mobile) await page.getByTestId("nav.tab.more.dropdown_menu").click();
    await page
      .getByTestId(mobile ? "nav.more.calendar.link" : "nav.view.calendar.link")
      .click();
    await expect(page.getByTestId("tasks.calendar.agenda")).toContainText(
      EDITED_TITLE,
    );
    await expect(page.getByTestId("tasks.calendar.plan.trigger")).toHaveCount(
      0,
    );
    await expect(page.getByTestId("tasks.calendar.projected")).toHaveCount(0);
    await page.getByTestId("tasks.calendar.day.2026-12-02").click();
    await expect(page.getByTestId("tasks.calendar.empty")).toBeVisible();
    await addInput.fill("和同事确认时间");
    await addInput.press("Enter");
    await expect(list).toContainText("和同事确认时间");
    await expect(list.getByRole("button", { name: /^改期/ })).toHaveCount(0);

    await page
      .getByTestId(mobile ? "nav.tab.smart_add.link" : "nav.smart_add.link")
      .click();
    await expect(page.getByTestId("smart_add.preview_mode")).toHaveCount(0);
    await expect(page.getByTestId("smart_add.mode.steps.toggle")).toHaveCount(
      0,
    );
    const previewButton = page.getByTestId("smart_add.preview.button");
    await expect(previewButton).toHaveText("按行预览");
    await page.getByTestId("smart_add.textarea").fill(BATCH_INPUT);
    await previewButton.click();

    const review = page.getByTestId("smart_add.suggestions.section");
    await expect(
      review.getByRole("heading", { name: "预览 2 条任务" }),
    ).toBeVisible();
    await expect(review.locator('[data-ocid*="repeat"]')).toHaveCount(0);
    await expect(review.locator('[data-ocid*="steps"]')).toHaveCount(0);
    await expect(page.getByTestId("smart_add.checked_count")).not.toContainText(
      /重复|步骤/,
    );
    await page.getByTestId("smart_add.confirm_button").click();
    await expect(page.getByTestId("smart_add.success_state")).toBeVisible();

    if (mobile) {
      const settingsMenu = await assertNoRecurringNav(page, true);
      await settingsMenu?.getByTestId("nav.more.settings.link").click();
    } else {
      await page.getByTestId("nav.settings.link").click();
    }
    await page.getByRole("link", { name: "任务备份", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "共享任务清单", exact: true }),
    ).toBeVisible();
    await expect(page.getByTestId("settings.backup.panel")).toHaveCount(0);
    await expect(page.getByTestId("settings.backup.file.input")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "下载备份", exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "选择备份文件", exact: true }),
    ).toHaveCount(0);

    await page.goto("/?view=recurring");
    await expect(page).toHaveURL(
      (url) => url.pathname === "/" && url.searchParams.get("view") === "today",
    );
    await expect(
      page.getByRole("heading", { name: "今天", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "重复任务", exact: true }),
    ).toHaveCount(0);
    await expect(page.getByTestId("tasks.recurring.start")).toHaveCount(0);
    await assertNoRecurringNav(page, mobile);

    expect(intercepted).toEqual({ env: true, canister: true });
    expect(externalRequests).toEqual([]);
    expect(writes.map((entry) => entry.op)).toEqual([
      "create",
      "update",
      "create",
      "createMany",
    ]);
    expect(writes[0].fields.map((item) => item.title)).toEqual([
      QUICK_ADD_TITLE,
    ]);
    expect(writes[1].fields.map((item) => item.title)).toEqual([EDITED_TITLE]);
    expect(writes[2].fields[0]).toMatchObject({
      title: "和同事确认时间",
      date: "2026-12-02",
    });
    expect(writes[3].fields.map((item) => item.title)).toEqual(BATCH_TITLES);
    for (const write of writes) {
      expect(write.canisterId).toBe(CANISTER_ID);
      for (const fields of write.fields) {
        expect(fields.repeat).toBeFalsy();
        expect(
          fields.steps == null ||
            (Array.isArray(fields.steps) && fields.steps.length === 0),
        ).toBe(true);
      }
    }
  });
}
