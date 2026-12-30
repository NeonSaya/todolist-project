import { ThemeSwitch } from "@/components/theme/ThemeSwitch";
import { useAiConfig } from "@/lib/aiConfig";
import { TASK_VIEWS, VIEW_LABELS } from "@/lib/tasks";
import type { TaskView } from "@/types";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Lock, Search, Settings2, Sparkles } from "lucide-react";
import { Brand } from "./Brand";
import { CountBadge, useNavState } from "./navState";
import { VIEW_ICONS } from "./viewIcons";

const navItem = (active: boolean) =>
  `focus-ring group relative flex h-10 items-center gap-3 rounded-lg pl-4 pr-2.5 text-sm transition-smooth active:scale-[0.98] [@media(max-height:51rem)]:h-9 ${
    active
      ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
      : "font-medium text-sidebar-foreground hover:bg-secondary hover:text-foreground"
  }`;

function ActiveBar({ active }: { active: boolean }) {
  return (
    <span
      aria-hidden
      className={`absolute left-1 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-full bg-primary transition-smooth ${active ? "scale-y-100 opacity-100" : "scale-y-50 opacity-0"}`}
    />
  );
}

function SectionLabel({ children }: { children: string }) {
  return (
    <p className="px-3 pb-2 text-[11px] font-medium tracking-[0.14em] text-muted-foreground">
      {children}
    </p>
  );
}

export function Sidebar({
  counts,
  canRepeat,
  onSearch,
}: {
  counts: Record<TaskView, number>;
  canRepeat: boolean;
  onSearch: () => void;
}) {
  const { activeView, onSmartAdd, onSettings } = useNavState();
  const { isConfigured } = useAiConfig();
  const searchShortcut = navigator.platform.includes("Mac") ? "⌘ K" : "Ctrl K";

  return (
    <aside
      data-ocid="nav.sidebar.panel"
      className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col overflow-y-auto border-r border-sidebar-border bg-sidebar px-4 py-6 transition-theme md:flex [@media(max-height:51rem)]:py-3"
    >
      <div className="px-2">
        <Brand />
      </div>

      <button
        type="button"
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K"
        data-ocid="nav.search.button"
        onClick={onSearch}
        className="focus-ring mt-6 flex h-11 shrink-0 items-center gap-2.5 rounded-xl border border-sidebar-border bg-card px-3 text-left text-sm font-medium text-muted-foreground transition-smooth hover:border-primary/30 hover:text-foreground motion-safe:active:scale-[0.98] [@media(max-height:51rem)]:mt-3"
      >
        <Search className="size-4 shrink-0 text-primary" aria-hidden />
        搜索任务
        <kbd
          aria-hidden
          className="ml-auto whitespace-nowrap rounded-md bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
        >
          {searchShortcut}
        </kbd>
      </button>

      <nav
        aria-label="任务视图"
        className="mt-5 flex flex-col gap-0.5 [@media(max-height:51rem)]:mt-3"
      >
        <SectionLabel>视图</SectionLabel>
        {TASK_VIEWS.map((view) => {
          if (view === "recurring" && !canRepeat) return null;
          const Icon = VIEW_ICONS[view];
          const active = activeView === view;
          const iconTone = active
            ? "text-primary"
            : view === "overdue" && counts.overdue > 0
              ? "text-date-overdue"
              : "text-muted-foreground group-hover:text-foreground";
          return (
            <Link
              key={view}
              to="/"
              search={{ view }}
              data-ocid={`nav.view.${view}.link`}
              aria-current={active ? "page" : undefined}
              className={navItem(active)}
            >
              <ActiveBar active={active} />
              <Icon
                className={`h-4 w-4 shrink-0 transition-smooth ${iconTone}`}
                aria-hidden
              />
              <span className="truncate">{VIEW_LABELS[view]}</span>
              <CountBadge view={view} count={counts[view]} active={active} />
            </Link>
          );
        })}
      </nav>

      <div className="mb-3 mt-6 border-t border-sidebar-border pt-5 [@media(max-height:51rem)]:mt-3 [@media(max-height:51rem)]:pt-3">
        <SectionLabel>录入</SectionLabel>
        <Link
          to="/smart-add"
          data-ocid="nav.smart_add.link"
          aria-current={onSmartAdd ? "page" : undefined}
          className={`focus-ring ai-border group relative flex items-center gap-3 rounded-xl px-3 py-2.5 transition-smooth hover:-translate-y-px hover:shadow-subtle active:scale-[0.98] ${onSmartAdd ? "shadow-subtle" : "shadow-xs"}`}
        >
          <span className="bg-gradient-aurora inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-primary-foreground">
            <Sparkles className="h-4 w-4" aria-hidden />
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block text-sm font-semibold text-foreground">
              智能添加
            </span>
            <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
              按行录入或用 AI 整理
            </span>
          </span>
          <ArrowUpRight
            className="h-4 w-4 shrink-0 text-muted-foreground opacity-60 transition-smooth group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:opacity-100"
            aria-hidden
          />
        </Link>
      </div>

      <div className="mt-auto space-y-3 border-t border-sidebar-border pt-4 [@media(max-height:51rem)]:space-y-2 [@media(max-height:51rem)]:pt-2">
        <Link
          to="/settings"
          data-ocid="nav.settings.link"
          aria-current={onSettings ? "page" : undefined}
          className={navItem(onSettings)}
        >
          <ActiveBar active={onSettings} />
          <Settings2
            className={`h-4 w-4 shrink-0 transition-smooth ${onSettings ? "text-primary" : "text-muted-foreground group-hover:text-foreground"}`}
            aria-hidden
          />
          <span>设置</span>
          <span className="ml-auto inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
            <span
              aria-hidden
              className={`h-1.5 w-1.5 rounded-full ${isConfigured ? "bg-success" : "bg-warning"}`}
            />
            {isConfigured ? "AI 就绪" : "AI 未配置"}
          </span>
        </Link>
        <ThemeSwitch ocid="nav.theme" />
        <p className="flex items-center gap-1.5 px-1 text-[11px] leading-relaxed text-muted-foreground">
          <Lock className="h-3 w-3 shrink-0" aria-hidden />
          API Key 仅保存在本机
        </p>
      </div>
    </aside>
  );
}
