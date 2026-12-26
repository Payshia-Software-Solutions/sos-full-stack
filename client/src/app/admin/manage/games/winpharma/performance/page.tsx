"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Banknote, CheckCircle, Clock, Inbox, RotateCw, Users } from "lucide-react";
import { DataTable, EmptyState, PageHeader, StatCard, type DataTableColumn } from "@/components/admin/ui";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getBatches } from "@/lib/actions/courses";
import { getWinPharmaGraderPerformance } from "@/lib/actions/games";

const lkr = (amount: unknown) =>
  Number(amount || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const graderName = (row: any) => `${row.first_name ?? ""} ${row.last_name ?? ""}`.trim() || row.grader_username;

const count = (key: string, header: string): DataTableColumn<any> => ({
  key, header, align: "right", total: true, cell: (row) => Number(row[key] || 0).toLocaleString(), sortValue: (row) => Number(row[key] || 0),
});

const COLUMNS: DataTableColumn<any>[] = [
  {
    key: "name", header: "Grader", sortValue: graderName,
    cell: (row) => <><span className="font-medium">{graderName(row)}</span> <span className="text-muted-foreground">{row.grader_username}</span></>,
  },
  count("pending_count", "Pending"),
  count("completed_count", "Completed"),
  count("try_again_count", "Try again"),
  count("rejected_count", "Rejected"),
  count("special_count", "Special"),
  count("total_graded", "Total"),
  { key: "rate", header: "Rate (LKR)", align: "right", cell: (row) => lkr(row.commission_rate), sortValue: (row) => Number(row.commission_rate || 0) },
  { key: "payable", header: "Payable (LKR)", align: "right", total: true, cell: (row) => <span className="font-medium">{lkr(row.total_earnings)}</span>, sortValue: (row) => Number(row.total_earnings || 0) },
];

export default function WinPharmaGraderPerformancePage() {
  const [batch, setBatch] = useState("");
  const { data: batches } = useQuery({ queryKey: ["batches"], queryFn: getBatches });
  const performance = useQuery({
    queryKey: ["winPharmaGraderPerformance", batch],
    queryFn: () => getWinPharmaGraderPerformance(batch),
    enabled: batch !== "",
  });

  const graders: any[] | undefined = performance.data && (performance.data.data || []);
  const stats: any = performance.data?.stats ?? {};
  const payable = (graders ?? []).reduce((sum, row) => sum + Number(row.total_earnings || 0), 0);
  const loading = performance.isPending;

  return (
    <div className="space-y-8 p-4 pb-20 md:p-8">
      <PageHeader title="WinPharma Grading Performance" description="What each grader did for one batch, and what they earn. Rates come from the WinpharmaGrading task in the commission setup."
        actions={
          <Select value={batch} onValueChange={setBatch}>
            <SelectTrigger className="w-72" aria-label="Batch"><SelectValue placeholder="Select a batch" /></SelectTrigger>
            <SelectContent>
              {batches?.map((b: any) => <SelectItem key={b.courseCode} value={b.courseCode}>{b.name} ({b.courseCode})</SelectItem>)}
            </SelectContent>
          </Select>
        } />
      {batch === "" ? (
        <Card><EmptyState title="Select a batch" description="The work of its graders shows here." /></Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 2xl:grid-cols-6">
            <StatCard label="Submissions" value={stats.total_submissions ?? 0} icon={Inbox} loading={loading} />
            <StatCard label="To be graded" value={stats.total_to_grade ?? 0} icon={Clock} loading={loading} />
            <StatCard label="Completed" value={stats.total_completed ?? 0} icon={CheckCircle} loading={loading} />
            <StatCard label="Try again" value={stats.total_try_again ?? 0} icon={RotateCw} loading={loading} />
            <StatCard label="Graders" value={graders?.length ?? 0} icon={Users} loading={loading} />
            <StatCard label="Payable (LKR)" value={lkr(payable)} icon={Banknote} loading={loading} />
          </div>
          <DataTable
            key={batch}
            rows={graders}
            columns={COLUMNS}
            getRowId={(row) => row.grader_username}
            loading={loading}
            error={performance.error?.message}
            onRetry={performance.refetch}
            searchText={(row) => `${graderName(row)} ${row.grader_username}`}
            searchPlaceholder="Search graders"
            emptyTitle="No grading yet"
            emptyDescription={`No one has graded work of ${batch}.`}
          />
        </>
      )}
    </div>
  );
}
