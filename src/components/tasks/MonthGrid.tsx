import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  type CalendarMonth,
  shiftCalendarDay,
  shiftCalendarMonth,
} from "@/lib/taskCalendar";
import { parseLocalDate } from "@/lib/tasks";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import {
  type KeyboardEvent,
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { MonthGridDay } from "./MonthGridDay";

export interface MonthGridProps {
  month: CalendarMonth;
  today: string;
  selectedDay: string;
  onSelect: (day: string, replace?: boolean) => void;
}

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"] as const;

const NAV_BUTTON_CLASS =
  "focus-ring focus-visible:ring-offset-card inline-flex size-[min(2.25rem,12.5cqi)] shrink-0 items-center justify-center rounded-lg border border-border bg-background text-foreground transition-smooth hover:border-primary/35 hover:bg-secondary hover:text-primary motion-safe:active:scale-95 disabled:pointer-events-none disabled:opacity-35 sm:size-[min(2rem,12.5cqi)]";

function keyboardDate(
  { key, shiftKey }: KeyboardEvent,
  day: string,
  index: number,
  month: CalendarMonth,
) {
  if (key === "PageUp" || key === "PageDown") {
    const months = shiftKey ? 12 : 1;
    return shiftCalendarMonth(day, key === "PageUp" ? -months : months);
  }
  if (shiftKey) return;
  switch (key) {
    case "ArrowLeft":
      return shiftCalendarDay(day, -1);
    case "ArrowRight":
      return shiftCalendarDay(day, 1);
    case "ArrowUp":
      return shiftCalendarDay(day, -7);
    case "ArrowDown":
      return shiftCalendarDay(day, 7);
    case "Home":
    case "End": {
      const first = index - (index % 7);
      const week = month.days.slice(first, first + 7).filter(Boolean);
      return (key === "Home" ? week[0] : week.at(-1))?.day;
    }
  }
}

function DateJumpForm({
  initialDay,
  onApply,
  onCancel,
}: {
  initialDay: string;
  onApply: (day: string) => void;
  onCancel: () => void;
}) {
  const [editedDay, setEditedDay] = useState<string>();
  const draft = editedDay ?? initialDay;
  const inputId = useId();
  const errorId = useId();
  const validDraft = !!parseLocalDate(draft);
  const showError = editedDay !== undefined && !validDraft;

  const submit = () => {
    if (validDraft) onApply(draft);
  };

  return (
    <div className="space-y-[min(0.75rem,3vw)]">
      <div className="space-y-1.5">
        <label
          htmlFor={inputId}
          className="block px-0.5 text-[min(0.75rem,4.8vw)] font-medium tracking-wider text-muted-foreground"
        >
          跳转到指定日期
        </label>
        <input
          id={inputId}
          type="date"
          data-ocid="tasks.calendar.date.input"
          min="0001-01-01"
          max="9999-12-31"
          value={draft}
          aria-invalid={showError}
          aria-describedby={showError ? errorId : undefined}
          onChange={(event) => setEditedDay(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            submit();
          }}
          className="focus-ring tabular h-[min(2.5rem,13vw)] w-full min-w-0 rounded-xl border border-input bg-card px-[min(0.75rem,3vw)] font-mono text-[min(0.875rem,5vw)] text-foreground transition-smooth"
        />
        {showError && (
          <p
            id={errorId}
            role="alert"
            className="px-0.5 text-[min(0.75rem,4.5vw)] text-destructive"
          >
            请输入有效的日期（0001-01-01 至 9999-12-31）
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-2.5">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          data-ocid="tasks.calendar.date.cancel"
          onClick={onCancel}
          className="h-auto min-h-[min(2.25rem,11vw)] px-[min(0.75rem,3.5vw)] py-1.5 text-[min(0.875rem,4.8vw)] text-muted-foreground"
        >
          取消
        </Button>
        <Button
          type="button"
          size="sm"
          data-ocid="tasks.calendar.date.apply"
          disabled={!validDraft}
          onClick={submit}
          className="h-auto min-h-[min(2.25rem,11vw)] px-[min(0.75rem,3.5vw)] py-1.5 text-[min(0.875rem,4.8vw)]"
        >
          确定
        </Button>
      </div>
    </div>
  );
}

export function MonthGrid({
  month,
  today,
  selectedDay,
  onSelect,
}: MonthGridProps) {
  const [jumpOpen, setJumpOpen] = useState(false);
  const gridRef = useRef<HTMLTableElement>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  const pendingFocusRef = useRef<string | null>(null);
  const restoreGridFocus = useRef(false);

  // A new month can remove the focused day entirely. Remember focus before
  // React detaches the old rows, while the browser still has an active cell.
  const trackRows = useCallback((rows: HTMLTableSectionElement | null) => {
    if (!rows) return;
    return () => {
      restoreGridFocus.current = rows.contains(document.activeElement);
    };
  }, []);

  const focusDay = useCallback((day: string) => {
    const button = gridRef.current?.querySelector<HTMLButtonElement>(
      `[data-ocid="tasks.calendar.day.${day}"]`,
    );
    if (!button) return false;
    if (document.activeElement !== button) {
      button.focus({ preventScroll: true });
    }
    button.scrollIntoView({ block: "nearest", inline: "nearest" });
    return true;
  }, []);

  const title = `${month.start.slice(0, 4)}年${Number(month.start.slice(5, 7))}月`;
  const prevTarget = shiftCalendarMonth(selectedDay, -1);
  const nextTarget = shiftCalendarMonth(selectedDay, 1);

  const weeks = useMemo(() => {
    const rows: (typeof month.days)[] = [];
    for (let i = 0; i < month.days.length; i += 7) {
      rows.push(month.days.slice(i, i + 7));
    }
    return rows;
  }, [month.days]);

  useLayoutEffect(() => {
    const target = pendingFocusRef.current;
    if (target && target !== selectedDay) return;
    const active = document.activeElement;
    pendingFocusRef.current = null;
    const leftGrid = restoreGridFocus.current;
    restoreGridFocus.current = false;
    // History and midnight can change the selection without a keypress.
    // Follow it within the grid, leaving an open popover or draft alone.
    if (gridRef.current?.contains(active)) {
      if (active?.getAttribute("aria-pressed") !== "true")
        focusDay(selectedDay);
    } else if (
      ((target || leftGrid) && active === document.body) ||
      (target && controlsRef.current?.contains(active))
    ) {
      focusDay(selectedDay);
    }
  }, [focusDay, selectedDay]);

  const moveFocusAndSelect = useCallback(
    (target: string, replace?: boolean) => {
      pendingFocusRef.current = target;
      focusDay(target);
      onSelect(target, replace);
    },
    [focusDay, onSelect],
  );

  const handleDayKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>, day: string, index: number) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;

      const target = keyboardDate(event, day, index, month);
      // Undefined is an unrelated key. Null is a navigation key at the year limit.
      if (target === undefined) return;
      event.preventDefault();
      if (target && target !== day) moveFocusAndSelect(target, true);
    },
    [month, moveFocusAndSelect],
  );

  const handleShiftMonth = (target: string | null, delta: -1 | 1) => {
    if (!target) return;
    // Move focus to the selected day if this step reaches the calendar limit and disables the button.
    if (!shiftCalendarMonth(target, delta)) {
      moveFocusAndSelect(target);
      return;
    }
    pendingFocusRef.current = null;
    onSelect(target);
  };

  const handleDayClick = useCallback(
    (day: string) => {
      pendingFocusRef.current = null;
      onSelect(day);
    },
    [onSelect],
  );

  return (
    <section
      aria-label={`${title} 月历`}
      data-ocid="tasks.calendar"
      className="surface-card min-w-0 p-[min(0.875rem,3vw)] transition-theme motion-safe:animate-fade-up sm:p-4"
    >
      <div style={{ containerType: "inline-size" }} className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2">
          <h2 className="shrink-0 max-w-full">
            <Popover open={jumpOpen} onOpenChange={setJumpOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  data-ocid="tasks.calendar.jump"
                  aria-label={`${title}，跳转到指定日期`}
                  className="focus-ring focus-visible:ring-offset-card group/jump inline-flex min-h-9 max-w-full items-center gap-1 whitespace-nowrap rounded-xl px-1.5 py-1 text-left font-display text-[min(1.125rem,8.5cqi)] font-semibold leading-tight tracking-tight text-foreground transition-smooth hover:bg-secondary hover:text-primary motion-safe:active:scale-[0.98]"
                >
                  <span className="tabular whitespace-nowrap">{title}</span>
                  <ChevronDown
                    className="size-[min(1rem,5.5cqi)] shrink-0 text-muted-foreground opacity-70 transition-smooth group-hover/jump:text-primary group-hover/jump:opacity-100"
                    aria-hidden
                  />
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                collisionPadding={12}
                aria-label="跳转到日期"
                data-ocid="tasks.calendar.date.popover"
                className="max-h-[var(--radix-popover-content-available-height)] w-[min(16.5rem,calc(100vw-24px))] overflow-y-auto rounded-2xl border-border p-[min(0.75rem,3vw)] shadow-float"
              >
                <DateJumpForm
                  initialDay={selectedDay}
                  onApply={(day) => {
                    pendingFocusRef.current = null;
                    setJumpOpen(false);
                    onSelect(day);
                  }}
                  onCancel={() => setJumpOpen(false)}
                />
              </PopoverContent>
            </Popover>
          </h2>

          <div
            ref={controlsRef}
            className="flex shrink-0 flex-wrap items-center gap-1"
          >
            <button
              type="button"
              data-ocid="tasks.calendar.today"
              disabled={selectedDay === today}
              onClick={() => moveFocusAndSelect(today)}
              className="focus-ring focus-visible:ring-offset-card inline-flex h-[min(2.25rem,12.5cqi)] shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-border bg-background px-[min(0.625rem,3.5cqi)] text-[min(0.75rem,5.2cqi)] font-semibold text-foreground transition-smooth hover:border-primary/35 hover:bg-secondary hover:text-primary motion-safe:active:scale-95 disabled:pointer-events-none disabled:opacity-45 sm:h-[min(2rem,12.5cqi)]"
            >
              今天
            </button>
            <button
              type="button"
              data-ocid="tasks.calendar.prev"
              aria-label="上一月"
              disabled={!prevTarget}
              onClick={() => handleShiftMonth(prevTarget, -1)}
              className={NAV_BUTTON_CLASS}
            >
              <ChevronLeft className="size-[min(1rem,6cqi)]" aria-hidden />
            </button>
            <button
              type="button"
              data-ocid="tasks.calendar.next"
              aria-label="下一月"
              disabled={!nextTarget}
              onClick={() => handleShiftMonth(nextTarget, 1)}
              className={NAV_BUTTON_CLASS}
            >
              <ChevronRight className="size-[min(1rem,6cqi)]" aria-hidden />
            </button>
          </div>
        </div>

        <span aria-live="polite" aria-atomic="true" className="sr-only">
          {title}
        </span>

        <div className="mt-2 min-w-0 border-t border-border pt-1.5 sm:mt-3 sm:pt-2.5">
          <table
            ref={gridRef}
            // biome-ignore lint/a11y/useSemanticElements: interactive date picker uses WAI-ARIA grid role for roving keyboard navigation and cell selection
            role="grid"
            aria-label={title}
            className="w-full table-fixed border-collapse"
          >
            <thead>
              <tr>
                {WEEKDAYS.map((weekday, colIndex) => {
                  const isWeekend = colIndex >= 5;
                  return (
                    <th
                      key={weekday}
                      scope="col"
                      aria-label={`星期${weekday}`}
                      className="px-px pb-1 font-normal sm:pb-1.5"
                    >
                      <span
                        aria-hidden="true"
                        className={`flex items-center justify-center rounded-md py-1 text-[min(0.75rem,4.4cqi)] leading-none ${
                          isWeekend
                            ? "bg-muted/65 font-semibold text-muted-foreground"
                            : "font-medium text-muted-foreground"
                        }`}
                      >
                        {weekday}
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody key={month.start} ref={trackRows}>
              {weeks.map((week, rowIndex) => {
                const rowKey =
                  week.find((entry) => entry !== null)?.day ??
                  `week-${rowIndex}`;
                return (
                  <tr key={rowKey}>
                    {week.map((entry, colIndex) => {
                      const index = rowIndex * 7 + colIndex;
                      if (!entry) {
                        return (
                          <td
                            key={`empty-${index}`}
                            aria-disabled="true"
                            className="min-w-0 px-px py-px sm:py-[2px]"
                          />
                        );
                      }
                      const outsideMonth =
                        entry.day < month.start || entry.day > month.end;
                      return (
                        <MonthGridDay
                          key={entry.day}
                          entry={entry}
                          today={today}
                          selected={entry.day === selectedDay}
                          outsideMonth={outsideMonth}
                          onSelect={handleDayClick}
                          onKeyDown={handleDayKeyDown}
                          index={index}
                        />
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div
          data-ocid="tasks.calendar.legend"
          aria-label="日期标记说明"
          className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-border pt-2 text-[min(0.75rem,4.4cqi)] leading-none text-muted-foreground sm:mt-3 sm:pt-2.5"
        >
          <span className="inline-flex items-center gap-1.5">
            <span
              className="size-[5px] shrink-0 rounded-full bg-primary"
              aria-hidden="true"
            />
            待办
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="size-[5px] shrink-0 rounded-full bg-priority-high"
              aria-hidden="true"
            />
            高优先
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-[3px] w-[8px] shrink-0 rounded-full bg-success/75"
              aria-hidden="true"
            />
            仅已完成
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="size-[6px] shrink-0 rounded-full border-[1.5px] border-primary/80 bg-transparent"
              aria-hidden="true"
            />
            预计
          </span>
        </div>
      </div>
    </section>
  );
}
