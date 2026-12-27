import { DeleteTaskDialog } from "@/components/tasks/DeleteTaskDialog";
import { EditTaskDialog } from "@/components/tasks/EditTaskDialog";
import { TaskSearchDialog } from "@/components/tasks/TaskSearchDialog";
import { TaskContext } from "@/components/tasks/taskContext";
import { useListTasks } from "@/hooks/useQueries";
import { useSpotlightChoice } from "@/hooks/useSpotlight";
import { useToday } from "@/hooks/useToday";
import { viewCounts } from "@/lib/tasks";
import type { Task } from "@/types";
import { Outlet } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { MobileBottomNav, MobileHeader } from "./MobileNav";
import { Sidebar } from "./Sidebar";

export function AppLayout() {
  const { data: list, isError } = useListTasks();
  const tasks = list?.tasks;
  const canRepeat = !!list?.canRepeat;
  const today = useToday();
  const focus = useSpotlightChoice(tasks, today);
  const counts = useMemo(() => viewCounts(tasks ?? [], today), [tasks, today]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [taskAction, setTaskAction] = useState<{
    type: "edit" | "delete";
    task: Task;
  } | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const taskActions = useMemo(() => {
    function open(type: "edit" | "delete", task: Task) {
      const element = document.activeElement;
      returnTo.current = element instanceof HTMLElement ? element : null;
      setTaskAction({ type, task });
    }
    return {
      edit: (task: Task) => open("edit", task),
      remove: (task: Task) => open("delete", task),
    };
  }, []);
  const taskContext = useMemo(
    () => ({ ...taskActions, today, counts, focus, canRepeat }),
    [taskActions, today, counts, focus, canRepeat],
  );

  // These controlled dialogs share many triggers. Keep the original one when
  // the editor hands off to deletion, and use the list if its row disappeared.
  function restoreTaskFocus(event: Event) {
    event.preventDefault();
    const target = returnTo.current;
    // Both closing animations can finish after a fast edit → delete → Escape.
    if (taskAction || !target) return;
    returnTo.current = null;
    if (target.isConnected && target !== document.body) target.focus();
    else mainRef.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    function openSearchWithShortcut(event: KeyboardEvent) {
      if (
        event.key.toLowerCase() !== "k" ||
        !(event.ctrlKey || event.metaKey) ||
        event.altKey ||
        event.shiftKey ||
        event.isComposing ||
        event.defaultPrevented ||
        searchOpen ||
        taskAction ||
        (event.target instanceof Element &&
          event.target.closest(
            '[role="dialog"], [role="alertdialog"], [role="menu"]',
          ))
      ) {
        return;
      }
      event.preventDefault();
      setSearchOpen(true);
    }

    window.addEventListener("keydown", openSearchWithShortcut);
    return () => window.removeEventListener("keydown", openSearchWithShortcut);
  }, [searchOpen, taskAction]);

  const openSearch = () => setSearchOpen(true);

  return (
    <div className="min-h-dvh">
      <Sidebar counts={counts} canRepeat={canRepeat} onSearch={openSearch} />
      <MobileHeader onSearch={openSearch} />

      <div className="flex min-h-dvh flex-col md:pl-64">
        <main
          ref={mainRef}
          tabIndex={-1}
          className="flex-1 px-[min(16px,4vw)] pb-28 pt-[min(24px,6vw)] md:px-10 md:pb-14 md:pt-12"
        >
          <div className="mx-auto w-full max-w-5xl">
            <TaskContext.Provider value={taskContext}>
              <Outlet />
            </TaskContext.Provider>
          </div>
        </main>
      </div>

      <MobileBottomNav counts={counts} canRepeat={canRepeat} />
      <TaskSearchDialog
        open={searchOpen}
        onOpenChange={setSearchOpen}
        tasks={tasks}
        loadFailed={isError}
        today={today}
        onSelect={taskActions.edit}
      />
      <EditTaskDialog
        task={taskAction?.type === "edit" ? taskAction.task : null}
        canRepeat={canRepeat}
        today={today}
        onClose={() =>
          setTaskAction((current) =>
            current?.type === "edit" ? null : current,
          )
        }
        onRequestDelete={(task) => setTaskAction({ type: "delete", task })}
        onCloseAutoFocus={restoreTaskFocus}
      />
      <DeleteTaskDialog
        task={taskAction?.type === "delete" ? taskAction.task : null}
        onCloseAutoFocus={restoreTaskFocus}
        onClose={(deleted) => {
          if (deleted) returnTo.current = mainRef.current;
          setTaskAction((current) =>
            current?.type === "delete" ? null : current,
          );
        }}
      />
    </div>
  );
}
