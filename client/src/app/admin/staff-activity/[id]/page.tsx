"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Banknote, ClipboardCheck, Download, UserCheck, Wallet } from "lucide-react";
import { PeriodPicker, usePeriodInAddress } from "@/components/admin/PeriodPicker";
import { DataTable, PageHeader, StatCard, StatusBadge, useConfirm, type DataTableColumn } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cancelPayout, getStaffActions, getStaffPage, type StaffAction, type StaffMonth, type StaffPayout } from "@/lib/actions/staff-activity";
import { showDays } from "@/lib/payment-report";
import { ACTION_NAMES, lkr, lkrOrDash, minute, monthName, reportLines, reportName, resultOf, saveCsv, staffPdf } from "@/lib/staff-report";
import { PayRatesDialog } from "../PayRatesDialog";
import { PayoutDialog } from "../PayoutDialog";

const RESULT_TONES = { "Not saved": "neutral", "Needs a check": "warning", Done: "info", "Counted for payment": "success", "Not counted": "neutral" } as const;

const ACTION_COLUMNS: DataTableColumn<StaffAction>[] = [
  { key: "time", header: "Time", cell: (row) => <span className="whitespace-nowrap">{minute(row.created_at)}</span>, sortValue: (row) => row.created_at },
  { key: "action", header: "Work", cell: (row) => ACTION_NAMES[row.action] ?? row.action, sortValue: (row) => row.action },
  { key: "student", header: "Student", cell: (row) => row.student || "-", sortValue: (row) => row.student },
  { key: "before", header: "Before", cell: (row) => row.old_value || "-", sortValue: (row) => row.old_value },
  { key: "after", header: "After", cell: (row) => row.new_value, sortValue: (row) => row.new_value },
  { key: "detail", header: "Details", cell: (row) => row.detail || "-", optional: "shown" },
  { key: "amount", header: "LKR", align: "right", cell: (row) => lkrOrDash(row.amount), sortValue: (row) => row.amount ?? 0 },
  { key: "record", header: "Record", cell: (row) => row.record_id, optional: "hidden" },
  {
    key: "counted", header: "Result", sortValue: resultOf,
    cell: (row) => <StatusBadge status={resultOf(row)} tone={RESULT_TONES[resultOf(row)]} />,
  },
];

/** A count with its rate below it, to keep the table narrow enough for the payout button */
const withRate = (count: number, rate: number | null) => (
  <>{count.toLocaleString()}{count > 0 && <span className="block whitespace-nowrap text-xs text-muted-foreground">{rate === null ? "no rate" : `at ${lkr(rate)}`}</span>}</>
);

/** About 430 pages. A longer list is only useful in Excel. */
const MAX_PDF_ROWS = 10000;

type Report = "pdf" | "pdf-work" | "excel";

function StaffMember() {
  const { id } = useParams<{ id: string }>();
  const { period, picker, query } = usePeriodInAddress();
  const { from = "", to = "" } = period ?? {};
  const queryClient = useQueryClient();
  const { confirm, confirmDialog } = useConfirm();
  const [paying, setPaying] = useState<StaffMonth | null>(null);
  const [showRates, setShowRates] = useState(false);

  const page = useQuery({ queryKey: ["staff-activity", from, to, id, "pay"], queryFn: () => getStaffPage(id, from, to), enabled: !!period });
  const actions = useQuery({ queryKey: ["staff-activity", from, to, id, "actions"], queryFn: () => getStaffActions(id, from, to), enabled: !!period });
  const report = useMutation({
    mutationFn: async (kind: Report) => {
      const data = page.data!;
      const days = { from, to };
      if (kind === "pdf") return void staffPdf(data, days).save(`${reportName(data, days)}.pdf`);
      const { total, rows } = await getStaffActions(id, from, to, true);
      if (rows.length < total) throw new Error("There is too much work for one file. Choose fewer days.");
      if (kind === "excel") return saveCsv(reportLines(data, rows, days), reportName(data, days));
      if (rows.length > MAX_PDF_ROWS) throw new Error(`There are ${rows.length.toLocaleString()} pieces of work, and a PDF can have ${MAX_PDF_ROWS.toLocaleString()}. Choose fewer days, or use Excel.`);
      staffPdf(data, days, rows).save(`${reportName(data, days)}_all-work.pdf`);
    },
  });

  const staff = page.data?.staff;
  const known = id !== "0";
  const months = page.data?.months;
  const left = (months ?? []).reduce((total, row) => total + row.balance, 0);
  const paid = (months ?? []).reduce((total, row) => total + row.paid, 0);
  const hidden = actions.data ? actions.data.total - actions.data.rows.length : 0;

  const monthColumns: DataTableColumn<StaffMonth>[] = [
    { key: "month", header: "Month", cell: (row) => <span className="whitespace-nowrap font-medium">{monthName(row.month)}</span>, sortValue: (row) => row.month },
    { key: "activations", header: "Activations", align: "right", total: true, cell: (row) => withRate(row.activations, row.activation_rate), sortValue: (row) => row.activations },
    { key: "completed", header: "WinPharma completed", align: "right", total: true, cell: (row) => withRate(row.winpharma_completed, row.winpharma_rate), sortValue: (row) => row.winpharma_completed },
    {
      key: "payable", header: "Payable (LKR)", align: "right", total: true, sortValue: (row) => row.payable,
      cell: (row) => <>{lkr(row.payable)}{row.no_rate > 0 && <span className="block text-xs text-muted-foreground">{row.no_rate.toLocaleString()} without a rate</span>}</>,
    },
    { key: "paid", header: "Paid (LKR)", align: "right", total: true, cell: (row) => lkr(row.paid), sortValue: (row) => row.paid },
    {
      key: "balance", header: "Balance (LKR)", align: "right", total: true, sortValue: (row) => row.balance,
      cell: (row) => <><span className="font-medium">{lkr(row.balance)}</span>{row.balance < 0 && <span className="block text-xs text-destructive">Paid too much</span>}</>,
    },
    ...(known ? [{
      key: "pay", header: "Payout", align: "right" as const,
      cell: (row: StaffMonth) => row.balance > 0
        ? <Button size="sm" variant="outline" onClick={() => setPaying(row)}>Record payout</Button>
        : <span className="text-muted-foreground">{row.paid > 0 ? "Paid" : "-"}</span>,
    }] : []),
  ];

  const askCancel = (row: StaffPayout) => confirm({
    title: "Cancel this payout?",
    description: `LKR ${lkr(row.amount)} for ${monthName(row.month)}, paid on ${row.paid_date}. It stays in the list as cancelled and no longer counts as paid.`,
    confirmLabel: "Cancel payout",
    destructive: true,
    onConfirm: async () => {
      await cancelPayout(row.id);
      await queryClient.invalidateQueries({ queryKey: ["staff-activity"] });
    },
  });

  const payoutColumns: DataTableColumn<StaffPayout>[] = [
    { key: "paid-on", header: "Paid on", cell: (row) => <span className="whitespace-nowrap">{row.paid_date}</span>, sortValue: (row) => row.paid_date },
    { key: "month", header: "For month", cell: (row) => monthName(row.month), sortValue: (row) => row.month },
    { key: "amount", header: "Amount (LKR)", align: "right", cell: (row) => <span className={row.cancelled_at ? "line-through" : "font-medium"}>{lkr(row.amount)}</span>, sortValue: (row) => row.amount },
    { key: "method", header: "Method", cell: (row) => row.method, sortValue: (row) => row.method },
    { key: "note", header: "Note", cell: (row) => row.note || "-" },
    { key: "then", header: "Payable when recorded", align: "right", cell: (row) => lkr(row.payable), optional: "hidden" },
    { key: "by", header: "Recorded by", cell: (row) => <>{row.created_by} <span className="whitespace-nowrap text-muted-foreground">{minute(row.created_at)}</span></>, optional: "shown" },
    {
      key: "status", header: "Status", sortValue: (row) => (row.cancelled_at ? 1 : 0),
      cell: (row) => row.cancelled_at
        ? <><StatusBadge status="Cancelled" tone="neutral" /> <span className="text-xs text-muted-foreground">{row.cancelled_by}</span></>
        : <StatusBadge status="Paid" tone="success" />,
    },
    { key: "cancel", header: "Action", align: "right", cell: (row) => row.cancelled_at ? "-" : <Button size="sm" variant="ghost" onClick={() => askCancel(row)}>Cancel payout</Button> },
  ];

  return (
    <div className="space-y-6 p-4 pb-20 md:p-8">
      <div>
        <Button variant="ghost" size="sm" asChild className="-ml-3 mb-2">
          <Link href={`/admin/staff-activity${query}`}><ArrowLeft className="mr-2 h-4 w-4" /> All staff</Link>
        </Button>
        <PageHeader
          title={staff?.staff_name ?? "Staff member"}
          description={[staff?.username, period && showDays(from, to)].filter(Boolean).join(", ")}
        />
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <PeriodPicker {...picker} anyTime />
          <Button variant="outline" onClick={() => setShowRates(true)}><Banknote className="mr-2 h-4 w-4" /> Pay rates</Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" disabled={!page.data || page.isFetching || report.isPending}><Download className="mr-2 h-4 w-4" /> {report.isPending ? "Making the report..." : "Download report"}</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => report.mutate("pdf")}>PDF, pay and payouts</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => report.mutate("pdf-work")}>PDF, with all the work</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => report.mutate("excel")}>Excel (CSV), with all the work</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {report.error && <p role="alert" className="mt-2 text-sm text-destructive">{report.error.message}</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Accounts activated" value={(staff?.activations ?? 0).toLocaleString()} note="In the chosen days" icon={UserCheck} loading={page.isLoading} />
        <StatCard label="WinPharma completed" value={(staff?.winpharma_completed ?? 0).toLocaleString()} note={`${(staff?.winpharma_try_again ?? 0).toLocaleString()} try again, not paid`} icon={ClipboardCheck} loading={page.isLoading} />
        <StatCard label="Paid (LKR)" value={lkr(paid)} note="For the months below" icon={Banknote} loading={page.isLoading} />
        <StatCard label="Balance (LKR)" value={lkr(left)} note="Left to pay for the months below" icon={Wallet} loading={page.isLoading} />
      </div>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Pay by month</h2>
          <p className="text-sm text-muted-foreground">Always whole months, also when you choose only some days. {known ? "A month without a rate has nothing to pay: set the rate in Pay rates." : "This work has no staff login, so there is nobody to pay."}</p>
        </div>
        <DataTable rows={months} columns={monthColumns} getRowId={(row) => row.month} loading={page.isLoading} error={page.error?.message} onRetry={page.refetch} emptyTitle="No paid work in these months" />
      </section>

      {!!page.data?.payouts.length && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Payouts</h2>
          <DataTable rows={page.data.payouts} columns={payoutColumns} getRowId={(row) => row.id} />
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Work</h2>
        {hidden > 0 && (
          <p className="text-sm text-muted-foreground">
            The list shows the newest {actions.data!.rows.length.toLocaleString()} pieces of work. Choose fewer days to see the other {hidden.toLocaleString()}. The counts and the Excel report include all of them.
          </p>
        )}
        <DataTable
          rows={actions.data?.rows}
          columns={ACTION_COLUMNS}
          getRowId={(row) => row.id}
          loading={actions.isLoading}
          error={actions.error?.message}
          onRetry={actions.refetch}
          searchText={(row) => `${row.student} ${row.detail} ${row.record_id}`}
          searchPlaceholder="Student, batch or record"
          filters={[
            { key: "action", label: "Work", value: (row) => row.action, options: Object.entries(ACTION_NAMES).map(([value, label]) => ({ value, label })) },
            { key: "counted", label: "Result", value: resultOf, options: Object.keys(RESULT_TONES) },
          ]}
          emptyTitle="No work in these days"
        />
      </section>

      {paying && staff && <PayoutDialog userId={id} name={staff.staff_name} month={paying} onClose={() => setPaying(null)} />}
      {showRates && <PayRatesDialog firstMonth={(to || new Date().toISOString()).slice(0, 7)} onClose={() => setShowRates(false)} />}
      {confirmDialog}
    </div>
  );
}

export default function StaffMemberPage() {
  return <Suspense><StaffMember /></Suspense>;
}
