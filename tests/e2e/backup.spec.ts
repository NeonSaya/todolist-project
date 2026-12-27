import { readFile } from "node:fs/promises";
import { type Page, expect, test } from "@playwright/test";
import { parseTaskBackup, serializeTaskBackup } from "../../src/lib/taskBackup";

const SUNDAY = new Date("2026-11-22T14:00:00+08:00");
const sourceKey = "sk-source-backup-test";
const targetKey = "sk-target-backup-test";

const fileInput = (page: Page) =>
  page.getByTestId("settings.backup.file.input");
const preview = (page: Page) =>
  page.getByRole("alertdialog", { name: "恢复这份备份？" });

async function saveAiKey(page: Page, key: string) {
  await page.getByLabel("Base URL").fill("https://api.example.test/v1");
  await page.getByLabel("模型名称").fill("test-model");
  await page.locator("#ai-api-key").fill(key);
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByText("智能添加已就绪", { exact: true })).toBeVisible();
}

async function downloadTasks(page: Page) {
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "下载备份", exact: true }).click();
  const file = await downloading;
  const buffer = await readFile(await file.path());
  return {
    name: file.suggestedFilename(),
    mimeType: "application/json",
    buffer,
  };
}

function backupFile(tasks: unknown[], version = 1) {
  return {
    name: "任务备份.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        format: "shixu-tasks",
        version,
        exportedAt: SUNDAY.toISOString(),
        tasks,
      }),
    ),
  };
}

test("第 2 版备份只保留任务字段，重复规则中的额外配置不会随清单迁移", () => {
  const repeat = { frequency: "yearly", anchorDay: 29 };
  const task = {
    title: "纪念日",
    priority: "low",
    date: "2027-02-28",
    note: null,
    completed: false,
    createdAt: "1000000",
    completedAt: null,
  };
  const file = backupFile(
    [{ ...task, apiKey: sourceKey, repeat: { ...repeat, apiKey: sourceKey } }],
    2,
  );
  const parsed = parseTaskBackup(file.buffer.toString("utf8"));
  expect(parsed.tasks).toEqual([{ ...task, createdAt: 1000000n, repeat }]);
  const copy = serializeTaskBackup([{ ...parsed.tasks[0], id: 1n }]);
  expect(JSON.parse(copy)).toMatchObject({
    version: 2,
    tasks: [{ ...task, repeat }],
  });
  expect(copy).not.toContain(sourceKey);
  for (const invalid of [
    { ...task, repeat, completed: true, completedAt: "2000000" },
    { ...task, repeat, date: null },
    { ...task, repeat: { ...repeat, anchorDay: 30 } },
    { ...task, date: "9999-12-31", repeat: { frequency: "daily" } },
    { ...task, date: "9999-02-28", repeat },
  ]) {
    expect(() =>
      parseTaskBackup(backupFile([invalid], 2).buffer.toString("utf8")),
    ).toThrow("第 1 项任务的重复规则无效");
  }
});

test("备份可在独立浏览器会话间迁移任务，API Key 留在各自会话", async ({
  page,
  browser,
  baseURL,
}) => {
  const title = "续借图书";
  const note = "带借书证";
  await page.clock.setFixedTime(SUNDAY);
  await page.goto("/?view=upcoming");
  await page.getByRole("textbox", { name: "新任务标题" }).fill(title);
  await page.getByRole("button", { name: "高优先级" }).click();
  await page.getByRole("button", { name: "备注", exact: true }).click();
  await page.getByRole("textbox", { name: "备注", exact: true }).fill(note);
  await page.getByRole("button", { name: "添加", exact: true }).click();
  await page.getByRole("button", { name: `标记为完成：${title}` }).click();
  await page.getByTestId("nav.view.completed.link").click();
  await expect(
    page.getByRole("button", { name: title, exact: true }),
  ).toBeVisible();

  await page.getByTestId("nav.settings.link").click();
  await saveAiKey(page, sourceKey);
  await page.getByRole("link", { name: "任务备份", exact: true }).click();
  const file = await downloadTasks(page);
  const text = file.buffer.toString("utf8");
  const records = JSON.parse(text).tasks;
  expect(file.name).toBe("拾序任务备份-2026-11-22.json");
  expect(text).not.toContain(sourceKey);
  expect(records).toContainEqual({
    title,
    note,
    date: "2026-11-23",
    priority: "high",
    completed: true,
    createdAt: String(BigInt(SUNDAY.getTime()) * 1_000_000n),
    completedAt: String(BigInt(SUNDAY.getTime()) * 1_000_000n),
  });

  const destination = await browser.newContext({
    baseURL,
    viewport: { width: 320, height: 800 },
    timezoneId: "Asia/Shanghai",
    reducedMotion: "reduce",
  });
  try {
    const other = await destination.newPage();
    await other.goto("/?view=all");
    await other
      .getByRole("textbox", { name: "新任务标题" })
      .fill("接收端原有任务");
    await other.getByRole("button", { name: "添加", exact: true }).click();
    await expect(
      other.getByRole("button", { name: "接收端原有任务", exact: true }),
    ).toBeVisible();
    await other.getByTestId("nav.settings_mobile.link").click();
    await saveAiKey(other, targetKey);
    const backupLink = other.getByRole("link", {
      name: "任务备份",
      exact: true,
    });
    await backupLink.click();
    await expect(backupLink).toHaveAttribute("aria-current", "page");

    const selecting = other.waitForEvent("filechooser");
    await other.getByRole("button", { name: "选择备份文件" }).click();
    await (await selecting).setFiles(file);
    const dialog = preview(other);
    await expect(
      dialog.getByText("将用备份中的 9 项任务替换当前的 9 项任务。", {
        exact: false,
      }),
    ).toBeVisible();
    await expect(dialog.getByRole("button", { name: "取消" })).toBeFocused();
    await dialog.getByRole("button", { name: "取消" }).click();
    await expect(dialog).toBeHidden();
    const untouched = await downloadTasks(other);
    expect(untouched.buffer.toString("utf8")).toContain("接收端原有任务");

    await destination.setOffline(true);
    await fileInput(other).setInputFiles(file);
    await dialog.getByRole("button", { name: "替换并恢复" }).click();
    await expect(other.getByText("已恢复 9 项任务")).toBeVisible();
    await destination.setOffline(false);
    await other.reload();
    const restored = await downloadTasks(other);
    expect(JSON.parse(restored.buffer.toString("utf8")).tasks).toEqual(records);
    await other.getByRole("link", { name: "AI 设置", exact: true }).click();
    await expect(other.locator("#ai-api-key")).toHaveValue(targetKey);
  } finally {
    await destination.close();
  }
});

test("拒绝损坏的备份和无效任务日期，原有任务仍可导出", async ({ page }) => {
  await page.goto("/settings?section=backup");
  await fileInput(page).setInputFiles({
    ...backupFile([]),
    buffer: Buffer.from("{"),
  });
  await expect(page.getByRole("alert")).toContainText("无法读取 JSON");
  await fileInput(page).setInputFiles(backupFile([], 999));
  await expect(page.getByRole("alert")).toContainText("当前版本无法读取");
  await fileInput(page).setInputFiles(
    backupFile([
      {
        title: "无效日期",
        priority: "medium",
        date: "2026-02-30",
        note: null,
        completed: false,
        createdAt: "0",
        completedAt: null,
      },
    ]),
  );
  await expect(page.getByRole("alert")).toContainText("第 1 项任务的日期无效");
  await expect(preview(page)).toBeHidden();
  const file = await downloadTasks(page);
  expect(JSON.parse(file.buffer.toString("utf8")).tasks).toHaveLength(8);
});

test("恢复期间遇到写入失败或清单变化，可以核对后重试", async ({ page }) => {
  await page.goto("/settings?section=backup");
  await fileInput(page).setInputFiles(backupFile([]));
  const dialog = preview(page);
  const confirm = dialog.getByRole("button", { name: "替换并恢复" });
  await expect(confirm).toBeVisible();
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name !== "lists") return put.apply(this, args);
      IDBObjectStore.prototype.put = put;
      throw new DOMException("测试写入失败", "QuotaExceededError");
    };
  });
  await confirm.click();
  await expect(dialog.getByRole("alert")).toContainText("本地存储空间不足");

  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("shixu-tasks", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("lists", "readwrite");
      const store = transaction.objectStore("lists");
      const read = store.get("default");
      read.onsuccess = () => {
        const list = read.result;
        list.tasks[0].note = "预览期间有一条备注更新";
        store.put(list, "default");
      };
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
    });
    db.close();
  });
  await confirm.click();
  await expect(dialog.getByRole("alert")).toContainText("当前清单有新改动");
  await expect(
    dialog.getByText("当前的 8 项任务", { exact: false }),
  ).toBeVisible();
  await confirm.click();
  await expect(page.getByText("已恢复 0 项任务")).toBeVisible();
  await page.reload();
  const file = await downloadTasks(page);
  expect(JSON.parse(file.buffer.toString("utf8")).tasks).toEqual([]);
});
