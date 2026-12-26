import { endOfMonth, format, startOfMonth, subMonths } from "date-fns";

/** Days as yyyy-MM-dd, both included. An empty one has no limit. */
export type DateRange = { from: string; to: string };
export type Period = "all" | "this_month" | "last_month" | "custom";

const day = (date: Date) => format(date, "yyyy-MM-dd");
const monthOf = (date: Date): DateRange => ({ from: day(startOfMonth(date)), to: day(endOfMonth(date)) });

export const rangeOf = (period: Exclude<Period, "custom">, now: Date): DateRange =>
  period === "all" ? { from: "", to: "" } : monthOf(period === "this_month" ? now : subMonths(startOfMonth(now), 1));

export const periodOf = ({ from, to }: DateRange, now: Date): Period =>
  (["all", "this_month", "last_month"] as const).find((period) => {
    const range = rangeOf(period, now);
    return range.from === from && range.to === to;
  }) ?? "custom";
