import { addDays, formatDayHeading, groupTasksByDate } from "@/lib/tasks";
import type { Task, TaskView } from "@/types";
import { Plus } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { TaskItem } from "./TaskItem";

interface TaskListProps {
  tasks: Task[];
  view: TaskView;
  today: string;
  showScheduleActions: boolean;
  canReschedule: boolean;
  onAddForDay: (day: string) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
}

interface ListGroup {
  key: string;
  date?: string;
  title?: string;
  weekday?: string;
  ariaLabel?: string;
  isTomorrow?: boolean;
  muted?: boolean;
  dot: string;
  tasks: Task[];
}

const EASE = [0.22, 1, 0.36, 1] as const;

function buildGroups(
  tasks: Task[],
  view: TaskView,
  today: string,
): ListGroup[] {
  if (view === "upcoming") {
    const tomorrow = addDays(today, 1);
    return groupTasksByDate(tasks).map((g, index) => {
      if (!g.date) {
        return {
          key: "none",
          title: "未定日期",
          ariaLabel: "未定日期",
          dot: "bg-muted-foreground/60",
          tasks: g.tasks,
        };
      }
      const ariaLabel = formatDayHeading(g.date, today);
      const [title, weekday] = ariaLabel.split(" ");
      const isTomorrow = g.date === tomorrow;
      return {
        key: g.date,
        date: g.date,
        title,
        weekday,
        ariaLabel,
        isTomorrow,
        dot:
          isTomorrow || index === 0 ? "bg-primary" : "bg-muted-foreground/60",
        tasks: g.tasks,
      };
    });
  }
  if (view === "today" || view === "all" || view === "calendar") {
    return [
      {
        key: "open",
        title: "进行中",
        ariaLabel: "进行中",
        dot: "bg-primary",
        tasks: tasks.filter((t) => !t.completed),
      },
      {
        key: "done",
        title: "已完成",
        ariaLabel: "已完成",
        muted: true,
        dot: "bg-success",
        tasks: tasks.filter((t) => t.completed),
      },
    ].filter((g) => g.tasks.length > 0);
  }
  if (view === "recurring") {
    return [
      {
        key: view,
        title: "当前任务",
        ariaLabel: "当前重复任务",
        dot: "bg-primary",
        tasks,
      },
    ];
  }
  return [{ key: view, dot: "", tasks }];
}

export function TaskList({
  tasks,
  view,
  today,
  showScheduleActions,
  canReschedule,
  onAddForDay,
  onEdit,
  onDelete,
}: TaskListProps) {
  // Avoid running a motion layout measurement for every row in long lists.
  const animateRows = !useReducedMotion() && tasks.length <= 100;
  const groups = buildGroups(tasks, view, today);
  let position = 0;

  return (
    <div data-ocid="tasks.list" className="space-y-6">
      {groups.map((group, gi) => {
        const groupDate = group.date;
        const rows = group.tasks.map((task) => {
          position += 1;
          const key = task.id.toString();
          const ocid = `tasks.item.${position}`;
          const item = (
            <TaskItem
              task={task}
              index={position}
              today={today}
              showDate={
                view !== "upcoming" && view !== "today" && view !== "calendar"
              }
              recurringView={view === "recurring"}
              showScheduleActions={showScheduleActions}
              canReschedule={canReschedule}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          );
          if (!animateRows) {
            return (
              <li key={key} data-ocid={ocid}>
                {item}
              </li>
            );
          }
          return (
            <motion.li
              key={key}
              data-ocid={ocid}
              layout="position"
              initial={{ opacity: 0, y: 8 }}
              animate={{
                opacity: 1,
                y: 0,
                transition: {
                  duration: 0.32,
                  ease: EASE,
                  delay: Math.min(position - 1, 8) * 0.035,
                },
              }}
              exit={{
                opacity: 0,
                scale: 0.98,
                transition: { duration: 0.22, ease: EASE },
              }}
              transition={{ duration: 0.3, ease: EASE }}
            >
              {item}
            </motion.li>
          );
        });
        return (
          <section
            key={group.key}
            aria-label={group.ariaLabel}
            data-ocid={`tasks.group.${gi + 1}`}
          >
            {group.title && (
              <div className="mb-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 px-1">
                <h2 className="flex min-w-0 flex-wrap items-center gap-1.5 font-body text-sm font-semibold">
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${group.dot}`}
                    aria-hidden
                  />
                  <span
                    className={`font-display text-sm font-semibold tracking-tight ${
                      group.muted ? "text-muted-foreground" : "text-foreground"
                    }`}
                  >
                    {group.title}
                    {group.weekday && (
                      <>
                        {" "}
                        <span className="ml-0.5 font-body text-xs font-medium text-muted-foreground">
                          {group.weekday}
                        </span>
                      </>
                    )}
                  </span>
                  {group.isTomorrow && (
                    <span className="pill-date-tomorrow shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold leading-none">
                      明天
                    </span>
                  )}
                  <span className="tabular shrink-0 text-xs font-medium text-muted-foreground">
                    {group.tasks.length} 项
                  </span>
                </h2>

                <span
                  className="ml-0.5 hidden h-px flex-1 bg-border min-[23.75rem]:block"
                  aria-hidden
                />

                {view === "upcoming" && groupDate && (
                  <button
                    type="button"
                    onClick={() => onAddForDay(groupDate)}
                    aria-label={`添加到这天，${group.ariaLabel}`}
                    data-ocid={`tasks.group.${gi + 1}.add_button`}
                    className="focus-ring ml-auto inline-flex min-h-7 shrink-0 items-center gap-1 rounded-lg border border-transparent px-2 py-1 text-xs font-medium text-muted-foreground transition-smooth hover:border-border hover:bg-secondary hover:text-primary motion-safe:active:scale-95 min-[23.75rem]:ml-0"
                  >
                    <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    <span>添加到这天</span>
                  </button>
                )}
              </div>
            )}
            <ul className="space-y-2">
              {animateRows ? (
                <AnimatePresence initial={false}>{rows}</AnimatePresence>
              ) : (
                rows
              )}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
