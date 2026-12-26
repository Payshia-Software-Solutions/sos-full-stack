import { describe, expect, it } from "vitest";
import { customPeriod, periodOf, reportTotals, type BatchReport } from "./payment-report";

const list = (period: ReturnType<typeof customPeriod>) => period && [period.from, period.to, period.previousFrom, period.previousTo];

describe("periodOf", () => {
  const today = new Date(2026, 11, 27, 20);
  it("compares the same days of the period before", () => {
    expect(list(periodOf("this-month", today))).toEqual(["2026-12-01", "2026-12-27", "2026-11-01", "2026-11-27"]);
    expect(list(periodOf("last-month", today))).toEqual(["2026-11-01", "2026-11-30", "2026-10-01", "2026-10-31"]);
    expect(list(periodOf("last-3-months", today))).toEqual(["2026-10-01", "2026-12-27", "2026-07-01", "2026-09-27"]);
    expect(list(periodOf("this-year", today))).toEqual(["2026-01-01", "2026-12-27", "2025-01-01", "2025-12-27"]);
    expect(list(periodOf("last-year", today))).toEqual(["2025-01-01", "2025-12-31", "2024-01-01", "2024-12-31"]);
  });
  it("stays inside a shorter month", () => {
    expect(periodOf("this-month", new Date(2027, 2, 31)).previousTo).toBe("2027-02-28");
  });
});

describe("customPeriod", () => {
  it("compares with as many days just before", () => {
    expect(list(customPeriod("2026-12-10", "2026-12-16"))).toEqual(["2026-12-10", "2026-12-16", "2026-12-03", "2026-12-09"]);
    expect(customPeriod("2026-12-16", "2026-12-10")).toBeNull();
    expect(customPeriod("", "2026-12-10")).toBeNull();
    expect(customPeriod("0002-12-01", "2026-12-10")).toBeNull();
  });
});

it("adds up the batches", () => {
  const row = { payments: 2, received: 100, discounts: 5, free_cards: 1, free_amount: 10, previous_received: 50, owed: 7, owing_students: 1 } as BatchReport;
  expect(reportTotals([row, row])).toMatchObject({ payments: 4, received: 200, owed: 14 });
  expect(reportTotals([]).received).toBe(0);
});
