import { expect, test } from "@playwright/test";
import { makeRepeat } from "../../src/lib/repeat";
import {
  type CalendarMonth,
  buildCalendarMonth,
  shiftCalendarMonth,
} from "../../src/lib/taskCalendar";
import { Priority, type Task } from "../../src/types";

function task(
  id: bigint,
  date: Task["date"],
  fields: Partial<Task> = {},
): Task {
  return {
    id,
    date,
    title: `任务 ${id}`,
    note: null,
    priority: Priority.medium,
    completed: false,
    createdAt: id,
    completedAt: null,
    ...fields,
  };
}

function bucket(month: CalendarMonth, day: string) {
  const result = month.days.find((entry) => entry?.day === day);
  if (!result) throw new Error(`月历缺少 ${day}`);
  return result;
}

function projectedDays(month: CalendarMonth, task: Task) {
  return month.days.flatMap((entry) =>
    entry?.projected.includes(task) ? [entry.day] : [],
  );
}

test("月历从周一开始并补齐到周日，跨年仍保留相邻月份的日期和任务", () => {
  const previous = task(1n, "2025-12-29");
  const next = task(2n, "2026-02-01");
  const january = buildCalendarMonth(
    [previous, next],
    "2026-01-31",
    "2026-01-05",
  );
  expect(january.start).toBe("2026-01-01");
  expect(january.end).toBe("2026-01-31");
  expect(january.days).toHaveLength(35);
  expect(january.days.every(Boolean)).toBe(true);
  expect(january.days[0]?.day).toBe("2025-12-29");
  expect(january.days.at(-1)?.day).toBe("2026-02-01");
  expect(january.days[0]?.open).toEqual([previous]);
  expect(january.days.at(-1)?.open).toEqual([next]);

  const february = buildCalendarMonth([], "2021-02-12", "2021-02-12");
  expect(february.days).toHaveLength(28);
  expect(february.days[0]?.day).toBe("2021-02-01");
  expect(february.days.at(-1)?.day).toBe("2021-02-28");

  const august = buildCalendarMonth([], "2020-08-12", "2020-08-12");
  expect(august.days).toHaveLength(42);
  expect(august.days[0]?.day).toBe("2020-07-27");
  expect(august.days.at(-1)?.day).toBe("2020-09-06");
});

test("切换月份会截短月底，支持跨年、闰年和四位年份边界", () => {
  const cases: [string, number, string | null][] = [
    ["2027-01-31", 1, "2027-02-28"],
    ["2028-03-31", -1, "2028-02-29"],
    ["2028-02-29", 12, "2029-02-28"],
    ["2028-02-29", -12, "2027-02-28"],
    ["2100-01-31", 1, "2100-02-28"],
    ["2026-12-31", 1, "2027-01-31"],
    ["0099-12-31", 1, "0100-01-31"],
    ["0100-01-31", -1, "0099-12-31"],
    ["0001-01-01", 0, "0001-01-01"],
    ["0001-01-01", -1, null],
    ["9999-12-31", 0, "9999-12-31"],
    ["9999-12-31", 1, null],
    ["0001-01-31", 119_987, "9999-12-31"],
    ["2027-02-29", 1, null],
    ["2027-01-01", 0.5, null],
  ];
  for (const [day, delta, expected] of cases) {
    expect(shiftCalendarMonth(day, delta), `${day} · ${delta}`).toBe(expected);
  }
});

test("四位年份以外的格子留空，预计可以到最后一天并停在那里", () => {
  const first = buildCalendarMonth([], "0001-01-01", "0001-01-01");
  expect(first.start).toBe("0001-01-01");
  expect(first.days[0]?.day).toBe("0001-01-01");
  expect(first.days.at(-1)?.day).toBe("0001-02-04");

  const daily = task(1n, "9999-12-29", { repeat: { frequency: "daily" } });
  const last = buildCalendarMonth([daily], "9999-12-31", "9999-12-29");
  expect(last.start).toBe("9999-12-01");
  expect(last.end).toBe("9999-12-31");
  expect(last.days[0]?.day).toBe("9999-11-29");
  expect(last.days.at(-3)?.day).toBe("9999-12-31");
  expect(last.days.filter((entry) => entry === null)).toHaveLength(2);
  expect(last.days.slice(-2)).toEqual([null, null]);
  expect(projectedDays(last, daily)).toEqual(["9999-12-30", "9999-12-31"]);
});

test("按真实日期保留今天、逾期和完成任务，只有未来的后续重复进入预计", () => {
  const today = "2026-01-08";
  const low = task(1n, today, { priority: Priority.low });
  const highLater = task(3n, today, { priority: Priority.high });
  const highEarlier = task(2n, today, { priority: Priority.high });
  const oldDone = task(4n, today, { completed: true, completedAt: 8n });
  const lastDone = task(5n, today, {
    completed: true,
    completedAt: 9n,
    repeat: { frequency: "daily" },
  });
  const untimedDone = task(6n, today, { completed: true });
  const overdue = task(7n, "2026-01-06", {
    repeat: { frequency: "daily" },
    priority: Priority.low,
  });
  const weekdays = task(8n, today, {
    repeat: { frequency: "weekdays" },
    priority: Priority.high,
  });
  const future = task(9n, "2026-01-10", { repeat: { frequency: "daily" } });
  const undated = task(10n, null, { repeat: { frequency: "daily" } });
  const tasks: readonly Task[] = Object.freeze([
    low,
    highLater,
    highEarlier,
    oldDone,
    lastDone,
    untimedDone,
    overdue,
    weekdays,
    future,
    undated,
  ]);
  for (const task of tasks) Object.freeze(task);

  const month = buildCalendarMonth(tasks, today, today);
  expect(bucket(month, "2026-01-06").open).toEqual([overdue]);
  expect(bucket(month, "2026-01-07").projected).toEqual([]);
  expect(bucket(month, today).open).toEqual([
    highEarlier,
    highLater,
    weekdays,
    low,
  ]);
  expect(bucket(month, today).completed).toEqual([
    lastDone,
    oldDone,
    untimedDone,
  ]);
  expect(bucket(month, today).projected).toEqual([]);
  expect(bucket(month, "2026-01-09").projected).toEqual([weekdays, overdue]);
  expect(bucket(month, "2026-01-10").open).toEqual([future]);
  expect(bucket(month, "2026-01-10").projected).toEqual([overdue]);
  expect(bucket(month, "2026-01-11").projected).toEqual([future, overdue]);
  expect(bucket(month, "2026-01-12").projected).toEqual([
    weekdays,
    future,
    overdue,
  ]);
  expect(bucket(month, "2026-02-01").projected).toEqual([future, overdue]);
  expect(projectedDays(month, lastDone)).toEqual([]);
  expect(projectedDays(month, undated)).toEqual([]);
  expect(month.days.flatMap((entry) => entry?.open ?? [])).toHaveLength(6);
  expect(bucket(month, "2026-01-09").projected[1]).toBe(overdue);
});

test("隔周预计跨年保留原星期和单双周，覆盖月历首格", () => {
  const date = "2026-12-21";
  const recurring = task(1n, date, { repeat: makeRepeat("biweekly", date) });
  const today = "2026-12-31";
  const january = buildCalendarMonth([recurring], "2027-01-21", today);
  const february = buildCalendarMonth([recurring], "2027-02-13", today);
  expect(projectedDays(january, recurring)).toEqual([
    "2027-01-04",
    "2027-01-18",
  ]);
  expect(february.days[0]?.day).toBe("2027-02-01");
  expect(projectedDays(february, recurring)).toEqual([
    "2027-02-01",
    "2027-02-15",
  ]);
});

test("短月和非闰年截短预计日期，后续仍按保存的月末和闰日锚点计算", () => {
  const january = "2027-01-31";
  const monthly = task(1n, january, { repeat: makeRepeat("monthly", january) });
  const monthlyAfterFebruary = task(2n, "2027-02-28", {
    repeat: monthly.repeat,
  });
  const leap = "2024-02-29";
  const yearly = task(3n, leap, { repeat: makeRepeat("yearly", leap) });
  const yearlyAfterFebruary = task(4n, "2027-02-28", { repeat: yearly.repeat });

  const february = buildCalendarMonth([monthly, yearly], "2027-02-04", january);
  expect(bucket(february, "2027-02-28").projected).toEqual([monthly, yearly]);

  const march = buildCalendarMonth(
    [monthly, monthlyAfterFebruary],
    "2027-03-01",
    january,
  );
  expect(bucket(march, "2027-03-31").projected).toEqual([
    monthly,
    monthlyAfterFebruary,
  ]);
  expect(bucket(march, "2027-03-28").projected).toEqual([]);

  const leapFebruary = buildCalendarMonth(
    [yearly, yearlyAfterFebruary],
    "2028-02-01",
    january,
  );
  expect(leapFebruary.end).toBe("2028-02-29");
  expect(bucket(leapFebruary, "2028-02-29").projected).toEqual([
    yearly,
    yearlyAfterFebruary,
  ]);
  expect(bucket(leapFebruary, "2028-02-28").projected).toEqual([]);
});

test("大量早期重复任务可以直接预计到远期可见日期", () => {
  const origin = "0001-01-01";
  const repeat = makeRepeat("daily", origin);
  const repeating = Array.from({ length: 1000 }, (_, index) =>
    task(BigInt(index), origin, {
      repeat,
      priority: index % 2 ? Priority.high : Priority.low,
    }),
  );
  const unrelated = Array.from({ length: 4000 }, (_, index) =>
    task(BigInt(index + repeating.length), "2027-01-01"),
  );
  const month = buildCalendarMonth(
    [...repeating, ...unrelated],
    "9999-12-01",
    origin,
  );

  for (const entry of month.days) {
    if (!entry) continue;
    expect(entry.open).toEqual([]);
    expect(entry.projected).toHaveLength(repeating.length);
    expect(entry.projected[0]).toBe(repeating[1]);
    expect(entry.projected.at(-1)).toBe(repeating[998]);
  }
});
