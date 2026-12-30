import type { TaskView } from "@/types";
import {
  Calendar,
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
  today: Calendar,
  upcoming: CalendarRange,
  calendar: CalendarDays,
  overdue: CircleAlert,
  inbox: Inbox,
  recurring: Repeat2,
  all: ListTodo,
  completed: CircleCheckBig,
};
