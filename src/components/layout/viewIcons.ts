import type { TaskView } from "@/types";
import {
  CalendarDays,
  CalendarRange,
  CircleAlert,
  CircleCheckBig,
  Inbox,
  ListTodo,
  type LucideIcon,
  Repeat2,
} from "lucide-react";

export const VIEW_ICONS: Record<TaskView, LucideIcon> = {
  today: CalendarDays,
  upcoming: CalendarRange,
  overdue: CircleAlert,
  inbox: Inbox,
  recurring: Repeat2,
  all: ListTodo,
  completed: CircleCheckBig,
};
