import { describe, expect, it } from "vitest";
import type { StaffAction, StaffPage } from "./actions/staff-activity";
import { csvOf, reportLines, staffPdf, summaryLines } from "./staff-report";

const page: StaffPage = {
  staff: {
    user_id: "2", username: "B", staff_name: "Admin 03", activations: 2, winpharma_completed: 3, winpharma_try_again: 1, payments: 4, payment_slips: 0,
    delivery_orders: 0, certificate_orders: 0, needs_check: 0, payable: 107.5, no_rate: 0, paid: 100, balance: 7.5, last_activity: "",
  },
  months: [{ month: "2026-12", activations: 2, activation_rate: 50, winpharma_completed: 3, winpharma_rate: 2.5, payable: 107.5, no_rate: 0, paid: 100, balance: 7.5 }],
  payouts: [
    { id: "2", month: "2026-12", amount: 100, paid_date: "2026-12-20", method: "Cash", note: "ගෙව්වා", payable: 107.5, created_by: "Admin", created_at: "2026-12-20 10:00:00", cancelled_by: null, cancelled_at: null },
    { id: "1", month: "2026-12", amount: 90.25, paid_date: "2026-12-19", method: "Cheque", note: "", payable: 107.5, created_by: "Admin", created_at: "2026-12-19 10:00:00", cancelled_by: "Admin", cancelled_at: "2026-12-19 11:00:00" },
  ],
};
const days = { from: "2026-12-01", to: "2026-12-31" };
const action: StaffAction = { id: "1", action: "activation", record_id: "7", student: "PA36369", old_value: "", new_value: "Approved", detail: "=HYPERLINK(1)", status: "done", paid: true, amount: 50, created_at: "2026-12-06 08:00:00" };

const textOf = (pdf: ReturnType<typeof staffPdf>) => pdf.output();

describe("staff report", () => {
  it("has the months, the payouts and the work in the file for Excel", () => {
    const lines = reportLines(page, [action], days);
    expect(lines).toContainEqual(["2026-12", 2, 50, 3, 2.5, 107.5, 100, 7.5]);
    expect(lines).toContainEqual(["2026-12-19", "2026-12", "Cheque", "", 90.25, "Admin", "Admin"]);
    expect(csvOf(lines)).toContain(`"'=HYPERLINK(1)"`);
  });

  it("keeps an amount below 0 as a number", () => {
    expect(csvOf(summaryLines([{ ...page.staff, balance: -5 }]))).toContain(`"-5"`);
    expect(csvOf(summaryLines([{ ...page.staff, paid: null, balance: null }]))).toContain(`"107.5","","","0"`);
  });

  it("prints the pay without cancelled payouts, and the work only when asked", () => {
    const short = textOf(staffPdf(page, days));
    for (const text of ["Admin 03", "December 2026", "107.50", "100.00", "7.50", "Received by"]) expect(short).toContain(text);
    expect(short).not.toContain("90.25");
    expect(short).not.toContain("PA36369");
    expect(textOf(staffPdf(page, days, [action]))).toContain("PA36369");
  });

  it("adds pages for a lot of work", () => {
    expect(staffPdf(page, days, Array.from({ length: 200 }, () => action)).getNumberOfPages()).toBeGreaterThan(4);
  });
});
