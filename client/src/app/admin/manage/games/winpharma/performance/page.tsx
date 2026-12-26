"use client";

import { Suspense, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Banknote, CheckCircle, Clock, Inbox, RotateCw, Users } from "lucide-react";
import { DataTable, EmptyState, FormField, PageHeader, SearchSelect, StatCard, type DataTableColumn } from "@/components/admin/ui";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getBatches } from "@/lib/actions/courses";
import { getWinPharmaGraderPerformance, getWinPharmaLevels } from "@/lib/actions/games";
import { periodOf, rangeOf, type Period } from "@/lib/date-periods";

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

const batchNumber = (code: string) => parseInt(code.replace(/\D/g, "")) || 0;

function PerformancePage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const now = new Date();
  /** On while staff pick their own days, also when those days happen to be a whole month. */
  const [custom, setCustom] = useState(false);
  const period: Period = custom ? "custom" : periodOf({ from, to }, now);

  const batches = useQuery({ queryKey: ["adminBatches"], queryFn: getBatches });
  const levels = useQuery({ queryKey: ["winPharmaLevels"], queryFn: getWinPharmaLevels });

  /** Batches that have WinPharma, the newest first. */
  const options = useMemo(() => {
    const names = new Map(batches.data?.map((b) => [b.courseCode, b.name]));
    return [...new Set(levels.data?.map((level) => level.course_code))]
      .sort((a, b) => batchNumber(b) - batchNumber(a))
      .map((code) => (names.has(code) ? { value: code, label: names.get(code)!, note: code } : { value: code, label: code }));
  }, [batches.data, levels.data]);
  const batch = params.get("batch") || options[0]?.value || "";

  /** The choices live in the address, so a refresh or a shared link shows the same numbers. */
  const show = (change: { batch?: string; from?: string; to?: string }) => {
    const next = new URLSearchParams();
    Object.entries({ batch, from, to, ...change }).forEach(([key, value]) => value && next.set(key, value));
    router.replace(`${pathname}?${next}`, { scroll: false });
  };

  const daysError = from && to && from > to ? "This day is before the first one." : undefined;
  const performance = useQuery({
    queryKey: ["winPharmaGraderPerformance", batch, from, to],
    queryFn: () => getWinPharmaGraderPerformance(batch, from, to),
    enabled: batch !== "" && !daysError,
  });

  const graders: any[] | undefined = performance.data && (performance.data.data || []);
  const stats: any = performance.data?.stats ?? {};
  const payable = (graders ?? []).reduce((sum, row) => sum + Number(row.total_earnings || 0), 0);
  const loading = performance.isPending;
  const limited = from !== "" || to !== "";
  /** No number is better than a 0 that looks real. */
  const known = (value: string | number) => (performance.data ? value : "-");

  return (
    <div className="space-y-6 p-4 pb-20 md:p-8">
      <PageHeader title="WinPharma Grading Performance" description="What each grader did for one batch, and what they earn. Rates come from the WinpharmaGrading task in the commission setup." />

      <div className="flex flex-wrap gap-4">
        <div className="w-full sm:w-96">
          <FormField id="batch" label="Batch">
            <SearchSelect id="batch" value={batch} onChange={(value) => show({ batch: value })} options={options}
              placeholder="Select a batch" searchPlaceholder="Search batches"
              emptyText={levels.isPending ? "Loading batches..." : levels.isError ? "Could not load the batches." : "No batch found."} />
          </FormField>
        </div>
        <div className="w-full sm:w-44">
          <FormField id="period" label="Graded">
            <Select value={period} onValueChange={(value) => {
              setCustom(value === "custom");
              if (value !== "custom") show(rangeOf(value as Exclude<Period, "custom">, now));
            }}>
              <SelectTrigger id="period"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any time</SelectItem>
                <SelectItem value="this_month">This month</SelectItem>
                <SelectItem value="last_month">Last month</SelectItem>
                <SelectItem value="custom">Choose days</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
        </div>
        {period === "custom" && (
          <>
            <FormField id="from" label="From">
              <Input id="from" type="date" value={from} max={to || undefined} onChange={(event) => { setCustom(true); show({ from: event.target.value }); }} />
            </FormField>
            <FormField id="to" label="To" error={daysError}>
              <Input id="to" type="date" value={to} min={from || undefined} onChange={(event) => { setCustom(true); show({ to: event.target.value }); }}
                aria-invalid={!!daysError} aria-describedby={daysError && "to-message"} />
            </FormField>
          </>
        )}
      </div>

      {batch === "" && !levels.isPending ? (
        <Card><EmptyState title="No batch to show" description={levels.error?.message ?? "No batch has WinPharma levels yet."} /></Card>
      ) : daysError ? (
        <Card><EmptyState title="Check the days" description="The last day has to be the same as the first day, or after it." /></Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 2xl:grid-cols-6">
            <StatCard label="Submissions" value={known(Number(stats.total_submissions ?? 0).toLocaleString())} note={limited && "Whole batch"} icon={Inbox} loading={loading} />
            <StatCard label="To be graded" value={known(Number(stats.total_to_grade ?? 0).toLocaleString())} note={limited && "Whole batch"} icon={Clock} loading={loading} />
            <StatCard label="Completed" value={known(Number(stats.total_completed ?? 0).toLocaleString())} note={limited && "In these days"} icon={CheckCircle} loading={loading} />
            <StatCard label="Try again" value={known(Number(stats.total_try_again ?? 0).toLocaleString())} note={limited && "In these days"} icon={RotateCw} loading={loading} />
            <StatCard label="Graders" value={known(graders?.length ?? 0)} note={limited && "In these days"} icon={Users} loading={loading} />
            <StatCard label="Payable (LKR)" value={known(lkr(payable))} note={limited && "In these days"} icon={Banknote} loading={loading} />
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
            emptyDescription={limited ? `No one graded work of ${batch} in these days.` : `No one has graded work of ${batch}.`}
          />
        </>
      )}
    </div>
  );
}

export default function WinPharmaGraderPerformancePage() {
  return <Suspense><PerformancePage /></Suspense>;
}
