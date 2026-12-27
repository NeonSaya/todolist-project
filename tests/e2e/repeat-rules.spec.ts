import { expect, test } from "@playwright/test";
import {
  isRepeatRule,
  makeRepeat,
  nextRepeatDate,
  repeatAfterMove,
  repeatDates,
  repeatLabel,
} from "../../src/lib/repeat";
import type { RepeatFrequency } from "../../src/types";

test("每月和每年保留原定的日子，短月顺延到当月最后一天", () => {
  const january = "2027-01-31";
  const monthly = makeRepeat("monthly", january);
  expect(repeatDates(monthly, january, january, 5)).toEqual([
    "2027-02-28",
    "2027-03-31",
    "2027-04-30",
    "2027-05-31",
    "2027-06-30",
  ]);
  expect(repeatLabel(monthly, "2027-02-28")).toBe("每月31日");
  expect(repeatAfterMove(monthly, "2027-02-28", "2027-02-28")).toEqual(monthly);
  expect(repeatAfterMove(monthly, "2027-02-28", "2027-02-15")).toEqual({
    frequency: "monthly",
    anchorDay: 15,
  });
  const leap = "2024-02-29";
  const yearly = makeRepeat("yearly", leap);
  expect(repeatDates(yearly, leap, leap, 4)).toEqual([
    "2025-02-28",
    "2026-02-28",
    "2027-02-28",
    "2028-02-29",
  ]);
  expect(nextRepeatDate(yearly, "2096-02-29", "2100-02-27")).toBe("2100-02-28");
  expect(nextRepeatDate(monthly, "2027-12-31", "2028-02-01")).toBe(
    "2028-02-29",
  );
});

test("提前做完、逾期补做和跨年都只取下一次，隔周保留原星期与单双周", () => {
  const cases: [RepeatFrequency, string, string, string | null][] = [
    ["daily", "2026-12-31", "2026-12-01", "2027-01-01"],
    ["daily", "1999-12-25", "2027-01-01", "2027-01-02"],
    ["weekdays", "2027-01-01", "2027-01-01", "2027-01-04"],
    ["weekdays", "2027-01-02", "2026-12-24", "2027-01-04"],
    ["weekdays", "2027-01-01", "2027-01-03", "2027-01-04"],
    ["weekdays", "2027-01-01", "2027-01-04", "2027-01-05"],
    ["weekly", "2026-12-21", "2026-12-31", "2027-01-04"],
    ["biweekly", "2026-12-21", "2027-01-04", "2027-01-18"],
    ["biweekly", "2026-03-01", "2026-03-09", "2026-03-15"],
    ["monthly", "2025-02-28", "2027-01-12", "2027-01-28"],
    ["yearly", "1998-05-01", "2026-05-01", "2027-05-01"],
    ["yearly", "0099-12-31", "0099-01-01", "0100-12-31"],
    ["weekly", "9999-12-28", "9999-12-29", null],
    ["monthly", "9999-12-11", "9999-12-29", null],
    ["yearly", "9999-01-11", "9999-01-11", null],
  ];
  for (const [frequency, due, now, expected] of cases) {
    expect(
      nextRepeatDate(makeRepeat(frequency, due), due, now),
      `${frequency} · ${due} · ${now}`,
    ).toBe(expected);
  }
});

test("重复规则必须能解释本次日期，拒绝伪造的频率和不存在的周年日", () => {
  const short = "2027-02-28";
  const monthly = { frequency: "monthly", anchorDay: 31 };
  expect(isRepeatRule(monthly, short)).toBe(true);
  expect(isRepeatRule(monthly, "2027-03-28")).toBe(false);
  expect(isRepeatRule({ frequency: "yearly", anchorDay: 31 }, short)).toBe(
    false,
  );
  expect(isRepeatRule({ frequency: "yearly", anchorDay: 29 }, short)).toBe(
    true,
  );
  for (const rule of [
    null,
    "daily",
    {},
    { frequency: "__proto__" },
    { frequency: "weekly", anchorDay: 1 },
    { frequency: "monthly", anchorDay: 0 },
    { frequency: "monthly", anchorDay: 28.5 },
  ]) {
    expect(isRepeatRule(rule, short)).toBe(false);
  }
  expect(isRepeatRule({ frequency: "daily" }, null)).toBe(false);
});

test("任务回到原日期时恢复保存的月末锚点，移到别的日期则重新定锚", () => {
  const originalDate = "2027-02-28";
  const original = { frequency: "monthly", anchorDay: 31 } as const;
  const firstMove = repeatAfterMove(original, originalDate, "2027-02-15");
  expect(firstMove).toEqual({ frequency: "monthly", anchorDay: 15 });
  expect(
    repeatAfterMove(firstMove, "2027-02-15", originalDate, originalDate, original),
  ).toEqual(original);
  expect(makeRepeat("monthly", originalDate)).toEqual({
    frequency: "monthly",
    anchorDay: 28,
  });
});
