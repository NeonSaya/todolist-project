import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  REPEAT_LABELS,
  makeRepeat,
  repeatDates,
  repeatLabel,
} from "@/lib/repeat";
import { formatDayHeading } from "@/lib/tasks";
import type { RepeatFrequency, RepeatRule } from "@/types";
import { CalendarDays, Check, ChevronDown, Repeat } from "lucide-react";
import { type Ref, useState } from "react";

const REPEAT_FREQUENCIES: readonly RepeatFrequency[] = [
  "daily",
  "weekdays",
  "weekly",
  "biweekly",
  "monthly",
  "yearly",
];

export interface RepeatFieldProps {
  value: RepeatRule | null;
  date: string | null;
  today: string;
  onChange: (rule: RepeatRule | null, resolvedDate?: string) => void;
  ocid: string;
  compact?: boolean;
  disabled?: boolean;
  required?: boolean;
  errorId?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  triggerRef?: Ref<HTMLButtonElement>;
  contentRef?: Ref<HTMLDivElement>;
}

function formatPreviewDate(
  dateStr: string,
  today: string,
  forceYear: boolean,
): string {
  return forceYear
    ? `${dateStr.slice(0, 4)}年${formatDayHeading(dateStr)}`
    : formatDayHeading(dateStr, today);
}

/** Repeat rule selector with an explicit apply action and a 3-occurrence schedule preview. */
export function RepeatField({
  value,
  date,
  today,
  onChange,
  ocid,
  compact = false,
  disabled,
  required = false,
  errorId,
  open,
  onOpenChange,
  triggerRef,
  contentRef,
}: RepeatFieldProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isOpen = open ?? uncontrolledOpen;
  const setIsOpen = (next: boolean) => {
    setUncontrolledOpen(next);
    onOpenChange?.(next);
  };

  const labelDate = date ?? today;
  const summary = value ? repeatLabel(value, labelDate) : null;

  const apply = (nextRule: RepeatRule | null, resolvedDate?: string) => {
    onChange(nextRule, resolvedDate);
    setIsOpen(false);
  };

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild disabled={disabled}>
        <button
          ref={triggerRef}
          type="button"
          data-ocid={`${ocid}.trigger`}
          aria-invalid={errorId ? true : undefined}
          aria-describedby={errorId}
          aria-label={
            summary
              ? `重复：${summary}`
              : required
                ? "重复：请选择重复频率"
                : "重复：不重复"
          }
          title={summary ?? "设置重复频率"}
          className={`focus-ring inline-flex max-w-full items-center justify-center gap-1 text-xs font-medium transition-smooth hover:shadow-xs disabled:opacity-50 motion-safe:active:scale-95 ${
            required
              ? "h-9 rounded-lg px-2 sm:px-2.5"
              : compact
                ? "h-8 rounded-full px-2 sm:px-2.5"
                : "min-h-9 gap-1.5 rounded-full px-3"
          } ${
            errorId
              ? "border border-destructive/50 bg-overdue-soft font-semibold text-date-overdue"
              : summary
                ? "border border-primary/35 bg-primary/10 font-semibold text-primary"
                : required
                  ? "border border-primary/40 bg-accent font-semibold text-accent-foreground hover:bg-primary/15"
                  : compact
                    ? "border border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground"
                    : "bg-secondary text-muted-foreground hover:text-foreground"
          }`}
        >
          <Repeat className="size-3.5 shrink-0" aria-hidden />
          <span
            className={required && !summary ? "hidden xs:inline" : "truncate"}
          >
            {summary ?? (compact ? "重复" : "不重复")}
          </span>
          {!required && (
            <ChevronDown
              className={`size-3 shrink-0 opacity-60 ${compact ? "hidden sm:block" : ""}`}
              aria-hidden
            />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        ref={contentRef}
        data-ocid={`${ocid}.popover`}
        aria-label="设置重复频率"
        align={required ? "end" : "start"}
        collisionPadding={12}
        className="flex max-h-[var(--radix-popover-content-available-height)] w-[18.5rem] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-2xl border-border p-0 shadow-float"
      >
        <RepeatChoices
          value={value}
          date={date}
          today={today}
          ocid={ocid}
          required={required}
          onApply={apply}
        />
      </PopoverContent>
    </Popover>
  );
}

/** Mounted only while open so Escape or outside click cleanly discards draft selections. */
function RepeatChoices({
  value,
  date,
  today,
  ocid,
  required,
  onApply,
}: Pick<RepeatFieldProps, "value" | "date" | "today" | "ocid" | "required"> & {
  onApply: (rule: RepeatRule | null, resolvedDate?: string) => void;
}) {
  const [draftFrequency, setDraftFrequency] = useState<RepeatFrequency | null>(
    value?.frequency ?? null,
  );

  const previewBaseDate = date ?? today;
  const draftRule: RepeatRule | null =
    draftFrequency === null
      ? null
      : value && date !== null && draftFrequency === value.frequency
        ? value
        : makeRepeat(draftFrequency, previewBaseDate);

  const nextDates = draftRule
    ? repeatDates(draftRule, previewBaseDate, today, 3)
    : [];
  const outOfRange = draftRule !== null && nextDates.length === 0;
  const needsFrequency = required && !draftRule;
  const allPreviewDates = draftRule ? [previewBaseDate, ...nextDates] : [];
  const forceYear = new Set(allPreviewDates.map((d) => d.slice(0, 4))).size > 1;
  const isOverdueFirst = date !== null && date < today;
  const isTodayFirst = previewBaseDate === today;

  const handleApply = () => {
    if (outOfRange || needsFrequency) return;
    if (!draftRule) {
      onApply(null);
      return;
    }
    onApply(draftRule, previewBaseDate);
  };

  const applyLabel =
    draftRule !== null
      ? date === null
        ? "设为今天并应用"
        : "应用重复"
      : needsFrequency
        ? "请选择重复频率"
        : value !== null
          ? "取消重复"
          : "保持不重复";

  return (
    <>
      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-[min(3vw,12px)] pb-2">
        <div className="flex flex-wrap items-center justify-between gap-1.5 px-0.5">
          <p className="text-xs font-medium tracking-wider text-muted-foreground">
            重复频率
          </p>
          {draftRule && (
            <span className="max-w-full truncate rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-foreground">
              {repeatLabel(draftRule, previewBaseDate)}
            </span>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="grid grid-cols-2 gap-1.5">
            {REPEAT_FREQUENCIES.map((freq) => {
              const active = draftFrequency === freq;
              return (
                <button
                  key={freq}
                  type="button"
                  data-ocid={`${ocid}.${freq}`}
                  aria-pressed={active}
                  onClick={() => setDraftFrequency(freq)}
                  className={`focus-ring flex min-h-9 min-w-0 items-center justify-between gap-1 rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold transition-smooth motion-safe:active:scale-[0.98] ${
                    active
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "bg-secondary text-foreground hover:bg-muted hover:shadow-xs"
                  }`}
                >
                  <span className="min-w-0 break-words leading-snug">
                    {REPEAT_LABELS[freq]}
                  </span>
                  {active && (
                    <Check className="size-3.5 shrink-0" aria-hidden />
                  )}
                </button>
              );
            })}
          </div>

          {!required && (
            <button
              type="button"
              data-ocid={`${ocid}.none`}
              aria-pressed={draftFrequency === null}
              onClick={() => setDraftFrequency(null)}
              className={`focus-ring flex min-h-8 w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1 text-xs transition-smooth motion-safe:active:scale-[0.98] ${
                draftFrequency === null
                  ? "bg-accent font-semibold text-accent-foreground"
                  : "border border-border bg-card font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
              }`}
            >
              <span>不重复</span>
              {draftFrequency === null && (
                <Check className="size-3.5 shrink-0" aria-hidden />
              )}
            </button>
          )}
        </div>

        <div
          data-ocid={`${ocid}.preview`}
          className="space-y-1.5 border-t border-border pt-2.5"
        >
          {draftRule ? (
            <>
              {date === null && (
                <p className="pill-warning flex items-start gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium leading-snug">
                  <CalendarDays
                    className="mt-0.5 size-3.5 shrink-0"
                    aria-hidden
                  />
                  <span>当前无日期，应用后将从今天开始。</span>
                </p>
              )}

              {outOfRange ? (
                <p
                  role="alert"
                  className="rounded-lg bg-overdue-soft px-2.5 py-2 text-xs font-medium leading-snug text-date-overdue"
                >
                  下一次日期超出可用范围，请调整日期后再设置重复。
                </p>
              ) : (
                <>
                  <div className="space-y-1.5 rounded-xl bg-muted/75 px-2.5 py-2">
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
                        <span
                          className={`rounded-md px-1.5 py-0.5 leading-none ${
                            isOverdueFirst
                              ? "pill-date-overdue"
                              : "bg-accent text-accent-foreground"
                          }`}
                        >
                          本次
                        </span>
                        {isOverdueFirst && (
                          <span className="text-date-overdue">已逾期</span>
                        )}
                        {!isOverdueFirst && isTodayFirst && (
                          <span className="text-date-today">今天</span>
                        )}
                      </span>
                      <time
                        dateTime={previewBaseDate}
                        className="tabular font-mono text-xs font-semibold text-foreground"
                      >
                        {formatPreviewDate(previewBaseDate, today, forceYear)}
                      </time>
                    </div>

                    <ol className="space-y-1 border-t border-border pt-1.5">
                      {nextDates.map((d, index) => (
                        <li
                          key={d}
                          className="flex flex-wrap items-center justify-between gap-x-2 text-xs"
                        >
                          <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                            <span
                              className="size-1.5 shrink-0 rounded-full bg-primary/55"
                              aria-hidden
                            />
                            {index === 0 ? "下次" : "预计"}
                          </span>
                          <time
                            dateTime={d}
                            className="tabular font-mono text-xs text-foreground"
                          >
                            {formatPreviewDate(d, today, forceYear)}
                          </time>
                        </li>
                      ))}
                    </ol>
                  </div>

                  <p className="px-0.5 text-[11px] leading-snug text-muted-foreground">
                    {isOverdueFirst
                      ? "已跳过错过的日期，完成后只安排下一次。"
                      : "每次完成后，自动安排下一次。"}
                  </p>
                </>
              )}
            </>
          ) : (
            <p className="px-0.5 text-xs leading-snug text-muted-foreground">
              {value
                ? "取消后仅保留这一次，完成后不再重复。"
                : "选择频率后，可预览首次和后续 3 次日期。"}
            </p>
          )}
        </div>
      </div>

      <div className="shrink-0 border-t border-border bg-popover p-[min(3vw,12px)] pt-2">
        <button
          type="button"
          data-ocid={`${ocid}.apply`}
          disabled={outOfRange || needsFrequency}
          onClick={handleApply}
          className={`focus-ring min-h-9 w-full rounded-xl px-3 text-xs font-semibold transition-smooth disabled:cursor-not-allowed disabled:opacity-50 motion-safe:active:scale-[0.98] ${
            draftRule
              ? "bg-primary text-primary-foreground shadow-xs hover:opacity-95"
              : "bg-secondary text-foreground hover:bg-muted"
          }`}
        >
          {applyLabel}
        </button>
      </div>
    </>
  );
}
