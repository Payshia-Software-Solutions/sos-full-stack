import { format, parseISO } from "date-fns";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { StaffAction, StaffPage, StaffSummary } from "@/lib/actions/staff-activity";
import { showDays } from "@/lib/payment-report";

export const ACTION_NAMES: Record<StaffAction["action"], string> = {
  activation: "Account activation",
  winpharma_grading: "WinPharma grading",
  payment: "Payment",
  payment_slip: "Payment slip",
  delivery_order: "Delivery order",
  certificate_order: "Certificate order",
  pay_rate: "Pay rate",
  payout: "Staff payout",
};

export const UNPAID = [
  ["payments", "Payments"],
  ["payment_slips", "Payment slips"],
  ["delivery_orders", "Delivery orders"],
  ["certificate_orders", "Certificate orders"],
] as const;

const PAID_WORK: StaffAction["action"][] = ["activation", "winpharma_grading"];

export const lkr = (amount: number) => amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** "-" when there is no amount, such as a month without a rate */
export const lkrOrDash = (amount: number | null) => (amount === null ? "-" : lkr(amount));
export const minute = (time: string) => time.slice(0, 16);
export const monthName = (month: string) => format(parseISO(`${month}-01`), "MMMM yyyy");

export const resultOf = (row: StaffAction) => {
  if (row.status === "refused") return "Not saved";
  if (row.status !== "done") return "Needs a check";
  if (!PAID_WORK.includes(row.action)) return "Done";
  return row.paid ? "Counted for payment" : "Not counted";
};

type Cell = string | number;
type Days = { from: string; to: string };

export const csvOf = (lines: Cell[][]) => {
  // Excel runs a cell that starts with one of these signs as a formula
  const safe = (value: Cell) => (typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value));
  return lines.map((line) => line.map((value) => `"${safe(value).replace(/"/g, '""')}"`).join(",")).join("\r\n");
};

export const saveCsv = (lines: Cell[][], name: string) => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([`\uFEFF${csvOf(lines)}`], { type: "text/csv;charset=utf-8" }));
  link.download = `${name}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
};

const amountCell = (amount: number | null): Cell => (amount === null ? "" : Number(amount.toFixed(2)));

export const summaryLines = (rows: StaffSummary[]): Cell[][] => [
  ["Staff member", "Username", "Activations", "WinPharma completed", "WinPharma try again (not paid)", ...UNPAID.map(([, header]) => `${header} (not paid)`), "Needs a check", "Payable (LKR)", "Paid (LKR)", "Balance (LKR)", "Paid work without a rate"],
  ...rows.map((row) => [row.staff_name, row.username, row.activations, row.winpharma_completed, row.winpharma_try_again, ...UNPAID.map(([key]) => row[key]), row.needs_check, amountCell(row.payable), amountCell(row.paid), amountCell(row.balance), row.no_rate]),
];

export const reportName = ({ staff }: StaffPage, { from, to }: Days) => `staff-report_${staff.username || "no-login"}_${from}_${to}`;

/** One staff user: the counts, the pay of each month, the payouts, and every action. */
export const reportLines = ({ staff, months, payouts }: StaffPage, actions: StaffAction[], { from, to }: Days): Cell[][] => [
  ["Staff member", staff.staff_name],
  ["Username", staff.username],
  ["Days", showDays(from, to)],
  ["Activations", staff.activations],
  ["WinPharma completed", staff.winpharma_completed],
  ["WinPharma try again (not paid)", staff.winpharma_try_again],
  ...UNPAID.map(([key, header]) => [`${header} (not paid)`, staff[key]]),
  ["Needs a check", staff.needs_check],
  ["Payable (LKR)", amountCell(staff.payable)],
  ["Paid work without a rate", staff.no_rate],
  [],
  ["Pay by month (whole months)"],
  ["Month", "Activations", "Rate", "WinPharma completed", "Rate", "Payable (LKR)", "Paid (LKR)", "Balance (LKR)"],
  ...months.map((row) => [row.month, row.activations, amountCell(row.activation_rate), row.winpharma_completed, amountCell(row.winpharma_rate), amountCell(row.payable), amountCell(row.paid), amountCell(row.balance)]),
  [],
  ["Payouts"],
  ["Paid on", "For month", "Method", "Note", "Amount (LKR)", "Recorded by", "Cancelled by"],
  ...payouts.map((row) => [row.paid_date, row.month, row.method, row.note, amountCell(row.amount), row.created_by, row.cancelled_by ?? ""]),
  [],
  ["Work"],
  ["Time", "Work", "Student", "Before", "After", "Details", "Record", "Result", "LKR"],
  ...actions.map((row) => [row.created_at, ACTION_NAMES[row.action] ?? row.action, row.student, row.old_value, row.new_value, row.detail, row.record_id, resultOf(row), amountCell(row.amount)]),
];

/** The PDF font has only Latin letters. Others would print as wrong signs. */
const latin = (text: string) => (/^[\x20-\x7e\xa0-\xff]*$/.test(text) ? text : "(not in Latin letters, see the page)");

const TEAL: [number, number, number] = [15, 118, 110];
const MARGIN = 14;

/** A4 for printing and signing. Cancelled payouts are left out. actions adds the list of all work on new pages. */
export const staffPdf = ({ staff, months, payouts }: StaffPage, { from, to }: Days, actions?: StaffAction[]): jsPDF => {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const [width, height] = [doc.internal.pageSize.getWidth(), doc.internal.pageSize.getHeight()];
  let y = 18;
  const text = (value: string, size: number, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size).text(value, MARGIN, y);
  };
  const table = (title: string, head: string[], body: Cell[][], right: number[], foot?: Cell[]) => {
    // Keeps a title together with the first rows of its table
    if (y > height - 45) {
      doc.addPage();
      y = 18;
    }
    text(title, 12, true);
    autoTable(doc, {
      startY: y + 3,
      head: [head],
      body: body.length ? body : [[{ content: "None", colSpan: head.length }]],
      foot: foot && body.length ? [foot] : undefined,
      showFoot: "lastPage",
      styles: { fontSize: 9, cellPadding: 1.8 },
      headStyles: { fillColor: TEAL },
      footStyles: { fillColor: [241, 245, 249], textColor: 20 },
      margin: { left: MARGIN, right: MARGIN, bottom: 16 },
      didParseCell: ({ cell, column }) => {
        if (right.includes(column.index) && body.length) cell.styles.halign = "right";
      },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 11;
  };
  const sum = (values: number[]) => lkr(values.reduce((total, value) => total + value, 0));

  text("Ceylon Pharma College", 11);
  y += 8;
  text("Staff work and pay report", 17, true);
  y += 8;
  text(`Staff member: ${latin(staff.staff_name)}${staff.username && ` (${staff.username})`}`, 11);
  y += 6;
  text(`Days: ${showDays(from, to)}`, 11);
  y += 12;

  table("Pay by month (LKR, whole months)",
    ["Month", "Activations", "Rate", "WinPharma completed", "Rate", "Payable", "Paid", "Balance"],
    months.map((row) => [monthName(row.month), row.activations.toLocaleString(), lkrOrDash(row.activation_rate), row.winpharma_completed.toLocaleString(), lkrOrDash(row.winpharma_rate), lkr(row.payable), lkr(row.paid), lkr(row.balance)]),
    [1, 2, 3, 4, 5, 6, 7],
    ["Total", months.reduce((n, row) => n + row.activations, 0).toLocaleString(), "", months.reduce((n, row) => n + row.winpharma_completed, 0).toLocaleString(), "", sum(months.map((row) => row.payable)), sum(months.map((row) => row.paid)), sum(months.map((row) => row.balance))]);

  const paid = payouts.filter((row) => !row.cancelled_at);
  table("Payouts (LKR)", ["Paid on", "For month", "Method", "Note", "Recorded by", "Amount"],
    paid.map((row) => [row.paid_date, monthName(row.month), row.method, latin(row.note) || "-", row.created_by, lkr(row.amount)]), [5],
    ["Total", "", "", "", "", sum(paid.map((row) => row.amount))]);

  table("Other work in these days (not paid)", ["Work", "Count"],
    [["WinPharma try again", staff.winpharma_try_again.toLocaleString()], ...UNPAID.map(([key, header]) => [header, staff[key].toLocaleString()])], [1]);

  if (y > height - 35) {
    doc.addPage();
    y = 18;
  }
  y += 14;
  doc.setDrawColor(120);
  doc.setFont("helvetica", "normal").setFontSize(9);
  [["Prepared by", MARGIN], ["Received by (staff member)", 82], ["Date", 150]].forEach(([label, x]) => {
    doc.line(Number(x), y, Number(x) + 46, y);
    doc.text(String(label), Number(x), y + 5);
  });

  if (actions) {
    doc.addPage();
    y = 18;
    table(`Work (${actions.length.toLocaleString()})`, ["Time", "Work", "Student", "Change", "Details", "Result", "LKR"],
      actions.map((row) => [minute(row.created_at), ACTION_NAMES[row.action] ?? row.action, latin(row.student), latin(row.new_value), latin(row.detail) || "-", resultOf(row), lkrOrDash(row.amount)]), [6]);
  }

  const pages = doc.getNumberOfPages();
  const made = `Made on ${format(new Date(), "yyyy-MM-dd HH:mm")}`;
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal").setFontSize(8);
    doc.text(made, MARGIN, height - 8);
    doc.text(`Page ${page} of ${pages}`, width - MARGIN, height - 8, { align: "right" });
  }
  return doc;
};
