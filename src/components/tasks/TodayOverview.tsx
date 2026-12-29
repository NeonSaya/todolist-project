import { Button } from "@/components/ui/button";
import { useSpotlight } from "@/hooks/useSpotlight";
import { useTaskCompletion } from "@/hooks/useTaskCompletion";
import { useTaskStep } from "@/hooks/useTaskStep";
import { stepProgress } from "@/lib/taskSteps";
import { todayProgress } from "@/lib/tasks";
import type { Task, TaskStep } from "@/types";
import { Link } from "@tanstack/react-router";
import {
  Check,
  CheckCircle2,
  ChevronRight,
  Compass,
  Crosshair,
  Loader2,
  NotebookPen,
  Pin,
} from "lucide-react";
import {
  type ReactNode,
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
} from "react";
import { SpotlightMeta } from "./SpotlightMeta";
import { SpotlightPicker } from "./SpotlightPicker";
import { TaskDateAction } from "./TaskScheduleActions";
import { StepFeedback, StepProgress } from "./TaskSteps";

interface TodayOverviewProps {
  tasks: Task[];
  today: string;
  counts: { today: number; overdue: number };
  canReschedule: boolean;
  onEdit: (task: Task) => void;
  onFocusAdd: () => void;
}

const RADIUS = 26;
const CIRC = 2 * Math.PI * RADIUS;

const STAT_CELL =
  "flex min-w-0 flex-col justify-between rounded-xl px-1.5 py-1";
const STAT_LABEL =
  "flex h-4 items-center gap-0.5 whitespace-nowrap text-[11px] font-medium leading-none text-muted-foreground";
const STAT_VALUE_ROW = "mt-1 flex items-baseline gap-0.5 whitespace-nowrap";

/** Restrained celadon bookmark landscape echoing「拾级成序」. */
function JadeBookmarkScene({
  tone = "primary",
}: { tone?: "primary" | "success" }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute bottom-0 right-0 hidden select-none xs:block xs:w-32 sm:w-40 lg:w-44 xl:w-[252px] ${
        tone === "success" ? "text-success" : "text-primary"
      }`}
    >
      <svg
        viewBox="0 0 260 132"
        fill="none"
        className="block h-auto w-full opacity-45 sm:opacity-55 lg:opacity-75 xl:opacity-100"
        aria-hidden="true"
      >
        <title>沿石阶看山间日出</title>
        <circle cx="198" cy="28" r="12" fill="currentColor" opacity="0.08" />
        <circle
          cx="198"
          cy="28"
          r="12"
          stroke="currentColor"
          strokeWidth="1"
          opacity="0.2"
        />
        <path
          d="M168 47h44"
          stroke="currentColor"
          strokeWidth="0.9"
          strokeLinecap="round"
          opacity="0.14"
        />

        <path
          d="M36 132C74 96 106 76 138 82C164 87 184 68 214 58C230 53 245 55 260 60V132H36Z"
          fill="currentColor"
          opacity="0.045"
        />
        <path
          d="M36 132C74 96 106 76 138 82C164 87 184 68 214 58C230 53 245 55 260 60"
          stroke="currentColor"
          strokeWidth="1"
          strokeLinecap="round"
          opacity="0.14"
        />

        <path
          d="M88 132C122 104 148 92 178 96C206 100 228 80 260 72V132H88Z"
          fill="currentColor"
          opacity="0.075"
        />
        <path
          d="M88 132C122 104 148 92 178 96C206 100 228 80 260 72"
          stroke="currentColor"
          strokeWidth="1.15"
          strokeLinecap="round"
          opacity="0.22"
        />

        <path
          d="M138 132C170 115 208 109 260 112V132H138Z"
          fill="currentColor"
          opacity="0.09"
        />

        <path
          d="M144 126h20v-11h19v-11h18v-10h14"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.34"
        />
        <path
          d="M154 130h18v-11h19v-11h16"
          stroke="currentColor"
          strokeWidth="0.95"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.16"
        />
        <circle cx="215" cy="94" r="1.8" fill="currentColor" opacity="0.36" />
      </svg>
    </div>
  );
}

function SpotlightShell({
  ocid,
  borderClass,
  surfaceClass,
  spineClass,
  sceneTone = "primary",
  children,
}: {
  ocid: string;
  borderClass: string;
  surfaceClass: string;
  spineClass: string;
  sceneTone?: "primary" | "success";
  children: ReactNode;
}) {
  return (
    <div
      data-ocid={ocid}
      className={`relative flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-card shadow-card transition-theme ${borderClass}`}
    >
      <div
        className={`relative flex flex-1 flex-col px-4 py-4 transition-theme sm:px-5 sm:py-4 lg:py-5 ${surfaceClass}`}
      >
        <span
          className={`absolute inset-y-4 left-0 w-[3px] rounded-r-full transition-theme ${spineClass}`}
          aria-hidden
        />
        <JadeBookmarkScene tone={sceneTone} />
        {children}
      </div>
    </div>
  );
}

function ProgressRing({
  percent,
  done,
  empty,
}: {
  percent: number;
  done: boolean;
  empty: boolean;
}) {
  return (
    <div
      className="relative size-12 shrink-0 xs:size-[52px] lg:size-[62px]"
      role="img"
      aria-label={`今日完成进度 ${percent}%`}
      data-ocid="tasks.overview.progress"
    >
      <svg
        viewBox="0 0 64 64"
        className="h-full w-full -rotate-90"
        aria-hidden="true"
      >
        <title>今日完成进度</title>
        <circle
          cx="32"
          cy="32"
          r={RADIUS}
          fill="none"
          strokeWidth="5.5"
          className="stroke-secondary"
        />
        {!empty && (
          <circle
            cx="32"
            cy="32"
            r={RADIUS}
            fill="none"
            strokeWidth="5.5"
            strokeLinecap="round"
            strokeDasharray={CIRC}
            strokeDashoffset={CIRC * (1 - percent / 100)}
            className={`${done ? "stroke-success" : "stroke-primary"} transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none`}
          />
        )}
      </svg>
      <span className="absolute inset-0 flex items-center justify-center leading-none">
        <span
          className={`tabular font-display text-xs font-bold xs:text-[13px] lg:text-[15px] ${
            empty
              ? "text-muted-foreground"
              : done
                ? "text-success"
                : "text-foreground"
          }`}
        >
          {percent}
          <span className="text-[9px] font-semibold text-muted-foreground lg:text-[10px]">
            %
          </span>
        </span>
      </span>
    </div>
  );
}

function SpotlightSteps({
  task,
  steps,
  blocked,
}: { task: Task; steps: TaskStep[]; blocked: boolean }) {
  const { pendingIndex, error, setCompleted } = useTaskStep(task, blocked);
  const progress = stepProgress(steps);
  const nextStep = steps[progress.nextIndex];
  const nextTitleId = useId();
  const statusRef = useRef<HTMLParagraphElement>(null);
  const moveFocus = useRef(false);
  const actionRef = useCallback((button: HTMLButtonElement | null) => {
    if (!button) return;
    // The action stays mounted between steps and disappears after the last one.
    return () => {
      moveFocus.current = document.activeElement === button;
    };
  }, []);

  useLayoutEffect(() => {
    if (!nextStep && moveFocus.current) statusRef.current?.focus();
    moveFocus.current = false;
  }, [nextStep]);

  return (
    <div className="mt-3 min-w-0 space-y-1.5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-primary">
        <span>{nextStep ? "下一步" : "步骤"}</span>
        <span
          aria-live="polite"
          data-ocid="tasks.spotlight.steps.progress"
          className="font-medium text-muted-foreground"
        >
          <StepProgress {...progress} />
        </span>
      </div>
      {nextStep ? (
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-primary/15 bg-card p-1 pl-3 shadow-xs transition-theme">
          <p
            id={nextTitleId}
            data-ocid="tasks.spotlight.steps.next_title"
            className="min-w-[min(100%,8rem)] flex-1 py-1 text-sm font-medium leading-snug text-foreground [overflow-wrap:anywhere]"
          >
            {nextStep.title}
          </p>
          <button
            ref={actionRef}
            type="button"
            aria-label="完成此步"
            aria-describedby={nextTitleId}
            aria-disabled={blocked || pendingIndex !== null}
            data-ocid="tasks.spotlight.steps.complete_button"
            onClick={() => void setCompleted(progress.nextIndex, true)}
            className="focus-ring ml-auto inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1 text-xs font-semibold text-accent-foreground transition-smooth hover:bg-primary/15 aria-disabled:cursor-wait motion-safe:active:scale-[0.98] md:min-h-8"
          >
            {pendingIndex === progress.nextIndex ? (
              <Loader2
                className="size-3.5 shrink-0 motion-safe:animate-spin"
                aria-hidden
              />
            ) : (
              <Check
                className="size-3.5 shrink-0"
                strokeWidth={2.5}
                aria-hidden
              />
            )}
            <span className="[overflow-wrap:anywhere]">完成此步</span>
          </button>
        </div>
      ) : (
        <p
          ref={statusRef}
          tabIndex={-1}
          data-ocid="tasks.spotlight.steps.success_state"
          className="focus-ring flex items-start gap-1.5 rounded-lg py-1 text-[13px] font-medium leading-snug text-success [overflow-wrap:anywhere]"
        >
          <CheckCircle2 className="mt-px size-3.5 shrink-0" aria-hidden />
          全部步骤已完成
        </p>
      )}
      <StepFeedback error={error} ocid="tasks.spotlight.steps.error_state" />
    </div>
  );
}

function SpotlightFocus({
  task,
  today,
  candidates,
  pinned,
  canReschedule,
  onChoose,
  onEdit,
}: {
  task: Task;
  today: string;
  candidates: Task[];
  pinned: boolean;
  canReschedule: boolean;
  onChoose: (next: Task | null) => void;
  onEdit: (task: Task) => void;
}) {
  const { done, isPending, stepPending, changeCompletion } =
    useTaskCompletion(task);
  const overdue = !!task.date && task.date < today && !done;
  const showPicker = candidates.length > 1 || pinned;
  const titleRef = useRef<HTMLButtonElement>(null);

  return (
    <SpotlightShell
      ocid="tasks.spotlight.card"
      borderClass="border-primary/25"
      surfaceClass="bg-accent/45"
      spineClass={overdue ? "bg-destructive" : "bg-primary"}
      sceneTone="primary"
    >
      <div
        className={`relative z-10 min-w-0 ${task.steps?.length ? "lg:pr-8 xl:pr-44" : "lg:pr-28 xl:pr-52"}`}
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-primary">
            <Crosshair
              className={`size-3.5 shrink-0 ${overdue ? "text-date-overdue" : "text-primary"}`}
              aria-hidden
            />
            下一件事
          </span>
          {pinned && (
            <span
              data-ocid="tasks.spotlight.pinned_badge"
              className="inline-flex h-5 items-center gap-1 rounded-full bg-primary/10 px-2 text-[11px] font-semibold leading-none text-primary"
            >
              <Pin className="size-2.5 shrink-0" aria-hidden />
              手动选定
            </span>
          )}
          <SpotlightMeta task={task} today={today} done={done} />
        </div>

        <div className="mt-2 min-w-0">
          <button
            ref={titleRef}
            type="button"
            onClick={() => onEdit(task)}
            aria-label={`编辑下一件事：${task.title}`}
            title={task.title}
            data-ocid="tasks.spotlight.edit_button"
            className="focus-ring -mx-1.5 block w-fit min-w-0 max-w-full rounded-lg px-1.5 py-0.5 text-left text-foreground transition-smooth hover:text-primary"
          >
            <span
              className={`font-display line-clamp-2 break-words [overflow-wrap:anywhere] text-xl font-semibold leading-snug tracking-tight sm:text-2xl lg:text-[1.5rem] lg:leading-[1.3] ${
                done ? "text-muted-foreground line-through" : ""
              }`}
            >
              {task.title}
            </span>
          </button>

          {task.note && (
            <p className="mt-1 flex min-w-0 items-start gap-1.5 text-[13px] leading-relaxed text-muted-foreground">
              <NotebookPen
                className="mt-[3px] size-3.5 shrink-0 text-primary/70"
                aria-hidden
              />
              <span className="line-clamp-1 min-w-0 flex-1 break-words [overflow-wrap:anywhere] sm:line-clamp-2">
                {task.note}
              </span>
            </p>
          )}
          {!!task.steps?.length && (
            <SpotlightSteps
              key={task.id.toString()}
              task={task}
              steps={task.steps}
              blocked={isPending || done}
            />
          )}
        </div>
      </div>

      <div className="relative z-10 mt-3.5 flex flex-wrap items-center gap-1.5 xs:gap-2 lg:mt-auto lg:pt-3.5">
        <Button
          type="button"
          data-ocid="tasks.spotlight.complete_button"
          disabled={isPending || stepPending || done}
          onClick={() => void changeCompletion(true)}
          className="h-9 rounded-lg px-3 text-sm font-semibold shadow-xs transition-smooth motion-safe:active:scale-[0.98] xs:px-4"
        >
          {isPending ? (
            <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden />
          ) : (
            <Check
              className={`size-4 ${task.steps?.length ? "hidden xs:inline" : ""}`}
              strokeWidth={2.5}
              aria-hidden
            />
          )}
          {done ? "已完成" : task.steps?.length ? "完成任务" : "完成"}
        </Button>

        {canReschedule && (
          <TaskDateAction task={task} today={today} withLabel />
        )}

        {showPicker && (
          <SpotlightPicker
            candidates={candidates}
            currentId={task.id}
            pinned={pinned}
            today={today}
            onChoose={(next) => {
              onChoose(next);
              // The picker itself disappears after resetting the last candidate.
              if (!next && candidates.length === 1) titleRef.current?.focus();
            }}
          />
        )}
      </div>
    </SpotlightShell>
  );
}

function SpotlightResting({
  allDone,
  onFocusAdd,
}: { allDone: boolean; onFocusAdd: () => void }) {
  return (
    <SpotlightShell
      ocid="tasks.spotlight.empty_state"
      borderClass={allDone ? "border-success/30" : "border-primary/20"}
      surfaceClass={
        allDone
          ? "justify-between bg-success-soft"
          : "justify-between bg-accent/35"
      }
      spineClass={allDone ? "bg-success" : "bg-primary/50"}
      sceneTone={allDone ? "success" : "primary"}
    >
      <div className="relative z-10 min-w-0 lg:pr-28 xl:pr-52">
        <span
          className={`inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide ${
            allDone ? "text-success" : "text-primary"
          }`}
        >
          {allDone ? (
            <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
          ) : (
            <Compass className="size-3.5 shrink-0" aria-hidden />
          )}
          {allDone ? "今日完成" : "下一件事"}
        </span>

        <h2 className="mt-2 font-display text-lg font-semibold leading-snug text-foreground sm:text-xl">
          {allDone ? "今天的任务都完成了" : "今天还没有安排"}
        </h2>

        <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
          {allDone
            ? "可以休息一下，或者看看接下来的日程。"
            : "写下想做的第一件事，或从「待安排」里选一项。"}
        </p>
      </div>

      <div className="relative z-10 mt-3.5 lg:mt-4">
        {allDone ? (
          <Link
            to="/"
            search={{ view: "upcoming" }}
            className="focus-ring inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground shadow-xs transition-smooth hover:border-primary/30 hover:bg-secondary hover:text-primary motion-safe:active:scale-[0.98]"
          >
            查看后续安排
            <ChevronRight
              className="size-3.5 text-muted-foreground"
              aria-hidden
            />
          </Link>
        ) : (
          <Button
            type="button"
            onClick={onFocusAdd}
            data-ocid="tasks.empty.primary_button"
          >
            添加今天的任务
          </Button>
        )}
      </div>
    </SpotlightShell>
  );
}

function progressMessage({
  total,
  completed,
  highPending,
}: ReturnType<typeof todayProgress>) {
  if (!total) return "今天还没有安排";
  if (completed === total) return "今天的安排已全部完成";
  if (highPending) return `还剩 ${highPending} 项高优先任务`;
  return "今天没有高优先待办";
}

export function TodayOverview({
  tasks,
  today,
  counts,
  canReschedule,
  onEdit,
  onFocusAdd,
}: TodayOverviewProps) {
  const progress = todayProgress(tasks, today);
  const { candidates, spotlight, pinned, choose } = useSpotlight(tasks, today);
  const emptyToday = progress.total === 0;
  const allDone = !emptyToday && progress.completed === progress.total;
  const compactNumbers =
    counts.today >= 100 || progress.total >= 100 || counts.overdue >= 100;
  const statNumberClass = `tabular font-display font-bold leading-none tracking-tight ${
    compactNumbers ? "text-base lg:text-[17px]" : "text-lg lg:text-xl"
  }`;

  return (
    <section
      data-ocid="tasks.overview.card"
      aria-label="今日概览"
      className="grid grid-cols-1 gap-2.5 motion-safe:animate-fade-up lg:grid-cols-[minmax(0,1fr)_16.25rem] lg:gap-3.5 xl:grid-cols-[minmax(0,1fr)_17.25rem]"
    >
      {spotlight ? (
        <SpotlightFocus
          task={spotlight}
          today={today}
          candidates={candidates}
          pinned={pinned}
          canReschedule={canReschedule}
          onChoose={choose}
          onEdit={onEdit}
        />
      ) : (
        <SpotlightResting allDone={allDone} onFocusAdd={onFocusAdd} />
      )}

      <div className="surface-card flex min-w-0 flex-row flex-wrap items-center gap-x-3.5 gap-y-2.5 px-3.5 py-2.5 transition-theme xs:gap-x-4 xs:px-4 lg:flex-col lg:flex-nowrap lg:items-stretch lg:justify-between lg:gap-3 lg:p-4">
        <div className="flex shrink-0 items-center gap-3 lg:flex-1 lg:justify-center">
          <ProgressRing
            percent={progress.percent}
            done={allDone}
            empty={emptyToday}
          />
          <div className="hidden min-w-0 lg:block">
            <p className="text-sm font-semibold leading-snug text-foreground">
              今日进度
            </p>
            <p
              className={`mt-0.5 line-clamp-2 text-xs leading-snug ${
                allDone && counts.overdue === 0
                  ? "font-medium text-success"
                  : "text-muted-foreground"
              }`}
            >
              {progressMessage(progress)}
            </p>
          </div>
        </div>

        <div className="grid min-w-[min(100%,11rem)] flex-1 grid-cols-[repeat(auto-fit,minmax(min(100%,3rem),1fr))] gap-1 xs:gap-1.5 lg:min-w-0 lg:flex-none lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1fr)] lg:border-t lg:border-border lg:pt-3">
          <div data-ocid="tasks.overview.pending" className={STAT_CELL}>
            <span className={STAT_LABEL}>今日剩余</span>
            <span className={STAT_VALUE_ROW}>
              <span
                className={`${statNumberClass} ${
                  counts.today > 0 ? "text-foreground" : "text-muted-foreground"
                }`}
              >
                {counts.today}
              </span>
            </span>
          </div>

          <div data-ocid="tasks.overview.completed" className={STAT_CELL}>
            <span className={STAT_LABEL}>已完成</span>
            <span className={STAT_VALUE_ROW}>
              <span
                className={`${statNumberClass} ${
                  progress.completed > 0
                    ? "text-success"
                    : "text-muted-foreground"
                }`}
              >
                {progress.completed}
              </span>
              {!emptyToday && (
                <span
                  className={`tabular font-medium leading-none text-muted-foreground ${
                    compactNumbers ? "text-[10px]" : "text-[11px]"
                  }`}
                >
                  /{progress.total}
                </span>
              )}
            </span>
          </div>

          <Link
            to="/"
            search={{ view: "overdue" }}
            data-ocid="tasks.overview.overdue"
            aria-label={
              counts.overdue > 0
                ? `逾期 ${counts.overdue} 项，查看已逾期任务`
                : "逾期 0 项，查看已逾期视图"
            }
            className={`focus-ring group/overdue transition-smooth motion-safe:active:scale-[0.98] ${STAT_CELL} ${
              counts.overdue > 0
                ? "bg-overdue-soft hover:bg-destructive/15"
                : "hover:bg-secondary"
            }`}
          >
            <span className={STAT_LABEL}>
              <span
                className={counts.overdue > 0 ? "text-date-overdue" : undefined}
              >
                逾期
              </span>
              <ChevronRight
                className={`size-3 shrink-0 transition-transform motion-safe:group-hover/overdue:translate-x-0.5 ${
                  counts.overdue > 0
                    ? "text-date-overdue"
                    : "text-muted-foreground/70"
                }`}
                aria-hidden
              />
            </span>
            <span className={STAT_VALUE_ROW}>
              <span
                className={`${statNumberClass} ${
                  counts.overdue > 0
                    ? "text-date-overdue"
                    : "text-muted-foreground"
                }`}
              >
                {counts.overdue}
              </span>
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
}
