import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useListTasks, usePlanInbox } from "@/hooks/useQueries";
import { sameTask } from "@/lib/taskSnapshot";
import { InboxPlanConflictError } from "@/lib/taskStore/types";
import {
  addDays,
  datePillClass,
  filterTasksByView,
  formatDayHeading,
  parseLocalDate,
  searchTasks,
  todayString,
} from "@/lib/tasks";
import type { Task } from "@/types";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import {
  AlertCircle,
  AlertTriangle,
  CalendarPlus,
  Inbox,
  ListChecks,
  Loader2,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CheckMark, InboxPlanResults } from "./InboxPlanResults";

interface InboxPlannerProps {
  tasks: Task[];
  day: string;
  today: string;
}

interface PlannerError {
  message: string;
  conflict: boolean;
}

function sameInboxSnapshot(a: readonly Task[], b: readonly Task[]): boolean {
  if (a.length !== b.length) return false;
  const byId = new Map(b.map((task) => [task.id, task]));
  return a.every((task) => {
    const other = byId.get(task.id);
    return other !== undefined && sameTask(task, other);
  });
}

function targetDate(day: string, today: string) {
  const relative =
    day === today
      ? "今天"
      : day === addDays(today, 1)
        ? "明天"
        : day === addDays(today, -1)
          ? "昨天"
          : "";
  return formatDayHeading(day, today) + (relative ? `（${relative}）` : "");
}

function showUndo(
  saved: Task[],
  day: string,
  save: ReturnType<typeof usePlanInbox>["mutateAsync"],
) {
  let undoing = false;
  const today = todayString();
  const toastId = toast.success(
    `已安排 ${saved.length} 项到 ${targetDate(day, today)}`,
    {
      duration: 6000,
      description: day < today ? "已列入逾期任务" : undefined,
      actionButtonStyle: { minHeight: "36px" },
      action: {
        label: "撤销",
        onClick: async (event) => {
          event.preventDefault();
          if (undoing) return;
          undoing = true;
          try {
            const restored = await save({ tasks: saved, date: null });
            toast.dismiss(toastId);
            toast.success("已撤销排期", {
              description: `已将 ${restored.length} 项移回待安排`,
            });
          } catch (err) {
            if (err instanceof InboxPlanConflictError) {
              toast.dismiss(toastId);
              toast.error("撤销已取消", { description: err.message });
              return;
            }
            undoing = false;
            toast.error("撤销失败", {
              description: err instanceof Error ? err.message : "请稍后重试",
            });
          }
        },
      },
    },
  );
}

export function InboxPlanner({ tasks, day, today }: InboxPlannerProps) {
  const { refetch } = useListTasks();
  const planInbox = usePlanInbox();
  const [open, setOpen] = useState(false);
  // Keep the last session while Radix finishes its closing animation.
  const [session, setSession] = useState<Pick<
    InboxPlannerProps,
    "day" | "tasks"
  > | null>(null);
  // Freeze the review list so an unchecked row stays in place and can be reselected.
  const [review, setReview] = useState<Task[] | null>(null);
  const [selected, setSelected] = useState<Map<Task["id"], Task>>(
    () => new Map(),
  );
  const [query, setQuery] = useState("");
  const [error, setError] = useState<PlannerError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<
    "submit" | "refresh" | null
  >(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const pendingRef = useRef(false);
  const restoreFocus = useRef(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const busy = pendingAction !== null;
  const sessionTasks = session?.tasks ?? [];
  const targetDay = session?.day ?? day;
  const targetDateValid = !!parseLocalDate(targetDay);
  const targetIsPast = targetDateValid && targetDay < today;
  const dayChangedExternally = open && day !== targetDay;
  const targetLabel = targetDate(targetDay, today);

  const hasRemoteChange = useMemo(
    () => open && session !== null && !sameInboxSnapshot(session.tasks, tasks),
    [open, session, tasks],
  );

  const trimmedQuery = review ? "" : query.trim();
  const visibleMatches = useMemo(
    () =>
      trimmedQuery
        ? searchTasks(sessionTasks, trimmedQuery)
        : (review ?? sessionTasks).map((task) => ({
            task,
            stepIndex: undefined,
          })),
    [sessionTasks, review, trimmedQuery],
  );

  const selectedVisibleCount = visibleMatches.reduce(
    (count, { task }) => count + Number(selected.has(task.id)),
    0,
  );
  const allVisibleSelected =
    visibleMatches.length > 0 && selectedVisibleCount === visibleMatches.length;
  const allCheckedState: boolean | "indeterminate" = allVisibleSelected
    ? true
    : selectedVisibleCount > 0
      ? "indeterminate"
      : false;
  const hiddenSelectedCount = selected.size - selectedVisibleCount;

  function focusStart() {
    const search = searchInputRef.current;
    if (search && !window.matchMedia("(pointer: coarse)").matches)
      search.focus();
    else titleRef.current?.focus();
  }

  // Refresh, clear and leaving an empty review can remove the active button.
  // Wait for the replacement controls to mount and become enabled.
  useLayoutEffect(() => {
    if (restoreFocus.current && open && !busy) {
      restoreFocus.current = false;
      focusStart();
    }
  });

  function clearSearch() {
    setQuery("");
    searchInputRef.current?.focus();
  }

  function toggleReview() {
    if (review && !selected.size) restoreFocus.current = true;
    setReview(
      review ? null : sessionTasks.filter((task) => selected.has(task.id)),
    );
  }

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      restoreFocus.current = false;
      setSession({ day, tasks });
      setReview(null);
      setSelected(new Map());
      setQuery("");
      setError(null);
      setNotice(null);
      setOpen(true);
      return;
    }
    if (pendingRef.current) return;
    setOpen(false);
  }

  function toggleTask(task: Task) {
    if (busy) return;
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(task.id)) next.delete(task.id);
      // Bind the exact task snapshot shown when the user selects it.
      else next.set(task.id, task);
      return next;
    });
  }

  function toggleAllVisible() {
    if (busy || visibleMatches.length === 0) return;
    setSelected((prev) => {
      const next = new Map(prev);
      if (allVisibleSelected) {
        for (const { task } of visibleMatches) next.delete(task.id);
      } else {
        for (const { task } of visibleMatches) {
          // Never overwrite an already-bound snapshot for a selected item.
          if (!next.has(task.id)) next.set(task.id, task);
        }
      }
      return next;
    });
  }

  async function handleRefresh() {
    if (pendingRef.current || !session) return;
    pendingRef.current = true;
    setPendingAction("refresh");
    setNotice(null);
    try {
      const { data } = await refetch({ throwOnError: true });
      if (!data) throw new Error("暂时无法读取最新待安排任务");
      const latestInbox = filterTasksByView(data.tasks, "inbox", today);
      const latestById = new Map(latestInbox.map((task) => [task.id, task]));
      const nextSelected = new Map<Task["id"], Task>();
      let droppedCount = 0;
      for (const [id, snapshot] of selected) {
        const latest = latestById.get(id);
        if (latest && sameTask(snapshot, latest)) {
          nextSelected.set(id, latest);
        } else {
          droppedCount += 1;
        }
      }

      setSession((prev) => (prev ? { ...prev, tasks: latestInbox } : prev));
      setSelected(nextSelected);
      setReview(null);
      restoreFocus.current = true;
      setError(null);
      if (selected.size === 0) {
        setNotice("已刷新待安排清单。");
      } else if (droppedCount === 0) {
        setNotice(
          `已刷新清单，所选 ${nextSelected.size} 项未发生变化，可继续安排。`,
        );
      } else if (nextSelected.size === 0) {
        setNotice(
          `已刷新清单，原选的 ${droppedCount} 项已变化或移出，请重新选择。`,
        );
      } else {
        setNotice(
          `已刷新清单：保留 ${nextSelected.size} 项未改动的选择，${droppedCount} 项已变化或移出，请核对。`,
        );
      }
    } catch (err) {
      setError({
        message:
          err instanceof Error && err.message
            ? `刷新失败：${err.message}`
            : "刷新失败，请稍后重试",
        conflict: true,
      });
    } finally {
      pendingRef.current = false;
      setPendingAction(null);
    }
  }

  async function handleSubmit() {
    if (pendingRef.current || !session || !targetDateValid) return;
    const chosen = session.tasks.filter((task) => selected.has(task.id));
    if (!chosen.length) return;
    pendingRef.current = true;
    setPendingAction("submit");
    setError(null);
    setNotice(null);

    try {
      const saved = await planInbox.mutateAsync({
        tasks: chosen,
        date: session.day,
      });
      setOpen(false);
      showUndo(saved, session.day, planInbox.mutateAsync);
    } catch (err) {
      const conflict = err instanceof InboxPlanConflictError;
      setError({
        conflict,
        message:
          err instanceof Error && err.message
            ? err.message
            : conflict
              ? "所选任务已有新改动，请刷新清单后重新选择"
              : "安排失败，请稍后重试",
      });
    } finally {
      pendingRef.current = false;
      setPendingAction(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <button
          type="button"
          data-ocid="tasks.calendar.plan.trigger"
          className="focus-ring inline-flex min-h-9 max-w-full flex-wrap items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-2.5 py-1 text-left text-xs font-medium text-foreground shadow-xs transition-smooth hover:border-primary/30 hover:bg-secondary hover:text-primary motion-safe:active:scale-[0.98] sm:text-[13px]"
        >
          <Inbox className="size-3.5 shrink-0 text-primary" aria-hidden />
          <span className="min-w-0 [overflow-wrap:anywhere]">从待安排选</span>
          <span
            className={`tabular inline-flex min-w-[1.25rem] shrink-0 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none ${
              tasks.length > 0
                ? "bg-primary/10 text-primary"
                : "bg-secondary text-muted-foreground"
            }`}
          >
            {tasks.length}
            <span className="sr-only">项</span>
          </span>
        </button>
      </DialogTrigger>

      <DialogContent
        data-ocid="tasks.calendar.plan.dialog"
        closeDisabled={busy}
        aria-busy={busy}
        className="flex max-h-[calc(100dvh-16px)] w-[min(32rem,calc(100vw-16px))] max-w-[min(32rem,calc(100vw-16px))] flex-col gap-0 overflow-y-auto rounded-2xl border-border bg-popover p-0 shadow-float sm:max-h-[min(42rem,calc(100dvh-2rem))] [&>[data-slot=dialog-close]]:right-[6px] [&>[data-slot=dialog-close]]:top-[6px] [&>[data-slot=dialog-close]]:size-[34px]"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          focusStart();
        }}
        onEscapeKeyDown={(event) => {
          if (pendingRef.current || event.isComposing) event.preventDefault();
          else if (query && document.activeElement === searchInputRef.current) {
            event.preventDefault();
            setQuery("");
          }
        }}
        onInteractOutside={(event) => {
          if (pendingRef.current) event.preventDefault();
        }}
      >
        <DialogHeader className="shrink-0 space-y-0 gap-[6px] px-[12px] pb-[8px] pt-[10px] text-left sm:px-[18px] sm:pb-[10px] sm:pt-[14px]">
          <div className="flex flex-wrap items-center gap-x-[8px] gap-y-[4px] pr-[34px]">
            <DialogTitle
              ref={titleRef}
              tabIndex={-1}
              className="font-display text-base font-semibold leading-snug text-foreground outline-none sm:text-xl"
            >
              安排待办
            </DialogTitle>
            <span
              className={`tabular inline-flex max-w-full flex-wrap items-center gap-x-1 gap-y-0.5 rounded-lg px-[7px] py-[2px] text-xs font-semibold leading-snug ${datePillClass(targetDay, today)}`}
            >
              <CalendarPlus className="size-[13px] shrink-0" aria-hidden />
              <span>安排到 </span>
              <time
                dateTime={targetDay}
                className="min-w-0 [word-break:keep-all] [overflow-wrap:anywhere]"
              >
                {targetLabel}
              </time>
            </span>
          </div>
          <DialogDescription className="sr-only">
            勾选任务，确认后可整批撤销。
          </DialogDescription>

          {targetIsPast && (
            <p
              aria-live="polite"
              className="pill-warning flex items-start gap-[6px] rounded-xl px-[10px] py-[6px] text-xs font-medium leading-relaxed"
            >
              <AlertTriangle
                className="mt-[2px] size-[14px] shrink-0"
                aria-hidden
              />
              <span className="min-w-0 [overflow-wrap:anywhere]">
                所选日期早于今天，安排后将标为逾期。
              </span>
            </p>
          )}

          {dayChangedExternally && (
            <p
              aria-live="polite"
              className="text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]"
            >
              月历已切换日期，本次仍安排到 {targetLabel}。
            </p>
          )}

          {!targetDateValid && (
            <p
              role="alert"
              data-ocid="tasks.calendar.plan.error"
              className="flex items-start gap-[6px] rounded-xl bg-overdue-soft px-[10px] py-[6px] text-xs font-medium leading-relaxed text-date-overdue"
            >
              <AlertCircle
                className="mt-[2px] size-[14px] shrink-0"
                aria-hidden
              />
              <span className="min-w-0 [overflow-wrap:anywhere]">
                目标日期「{targetDay}」无效，请关闭后重新选择日期。
              </span>
            </p>
          )}

          {targetDateValid && error && (
            <div
              role="alert"
              data-ocid="tasks.calendar.plan.error"
              className="flex flex-wrap items-start justify-between gap-[8px] rounded-xl bg-overdue-soft px-[10px] py-[8px] text-xs leading-relaxed text-date-overdue"
            >
              <p className="flex min-w-[min(100%,11rem)] flex-1 items-start gap-[6px] font-medium">
                <AlertCircle
                  className="mt-[2px] size-[14px] shrink-0"
                  aria-hidden
                />
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {error.message}
                </span>
              </p>
              {(error.conflict || hasRemoteChange) && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  data-ocid="tasks.calendar.plan.refresh"
                  disabled={busy}
                  onClick={() => void handleRefresh()}
                  className="h-auto min-h-[32px] max-w-full rounded-lg border-border bg-card px-[10px] py-[4px] text-xs font-semibold text-foreground hover:bg-secondary"
                >
                  <RefreshCw
                    className={`size-[14px] shrink-0 ${
                      pendingAction === "refresh"
                        ? "motion-safe:animate-spin"
                        : ""
                    }`}
                    aria-hidden
                  />
                  <span>刷新并重选</span>
                </Button>
              )}
            </div>
          )}

          {targetDateValid && !error && hasRemoteChange && (
            <div
              aria-live="polite"
              className="bg-warning-soft flex flex-wrap items-center justify-between gap-[8px] rounded-xl px-[10px] py-[6px] text-xs leading-relaxed text-priority-medium"
            >
              <span className="min-w-[min(100%,11rem)] flex-1 font-medium [overflow-wrap:anywhere]">
                待安排清单有新变化，当前仍按打开时的内容核对。
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                data-ocid="tasks.calendar.plan.refresh"
                disabled={busy}
                onClick={() => void handleRefresh()}
                className="h-auto min-h-[32px] max-w-full rounded-lg border-border bg-card px-[10px] py-[4px] text-xs font-semibold text-foreground hover:bg-secondary"
              >
                <RefreshCw
                  className={`size-[14px] shrink-0 ${
                    pendingAction === "refresh"
                      ? "motion-safe:animate-spin"
                      : ""
                  }`}
                  aria-hidden
                />
                <span>刷新并重选</span>
              </Button>
            </div>
          )}

          {!error && !hasRemoteChange && notice && (
            <p
              aria-live="polite"
              className="rounded-xl bg-secondary px-3 py-2 text-xs leading-relaxed text-secondary-foreground [overflow-wrap:anywhere]"
            >
              {notice}
            </p>
          )}
        </DialogHeader>

        {sessionTasks.length > 0 && (
          <div className="shrink-0 space-y-[6px] border-y border-border px-[12px] py-[7px] sm:px-[18px] sm:py-[9px]">
            {review ? (
              <p
                className="flex min-h-9 items-center gap-2 text-xs text-muted-foreground"
                aria-live="polite"
              >
                <ListChecks
                  className="size-4 shrink-0 text-primary"
                  aria-hidden
                />
                只安排已勾选的任务，可取消或重新勾选。
              </p>
            ) : (
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-[10px] top-1/2 size-[16px] -translate-y-1/2 text-primary"
                  aria-hidden
                />
                <Input
                  ref={searchInputRef}
                  data-ocid="tasks.calendar.plan.search"
                  type="search"
                  autoComplete="off"
                  aria-label="搜索待安排任务（标题、步骤或备注）"
                  placeholder="输入关键词搜索"
                  value={query}
                  disabled={busy}
                  onChange={(event) => setQuery(event.target.value)}
                  className={`h-auto min-h-[36px] rounded-xl bg-background py-[5px] pl-[34px] text-sm focus-visible:ring-2 focus-visible:ring-ring/60 [&::-webkit-search-cancel-button]:appearance-none ${
                    query ? "pr-[38px]" : "pr-[10px]"
                  }`}
                />
                {query && (
                  <button
                    type="button"
                    aria-label="清空搜索"
                    disabled={busy}
                    onClick={clearSearch}
                    className="focus-ring absolute right-[3px] top-1/2 inline-flex size-[32px] -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground transition-smooth hover:bg-secondary hover:text-foreground disabled:opacity-50"
                  >
                    <X className="size-[16px]" aria-hidden />
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-x-[8px] gap-y-[4px]">
              <CheckboxPrimitive.Root
                data-ocid="tasks.calendar.plan.all"
                checked={allCheckedState}
                disabled={busy || visibleMatches.length === 0}
                onCheckedChange={toggleAllVisible}
                className="focus-ring inline-flex min-h-[30px] max-w-full flex-wrap items-center gap-[6px] rounded-lg px-[4px] py-[2px] text-left text-xs font-medium text-foreground transition-smooth hover:bg-secondary disabled:pointer-events-none disabled:opacity-50"
              >
                <CheckMark state={allCheckedState} />
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {trimmedQuery
                    ? allVisibleSelected
                      ? "取消全选结果"
                      : "全选结果"
                    : allVisibleSelected
                      ? "取消全选"
                      : "全选"}
                </span>
                <span className="tabular text-muted-foreground">
                  ({selectedVisibleCount}/{visibleMatches.length})
                </span>
              </CheckboxPrimitive.Root>

              {(review || selected.size > 0) && (
                <div className="flex flex-wrap items-center gap-x-1">
                  <button
                    type="button"
                    data-ocid="tasks.calendar.plan.review"
                    disabled={busy}
                    onClick={toggleReview}
                    className="focus-ring inline-flex min-h-[32px] items-center rounded-lg px-1.5 py-0.5 text-xs font-semibold text-primary transition-smooth hover:bg-accent disabled:opacity-50"
                  >
                    {review ? "返回选择" : "核对已选"}
                  </button>
                  {!review && (
                    <button
                      type="button"
                      aria-label="清空已选"
                      disabled={busy}
                      onClick={() => {
                        restoreFocus.current = true;
                        setSelected(new Map());
                      }}
                      className="focus-ring inline-flex min-h-[30px] items-center rounded-lg px-[6px] py-[2px] text-xs font-medium text-muted-foreground transition-smooth hover:bg-secondary hover:text-foreground disabled:opacity-50"
                    >
                      清空
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        <InboxPlanResults
          key={review ? "review" : "choose"}
          empty={!sessionTasks.length}
          visibleMatches={visibleMatches}
          selected={selected}
          busy={busy}
          onToggle={toggleTask}
          onClearSearch={clearSearch}
        />

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-[8px] gap-y-[6px] border-t border-border bg-popover px-[12px] py-[8px] sm:px-[18px] sm:py-[10px]">
          {sessionTasks.length > 0 && (
            <p
              aria-live="polite"
              className="tabular min-w-0 text-xs leading-snug text-muted-foreground [overflow-wrap:anywhere]"
            >
              已选{" "}
              <strong className="font-semibold text-foreground">
                {selected.size}
              </strong>{" "}
              项
              {hiddenSelectedCount > 0 &&
                `（含 ${hiddenSelectedCount} 项未显示）`}
            </p>
          )}
          <div className="ml-auto flex flex-wrap items-center justify-end gap-[6px] sm:gap-[8px]">
            <Button
              type="button"
              variant="outline"
              data-ocid="tasks.calendar.plan.cancel"
              disabled={busy}
              onClick={() => handleOpenChange(false)}
              className="h-auto min-h-[34px] rounded-lg px-[10px] py-[4px] sm:px-[14px]"
            >
              取消
            </Button>
            <Button
              type="button"
              data-ocid="tasks.calendar.plan.submit"
              disabled={busy || selected.size === 0 || !targetDateValid}
              onClick={() => void handleSubmit()}
              className="h-auto min-h-[34px] max-w-full rounded-lg px-[10px] py-[4px] font-semibold sm:px-[14px]"
            >
              {pendingAction === "submit" && (
                <Loader2
                  className="size-[15px] shrink-0 motion-safe:animate-spin"
                  aria-hidden
                />
              )}
              <span className="tabular min-w-0 [overflow-wrap:anywhere]">
                {selected.size > 0 ? `安排 ${selected.size} 项` : "确认安排"}
              </span>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
