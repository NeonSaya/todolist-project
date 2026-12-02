import { AppLayout } from "@/components/layout/AppLayout";
import { Toaster } from "@/components/ui/sonner";
import { isTaskView, parseLocalDate } from "@/lib/tasks";
import SettingsPage from "@/pages/SettingsPage";
import SmartAddPage from "@/pages/SmartAddPage";
import TasksPage from "@/pages/TasksPage";
import type { TaskView } from "@/types";
import {
  Navigate,
  RouterProvider,
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";

const rootRoute = createRootRoute({ component: AppLayout });

const tasksRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  validateSearch: (
    search: Record<string, unknown>,
  ): { view: TaskView; day?: string } => {
    const view = isTaskView(search.view) ? search.view : "today";
    if (
      view === "upcoming" &&
      typeof search.day === "string" &&
      parseLocalDate(search.day)
    ) {
      return { view, day: search.day };
    }
    return { view };
  },
  component: function TasksRouteView() {
    const { view, day } = tasksRoute.useSearch();
    return <TasksPage view={view} day={day} />;
  },
});

const smartAddRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/smart-add",
  component: SmartAddPage,
});

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/settings",
  validateSearch: (search: Record<string, unknown>): { section?: "backup" } =>
    search.section === "backup" ? { section: "backup" } : {},
  component: function SettingsRouteView() {
    const { section } = settingsRoute.useSearch();
    return <SettingsPage section={section} />;
  },
});

const router = createRouter({
  routeTree: rootRoute.addChildren([tasksRoute, smartAddRoute, settingsRoute]),
  basepath: import.meta.env.BASE_URL.replace(/\/$/, "") || "/",
  history: import.meta.env.MODE === "desktop" ? createHashHistory() : undefined,
  defaultNotFoundComponent: () => (
    <Navigate to="/" search={{ view: "today" }} />
  ),
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

export default function App() {
  return (
    <>
      <RouterProvider router={router} />
      <Toaster position="top-center" richColors closeButton duration={4500} />
    </>
  );
}
