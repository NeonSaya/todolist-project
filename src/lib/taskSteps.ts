import {
  Priority,
  TASK_STEPS_MAX_COUNT,
  TASK_STEP_MAX_LENGTH,
  TASK_TITLE_MAX_LENGTH,
  type TaskFields,
  type TaskStep,
} from "@/types";
import { listLines } from "./taskLines";

export function stepProgress(steps: readonly TaskStep[]) {
  const done = steps.reduce((count, step) => count + Number(step.completed), 0);
  return {
    done,
    total: steps.length,
    nextIndex: steps.findIndex((step) => !step.completed),
  };
}

/** Only user-editable drafts may have blank placeholder rows. */
export function cleanStepDraft(steps: readonly TaskStep[]): TaskStep[] {
  return steps
    .map(({ title, completed }) => ({ title: title.trim(), completed }))
    .filter((step) => step.title);
}

const maxStepsMessage = `每项任务最多添加 ${TASK_STEPS_MAX_COUNT} 个步骤`;

/** Validate persisted steps and copy just the fields used by the app. */
export function readSteps(value: unknown): TaskStep[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error("步骤格式无效");
  if (value.length > TASK_STEPS_MAX_COUNT) throw new Error(maxStepsMessage);
  return Array.from(value, (step, index) => {
    if (
      !step ||
      typeof step.title !== "string" ||
      !step.title.trim() ||
      step.title.trim().length > TASK_STEP_MAX_LENGTH ||
      /[\r\n\u2028\u2029]/.test(step.title) ||
      typeof step.completed !== "boolean"
    ) {
      throw new Error(`第 ${index + 1} 个步骤无效`);
    }
    return { title: step.title.trim(), completed: step.completed };
  });
}

function parseSteps(lines: ReturnType<typeof listLines>): TaskStep[] {
  const steps: TaskStep[] = [];
  for (const { title, line, completed } of lines) {
    if (steps.length === TASK_STEPS_MAX_COUNT) throw new Error(maxStepsMessage);
    if (title.length > TASK_STEP_MAX_LENGTH) {
      throw new Error(
        `第 ${line} 行超过 ${TASK_STEP_MAX_LENGTH} 字，请精简步骤或分行填写。`,
      );
    }
    steps.push({ title, completed });
  }
  if (!steps.length) throw new Error("请至少填写一个步骤。");
  return steps;
}

export function parseStepLines(text: string): TaskStep[] {
  return parseSteps(listLines(text));
}

export function parseTaskWithSteps(text: string): TaskFields {
  const lines = listLines(text);
  const first = lines.next();
  if (first.done)
    throw new Error("请在第一行填写任务标题，之后每行写一个步骤。");
  const { title, line } = first.value;
  if (title.length > TASK_TITLE_MAX_LENGTH) {
    throw new Error(
      `第 ${line} 行超过 ${TASK_TITLE_MAX_LENGTH} 字，请精简标题。`,
    );
  }
  return {
    title,
    priority: Priority.medium,
    date: null,
    note: null,
    steps: parseSteps(lines),
  };
}
