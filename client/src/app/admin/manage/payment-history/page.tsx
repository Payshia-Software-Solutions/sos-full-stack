"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BadgePercent, Banknote, CreditCard, Download, Gift } from "lucide-react";
import { PeriodPicker, usePeriod } from "@/components/admin/PeriodPicker";
import { DataTable, PageHeader, SearchSelect, StatCard, StatusBadge, type DataTableColumn, type DataTableGrouping } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { percentChange } from "@/lib/actions/admin-dashboard";
import { downloadCsv, type CsvColumn } from "@/lib/csv";
import {
  getPaymentReport, getPaymentsBetween, reportTotals, showDays,
  type BatchReport, type Payment,
} from "@/lib/payment-report";

const lkr = (amount: number | string | undefined) =>
  Number(amount || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const whole = (amount: number) => Math.round(amount).toLocaleString("en-US");
const changeText = (now: number, before: number) => {
  const change = percentChange(now, before);
  return change === null ? "-" : `${change > 0 ? "+" : ""}${change}%`;
};

const CourseName = ({ name, code }: { name: string; code: string }) => (
  <span className="md:block md:min-w-64">{name} <span className="whitespace-nowrap text-muted-foreground">{code}</span></span>
);

const BATCH_COLUMNS: DataTableColumn<BatchReport>[] = [
  { key: "course", header: "Batch", cell: (b) => <CourseName name={b.course_name} code={b.course_code} />, sortValue: (b) => b.course_name },
  { key: "payments", header: "Payments", align: "right", total: true, cell: (b) => b.payments.toLocaleString(), sortValue: (b) => b.payments },
  { key: "students", header: "Students", align: "right", cell: (b) => b.students.toLocaleString(), sortValue: (b) => b.students, optional: "hidden" },
  { key: "received", header: "Received (LKR)", align: "right", total: true, cell: (b) => <span className="font-medium">{whole(b.received)}</span>, sortValue: (b) => b.received },
  { key: "previous", header: "Period before (LKR)", align: "right", total: true, cell: (b) => whole(b.previous_received), sortValue: (b) => b.previous_received, optional: "shown" },
  { key: "change", header: "Change", align: "right", cell: (b) => changeText(b.received, b.previous_received), sortValue: (b) => percentChange(b.received, b.previous_received) ?? undefined, optional: "shown" },
  { key: "discounts", header: "Discounts (LKR)", align: "right", total: true, cell: (b) => whole(b.discounts), sortValue: (b) => b.discounts, optional: "hidden" },
  { key: "free", header: "Free cards (LKR)", align: "right", total: true, cell: (b) => whole(b.free_amount), sortValue: (b) => b.free_amount, optional: "hidden" },
  { key: "enrolled", header: "Enrolled", align: "right", cell: (b) => b.enrolled.toLocaleString(), sortValue: (b) => b.enrolled, optional: "hidden" },
  { key: "owing", header: "With balance due", align: "right", cell: (b) => `${b.owing_students.toLocaleString()} of ${b.enrolled.toLocaleString()}`, sortValue: (b) => b.owing_students, optional: "shown" },
  { key: "owed", header: "Balance due (LKR)", align: "right", total: true, cell: (b) => whole(b.owed), sortValue: (b) => b.owed, optional: "shown" },
];

const PAYMENT_COLUMNS: DataTableColumn<Payment>[] = [
  { key: "receipt", header: "Receipt", cell: (p) => <span className="font-medium">{p.receipt_number}</span>, sortValue: (p) => p.receipt_number },
  { key: "student", header: "Student", cell: (p) => p.student_id, sortValue: (p) => p.student_id },
  { key: "course", header: "Batch", cell: (p) => <CourseName name={p.course_name} code={p.course_code} />, sortValue: (p) => p.course_name },
  { key: "amount", header: "Amount (LKR)", align: "right", total: true, cell: (p) => lkr(p.paid_amount), sortValue: (p) => Number(p.paid_amount || 0) },
  { key: "discount", header: "Discount (LKR)", align: "right", total: true, cell: (p) => lkr(p.discount_amount), sortValue: (p) => Number(p.discount_amount || 0), optional: "hidden" },
  { key: "status", header: "Status", cell: (p) => <StatusBadge status={p.payment_status} />, sortValue: (p) => p.payment_status },
  { key: "method", header: "Method", cell: (p) => p.payment_type, sortValue: (p) => p.payment_type, optional: "shown" },
  { key: "date", header: "Paid on", cell: (p) => <span className="whitespace-nowrap">{p.paid_date?.slice(0, 10) || "-"}</span>, sortValue: (p) => p.paid_date, optional: "shown" },
  { key: "by", header: "Processed by", cell: (p) => p.created_by || "-", sortValue: (p) => p.created_by, optional: "hidden" },
];

const GROUPINGS: DataTableGrouping<Payment>[] = [
  { key: "course", label: "Batch", value: (p) => `${p.course_name} (${p.course_code})` },
  { key: "month", label: "Month", value: (p) => p.paid_date?.slice(0, 7) },
  { key: "day", label: "Day", value: (p) => p.paid_date?.slice(0, 10) },
  { key: "method", label: "Method", value: (p) => p.payment_type },
  { key: "status", label: "Status", value: (p) => p.payment_status },
  { key: "by", label: "Processed by", value: (p) => p.created_by },
];

const BATCH_CSV: CsvColumn<BatchReport>[] = [
  ["Batch", (b) => b.course_name],
  ["Course Code", (b) => b.course_code],
  ["Payments", (b) => b.payments],
  ["Students", (b) => b.students],
  ["Received (LKR)", (b) => b.received],
  ["Period Before (LKR)", (b) => b.previous_received],
  ["Discounts (LKR)", (b) => b.discounts],
  ["Free Cards", (b) => b.free_cards],
  ["Free Cards (LKR)", (b) => b.free_amount],
  ["Enrolled", (b) => b.enrolled],
  ["Students With Balance Due", (b) => b.owing_students],
  ["Balance Due (LKR)", (b) => b.owed],
];

const PAYMENT_CSV: CsvColumn<Payment>[] = [
  ["Receipt No", (p) => p.receipt_number],
  ["Student ID", (p) => p.student_id],
  ["Batch", (p) => p.course_name],
  ["Course Code", (p) => p.course_code],
  ["Amount (LKR)", (p) => p.paid_amount],
  ["Discount (LKR)", (p) => p.discount_amount],
  ["Status", (p) => p.payment_status],
  ["Method", (p) => p.payment_type],
  ["Paid Date", (p) => p.paid_date],
  ["Processed By", (p) => p.created_by],
];

export default function PaymentHistoryPage() {
  const { period, picker } = usePeriod();
  const [course, setCourse] = useState("all");
  const [view, setView] = useState("batches");

  const days = period ? [period.from, period.to, period.previousFrom, period.previousTo] : [];

  const report = useQuery({
    queryKey: ["paymentReport", ...days],
    queryFn: () => getPaymentReport(period!),
    enabled: period !== null,
    staleTime: 60_000,
  });
  const payments = useQuery({
    queryKey: ["payments", period?.from, period?.to],
    queryFn: () => getPaymentsBetween(period!),
    enabled: period !== null && view === "payments",
    staleTime: 60_000,
  });

  const batches = useMemo(() => report.data?.filter((b) => course === "all" || b.course_code === course), [report.data, course]);
  const rows = useMemo(() => payments.data?.filter((p) => course === "all" || p.course_code === course), [payments.data, course]);
  const courseOptions = useMemo(() => [
    { value: "all", label: "All batches" },
    ...(report.data ?? []).map((b) => ({ value: b.course_code, label: b.course_name, note: b.course_code })),
  ], [report.data]);

  const totals = batches && reportTotals(batches);
  const show = (value: string | undefined) => value ?? "-";
  const loading = report.isLoading;
  const fileName = (kind: string) => `${kind}_${period?.from}_to_${period?.to}${course === "all" ? "" : `_${course}`}.csv`;
  const change = totals && percentChange(totals.received, totals.previous_received);

  return (
    <div className="space-y-6 p-4 pb-20 md:p-8">
      <PageHeader title="Payment History" description={period ? `Course payments, ${showDays(period.from, period.to)}.` : "Choose a first day and a last day."} />

      <div className="flex flex-wrap items-center gap-2">
        <PeriodPicker {...picker} />
        <SearchSelect label="Batch" className="w-full sm:w-96" value={course} onChange={setCourse} options={courseOptions}
          searchPlaceholder="Search name or code" emptyText={report.isLoading ? "Loading batches" : "No payments for this batch in this period."} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Received (LKR)" icon={Banknote} loading={loading} value={show(totals && whole(totals.received))}
          note={!totals || !period ? loading : change === null
            ? `Nothing received ${showDays(period.previousFrom, period.previousTo)}`
            : `${changeText(totals.received, totals.previous_received)} from ${whole(totals.previous_received)}, ${showDays(period.previousFrom, period.previousTo)}`} />
        <StatCard label="Payments" icon={CreditCard} loading={loading} value={show(totals?.payments.toLocaleString())}
          note={totals ? totals.payments > 0 && `Average LKR ${whole(totals.received / totals.payments)}` : loading} />
        <StatCard label="Discounts (LKR)" icon={BadgePercent} loading={loading} value={show(totals && whole(totals.discounts))} note={totals ? "Given with these payments" : loading} />
        <StatCard label="Free cards (LKR)" icon={Gift} loading={loading} value={show(totals && whole(totals.free_amount))}
          note={totals ? `${totals.free_cards.toLocaleString()} ${totals.free_cards === 1 ? "card" : "cards"}, not counted as received` : loading} />
      </div>

      <Tabs value={view} onValueChange={setView}>
        <TabsList>
          <TabsTrigger value="batches">By batch</TabsTrigger>
          <TabsTrigger value="payments">All payments</TabsTrigger>
        </TabsList>
        <TabsContent value="batches" className="mt-4">
          <DataTable
            key={`${days} ${course}`}
            rows={period ? batches : []}
            columns={BATCH_COLUMNS}
            getRowId={(b) => b.course_code}
            rowAction={(b) => () => { setCourse(b.course_code); setView("payments"); }}
            saveColumnsAs="payment-report"
            loading={loading}
            error={report.error?.message}
            onRetry={report.refetch}
            searchText={(b) => `${b.course_name} ${b.course_code}`}
            searchPlaceholder="Search by batch"
            toolbar={(matching) => (
              <Button variant="ghost" size="sm" className="h-9" disabled={matching.length === 0} onClick={() => downloadCsv(fileName("payment_report"), BATCH_CSV, matching)}>
                <Download className="mr-2 h-4 w-4" />Export
              </Button>
            )}
            emptyTitle="No payments"
            emptyDescription="Nothing was paid in this period."
          />
        </TabsContent>
        <TabsContent value="payments" className="mt-4">
          <DataTable
            key={`${days} ${course}`}
            rows={period ? rows : []}
            columns={PAYMENT_COLUMNS}
            getRowId={(p) => String(p.id)}
            saveColumnsAs="payment-history"
            loading={payments.isLoading}
            error={payments.error?.message}
            onRetry={payments.refetch}
            searchText={(p) => `${p.student_id} ${p.receipt_number} ${p.course_name} ${p.course_code}`}
            searchPlaceholder="Search by student, receipt or batch"
            groupings={GROUPINGS}
            toolbar={(matching) => (
              <Button variant="ghost" size="sm" className="h-9" disabled={matching.length === 0} onClick={() => downloadCsv(fileName("payments"), PAYMENT_CSV, matching)}>
                <Download className="mr-2 h-4 w-4" />Export
              </Button>
            )}
            emptyTitle="No payments"
            emptyDescription="Nothing was paid in this period."
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
