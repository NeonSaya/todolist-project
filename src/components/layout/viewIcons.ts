import type { TaskView } from "@/types";
import {
  CalendarDays,
  CalendarRange,
  CircleAlert,
  CircleCheckBig,
  Inbox,
  ListTodo,
  type LucideIcon,
} from "lucide-react";

export const VIEW_ICONS: Record<TaskView, LucideIcon> = {
  today: CalendarDays,
  upcoming: CalendarRange,
  overdue: CircleAlert,
  inbox: Inbox,
  all: ListTodo,
  completed: CircleCheckBig,
};
