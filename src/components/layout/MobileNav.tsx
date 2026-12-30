import { ThemeMenuButton } from "@/components/theme/ThemeSwitch";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { VIEW_LABELS } from "@/lib/tasks";
import type { TaskView } from "@/types";
import { Link } from "@tanstack/react-router";
import { Ellipsis, Search, Settings2, Sparkles } from "lucide-react";
import { Brand } from "./Brand";
import { useNavState } from "./navState";
import { VIEW_ICONS } from "./viewIcons";

const SHORT_LABELS = {
  today: "今天",
  upcoming: "即将",
  overdue: "逾期",
};

const MORE_VIEWS = [
  "calendar",
  "inbox",
  "recurring",
  "all",
  "completed",
] as const;

const tabBase =
  "focus-ring flex min-h-[56px] flex-col items-center justify-center gap-[4px] rounded-xl text-[11px] transition-smooth active:scale-95";

const tile = (active: boolean) =>
  `relative inline-flex h-[28px] w-[min(48px,15vw)] items-center justify-center rounded-full transition-smooth ${active ? "bg-sidebar-accent" : ""}`;

export function MobileHeader({ onSearch }: { onSearch: () => void }) {
  const { onSettings } = useNavState();
  return (
    <header className="surface-bar sticky top-0 z-30 flex min-h-[64px] items-center justify-between gap-[6px] border-b border-border px-[min(16px,4vw)] transition-theme md:hidden">
      <Brand compact />
      <div className="flex shrink-0 items-center gap-[2px]">
        <button
          type="button"
          aria-label="搜索任务"
          aria-haspopup="dialog"
          data-ocid="nav.search_mobile.button"
          onClick={onSearch}
          className="focus-ring inline-flex size-[44px] items-center justify-center rounded-xl text-muted-foreground transition-smooth hover:bg-secondary hover:text-foreground motion-safe:active:scale-95"
        >
          <Search className="size-[18px]" aria-hidden />
        </button>
        <ThemeMenuButton ocid="nav.theme_mobile" />
        <Link
          to="/settings"
          data-ocid="nav.settings_mobile.link"
          aria-label="设置"
          aria-current={onSettings ? "page" : undefined}
          className={`focus-ring inline-flex size-[44px] items-center justify-center rounded-xl transition-smooth hover:bg-secondary hover:text-foreground active:scale-95 ${onSettings ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-muted-foreground"}`}
        >
          <Settings2 className="h-[18px] w-[18px]" aria-hidden />
        </Link>
      </div>
    </header>
  );
}

function TabLink({
  view,
  count,
}: { view: keyof typeof SHORT_LABELS; count: number }) {
  const { activeView } = useNavState();
  const Icon = VIEW_ICONS[view];
  const active = activeView === view;
  const badge =
    view === "overdue"
      ? "pill-date-overdue"
      : active
        ? "bg-primary text-primary-foreground"
        : "bg-secondary text-secondary-foreground";
  return (
    <Link
      to="/"
      search={{ view }}
      data-ocid={`nav.tab.${view}.link`}
      aria-current={active ? "page" : undefined}
      aria-label={count > 0 ? `${VIEW_LABELS[view]}，${count} 项` : undefined}
      className={`${tabBase} ${active ? "font-semibold text-sidebar-accent-foreground" : "font-medium text-muted-foreground"}`}
    >
      <span className={tile(active)}>
        <Icon
          className={`h-[18px] w-[18px] ${active ? "text-primary" : ""}`}
          aria-hidden
        />
        {count > 0 && (
          <span
            aria-hidden
            className={`tabular absolute -right-[4px] -top-[6px] inline-flex h-[16px] min-w-[16px] items-center justify-center rounded-full px-[4px] font-mono text-[10px] font-semibold ring-2 ring-background ${badge}`}
          >
            {count}
          </span>
        )}
      </span>
      {SHORT_LABELS[view]}
    </Link>
  );
}

export function MobileBottomNav({
  counts,
  canRepeat,
}: { counts: Record<TaskView, number>; canRepeat: boolean }) {
  const { activeView, onSmartAdd, onSettings } = useNavState();
  const moreActive =
    onSettings || MORE_VIEWS.some((view) => view === activeView);

  return (
    <nav
      aria-label="主导航"
      data-ocid="nav.bottom.panel"
      className="surface-bar fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 items-end border-t border-border px-1 pb-[env(safe-area-inset-bottom)] shadow-float transition-theme md:hidden"
    >
      <TabLink view="today" count={counts.today} />
      <TabLink view="upcoming" count={counts.upcoming} />

      <Link
        to="/smart-add"
        data-ocid="nav.tab.smart_add.link"
        aria-current={onSmartAdd ? "page" : undefined}
        className="focus-ring flex min-h-[56px] flex-col items-center justify-end gap-[4px] rounded-xl pb-[6px] text-[11px] font-semibold transition-smooth active:scale-95"
      >
        <span
          className={`bg-primary -mt-[20px] inline-flex size-[48px] items-center justify-center rounded-2xl text-primary-foreground ring-4 ring-background transition-smooth ${onSmartAdd ? "shadow-subtle" : "shadow-elevated"}`}
        >
          <Sparkles className="size-[20px]" aria-hidden />
        </span>
        <span className={onSmartAdd ? "text-primary" : "text-foreground"}>
          智能添加
        </span>
      </Link>

      <TabLink view="overdue" count={counts.overdue} />

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            data-ocid="nav.tab.more.dropdown_menu"
            className={`${tabBase} ${moreActive ? "font-semibold text-sidebar-accent-foreground" : "font-medium text-muted-foreground"}`}
          >
            <span className={tile(moreActive)}>
              <Ellipsis
                className={`h-[18px] w-[18px] ${moreActive ? "text-primary" : ""}`}
                aria-hidden
              />
            </span>
            更多
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          side="top"
          sideOffset={10}
          className="max-h-[var(--radix-dropdown-menu-content-available-height)] w-48 max-w-[calc(100vw-24px)] overflow-y-auto rounded-xl p-1.5 shadow-float"
        >
          {MORE_VIEWS.map((view) => {
            if (view === "recurring" && !canRepeat) return null;
            const Icon = VIEW_ICONS[view];
            const active = activeView === view;
            return (
              <DropdownMenuItem key={view} asChild>
                <Link
                  to="/"
                  search={{ view }}
                  data-ocid={`nav.more.${view}.link`}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-11 cursor-pointer items-center gap-3 rounded-lg px-3 ${active ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground" : ""}`}
                >
                  <Icon
                    className={`h-4 w-4 ${active ? "text-primary" : "text-muted-foreground"}`}
                    aria-hidden
                  />
                  <span>{VIEW_LABELS[view]}</span>
                  {counts[view] > 0 &&
                    view !== "completed" &&
                    view !== "calendar" && (
                      <span className="tabular ml-auto font-mono text-xs text-muted-foreground">
                        {counts[view]}
                      </span>
                    )}
                </Link>
              </DropdownMenuItem>
            );
          })}
          <DropdownMenuItem asChild>
            <Link
              to="/settings"
              data-ocid="nav.more.settings.link"
              aria-current={onSettings ? "page" : undefined}
              className={`flex h-11 cursor-pointer items-center gap-3 rounded-lg px-3 ${onSettings ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground" : ""}`}
            >
              <Settings2 className="h-4 w-4 text-accent" aria-hidden />
              <span>设置</span>
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  );
}
