"use client";

import { Suspense, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { format, subMonths } from "date-fns";
import { Award, Banknote, CircleCheckBig, Clock, Download, GraduationCap, RefreshCw, UserPlus, Users, X } from "lucide-react";
import { AssignStudentsDialog } from "@/components/admin/students/AssignStudentsDialog";
import { DataTable, EmptyState, LoadingProgress, PageHeader, SearchSelect, StatCard, StatusBadge, type DataTableColumn } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { FOLLOW_UP_KEY, getFollowUp } from "@/lib/actions/student-follow-up";
import { getDoneDays, getStudentProgress } from "@/lib/actions/student-progress";
import { timeLoad } from "@/lib/load-time";
import { saveCsv } from "@/lib/staff-report";
import { byBatch, byStage, completionByMonth, completionByStart, completionRate, criteriaDay, criteriaLeft, IDLE_DAYS, isIdle, metAllCriteria, monthsBetween, progressLines, progressRows, stageTitle, stuckAtCriteria, totalDue, type BatchCompletion, type BatchProgress, type ProgressRow } from "@/lib/student-progress";
import { studentLink } from "@/lib/student-link";
import { cn } from "@/lib/utils";
import { GuideDialog } from "./GuideDialog";

const CompletionChart = dynamic(() => import("./CompletionChart"), { ssr: false, loading: () => <Skeleton className="h-64 w-full" /> });

const LOAD_KEY = "student-progress";
const lkr = (amount: number) => `LKR ${Math.round(amount).toLocaleString("en-US")}`;
const count = (number: number) => number.toLocaleString("en-US");
const people = (number: number) => `${count(number)} ${number === 1 ? "student" : "students"}`;
const percent = (part: number, all: number) => (all > 0 ? Math.round((part / all) * 100) : 0);

const ENROLLED = [["", "Enrolled any time"], ["6", "Enrolled in the last 6 months"], ["12", "Enrolled in the last 12 months"], ["24", "Enrolled in the last 2 years"]];
const IDLE_BANDS = ["Under 14 days", "14 to 29 days", "30 to 89 days", "90 days or more"];
const idleBand = ({ stage, idleDays }: ProgressRow) =>
  stage === "finished" || idleDays === null ? "" : IDLE_BANDS[idleDays < 14 ? 0 : idleDays < 30 ? 1 : idleDays < 90 ? 2 : 3];

const startOf = ({ start, saved }: BatchCompletion) => `${saved ? "Started" : "First student enrolled"} ${format(new Date(`${start}T00:00:00`), "d MMM yyyy")}`;
const monthName = (month: string, pattern: string) => format(new Date(`${month}-01T00:00:00`), pattern);

/** What the list below shows, chosen with a click on a figure. */
const VIEWS: Record<string, { title: string; has: (row: ProgressRow) => boolean }> = {
  open: { title: "Not finished", has: (row) => row.stage !== "finished" },
  met: { title: "All criteria met", has: metAllCriteria },
  owing: { title: "Balance due", has: (row) => row.due > 0 },
  idle: { title: `Nothing for ${IDLE_DAYS} days or more`, has: isIdle },
};
const viewOf = (key: string) => {
  if (VIEWS[key]) return VIEWS[key];
  if (key.startsWith("left:")) return { title: `Stuck at ${key.slice(5)}`, has: (row: ProgressRow) => criteriaLeft(row).includes(key.slice(5)) };
  return { title: stageTitle(key), has: (row: ProgressRow) => row.stage === key };
};

/** The steps that are not certificate criteria. */
const OTHER_STEPS = ["pack", "documents", "request", "print"];

/** staffOf: who calls the student, by row ID. Null for a user who cannot assign. here: the address of this list, to come back to. */
const studentColumns = (staffOf: Map<string, string> | null, here: string): DataTableColumn<ProgressRow>[] => [
  {
    key: "student", header: "Student", sortValue: (row) => row.name,
    cell: (row) => (
      <div className="min-w-0">
        <Link href={studentLink(row.number, here)} className="font-medium hover:underline">{row.name}</Link>
        <p className="text-xs text-muted-foreground">{row.number}{!row.active && ", account inactive"}</p>
      </div>
    ),
  },
  { key: "phone", header: "Phone", sortValue: (row) => row.phone, cell: (row) => (row.phone ? <a href={`tel:${row.phone}`} className="whitespace-nowrap hover:underline">{row.phone}</a> : "-"), optional: "shown" },
  { key: "batch", header: "Batch", sortValue: (row) => row.code, cell: (row) => <span title={row.batch} className="whitespace-nowrap">{row.code}</span>, optional: "shown" },
  { key: "stage", header: "Now at", sortValue: (row) => stageTitle(row.stage), cell: (row) => <StatusBadge status={stageTitle(row.stage)} tone={row.stage === "finished" ? "success" : isIdle(row) ? "warning" : "info"} /> },
  { key: "next", header: "Next", cell: (row) => <span className="text-muted-foreground">{row.next}</span>, optional: "shown" },
  { key: "pending", header: "Also pending", sortValue: (row) => row.pending.length, cell: (row) => <span className="text-muted-foreground">{row.pending.join(", ") || "-"}</span>, optional: "shown" },
  {
    key: "due", header: "Balance due (LKR)", align: "right", sortValue: (row) => Math.max(0, row.due), total: true,
    cell: (row) => (
      <div>
        <span className={cn("tabular-nums", row.due > 0 && "font-medium")}>{row.due > 0 ? count(Math.round(row.due)) : "-"}</span>
        {row.slip && <p className="text-xs text-amber-700 dark:text-amber-300">Slip of {row.slip} not checked</p>}
      </div>
    ),
  },
  { key: "idle", header: "Last activity", align: "right", sortValue: (row) => (row.stage === "finished" ? null : row.idleDays), cell: (row) => (row.stage === "finished" || row.idleDays === null ? "-" : row.idleDays === 0 ? "Today" : `${count(row.idleDays)} ${row.idleDays === 1 ? "day" : "days"} ago`) },
  ...(staffOf ? [{ key: "staff", header: "Assigned to", sortValue: (row: ProgressRow) => staffOf.get(row.id) ?? null, cell: (row: ProgressRow) => staffOf.get(row.id) ?? "-", optional: "shown" as const }] : []),
  { key: "left", header: "Tests and games left", sortValue: (row) => row.left.length, cell: (row) => row.left.join(", ") || "-", optional: "hidden" },
  { key: "enrolled", header: "Enrolled", sortValue: (row) => row.enrolled, cell: (row) => <span className="whitespace-nowrap">{row.enrolled}</span>, optional: "hidden" },
];

const batchColumns = (open: (code: string) => void): DataTableColumn<BatchProgress>[] => [
  {
    key: "batch", header: "Batch", sortValue: (row) => row.name,
    cell: (row) => (
      <div className="min-w-0">
        <button type="button" onClick={() => open(row.code)} className="rounded text-left font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:text-right">{row.name}</button>
        <p className="text-xs text-muted-foreground">{row.code}</p>
      </div>
    ),
  },
  { key: "students", header: "Students", align: "right", sortValue: (row) => row.students, cell: (row) => count(row.students), total: true },
  { key: "finished", header: "Finished", align: "right", sortValue: (row) => percent(row.finished, row.students), cell: (row) => `${count(row.finished)} (${percent(row.finished, row.students)}%)` },
  { key: "worst", header: "Most stop at", sortValue: (row) => row.worst?.count ?? 0, cell: (row) => (row.worst ? `${row.worst.title} (${count(row.worst.count)})` : "-") },
  { key: "idle", header: `Nothing for ${IDLE_DAYS}+ days`, align: "right", sortValue: (row) => row.idle, cell: (row) => count(row.idle), total: true },
  { key: "owing", header: "Have to pay", align: "right", sortValue: (row) => row.owing, cell: (row) => count(row.owing), total: true },
  { key: "due", header: "Balance due (LKR)", align: "right", sortValue: (row) => row.due, cell: (row) => count(Math.round(row.due)), total: true },
];

/** A row with a bar. A click shows its students in the list. */
function Bar({ title, value, all, chosen, onClick }: { title: string; value: number; all: number; chosen: boolean; onClick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick} disabled={value === 0} aria-pressed={chosen}
        className={cn("block w-full px-4 py-2.5 text-left text-sm transition-colors enabled:hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:text-muted-foreground", chosen && "bg-accent/60")}>
        <span className="flex items-baseline justify-between gap-4">
          <span className="min-w-0 font-medium">{title}</span>
          <span className="shrink-0 tabular-nums">{count(value)} <span className="text-muted-foreground">of {count(all)}</span></span>
        </span>
        <Progress value={all > 0 ? (value / all) * 100 : 0} className="mt-1.5 h-2" aria-hidden />
      </button>
    </li>
  );
}

function StudentProgress() {
  const router = useRouter();
  const params = useSearchParams();
  const { can, access } = useAdminAccess();
  const [assigning, setAssigning] = useState<{ rows: ProgressRow[]; clear: () => void } | null>(null);
  const [batch, view, months] = [params.get("batch") ?? "", params.get("show") ?? "open", params.get("months") ?? ""];
  const [today] = useState(() => format(new Date(), "yyyy-MM-dd"));

  const report = useQuery({ queryKey: [LOAD_KEY], queryFn: () => timeLoad(LOAD_KEY, getStudentProgress), staleTime: 5 * 60_000, gcTime: 30 * 60_000, retry: false, refetchOnWindowFocus: false });
  const all = useMemo(() => report.data && progressRows(report.data.data, report.data.work, today), [report.data, today]);

  const followUp = useQuery({ queryKey: FOLLOW_UP_KEY, queryFn: getFollowUp, enabled: !!access?.can_manage, staleTime: 60_000, retry: 1 });
  const staffOf = useMemo(() => followUp.data?.can_assign
    ? new Map(followUp.data.assignments.filter(({ ended_at }) => !ended_at).map((one) => [`${one.number}|${one.code}`, one.staff_name])) : null, [followUp.data]);
  const here = `/admin/manage/student-progress${params.size ? `?${params}` : ""}#students`;
  const columns = useMemo(() => studentColumns(staffOf, here), [staffOf, here]);

  const change = (values: Record<string, string>) => {
    const next = new URLSearchParams(params.toString());
    Object.entries(values).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    window.history.replaceState(null, "", next.size ? `?${next}` : window.location.pathname);
  };
  const show = (key: string) => {
    change({ show: key });
    document.getElementById("students")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const from = months ? format(subMonths(new Date(today), Number(months) || 0), "yyyy-MM-dd") : "";
  const inPeriod = useMemo(() => all?.filter((row) => row.enrolled >= from) ?? [], [all, from]);
  const rows = useMemo(() => (batch ? inPeriod.filter((row) => row.code === batch) : inPeriod), [inPeriod, batch]);
  const stages = useMemo(() => byStage(rows), [rows]);
  const stuck = useMemo(() => stuckAtCriteria(rows), [rows]);
  const batches = useMemo(() => byBatch(inPeriod).sort((a, b) => b.code.localeCompare(a.code, undefined, { numeric: true })), [inPeriod]);
  const chosen = report.data?.data.batches.find(({ code }) => code === batch);
  const doneDays = useQuery({ queryKey: [LOAD_KEY, "days", batch], queryFn: () => getDoneDays(batch), enabled: !!all && !!chosen?.criteria.length, staleTime: 30 * 60_000, retry: false, refetchOnWindowFocus: false });
  // All batches, or the months of the chosen one since it started
  const chart = useMemo(() => {
    const done = (finished: number, students: number, what: string) => `${count(finished)} of ${count(students)} ${what}`;
    // Whole batches, so that the period does not cut one in two
    const started = completionByStart(batch ? rows : all ?? [], report.data?.data.batches ?? []);
    if (!batch) {
      return { note: "One point for each batch, the oldest first. A batch without a saved start date is placed at its first enrollment.",
        points: started.filter(({ start }) => start >= from).map((one) => ({ key: one.code, tick: monthName(one.start.slice(0, 7), "MMM yy"), title: `${one.name} (${one.code})`, notes: [done(one.finished, one.students, "finished"), startOf(one)], rate: one.rate })) };
    }
    if (!started[0] || !chosen?.criteria.length) return { note: "", points: [] };
    return { note: `${startOf(started[0])}. Students who met all certificate criteria by the end of each month, with or without a certificate. A test counts from the day its marks were saved.`,
      points: doneDays.data && completionByMonth(rows, today, monthsBetween(started[0].start, today), (row) => criteriaDay(row, chosen.criteria, doneDays.data, today)).map(({ month, finished, students, rate }) => ({ key: month, tick: monthName(month, "MMM yy"), title: monthName(month, "MMMM yyyy"), notes: [done(finished, students, "met all criteria")], rate })) };
  }, [all, rows, batch, chosen, doneDays.data, from, today, report.data]);
  const { title, has } = viewOf(view);
  const listed = useMemo(() => rows.filter(viewOf(view).has), [rows, view]);

  const monthly = useMemo(() => completionByMonth(rows, today, 6), [rows, today]);
  const finished = stages.find(({ key }) => key === "finished")?.count ?? 0;
  const gain = monthly.length > 1 ? Math.round((monthly[monthly.length - 1].rate - monthly[monthly.length - 2].rate) * 10) / 10 : 0;
  const met = rows.filter(metAllCriteria);
  const metWithout = met.filter(VIEWS.open.has).length;
  const notFinished = rows.filter(VIEWS.open.has).length;
  const owing = rows.filter(VIEWS.owing.has);
  const ready = stages.find(({ key }) => key === "request")?.count ?? 0;

  return (
    <div className="space-y-6 p-4 pb-20 md:p-8">
      <PageHeader
        title="Student Progress"
        description="Where every student is now, what holds them back, and what they still have to pay. A student in two batches counts in both."
        actions={<><GuideDialog /><Button variant="outline" onClick={() => report.refetch()} disabled={report.isFetching}><RefreshCw className={cn("mr-2 h-4 w-4", report.isFetching && "animate-spin")} />Refresh</Button></>}
      />

      {!all ? (
        <Card className="p-6">
          {report.isError
            ? <EmptyState icon={Users} title="The report did not load" description={report.error.message} action={<Button variant="outline" onClick={() => report.refetch()}>Try again</Button>} />
            : <LoadingProgress loadKey={LOAD_KEY} title="Working out the progress of all students" description="Test and game scores are kept for 30 minutes, so the next time is faster." firstSeconds={25} />}
        </Card>
      ) : (
        <>
          <div className="flex flex-col gap-2 sm:flex-row">
            <SearchSelect label="Batch" value={batch || "all"} onChange={(value) => change({ batch: value === "all" ? "" : value })} className="sm:w-96" searchPlaceholder="Batch name or code"
              options={[{ value: "all", label: "All batches" }, ...byBatch(all).sort((a, b) => b.code.localeCompare(a.code, undefined, { numeric: true })).map(({ code, name }) => ({ value: code, label: name, note: code }))]} />
            <Select value={months || "all"} onValueChange={(value) => change({ months: value === "all" ? "" : value })}>
              <SelectTrigger className="sm:w-72" aria-label="Enrolled"><SelectValue /></SelectTrigger>
              <SelectContent>{ENROLLED.map(([value, label]) => <SelectItem key={label} value={value || "all"}>{label}</SelectItem>)}</SelectContent>
            </Select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard label="All criteria met" value={`${completionRate(met.length, rows.length)}%`} note={`${count(met.length)} of ${people(rows.length)}. ${count(metWithout)} of them have no certificate yet`} icon={CircleCheckBig} onClick={() => show("met")} />
            <StatCard label="Certificate generated" value={`${completionRate(finished, rows.length)}%`} note={`${count(finished)} of ${people(rows.length)}. ${gain >= 0 ? "+" : ""}${gain} points this month`} icon={GraduationCap} onClick={() => show("finished")} />
            <StatCard label="Not finished" value={count(notFinished)} note={`${percent(notFinished, rows.length)}% of ${people(rows.length)}`} icon={Users} onClick={() => show("open")} />
            <StatCard label="Balance due" value={lkr(totalDue(rows))} note={people(owing.length)} icon={Banknote} onClick={() => show("owing")} />
            <StatCard label={`Nothing for ${IDLE_DAYS} days or more`} value={count(rows.filter(isIdle).length)} note="Not finished, and no payment, work or order" icon={Clock} onClick={() => show("idle")} />
            <StatCard label="Ready for the certificate" value={count(ready)} note="All is complete, but they did not ask for it" icon={Award} onClick={() => show("request")} />
          </div>

          {(!chart.points || chart.points.length > 0) && (
            <Card className="p-4">
              <h2 className="text-sm font-semibold">{batch ? "All criteria met since the course started" : "Completion rate by course start date"}</h2>
              <p className="mb-4 text-xs text-muted-foreground">{chart.note}</p>
              {chart.points
                ? <CompletionChart data={chart.points} onOpen={batch ? undefined : (code) => change({ batch: code })} />
                : doneDays.isError
                  ? <EmptyState icon={GraduationCap} title="The graph did not load" description={doneDays.error.message} action={<Button variant="outline" onClick={() => doneDays.refetch()}>Try again</Button>} />
                  : <><Skeleton className="h-64 w-full" /><p className="mt-2 text-sm text-muted-foreground" role="status">Finding the day each student finished. The first time this can take about 20 seconds.</p></>}
            </Card>
          )}

          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
            <Card className="overflow-hidden">
              <div className="border-b px-4 py-3">
                <h2 className="text-sm font-semibold">Stuck at the certificate criteria</h2>
                <p className="text-xs text-muted-foreground">Of the {people(notFinished)} not finished, how many have not done each one. A student can be in several.</p>
              </div>
              {stuck.length > 0
                ? <ol className="divide-y">{stuck.map(({ name, count: number }) => <Bar key={name} title={name} value={number} all={notFinished} chosen={view === `left:${name}`} onClick={() => show(`left:${name}`)} />)}</ol>
                : <p className="px-4 py-6 text-sm text-muted-foreground">Nobody is stuck here.</p>}
            </Card>
            <div className="space-y-6">
              <Card className="overflow-hidden">
                <h2 className="border-b px-4 py-3 text-sm font-semibold">Other steps to do</h2>
                <ol className="divide-y">
                  {stages.filter(({ key }) => OTHER_STEPS.includes(key)).map((stage) => <Bar key={stage.key} title={stage.title} value={stage.count} all={notFinished} chosen={view === stage.key} onClick={() => show(stage.key)} />)}
                </ol>
              </Card>
              {!batch && <Card className="overflow-hidden">
                <h2 className="border-b px-4 py-3 text-sm font-semibold">Completion rate by month</h2>
                <ol className="divide-y">
                  {monthly.map(({ month, finished: done, students, rate }) => (
                    <li key={month} className="px-4 py-2.5 text-sm">
                      <span className="flex items-baseline justify-between gap-4">
                        <span className="font-medium">{monthName(month, "MMMM yyyy")}</span>
                        <span className="tabular-nums">{rate}% <span className="text-muted-foreground">({count(done)} of {count(students)})</span></span>
                      </span>
                      <Progress value={rate} className="mt-1.5 h-2" aria-hidden />
                    </li>
                  ))}
                </ol>
                <p className="border-t px-4 py-3 text-xs text-muted-foreground">A student is finished when the certificate has a number. Counted from that day.</p>
              </Card>}
            </div>
          </div>

          {!batch && (
            <section className="space-y-3">
              <h2 className="text-lg font-semibold">Batches</h2>
              <DataTable rows={batches} columns={batchColumns((code) => change({ batch: code }))} getRowId={(row) => row.code} rowAction={(row) => () => change({ batch: row.code })}
                searchText={(row) => `${row.name} ${row.code}`} searchPlaceholder="Batch name or code" pageSize={10} compact emptyTitle="No batch in this period" />
            </section>
          )}

          <section id="students" className="scroll-mt-20 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold">{title}</h2>
              <span className="text-muted-foreground">{people(listed.length)}</span>
              {view !== "all" && has !== VIEWS.open.has && <Button variant="ghost" size="sm" onClick={() => change({ show: "" })}><X className="mr-1 h-4 w-4" />Show all who are not finished</Button>}
            </div>
            <DataTable
              key={`${batch}|${view}|${months}`}
              rows={listed}
              columns={columns}
              bulkActions={staffOf ? (selected, clear) => <Button size="sm" onClick={() => setAssigning({ rows: selected, clear })}><UserPlus className="mr-2 h-4 w-4" />Assign</Button> : undefined}
              getRowId={(row) => row.id}
              rowAction={(row) => (can("/admin/find-student") ? () => router.push(studentLink(row.number, here)) : undefined)}
              searchText={(row) => `${row.name} ${row.number} ${row.phone} ${row.batch} ${row.code}`}
              searchPlaceholder="Name, student number, phone or batch"
              filters={[
                { key: "due", label: "Payment", value: (row) => (row.slip ? "Slip not checked" : row.due > 0 ? "Has to pay" : "Nothing due"), options: ["Has to pay", "Slip not checked", "Nothing due"] },
                { key: "idle", label: "Last activity", value: idleBand, options: IDLE_BANDS },
                { key: "account", label: "Account", value: (row) => (row.active ? "Active" : "Inactive"), options: ["Active", "Inactive"] },
                ...(staffOf ? [{ key: "staff", label: "Assigned to", value: (row: ProgressRow) => staffOf.get(row.id) ?? "Nobody", options: ["Nobody", ...new Set(staffOf.values())] }] : []),
              ]}
              toolbar={(matching) => (
                <Button variant="outline" disabled={matching.length === 0} onClick={() => saveCsv(progressLines(matching), `student-progress_${batch || "all"}_${today}`)}>
                  <Download className="mr-2 h-4 w-4" />Excel (CSV)
                </Button>
              )}
              saveColumnsAs="student-progress"
              rememberAs={`student-progress|${batch}|${view}|${months}`}
              compact
              emptyTitle="No student is here"
            />
          </section>
          {assigning && followUp.data && <AssignStudentsDialog rows={assigning.rows} staff={followUp.data.staff} onClose={() => setAssigning(null)} onDone={assigning.clear} />}
        </>
      )}
    </div>
  );
}

export default function StudentProgressPage() {
  return <Suspense><StudentProgress /></Suspense>;
}
