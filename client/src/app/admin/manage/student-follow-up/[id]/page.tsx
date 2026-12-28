"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { addDays, format } from "date-fns";
import { ArrowLeft, ArrowRight, Loader2, Phone, UserRound, Users } from "lucide-react";
import { StudentJourney } from "@/components/admin/students/StudentJourney";
import { StudentRecordTabs, useStudentRecord } from "@/components/admin/students/StudentRecord";
import { EmptyState, FormField, LoadingProgress, PageHeader, StatusBadge } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { FOLLOW_UP_LOAD_KEY, useStudentFollowUp } from "@/hooks/use-student-follow-up";
import { toast } from "@/hooks/use-toast";
import { FOLLOW_UP_KEY, saveCall } from "@/lib/actions/student-follow-up";
import { CALL_RESULTS, nextToCall, TASK_TONES, TASKS, type CallResult, type FollowUpRow } from "@/lib/student-follow-up";
import { studentLink } from "@/lib/student-link";
import { stageTitle } from "@/lib/student-progress";

const LIST = "/admin/manage/student-follow-up";
/** Days until the next call that suit each result. None when there is no reason to call again. */
const NEXT_CALL: Partial<Record<CallResult, number>> = { promised: 3, no_answer: 1, call_back: 1 };

function CallForm({ row }: { row: FollowUpRow }) {
  const queryClient = useQueryClient();
  const [result, setResult] = useState<CallResult | "">("");
  const [note, setNote] = useState("");
  const [callBack, setCallBack] = useState("");
  const [saving, setSaving] = useState(false);

  const choose = (value: CallResult) => {
    setResult(value);
    const days = NEXT_CALL[value];
    setCallBack(days ? format(addDays(new Date(), days), "yyyy-MM-dd") : "");
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!result || saving) return;
    setSaving(true);
    try {
      await saveCall(row.assignment.id, { result, note, call_back: callBack || null });
      setResult("");
      setNote("");
      setCallBack("");
      toast({ title: "Call saved", description: callBack ? `Call again on ${callBack}` : undefined });
      await queryClient.invalidateQueries({ queryKey: FOLLOW_UP_KEY });
    } catch (error) {
      toast({ variant: "destructive", title: "The call was not saved", description: error instanceof Error ? error.message : undefined });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="p-4 md:p-6">
      <form onSubmit={submit} className="space-y-5">
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">What did the call give?</legend>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {Object.entries(CALL_RESULTS).map(([value, label]) => (
              <label key={value} className="flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 text-sm transition-colors hover:bg-accent/40 has-[:checked]:border-primary has-[:checked]:bg-accent has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
                <input type="radio" name="call-result" value={value} checked={result === value} onChange={() => choose(value as CallResult)} className="h-4 w-4 accent-primary" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <FormField id="call-back" label={result === "call_back" ? "Call again on" : "Call again on (optional)"}>
          <Input id="call-back" type="date" className="sm:w-60" min={format(new Date(), "yyyy-MM-dd")} required={result === "call_back"} value={callBack} onChange={(event) => setCallBack(event.target.value)} />
        </FormField>
        <FormField id="call-note" label="Note (optional)">
          <Textarea id="call-note" maxLength={500} rows={3} value={note} onChange={(event) => setNote(event.target.value)} />
        </FormField>
        <Button type="submit" disabled={!result || saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save call</Button>
      </form>
    </Card>
  );
}

function Status({ row }: { row: FollowUpRow }) {
  const facts: [label: string, value: string][] = [
    ["Now at", stageTitle(row.stage)],
    ["Next", row.next],
    ["Balance due", row.due > 0 ? `LKR ${Math.round(row.due).toLocaleString("en-US")}` : "Nothing"],
    ["Tests and games left", row.left.join(", ") || "None"],
    ["Last activity", row.idleDays === null ? "Not recorded" : row.idleDays === 0 ? "Today" : `${row.idleDays} ${row.idleDays === 1 ? "day" : "days"} ago`],
    ["Enrolled", row.enrolled],
    ["Assigned to", `${row.assignment.staff_name}, ${row.assignment.assigned_at.slice(0, 10)}`],
  ];
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-4 border-b px-4 py-3">
        <h2 className="text-sm font-semibold">What to talk about</h2>
        <StatusBadge status={TASKS[row.task]} tone={TASK_TONES[row.task]} />
      </div>
      {row.slip && <p className="border-b px-4 py-3 text-sm text-amber-700 dark:text-amber-300">A payment slip of {row.slip} is not checked yet. Look at it before you ask for money.</p>}
      <dl className="divide-y text-sm">
        {facts.map(([label, value]) => (
          <div key={label} className="px-4 py-2.5"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="break-words font-medium">{value}</dd></div>
        ))}
      </dl>
    </Card>
  );
}

function Calls({ row: { assignment: { calls } } }: { row: FollowUpRow }) {
  return (
    <Card className="overflow-hidden">
      {calls.length === 0 ? <p className="px-4 py-6 text-sm text-muted-foreground">No call yet.</p> : (
        <ul className="divide-y text-sm">
          {calls.map((call) => (
            <li key={call.id} className="px-4 py-3">
              <p className="flex justify-between gap-4"><span className="font-medium">{CALL_RESULTS[call.result]}</span><span className="shrink-0 tabular-nums text-muted-foreground">{call.created_at.slice(0, 16)}</span></p>
              {call.note && <p className="whitespace-pre-wrap break-words">{call.note}</p>}
              <p className="text-xs text-muted-foreground">by {call.staff_name}{call.call_back && `, call again on ${call.call_back}`}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** The call, and the same record as on the Find Student page. */
function StudentTabs({ row }: { row: FollowUpRow }) {
  const { can } = useAdminAccess();
  // The record has the address and the NIC, so only for staff who may open Find Student. Without a number nothing loads
  const record = useStudentRecord(can("/admin/find-student") ? row.number : "");
  return (
    <StudentRecordTabs
      record={record}
      defaultTab="call"
      first={[
        { value: "call", label: "New call", content: <CallForm row={row} /> },
        { value: "calls", label: "Earlier calls", count: row.assignment.calls.length, content: <Calls row={row} /> },
      ]}
      journey={<StudentJourney record={record} />}
    />
  );
}

/** One assigned student: what to talk about, the calls so far, and a form for a new one. */
export default function FollowUpStudentPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAdminAccess();
  const { rows, loading, error, refresh } = useStudentFollowUp();
  const row = rows.find(({ assignment }) => assignment.id === id);
  const next = nextToCall(rows, id);

  return (
    <div className="space-y-6 p-4 pb-20 md:p-8">
      <Button asChild variant="ghost" size="sm" className="-mb-3 -ml-3 text-muted-foreground">
        <Link href={LIST}><ArrowLeft className="mr-2 h-4 w-4" />Back to all students</Link>
      </Button>
      <PageHeader
        title={row?.name ?? "Student Follow-up"}
        description={row && `${row.number}, ${row.batch} (${row.code})`}
        actions={row && <>
          {row.phone && <Button asChild><a href={`tel:${row.phone}`}><Phone className="mr-2 h-4 w-4" />{row.phone}</a></Button>}
          {can("/admin/find-student") && <Button asChild variant="outline"><Link href={studentLink(row.number, `${LIST}/${id}`)}><UserRound className="mr-2 h-4 w-4" />Full record</Link></Button>}
          {next && <Button asChild variant="outline"><Link href={`${LIST}/${next.assignment.id}`}>Next student<ArrowRight className="ml-2 h-4 w-4" /></Link></Button>}
        </>}
      />
      {error ? (
        <Card><EmptyState icon={Users} title="The student did not load" description={error.message} action={<Button variant="outline" onClick={refresh}>Try again</Button>} /></Card>
      ) : loading ? (
        <Card className="p-6"><LoadingProgress loadKey={FOLLOW_UP_LOAD_KEY} title="Loading the student" firstSeconds={10} /></Card>
      ) : !row ? (
        <Card><EmptyState icon={Users} title="This student is not assigned now" description="The assignment ended, or somebody else has the student." action={<Button asChild><Link href={LIST}>All assigned students</Link></Button>} /></Card>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
          <div className="lg:order-last"><Status row={row} /></div>
          <div className="min-w-0 lg:col-span-2"><StudentTabs key={id} row={row} /></div>
        </div>
      )}
    </div>
  );
}
