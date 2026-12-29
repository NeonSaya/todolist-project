import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  type TaskMatch,
  datePillClass,
  dateState,
  formatDateChip,
  searchTasks,
} from "@/lib/tasks";
import type { Task } from "@/types";
import { ChevronRight, Search, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { RepeatBadge } from "./RepeatBadge";

interface TaskSearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tasks: Task[] | undefined;
  canSteps: boolean;
  loadFailed: boolean;
  today: string;
  onSelect: (task: Task, stepIndex?: number) => void;
}

const pill = "rounded-full px-2 py-0.5 text-[11px] font-semibold";

export function TaskSearchDialog({
  open,
  onOpenChange,
  tasks,
  canSteps,
  loadFailed,
  today,
  onSelect,
}: TaskSearchDialogProps) {
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const selectedTask = useRef<TaskMatch | null>(null);
  const matches = useMemo(
    () => searchTasks(tasks ?? [], query),
    [tasks, query],
  );

  function select(match: TaskMatch) {
    selectedTask.current = match;
    onOpenChange(false);
  }

  const scope = canSteps ? "标题、备注或步骤" : "标题或备注";
  let message = "搜索范围包括已完成的任务";
  if (!tasks) {
    message = loadFailed ? "暂时无法读取任务清单" : "正在读取任务清单…";
  } else if (query.trim()) {
    message = matches.length
      ? `找到 ${matches.length} 项任务`
      : "没有找到匹配的任务";
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-ocid="tasks.search.dialog"
        className="top-[10dvh] max-h-[85dvh] min-w-0 translate-y-0 grid-rows-[auto_auto_auto_minmax(0,1fr)] gap-0 overflow-hidden border-border p-0 sm:max-w-xl [&>[data-slot=dialog-close]]:right-2 [&>[data-slot=dialog-close]]:top-2 [&>[data-slot=dialog-close]]:size-11"
        onOpenAutoFocus={(event) => {
          const active = document.activeElement;
          previousFocus.current = active instanceof HTMLElement ? active : null;
          event.preventDefault();
          input.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const match = selectedTask.current;
          selectedTask.current = null;
          setQuery("");
          previousFocus.current?.focus();
          if (match) onSelect(match.task, match.stepIndex);
        }}
      >
        <DialogHeader className="px-4 pb-3 pt-5 text-left sm:px-5">
          <DialogTitle className="font-display text-xl">搜索任务</DialogTitle>
          <DialogDescription className="sr-only">
            输入关键词查找{scope}。按回车打开第一项匹配任务。
          </DialogDescription>
        </DialogHeader>
        <div className="relative mx-4 sm:mx-5">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-primary"
            aria-hidden
          />
          <Input
            ref={input}
            type="search"
            autoComplete="off"
            aria-label={`搜索${scope}`}
            placeholder={`搜索${scope}`}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                !event.nativeEvent.isComposing &&
                matches[0]
              ) {
                select(matches[0]);
              }
            }}
            className="h-12 rounded-xl bg-background pl-9 pr-12 text-base [&::-webkit-search-cancel-button]:appearance-none"
          />
          {query && (
            <button
              type="button"
              aria-label="清空搜索"
              className="focus-ring absolute right-1 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground transition-smooth hover:bg-secondary hover:text-foreground"
              onClick={() => {
                setQuery("");
                input.current?.focus();
              }}
            >
              <X className="size-4" aria-hidden />
            </button>
          )}
        </div>
        <p
          aria-live="polite"
          className="px-4 py-3 text-xs text-muted-foreground sm:px-5"
        >
          {message}
        </p>
        {matches.length > 0 && (
          <ul
            aria-label="搜索结果"
            className="min-h-0 max-h-[min(52dvh,26rem)] space-y-1 overflow-y-auto overscroll-contain border-t border-border px-2 py-2"
          >
            {matches.map(({ task, stepIndex }) => (
              <li key={task.id.toString()}>
                <button
                  type="button"
                  onClick={() => select({ task, stepIndex })}
                  className="focus-ring flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-smooth hover:bg-secondary focus-visible:ring-inset sm:px-3"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">
                      {task.title}
                    </span>
                    {(stepIndex !== undefined || task.note) && (
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {stepIndex !== undefined
                          ? `第 ${stepIndex + 1} 步 · ${task.steps?.[stepIndex]?.title}`
                          : task.note}
                      </span>
                    )}
                    <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {task.completed && (
                        <span className={`${pill} pill-success`}>已完成</span>
                      )}
                      <span
                        className={`${pill} tabular ${datePillClass(task.date, today, task.completed)}`}
                      >
                        {dateState(task.date, today, task.completed) ===
                          "overdue" && "逾期 · "}
                        {task.date
                          ? formatDateChip(task.date, today)
                          : "无日期"}
                      </span>
                      {!task.completed && (
                        <RepeatBadge
                          repeat={task.repeat}
                          date={task.date}
                          className="font-semibold"
                        />
                      )}
                    </span>
                  </span>
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden
                  />
                </button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
