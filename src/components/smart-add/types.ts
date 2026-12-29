import type { TaskFields } from "@/types";

export type LocalPreviewMode = "lines" | "steps";
export type PreviewSource = "ai" | "ai-steps" | LocalPreviewMode;

/** A pasted task being reviewed on the 智能添加 page. */
export interface EditableSuggestion extends TaskFields {
  id: string;
  checked: boolean;
}

export function toEditable(
  items: (TaskFields & { checked?: boolean })[],
): EditableSuggestion[] {
  return items.map((item, index) => ({
    ...item,
    steps: item.steps?.map((step) => ({ ...step })),
    id: `${Date.now().toString(36)}-${index}-${Math.random().toString(36).slice(2, 8)}`,
    checked: item.checked ?? true,
  }));
}
