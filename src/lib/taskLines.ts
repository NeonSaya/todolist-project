import { Priority, TASK_TITLE_MAX_LENGTH, type TaskFields } from "@/types";

const MAX_TASKS = 100;
const listMarker =
  /^(?:[-+*](?:\s+|$)|[•·]\s*|[0-9０-９]+(?:[、．)）]\s*|\.(?:\s+|$)))/;
const checkboxMarker = /^\[([ xX])\](?:\s+|$)/;

/** A checked Markdown line is skipped for tasks, but retained for steps. */
export function* listLines(text: string) {
  for (const [index, line] of text.split(/\r\n|[\r\n\u2028\u2029]/).entries()) {
    const content = line.trim().replace(listMarker, "");
    const checkbox = checkboxMarker.exec(content);
    const title = content.slice(checkbox?.[0].length ?? 0).trim();
    if (title) {
      yield {
        title,
        line: index + 1,
        completed: !!checkbox && checkbox[1] !== " ",
      };
    }
  }
}

export function parseTaskLines(
  text: string,
): (TaskFields & { checked: boolean })[] {
  const tasks: (TaskFields & { checked: boolean })[] = [];
  for (const { title, line, completed } of listLines(text)) {
    if (title.length > TASK_TITLE_MAX_LENGTH) {
      throw new Error(
        `第 ${line} 行超过 ${TASK_TITLE_MAX_LENGTH} 字，请精简标题或分行填写。`,
      );
    }
    if (tasks.length >= MAX_TASKS) {
      throw new Error(`每次最多预览 ${MAX_TASKS} 条任务，请分批粘贴。`);
    }
    tasks.push({
      title,
      date: null,
      note: null,
      priority: Priority.medium,
      checked: !completed,
    });
  }
  if (!tasks.length) throw new Error("请在每行填写一条任务的标题。");
  return tasks;
}
