import { ADMIN_TOKEN_KEY } from "@/lib/actions/ai";
import { LMS_API_URL } from "@/lib/config";

export type StaffSummary = {
  user_id: string;
  username: string;
  staff_name: string;
  /** Paid: one per registration */
  activations: number;
  /** Paid: the first "Completed" of each submission */
  winpharma_completed: number;
  /** Not paid */
  winpharma_try_again: number;
  /** Not paid: added, changed or deleted */
  payments: number;
  payment_slips: number;
  delivery_orders: number;
  certificate_orders: number;
  /** Actions that started but may not have finished */
  needs_check: number;
  /** LKR, with the rate of each month */
  payable: number;
  /** Paid work without a rate, so it is not in payable */
  no_rate: number;
  /** LKR paid and left. Null when the days are not whole months, because a payout is for a month */
  paid: number | null;
  balance: number | null;
  /** Empty when there was no work in these days */
  last_activity: string;
};

export type StaffAction = {
  id: string;
  action: "activation" | "winpharma_grading" | "payment" | "payment_slip" | "delivery_order" | "certificate_order" | "pay_rate" | "payout";
  record_id: string;
  student: string;
  old_value: string;
  new_value: string;
  detail: string;
  /** refused: nothing was changed */
  status: "started" | "done" | "failed" | "refused";
  paid: boolean;
  /** LKR, null when it is not paid or has no rate */
  amount: number | null;
  created_at: string;
};

export type PaidWork = "activation" | "winpharma_grading";
/** null: no rate of their own */
export type Rates = Record<PaidWork, number | null>;
export type PayRates = { month: string; everyone: Rates; staff: { user_id: string; username: string; staff_name: string; rates: Rates }[] };
/** user_id "0" is everyone */
export type RateChange = { user_id: string; action: PaidWork; rate: number | null };

/** The pay of one whole month, in LKR. A rate is null when none was set. */
export type StaffMonth = {
  month: string;
  activations: number;
  activation_rate: number | null;
  winpharma_completed: number;
  winpharma_rate: number | null;
  payable: number;
  no_rate: number;
  paid: number;
  /** Below 0 when too much was paid */
  balance: number;
};

export const PAYOUT_METHODS = ["Cash", "Bank transfer", "Cheque", "Other"] as const;
export type PayoutMethod = (typeof PAYOUT_METHODS)[number];
export type NewPayout = { month: string; amount: number; paid_date: string; method: PayoutMethod; note: string };
export type StaffPayout = NewPayout & {
  id: string;
  /** Payable for the month when this was recorded */
  payable: number;
  created_by: string;
  created_at: string;
  cancelled_by: string | null;
  cancelled_at: string | null;
};

export type StaffPage = { staff: StaffSummary; months: StaffMonth[]; payouts: StaffPayout[] };

/** Proves to the API which staff user is logged in. */
export const staffHeaders = (): Record<string, string> => ({ "X-Admin-Token": localStorage.getItem(ADMIN_TOKEN_KEY) ?? "" });

const answer = async <T>(response: Response, problem: string): Promise<T> => {
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) throw new Error(body?.error || problem);
  return body;
};

const request = async <T>(path: string, from: string, to: string, more?: Record<string, string>): Promise<T> => {
  const response = await fetch(`${LMS_API_URL}/staff-activity/${path}?${new URLSearchParams({ from, to, ...more })}`, { cache: "no-store", headers: staffHeaders() });
  return answer(response, "The staff activity did not load. Try again.");
};

export const getPayRates = async (month: string) =>
  answer<PayRates>(await fetch(`${LMS_API_URL}/staff-activity/pay-rates/?month=${month}`, { cache: "no-store", headers: staffHeaders() }), "The rates did not load. Try again.");

export const savePayRates = async (month: string, rates: RateChange[]) =>
  answer<PayRates>(await fetch(`${LMS_API_URL}/staff-activity/pay-rates/`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...staffHeaders() },
    body: JSON.stringify({ month, rates }),
  }), "The rates were not saved. Try again.");

export const getStaffSummary = (from: string, to: string) => request<StaffSummary[]>("", from, to);

/** The page shows the newest 5,000; report gives all of them. */
export const getStaffActions = (userId: string, from: string, to: string, report = false) =>
  request<{ total: number; rows: StaffAction[] }>(`${encodeURIComponent(userId)}/`, from, to, report ? { report: "1" } : undefined);

/** The counts of the days, and the pay and the payouts of the months that these days touch. */
export const getStaffPage = (userId: string, from: string, to: string) => request<StaffPage>(`${encodeURIComponent(userId)}/pay/`, from, to);

const post = async (path: string, body: unknown, problem: string) =>
  answer<{ saved: true }>(await fetch(`${LMS_API_URL}/staff-activity/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...staffHeaders() },
    body: JSON.stringify(body),
  }), problem);

export const savePayout = (userId: string, payout: NewPayout) =>
  post(`${encodeURIComponent(userId)}/payouts/`, payout, "The payout may not be saved. Look at the list before you try again.");

export const cancelPayout = (id: string) => post(`payouts/${encodeURIComponent(id)}/cancel/`, {}, "The payout was not cancelled. Try again.");
