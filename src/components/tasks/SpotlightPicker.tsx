import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { Task } from "@/types";
import { ArrowLeftRight, Check, RotateCcw } from "lucide-react";
import { useState } from "react";
import { SpotlightMeta } from "./SpotlightMeta";

interface SpotlightPickerProps {
  candidates: Task[];
  currentId: Task["id"];
  pinned: boolean;
  today: string;
  onChoose: (task: Task | null) => void;
}

/** Temporary popover for picking which today/overdue task takes the spotlight. */
export function SpotlightPicker({
  candidates,
  currentId,
  pinned,
  today,
  onChoose,
}: SpotlightPickerProps) {
  const [open, setOpen] = useState(false);

  if (candidates.length === 0) return null;

  const select = (task: Task | null) => {
    onChoose(task);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-ocid="tasks.spotlight.switch_button"
          className="focus-ring inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-sm font-medium text-foreground shadow-xs transition-smooth hover:border-primary/30 hover:bg-secondary hover:text-primary motion-safe:active:scale-95 xs:px-3"
        >
          <ArrowLeftRight
            className="size-3.5 text-muted-foreground"
            aria-hidden
          />
          换一项
        </button>
      </PopoverTrigger>
      <PopoverContent
        data-ocid="tasks.spotlight.picker.popover"
        aria-label="选择下一件事"
        align="start"
        collisionPadding={12}
        className="flex max-h-[min(22rem,var(--radix-popover-content-available-height))] w-[min(22rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border-border bg-popover p-2 shadow-float"
      >
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 px-2 pb-2 pt-1">
          <p className="text-xs font-semibold text-foreground">
            选择下一件事
            <span className="tabular ml-1.5 font-normal text-muted-foreground">
              {candidates.length} 项
            </span>
          </p>
          {pinned ? (
            <button
              type="button"
              data-ocid="tasks.spotlight.reset_button"
              onClick={() => select(null)}
              className="focus-ring inline-flex min-h-8 items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-primary transition-smooth hover:bg-primary/10"
            >
              <RotateCcw className="size-3" aria-hidden />
              恢复自动推荐
            </button>
          ) : (
            <span className="text-[11px] font-medium text-muted-foreground">
              自动推荐
            </span>
          )}
        </div>

        <ul
          aria-label="候选任务"
          className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5"
        >
          {candidates.map((task, index) => {
            const active = task.id === currentId;
            return (
              <li key={task.id.toString()}>
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => select(task)}
                  className={`focus-ring flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-smooth motion-safe:active:scale-[0.99] ${
                    active
                      ? "bg-accent text-accent-foreground"
                      : "text-foreground hover:bg-secondary"
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span
                      className={`block truncate text-sm leading-snug text-foreground ${
                        active ? "font-semibold" : "font-medium"
                      }`}
                    >
                      {task.title}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-1.5">
                      <SpotlightMeta task={task} today={today} compact />
                      {index === 0 && pinned && (
                        <span className="text-[10px] font-medium text-muted-foreground">
                          默认推荐
                        </span>
                      )}
                    </span>
                  </span>
                  {active && (
                    <Check
                      className="mt-0.5 size-4 shrink-0 text-primary"
                      strokeWidth={2.5}
                      aria-hidden
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
