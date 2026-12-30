import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  makeRepeat,
  nextRepeatDate,
  repeatAfterMove,
  repeatLabel,
} from "@/lib/repeat";
import {
  addDays,
  datePillClass,
  formatDateChip,
  formatDayHeading,
  parseLocalDate,
} from "@/lib/tasks";
import type { RepeatRule } from "@/types";
import { CalendarDays, ChevronDown } from "lucide-react";
import { type ReactElement, type Ref, useId, useState } from "react";

interface DateFieldProps {
  value: string | null;
  onChange: (value: string | null) => void;
  today: string;
  ocid: string;
  trigger?: ReactElement;
  disabled?: boolean;
  repeat?: RepeatRule | null;
  skip?: { date: string; onSelect: () => void; completedSteps?: number };
  originalDate?: string | null;
  originalRepeat?: RepeatRule | null;
  purpose?: "edit" | "jump";
  contentRef?: Ref<HTMLDivElement>;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/** Date chip that opens quick choices plus a precise date input. */
export function DateField({
  value,
  onChange,
  today,
  ocid,
  trigger,
  disabled,
  repeat,
  skip,
  originalDate = value,
  originalRepeat = repeat,
  purpose = "edit",
  contentRef,
  open: controlledOpen,
  onOpenChange,
}: DateFieldProps) {
  const [localOpen, setLocalOpen] = useState(false);
  const open = controlledOpen ?? localOpen;
  const setOpen = onOpenChange ?? setLocalOpen;
  const jumping = purpose === "jump";

  const pick = (next: string | null) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild disabled={disabled}>
        {trigger ?? (
          <button
            type="button"
            data-ocid={`${ocid}.open_modal_button`}
            aria-label={`日期：${value ? formatDayHeading(value, today) : "无日期"}`}
            className={`focus-ring inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-smooth hover:shadow-xs active:scale-95 ${
              value
                ? datePillClass(value, today)
                : "bg-secondary text-muted-foreground hover:text-foreground"
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" aria-hidden />
            <span className="tabular">
              {value ? formatDateChip(value, today) : "无日期"}
            </span>
            <ChevronDown className="h-3 w-3 opacity-60" aria-hidden />
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent
        ref={contentRef}
        data-ocid={`${ocid}.popover`}
        aria-label={jumping ? "跳转到日期" : "选择日期"}
        align="end"
        collisionPadding={12}
        className="max-h-[var(--radix-popover-content-available-height)] w-64 max-w-[calc(100vw-24px)] overflow-y-auto rounded-2xl border-border p-[min(3vw,12px)] shadow-float"
      >
        <DateChoices
          today={today}
          value={value}
          ocid={ocid}
          jumping={jumping}
          repeat={repeat}
          originalDate={originalDate}
          originalRepeat={originalRepeat}
          skip={
            skip && {
              ...skip,
              onSelect: () => {
                skip.onSelect();
                setOpen(false);
              },
            }
          }
          pick={pick}
        />
      </PopoverContent>
    </Popover>
  );
}

/** Radix mounts the date controls only while their popover is visible. */
function DateChoices({
  today,
  value,
  ocid,
  jumping,
  repeat,
  originalDate,
  originalRepeat,
  skip,
  pick,
}: Pick<
  DateFieldProps,
  | "today"
  | "value"
  | "ocid"
  | "skip"
  | "repeat"
  | "originalDate"
  | "originalRepeat"
> & {
  originalDate: string | null;
  jumping: boolean;
  pick: (date: string | null) => void;
}) {
  // Until the user types, follow the selected day across history and midnight.
  // An explicit empty string is a draft too, not a request to restore the date.
  const [editedDate, setEditedDate] = useState<string>();
  const edited = editedDate !== undefined;
  const draft = editedDate ?? value ?? "";
  const inputId = useId();
  const allowClear = !repeat;
  const tomorrow = addDays(today, 1);
  const choices = [
    { label: "今天", value: today },
    { label: "明天", value: tomorrow },
    { label: "一周后", value: addDays(today, 7) },
    ...(skip ? [] : [{ label: "无日期", value: null }]),
  ].filter(({ value }) => !jumping || (value && value > today));
  const invalidTarget = (target: string | null) => {
    if (target === null) return allowClear ? null : "需先关闭重复";
    if (!parseLocalDate(target)) return "超出范围";
    if (repeat) {
      const rule = repeatAfterMove(
        repeat,
        value,
        target,
        originalDate,
        originalRepeat,
      );
      if (!nextRepeatDate(rule, target, today)) return "超出范围";
    }
    return null;
  };
  const resetsSteps = (skip?.completedSteps ?? 0) > 0;
  // Incomplete native date inputs also report "". Clearing is an explicit quick choice.
  const validDate = !!parseLocalDate(draft) && (!jumping || draft > today);
  const draftRule =
    repeat && validDate
      ? repeatAfterMove(repeat, value, draft, originalDate, originalRepeat)
      : null;
  const next = draftRule && nextRepeatDate(draftRule, draft, today);
  const outOfRange = !!draftRule && !next;
  const validDraft = validDate && !outOfRange;
  return (
    <>
      <p className="px-1 pb-2 text-xs font-medium tracking-wider text-muted-foreground">
        {jumping ? "查看未来的安排" : "快速选择"}
      </p>
      <div className="grid grid-cols-2 gap-1.5">
        {choices.map((c) => {
          const active = c.value === value;
          const reason = invalidTarget(c.value);
          return (
            <button
              key={c.label}
              type="button"
              onClick={() => pick(c.value)}
              disabled={reason !== null}
              aria-pressed={active}
              className={`focus-ring flex h-12 flex-col items-start justify-center rounded-xl px-[min(3vw,12px)] text-left transition-smooth active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 ${
                active
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "bg-secondary text-foreground hover:bg-muted hover:shadow-xs"
              }`}
            >
              <span className="text-sm font-semibold">{c.label}</span>
              <span
                className={`tabular font-mono text-[11px] ${active ? "opacity-80" : "text-muted-foreground"}`}
              >
                {reason ?? c.value?.slice(5) ?? "随时"}
              </span>
            </button>
          );
        })}
        {skip && (
          <button
            type="button"
            data-ocid={`${ocid}.skip`}
            aria-label={
              resetsSteps
                ? `跳过本次，移到${formatDayHeading(skip.date, today)}，并重置 ${skip.completedSteps} 个已完成步骤`
                : `跳过本次，移到${formatDayHeading(skip.date, today)}`
            }
            onClick={skip.onSelect}
            className="focus-ring flex min-h-12 flex-col items-start justify-center rounded-xl bg-accent px-[min(3vw,12px)] py-1.5 text-left text-accent-foreground transition-smooth hover:bg-primary/15 motion-safe:active:scale-[0.98]"
          >
            <span className="text-sm font-semibold">跳过本次</span>
            <time
              dateTime={skip.date}
              className="tabular font-mono text-[11px]"
            >
              → {formatDateChip(skip.date, today)}
            </time>
            {resetsSteps && (
              <span className="text-[11px] leading-tight opacity-80">
                重置 {skip.completedSteps} 个已勾步骤
              </span>
            )}
          </button>
        )}
      </div>
      <div className="mt-3 space-y-1.5 border-t border-border pt-3">
        <label
          htmlFor={inputId}
          className="block px-1 text-xs font-medium tracking-wider text-muted-foreground"
        >
          选择具体日期
        </label>
        <input
          id={inputId}
          type="date"
          data-ocid={`${ocid}.input`}
          min={jumping ? tomorrow : "0001-01-01"}
          max="9999-12-31"
          value={draft}
          aria-invalid={edited && !validDraft}
          onChange={(e) => setEditedDate(e.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            if (validDraft) pick(draft);
            else setEditedDate(draft);
          }}
          className="focus-ring tabular h-10 w-full min-w-0 rounded-xl border border-input bg-card px-3 font-mono text-sm text-foreground transition-smooth"
        />
        {edited && !validDraft && (
          <p role="alert" className="px-1 text-xs text-destructive">
            {outOfRange
              ? "下一次日期超出可用范围，请改选更早的日期"
              : jumping
                ? "请选择明天或以后的日期"
                : allowClear
                  ? "请填完整日期，或选择「无日期」"
                  : "请填完整日期"}
          </p>
        )}
        {edited && draftRule && next && draft !== value && (
          <p
            aria-live="polite"
            className="px-1 text-xs leading-relaxed text-muted-foreground"
          >
            {repeatLabel(draftRule, draft)} · 下次{" "}
            {formatDayHeading(next, today)}
          </p>
        )}
        <button
          type="button"
          disabled={!validDraft}
          onClick={() => pick(draft)}
          className="focus-ring min-h-8 w-full rounded-lg bg-secondary px-3 text-xs font-medium text-foreground transition-smooth hover:bg-muted disabled:opacity-50"
        >
          {jumping ? "查看当天" : "应用日期"}
        </button>
      </div>
    </>
  );
}
