"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { subDays } from "date-fns";
import { AlertCircle, BadgeCheck, CircleDollarSign, Download, Users } from "lucide-react";
import { DataTable, PageHeader, StatCard, StatusBadge, type DataTableColumn, type DataTableGrouping } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LMS_API_URL } from "@/lib/config";
import { downloadCsv, type CsvColumn } from "@/lib/csv";

type PaymentStats = { total_enrollments: number; total_expected: number; total_paid: number; total_due: number };

type Payment = {
  id: string;
  receipt_number: string;
  course_code: string;
  student_id: string;
  paid_amount: string;
  discount_amount: string;
  payment_status: string;
  payment_type: string;
  paid_date: string;
  created_by: string;
};

const getJson = async (path: string, failure: string) => {
  const response = await fetch(`${LMS_API_URL}${path}`);
  if (!response.ok) throw new Error(failure);
  return response.json();
};

const lkr = (amount: number | string | undefined) =>
  Number(amount || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const COLUMNS: DataTableColumn<Payment>[] = [
  { key: "receipt", header: "Receipt", cell: (p) => <span className="font-medium">{p.receipt_number}</span>, sortValue: (p) => p.receipt_number },
  { key: "student", header: "Student", cell: (p) => p.student_id, sortValue: (p) => p.student_id },
  { key: "course", header: "Course", cell: (p) => p.course_code, sortValue: (p) => p.course_code },
  { key: "amount", header: "Amount (LKR)", align: "right", total: true, cell: (p) => lkr(p.paid_amount), sortValue: (p) => Number(p.paid_amount || 0) },
  { key: "discount", header: "Discount (LKR)", align: "right", total: true, cell: (p) => lkr(p.discount_amount), sortValue: (p) => Number(p.discount_amount || 0), optional: "hidden" },
  { key: "status", header: "Status", cell: (p) => <StatusBadge status={p.payment_status} />, sortValue: (p) => p.payment_status },
  { key: "method", header: "Method", cell: (p) => p.payment_type, sortValue: (p) => p.payment_type, optional: "shown" },
  { key: "date", header: "Paid on", cell: (p) => <span className="whitespace-nowrap">{p.paid_date?.slice(0, 10) || "-"}</span>, sortValue: (p) => p.paid_date, optional: "shown" },
  { key: "by", header: "Processed by", cell: (p) => p.created_by || "-", sortValue: (p) => p.created_by, optional: "hidden" },
];

const GROUPINGS: DataTableGrouping<Payment>[] = [
  { key: "course", label: "Course", value: (p) => p.course_code },
  { key: "month", label: "Month", value: (p) => p.paid_date?.slice(0, 7) },
  { key: "method", label: "Method", value: (p) => p.payment_type },
  { key: "status", label: "Status", value: (p) => p.payment_status },
  { key: "by", label: "Processed by", value: (p) => p.created_by },
];

const CSV_COLUMNS: CsvColumn<Payment>[] = [
  ["Receipt No", (p) => p.receipt_number || "N/A"],
  ["Student ID", (p) => p.student_id || "N/A"],
  ["Course Code", (p) => p.course_code || "N/A"],
  ["Amount (LKR)", (p) => p.paid_amount || "0"],
  ["Discount (LKR)", (p) => p.discount_amount || "0"],
  ["Status", (p) => p.payment_status || "N/A"],
  ["Method", (p) => p.payment_type || "N/A"],
  ["Paid Date", (p) => p.paid_date || "N/A"],
  ["Processed By", (p) => p.created_by || "N/A"],
];

export default function PaymentHistoryPage() {
  const [course, setCourse] = useState("all");
  const [days, setDays] = useState("all");

  const payments = useQuery<Payment[]>({
    queryKey: ["paymentHistory"],
    queryFn: async () => {
      const data = await getJson("/student-payments-new/", "Failed to fetch payments");
      return Array.isArray(data) ? data : [];
    },
  });
  const stats = useQuery<PaymentStats>({
    queryKey: ["paymentHistoryStats", course],
    queryFn: () => getJson(`/student-payments-new/stats${course === "all" ? "" : `?course_code=${encodeURIComponent(course)}`}`, "Failed to fetch stats"),
  });

  const courses = useMemo(() => [...new Set(payments.data?.map((p) => p.course_code).filter(Boolean))].sort(), [payments.data]);
  const newestFirst = useMemo(
    () => payments.data && [...payments.data].sort((a, b) => (b.paid_date ?? "").localeCompare(a.paid_date ?? "")),
    [payments.data]
  );
  const rows = useMemo(() => {
    const since = days === "all" ? null : subDays(new Date(), Number(days)).getTime();
    return newestFirst?.filter((p) =>
      (course === "all" || p.course_code === course)
      && (since === null || !p.paid_date || new Date(p.paid_date).getTime() >= since));
  }, [newestFirst, course, days]);

  const stat = (value: string | undefined) => (stats.isError ? "-" : value ?? "-");

  return (
    <div className="space-y-8 p-4 pb-20 md:p-8">
      <PageHeader title="Payment History" description="Every payment of every student. The numbers below follow the course that you pick, not the dates." />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Enrollments" value={stat(stats.data && Number(stats.data.total_enrollments || 0).toLocaleString())} icon={Users} loading={stats.isPending} />
        <StatCard label="Expected (LKR)" value={stat(stats.data && lkr(stats.data.total_expected))} icon={CircleDollarSign} loading={stats.isPending} />
        <StatCard label="Paid (LKR)" value={stat(stats.data && lkr(stats.data.total_paid))} icon={BadgeCheck} loading={stats.isPending} />
        <StatCard label="Due (LKR)" value={stat(stats.data && lkr(stats.data.total_due))} icon={AlertCircle} loading={stats.isPending} />
      </div>

      <DataTable
        key={`${course} ${days}`}
        rows={rows}
        columns={COLUMNS}
        getRowId={(p) => String(p.id)}
        saveColumnsAs="payment-history"
        loading={payments.isPending}
        error={payments.error?.message}
        onRetry={payments.refetch}
        searchText={(p) => `${p.student_id} ${p.receipt_number}`}
        searchPlaceholder="Search by student or receipt"
        groupings={GROUPINGS}
        toolbar={(matching) => (
          <>
            <Select value={course} onValueChange={setCourse}>
              <SelectTrigger className="h-9 w-36" aria-label="Course"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All courses</SelectItem>
                {courses.map((code) => <SelectItem key={code} value={code}>{code}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={days} onValueChange={setDays}>
              <SelectTrigger className="h-9 w-32" aria-label="Paid on"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All time</SelectItem>
                <SelectItem value="7">Last 7 days</SelectItem>
                <SelectItem value="30">Last 30 days</SelectItem>
                <SelectItem value="90">Last 90 days</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="ghost" size="sm" className="h-9" disabled={matching.length === 0} onClick={() => downloadCsv(`payment_report_${new Date().toISOString().slice(0, 10)}.csv`, CSV_COLUMNS, matching)}>
            <Download className="mr-2 h-4 w-4" />Export
          </Button>
          </>
        )}
        emptyTitle="No payments"
        emptyDescription="Nothing was paid for this course in this time."
      />
    </div>
  );
}
