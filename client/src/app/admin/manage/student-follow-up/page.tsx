"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Banknote, GraduationCap, PhoneCall, PhoneOff, RefreshCw, TrendingUp, UserMinus, UserPlus, Users, X } from "lucide-react";
import { AssignStudentsDialog } from "@/components/admin/students/AssignStudentsDialog";
import { ConfirmDialog, DataTable, EmptyState, LoadingProgress, PageHeader, StatCard, StatusBadge, type DataTableColumn } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { FOLLOW_UP_LOAD_KEY, useStudentFollowUp } from "@/hooks/use-student-follow-up";
import { toast } from "@/hooks/use-toast";
import { FOLLOW_UP_KEY, removeAssignments } from "@/lib/actions/student-follow-up";
import { byStaff, CALL_RESULTS, isWaiting, TASK_TONES, TASKS, WAIT_DAYS, type FollowUpRow, type StaffProgress } from "@/lib/student-follow-up";
import { stageTitle } from "@/lib/student-progress";
import { studentLink } from "@/lib/student-link";
import { cn } from "@/lib/utils";

const callPage = (row: FollowUpRow) => `/admin/manage/student-follow-up/${row.assignment.id}`;
const PROGRESS = "/admin/manage/student-progress";
const count = (number: number) => Math.round(number).toLocaleString("en-US");

/** here: the address of this list, to come back to. */
const studentColumns = (showStaff: boolean, canFind: boolean, here: string): DataTableColumn<FollowUpRow>[] => [
  { key: "task", header: "To do", sortValue: (row) => Object.keys(TASKS).indexOf(row.task), cell: (row) => <StatusBadge status={TASKS[row.task]} tone={TASK_TONES[row.task]} /> },
  {
    key: "student", header: "Student", sortValue: (row) => row.name,
    cell: (row) => (
      <div className="min-w-0">
        {canFind ? <Link href={studentLink(row.number, here)} className="font-medium hover:underline">{row.name}</Link> : <span className="font-medium">{row.name}</span>}
        <p className="text-xs text-muted-foreground" title={row.batch}>{row.number}, {row.code}</p>
      </div>
    ),
  },
  { key: "phone", header: "Phone", cell: (row) => (row.phone ? <a href={`tel:${row.phone}`} className="whitespace-nowrap hover:underline">{row.phone}</a> : "-") },
  {
    key: "stage", header: "Now at", sortValue: (row) => stageTitle(row.stage),
    cell: (row) => <div><p>{stageTitle(row.stage)}{row.moved && <span className="text-green-700 dark:text-green-300"> (moved on)</span>}</p><p className="text-xs text-muted-foreground">{row.next}</p></div>,
  },
  {
    key: "due", header: "Balance due (LKR)", align: "right", sortValue: (row) => Math.max(0, row.due), total: true,
    cell: (row) => (
      <div>
        <span className="tabular-nums">{row.due > 0 ? count(row.due) : "-"}</span>
        {row.slip && <p className="text-xs text-amber-700 dark:text-amber-300">Slip of {row.slip} not checked</p>}
      </div>
    ),
  },
  {
    key: "last", header: "Last call", sortValue: (row) => row.lastCall?.created_at ?? null,
    cell: ({ lastCall }) => (lastCall ? (
      <div>
        <p>{CALL_RESULTS[lastCall.result]}</p>
        <p className="text-xs text-muted-foreground">{lastCall.created_at.slice(0, 10)}{lastCall.call_back && `, call again on ${lastCall.call_back}`}</p>
      </div>
    ) : "-"),
  },
  ...(showStaff ? [{ key: "staff", header: "Assigned to", sortValue: (row: FollowUpRow) => row.assignment.staff_name, cell: (row: FollowUpRow) => row.assignment.staff_name }] : []),
  { key: "call", header: "", cell: (row) => <Button asChild size="sm" variant="outline"><Link href={callPage(row)}><PhoneCall className="mr-2 h-4 w-4" />Call</Link></Button> },
];

const staffColumns = (open: (id: string) => void): DataTableColumn<StaffProgress>[] => [
  { key: "name", header: "Staff member", sortValue: (row) => row.name, cell: (row) => <button type="button" onClick={() => open(row.id)} className="rounded text-left font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{row.name}</button> },
  { key: "now", header: "Students now", align: "right", sortValue: (row) => row.now, cell: (row) => count(row.now), total: true },
  { key: "all", header: "Given in total", align: "right", sortValue: (row) => row.all, cell: (row) => count(row.all), total: true },
  { key: "called", header: "Called", align: "right", sortValue: (row) => row.called, cell: (row) => count(row.called), total: true },
  { key: "calls", header: "Calls", align: "right", sortValue: (row) => row.calls, cell: (row) => count(row.calls), total: true },
  { key: "waiting", header: `No call for ${WAIT_DAYS}+ days`, align: "right", sortValue: (row) => row.waiting, cell: (row) => <span className={cn(row.waiting > 0 && "font-medium text-destructive dark:text-red-400")}>{count(row.waiting)}</span>, total: true },
  { key: "moved", header: "Moved on", align: "right", sortValue: (row) => row.moved, cell: (row) => count(row.moved), total: true },
  { key: "finished", header: "Finished", align: "right", sortValue: (row) => row.finished, cell: (row) => count(row.finished), total: true },
  { key: "collected", header: "Collected (LKR)", align: "right", sortValue: (row) => row.collected, cell: (row) => count(row.collected), total: true },
];

function StudentFollowUp() {
  const router = useRouter();
  const params = useSearchParams();
  const queryClient = useQueryClient();
  const { can } = useAdminAccess();
  const [assigning, setAssigning] = useState<{ rows: FollowUpRow[]; clear: () => void } | null>(null);
  const [removing, setRemoving] = useState<{ rows: FollowUpRow[]; clear: () => void } | null>(null);
  const [staffId, show] = [params.get("staff") ?? "", params.get("show") ?? ""];

  const { today, rows: everyone, data, loading, refreshing, error, refresh } = useStudentFollowUp();
  const staff = useMemo(() => byStaff(data?.assignments ?? [], everyone, today), [data, everyone, today]);
  const rows = useMemo(() => (staffId ? everyone.filter((row) => row.assignment.staff_id === staffId) : everyone), [everyone, staffId]);
  const VIEWS: Record<string, { title: string; has: (row: FollowUpRow) => boolean }> = {
    today: { title: "Call today", has: (row) => row.task === "today" },
    new: { title: "Not called yet", has: (row) => row.task === "new" },
    waiting: { title: `No call for ${WAIT_DAYS} days or more`, has: (row) => isWaiting(row, today) },
    moved: { title: "Moved on", has: (row) => row.moved },
  };
  const view = VIEWS[show];
  const listed = view ? rows.filter(view.has) : rows;
  const totals = staff.filter(({ id }) => !staffId || id === staffId);
  const sum = (key: "moved" | "finished" | "collected" | "all") => totals.reduce((total, one) => total + one[key], 0);

  const change = (values: Record<string, string>) => {
    const next = new URLSearchParams(params.toString());
    Object.entries(values).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    window.history.replaceState(null, "", next.size ? `?${next}` : window.location.pathname);
  };
  const manages = !!data?.can_assign;
  const here = `/admin/manage/student-follow-up${params.size ? `?${params}` : ""}#students`;
  const staffName = totals[0]?.name;

  return (
    <div className="space-y-6 p-4 pb-20 md:p-8">
      <PageHeader
        title="Student Follow-up"
        description={manages ? "Who calls which student, and what came of it. Progress and money come from the real records, not from what staff write." : "The students you have to call. Write down what each call gave, and choose the day to call again."}
        actions={<>
          {manages && <Button asChild><Link href={`${PROGRESS}`}><UserPlus className="mr-2 h-4 w-4" />Assign more</Link></Button>}
          <Button variant="outline" onClick={refresh} disabled={refreshing}><RefreshCw className={cn("mr-2 h-4 w-4", refreshing && "animate-spin")} />Refresh</Button>
        </>}
      />

      {error ? (
        <Card><EmptyState icon={Users} title="The students did not load" description={error.message} action={<Button variant="outline" onClick={refresh}>Try again</Button>} /></Card>
      ) : loading || !data ? (
        <Card className="p-6"><LoadingProgress loadKey={FOLLOW_UP_LOAD_KEY} title="Loading the assigned students" firstSeconds={10} /></Card>
      ) : data.assignments.length === 0 ? (
        <Card>
          <EmptyState icon={Users} title="No student is assigned yet"
            description={manages ? "Open Student Progress, tick students in the list, and choose Assign." : "When a manager assigns students to you, they show here."}
            action={manages ? <Button asChild><Link href={PROGRESS}>Open Student Progress</Link></Button> : undefined} />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard label="Call today" value={count(rows.filter(VIEWS.today.has).length)} note="The chosen day has come" icon={PhoneCall} onClick={() => change({ show: "today" })} />
            <StatCard label="Not called yet" value={count(rows.filter(VIEWS.new.has).length)} note={`${count(rows.filter(VIEWS.waiting.has).length)} for ${WAIT_DAYS} days or more`} icon={PhoneOff} onClick={() => change({ show: "new" })} />
            <StatCard label="Moved on" value={count(sum("moved"))} note={`Of ${count(sum("all"))} given, reached a later step`} icon={TrendingUp} onClick={() => change({ show: "moved" })} />
            <StatCard label="Finished" value={count(sum("finished"))} note="Got the certificate after they were assigned" icon={GraduationCap} />
            <StatCard label="Collected" value={`LKR ${count(sum("collected"))}`} note="Paid after they were assigned" icon={Banknote} />
          </div>

          {manages && !staffId && (
            <section className="space-y-3">
              <h2 className="text-lg font-semibold">Staff</h2>
              <DataTable rows={staff} columns={staffColumns((id) => change({ staff: id }))} getRowId={(row) => row.id} rowAction={(row) => () => change({ staff: row.id })} compact emptyTitle="Nobody has students" />
            </section>
          )}

          <section id="students" className="scroll-mt-20 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold">{view?.title ?? "Students"}{staffId && staffName && ` of ${staffName}`}</h2>
              <span className="text-muted-foreground">{count(listed.length)}</span>
              {(view || staffId) && <Button variant="ghost" size="sm" onClick={() => change({ show: "", staff: "" })}><X className="mr-1 h-4 w-4" />Show all</Button>}
            </div>
            <DataTable
              key={`${staffId}|${show}`}
              rememberAs={`student-follow-up|${staffId}|${show}`}
              rows={listed}
              columns={studentColumns(manages && !staffId, can("/admin/find-student"), here)}
              getRowId={(row) => row.assignment.id}
              rowAction={(row) => () => router.push(callPage(row))}
              searchText={(row) => `${row.name} ${row.number} ${row.phone} ${row.batch} ${row.code}`}
              searchPlaceholder="Name, student number, phone or batch"
              filters={[
                { key: "task", label: "To do", value: (row) => TASKS[row.task], options: Object.values(TASKS) },
                { key: "result", label: "Last call", value: (row) => (row.lastCall ? CALL_RESULTS[row.lastCall.result] : ""), options: Object.values(CALL_RESULTS) },
                { key: "due", label: "Payment", value: (row) => (row.due > 0 ? "Has to pay" : "Nothing due"), options: ["Has to pay", "Nothing due"] },
              ]}
              bulkActions={manages ? (selected, clear) => (
                <>
                  <Button size="sm" onClick={() => setAssigning({ rows: selected, clear })}><UserPlus className="mr-2 h-4 w-4" />Give to somebody else</Button>
                  <Button size="sm" variant="outline" onClick={() => setRemoving({ rows: selected, clear })}><UserMinus className="mr-2 h-4 w-4" />End assignment</Button>
                </>
              ) : undefined}
              compact
              emptyTitle="No student is here"
            />
          </section>
        </>
      )}

      {assigning && data && <AssignStudentsDialog rows={assigning.rows} staff={data.staff} onClose={() => setAssigning(null)} onDone={assigning.clear} />}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={`End the assignment of ${count(removing?.rows.length ?? 0)} ${removing?.rows.length === 1 ? "student" : "students"}?`}
        description="The staff member does not see them any more. The calls and the results so far are kept."
        confirmLabel="End assignment"
        onConfirm={async () => {
          if (!removing) return;
          const { removed } = await removeAssignments(removing.rows);
          await queryClient.invalidateQueries({ queryKey: FOLLOW_UP_KEY });
          removing.clear();
          toast({ title: `${count(removed)} ended` });
        }}
      />
    </div>
  );
}

export default function StudentFollowUpPage() {
  return <Suspense><StudentFollowUp /></Suspense>;
}
