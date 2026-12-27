"use client";

import { Suspense, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Banknote, ClipboardCheck, Download, Gamepad2, UserCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FIRST_DAY, PeriodPicker, usePeriodInAddress } from "@/components/admin/PeriodPicker";
import { DataTable, PageHeader, StatCard, type DataTableColumn } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { getStaffSummary, type StaffSummary } from "@/lib/actions/staff-activity";
import { UNPAID, lkr, lkrOrDash, minute, saveCsv, summaryLines } from "@/lib/staff-report";
import { PayRatesDialog } from "./PayRatesDialog";

function StaffActivity() {
  const { period, picker, query } = usePeriodInAddress();
  const router = useRouter();
  const [showRates, setShowRates] = useState(false);
  const { from = "", to = "" } = period ?? {};
  const summary = useQuery({ queryKey: ["staff-activity", from, to], queryFn: () => getStaffSummary(from, to), enabled: !!period });
  const rows = summary.data;
  const pageOf = (row: StaffSummary) => `/admin/staff-activity/${row.user_id}${query}`;
  const sum = (key: "activations" | "winpharma_completed" | "needs_check" | "payable" | "no_rate") => (rows ?? []).reduce((total, row) => total + row[key], 0);
  const count = (key: Parameters<typeof sum>[0]) => sum(key).toLocaleString();

  // A payout is for a month, so other days have no balance
  const wholeMonths = rows?.[0]?.balance != null;
  const balance = (rows ?? []).reduce((total, row) => total + (row.balance ?? 0), 0);

  const columns: DataTableColumn<StaffSummary>[] = [
    {
      key: "name", header: "Staff member", sortValue: (row) => row.staff_name,
      cell: (row) => <><Link className="font-medium hover:underline" href={pageOf(row)}>{row.staff_name}</Link> <span className="text-muted-foreground">{row.username}</span></>,
    },
    { key: "activations", header: "Activations", align: "right", total: true, cell: (row) => row.activations.toLocaleString(), sortValue: (row) => row.activations },
    { key: "completed", header: "WinPharma completed", align: "right", total: true, cell: (row) => row.winpharma_completed.toLocaleString(), sortValue: (row) => row.winpharma_completed },
    {
      key: "payable", header: "Payable (LKR)", align: "right", total: true, sortValue: (row) => row.payable,
      cell: (row) => <><span className="font-medium">{lkr(row.payable)}</span>{row.no_rate > 0 && <span className="block text-xs text-muted-foreground">{row.no_rate.toLocaleString()} without a rate</span>}</>,
    },
    { key: "paid", header: "Paid (LKR)", align: "right", total: wholeMonths, cell: (row) => lkrOrDash(row.paid), sortValue: (row) => row.paid ?? 0 },
    {
      key: "balance", header: "Balance (LKR)", align: "right", total: wholeMonths, sortValue: (row) => row.balance ?? 0,
      cell: (row) => <><span className="font-medium">{lkrOrDash(row.balance)}</span>{(row.balance ?? 0) < 0 && <span className="block text-xs text-destructive">Paid too much</span>}</>,
    },
    {
      // The staff page has the months, and a payout is for one month
      key: "payout", header: "Payout", align: "right",
      cell: (row) => (row.balance ?? 0) > 0
        ? <Button size="sm" variant="outline" asChild><Link href={pageOf(row)} aria-label={`Record payout for ${row.staff_name}`}>Record</Link></Button>
        : <span className="text-muted-foreground">{(row.paid ?? 0) > 0 ? "Paid" : "-"}</span>,
    },
    { key: "again", header: "Try again (not paid)", align: "right", total: true, cell: (row) => row.winpharma_try_again.toLocaleString(), sortValue: (row) => row.winpharma_try_again, optional: "hidden" },
    ...UNPAID.map(([key, header]): DataTableColumn<StaffSummary> => ({
      key, header, align: "right", total: true, cell: (row) => row[key].toLocaleString(), sortValue: (row) => row[key], optional: "shown",
    })),
    { key: "check", header: "Needs a check", align: "right", total: true, cell: (row) => row.needs_check.toLocaleString(), sortValue: (row) => row.needs_check },
    { key: "last", header: "Last activity", cell: (row) => minute(row.last_activity) || "-", sortValue: (row) => row.last_activity, optional: "shown" },
  ];

  return (
    <div className="space-y-6 p-4 pb-20 md:p-8">
      <PageHeader
        title="Staff Activity"
        description="What each staff member did. Staff are paid for activations and WinPharma completed; the other work is only counted. Older activations and WinPharma gradings are included. No staff login means that the person has to log in again."
      />

      <div className="flex flex-wrap items-center gap-2">
        <PeriodPicker {...picker} anyTime />
        <Button variant="outline" onClick={() => setShowRates(true)}><Banknote className="mr-2 h-4 w-4" /> Pay rates</Button>
        <Button variant="outline" asChild>
          <Link href={`/admin/manage/games/winpharma/performance${period && from !== FIRST_DAY ? `?${new URLSearchParams({ from, to })}` : ""}`}><Gamepad2 className="mr-2 h-4 w-4" /> WinPharma performance</Link>
        </Button>
        <Button variant="outline" disabled={!rows?.length} onClick={() => rows && saveCsv(summaryLines(rows), `staff-activity_${from}_${to}`)}><Download className="mr-2 h-4 w-4" /> Excel (CSV)</Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Accounts activated" value={count("activations")} note="One for each registration" icon={UserCheck} loading={summary.isLoading} />
        <StatCard label="WinPharma completed" value={count("winpharma_completed")} note="The first Completed of each submission" icon={ClipboardCheck} loading={summary.isLoading} />
        <StatCard label="Payable (LKR)" value={lkr(sum("payable"))} note={[wholeMonths ? `${lkr(balance)} left to pay` : "Choose whole months to see what is left to pay", sum("no_rate") && `${count("no_rate")} pieces of work have no rate`].filter(Boolean).join(". ")} icon={Banknote} loading={summary.isLoading} />
        <StatCard label="Needs a check" value={count("needs_check")} note="Started, but may not have finished. Not counted" icon={AlertTriangle} loading={summary.isLoading} />
      </div>

      <DataTable
        rows={rows}
        columns={columns}
        compact
        getRowId={(row) => row.user_id}
        rowAction={(row) => () => router.push(pageOf(row))}
        loading={summary.isLoading}
        error={summary.error?.message}
        onRetry={summary.refetch}
        searchText={(row) => `${row.staff_name} ${row.username}`}
        searchPlaceholder="Name or username"
        emptyTitle="No staff found"
      />

      {showRates && <PayRatesDialog firstMonth={(to || new Date().toISOString()).slice(0, 7)} onClose={() => setShowRates(false)} />}
    </div>
  );
}

export default function StaffActivityPage() {
  return <Suspense><StaffActivity /></Suspense>;
}
