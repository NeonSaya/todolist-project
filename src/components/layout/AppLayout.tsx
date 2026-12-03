import { DeleteTaskDialog } from "@/components/tasks/DeleteTaskDialog";
import { EditTaskDialog } from "@/components/tasks/EditTaskDialog";
import { TaskSearchDialog } from "@/components/tasks/TaskSearchDialog";
import { TaskActionsContext } from "@/components/tasks/taskActions";
import { useListTasks } from "@/hooks/useQueries";
import { useToday } from "@/hooks/useToday";
import { viewCounts } from "@/lib/tasks";
import type { Task } from "@/types";
import { Outlet } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { MobileBottomNav, MobileHeader } from "./MobileNav";
import { Sidebar } from "./Sidebar";

export function AppLayout() {
  const { data: list, isError } = useListTasks();
  const tasks = list?.tasks;
  const today = useToday();
  const counts = useMemo(() => viewCounts(tasks ?? [], today), [tasks, today]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [taskAction, setTaskAction] = useState<{
    type: "edit" | "delete";
    task: Task;
  } | null>(null);
  const taskActions = useMemo(
    () => ({
      edit: (task: Task) => setTaskAction({ type: "edit", task }),
      remove: (task: Task) => setTaskAction({ type: "delete", task }),
    }),
    [],
  );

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
      <Sidebar counts={counts} onSearch={openSearch} />
      <MobileHeader onSearch={openSearch} />

      <div className="flex min-h-dvh flex-col md:pl-64">
        <main className="flex-1 px-4 pb-28 pt-6 md:px-10 md:pb-14 md:pt-12">
          <div className="mx-auto w-full max-w-5xl">
            <TaskActionsContext.Provider value={taskActions}>
              <Outlet />
            </TaskActionsContext.Provider>
          </div>
        </main>
      </div>

      <MobileBottomNav counts={counts} />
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
        today={today}
        onClose={() =>
          setTaskAction((current) =>
            current?.type === "edit" ? null : current,
          )
        }
        onRequestDelete={taskActions.remove}
      />
      <DeleteTaskDialog
        task={taskAction?.type === "delete" ? taskAction.task : null}
        onClose={() =>
          setTaskAction((current) =>
            current?.type === "delete" ? null : current,
          )
        }
      />
    </div>
  );
}
