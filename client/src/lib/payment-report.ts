import { addDays, differenceInCalendarDays, endOfMonth, format, parseISO, startOfMonth, startOfYear, subMonths, subYears } from "date-fns";
import { LMS_API_URL } from "@/lib/config";

export const PERIODS = [
  { value: "this-month", label: "This month" },
  { value: "last-month", label: "Last month" },
  { value: "last-3-months", label: "Last 3 months" },
  { value: "this-year", label: "This year" },
  { value: "last-year", label: "Last year" },
] as const;
export type PeriodKey = (typeof PERIODS)[number]["value"];

/** Days as "2026-12-31", with the earlier days they are compared with. */
export type Period = { from: string; to: string; previousFrom: string; previousTo: string };

const day = (date: Date) => format(date, "yyyy-MM-dd");

/** A period that is not over is compared with the same days of the period before. */
export const periodOf = (key: PeriodKey, today = new Date()): Period => {
  const month = startOfMonth(today);
  const year = startOfYear(today);
  const lastMonth = subMonths(month, 1);
  const lastYear = subYears(year, 1);
  const days = (from: Date, to: Date, previousFrom: Date, previousTo: Date) =>
    ({ from: day(from), to: day(to), previousFrom: day(previousFrom), previousTo: day(previousTo) });

  switch (key) {
    case "this-month": return days(month, today, lastMonth, subMonths(today, 1));
    case "last-month": return days(lastMonth, endOfMonth(lastMonth), subMonths(month, 2), endOfMonth(subMonths(month, 2)));
    case "last-3-months": return days(subMonths(month, 2), today, subMonths(month, 5), subMonths(today, 3));
    case "this-year": return days(year, today, lastYear, subYears(today, 1));
    case "last-year": return days(lastYear, addDays(year, -1), subYears(year, 2), addDays(lastYear, -1));
  }
};

/** Any days, compared with as many days just before them. Null while a day is missing or they are in the wrong order. */
export const customPeriod = (from: string, to: string): Period | null => {
  // While a year is typed, the field gives years such as 0002
  if (!from || !to || from > to || from < "2000") return null;
  const start = parseISO(from);
  const length = differenceInCalendarDays(parseISO(to), start) + 1;
  return { from, to, previousFrom: day(addDays(start, -length)), previousTo: day(addDays(start, -1)) };
};

export const showDays = (from: string, to: string) => `${format(parseISO(from), "d MMM yyyy")} to ${format(parseISO(to), "d MMM yyyy")}`;

export type BatchReport = {
  course_code: string;
  course_name: string;
  payments: number;
  students: number;
  /** Money, without free cards */
  received: number;
  discounts: number;
  free_cards: number;
  free_amount: number;
  previous_received: number;
  enrolled: number;
  /** Today, for the whole batch */
  owing_students: number;
  owed: number;
};

export type Payment = {
  id: string;
  receipt_number: string;
  course_code: string;
  course_name: string;
  student_id: string;
  paid_amount: string;
  discount_amount: string;
  payment_status: string;
  payment_type: string;
  paid_date: string;
  created_by: string;
};

const TOTALS = ["payments", "received", "discounts", "free_cards", "free_amount", "previous_received", "owed", "owing_students"] as const;

export const reportTotals = (rows: BatchReport[]) =>
  Object.fromEntries(TOTALS.map((key) => [key, rows.reduce((sum, row) => sum + row[key], 0)])) as Record<(typeof TOTALS)[number], number>;

const getJson = async <T>(path: string): Promise<T> => {
  const response = await fetch(`${LMS_API_URL}${path}`);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || "The payments did not load.");
  }
  return response.json();
};

export const getPaymentReport = ({ from, to, previousFrom, previousTo }: Period) =>
  getJson<BatchReport[]>(`/student-payments-new/report/?${new URLSearchParams({ from, to, previous_from: previousFrom, previous_to: previousTo })}`);

export const getPaymentsBetween = ({ from, to }: Period) =>
  getJson<Payment[]>(`/student-payments-new/?${new URLSearchParams({ from, to })}`);
