"use client";

import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { CreditCard, IdCard, Loader2, Mail, MapPin, Phone, RefreshCw, Search, Ticket, UserCheck, UserSearch, UserX, X } from "lucide-react";
import { facts, studentInfoKey, StudentRecordTabs, useStudentRecord } from "@/components/admin/students/StudentRecord";
import { ConfirmDialog, DataTable, EmptyState, PageHeader, StatusBadge, type DataTableColumn } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { toast } from "@/hooks/use-toast";
import { searchStudents, updateUserStatus } from "@/lib/actions/users";
import { readRecentStudents, saveRecentStudent, type RecentStudent } from "@/lib/recent-students";
import type { StudentSearchResult } from "@/lib/types";
import { cn } from "@/lib/utils";

const MIN_LENGTH = 2;
/** The login refuses only this status. */
const isActive = (status: string | null | undefined) => status?.trim().toLowerCase() !== "inactive";

const columns: DataTableColumn<StudentSearchResult>[] = [
  {
    key: "student", header: "Student", sortValue: (s) => s.full_name,
    cell: (s) => (
      <div>
        <p className="font-medium">{s.full_name}</p>
        <p className="text-xs text-muted-foreground">{facts(s.username, s.userlevel !== "Student" && "staff user")}</p>
      </div>
    ),
  },
  { key: "nic", header: "NIC", sortValue: (s) => s.nic, cell: (s) => s.nic || "-", optional: "shown" },
  { key: "phone", header: "Phone", sortValue: (s) => s.phone, cell: (s) => s.phone || "-", optional: "shown" },
  { key: "email", header: "Email", sortValue: (s) => s.email, cell: (s) => <span className="break-all">{s.email || "-"}</span>, optional: "hidden" },
  { key: "city", header: "City", sortValue: (s) => s.city, cell: (s) => s.city || "-", optional: "hidden" },
  { key: "courses", header: "Batches", sortValue: (s) => s.courses, cell: (s) => s.courses || <span className="text-muted-foreground">Not enrolled</span>, optional: "shown" },
  { key: "status", header: "Account", sortValue: (s) => s.status, cell: (s) => <StatusBadge status={isActive(s.status) ? "Active" : "Inactive"} /> },
];

const Contact = ({ icon: Icon, href, children }: { icon: typeof Phone; href?: string; children: ReactNode }) => (
  <span className="inline-flex min-w-0 items-center gap-1.5">
    <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
    {href ? <a href={href} className="break-all hover:underline">{children}</a> : <span className="break-words">{children}</span>}
  </span>
);

/** The full record of one student. `match` is the search row, so the name and contacts show before the record loads. */
function StudentView({ number, match, onLoaded }: { number: string; match?: StudentSearchResult; onLoaded: (student: RecentStudent) => void }) {
  const queryClient = useQueryClient();
  const { can } = useAdminAccess();
  const record = useStudentRecord(number);
  const [confirming, setConfirming] = useState(false);
  const { info, refresh, refreshing } = record;

  const student = info.data?.studentInfo;
  const name = student?.full_name || match?.full_name;
  const active = isActive(student ? student.status : match?.status);
  const contact = {
    nic: student?.nic ?? match?.nic, phone: student?.telephone_1 ?? match?.phone,
    email: student?.e_mail ?? match?.email, city: student?.city ?? match?.city,
  };

  useEffect(() => {
    if (name) onLoaded({ username: record.number, name });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [record.number, name]);

  const changeStatus = async () => {
    const status = active ? "Inactive" : "Active";
    await updateUserStatus(record.number, status);
    queryClient.setQueryData<typeof info.data>(studentInfoKey(record.number), (data) => data && { ...data, studentInfo: { ...data.studentInfo, status } });
    queryClient.invalidateQueries({ queryKey: ["student-search"] });
    toast({ title: active ? "Account deactivated" : "Account activated", description: `${name ?? record.number} ${active ? "cannot log in now." : "can log in again."}` });
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-4 p-6">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h2 className="break-words text-xl font-semibold">{name || (info.isPending ? <Skeleton className="h-7 w-56" /> : record.number)}</h2>
                {(student || match) && <StatusBadge status={active ? "Active" : "Inactive"} />}
              </div>
              <p className="text-sm text-muted-foreground">{facts(record.number, match?.courses)}</p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              {can("/admin/manage/payment-update") && (
                <Button asChild variant="outline" size="sm"><Link href={`/admin/manage/payment-update?student_id=${encodeURIComponent(record.number)}`}><CreditCard className="mr-2 h-4 w-4" />Add payment</Link></Button>
              )}
              {can("/admin/tickets") && (
                <Button asChild variant="outline" size="sm"><Link href={`/admin/tickets/create?student_number=${encodeURIComponent(record.number)}&name=${encodeURIComponent(name ?? "")}`}><Ticket className="mr-2 h-4 w-4" />New ticket</Link></Button>
              )}
              {(student || match) && (
                <Button variant="outline" size="sm" onClick={() => setConfirming(true)}>
                  {active ? <UserX className="mr-2 h-4 w-4" /> : <UserCheck className="mr-2 h-4 w-4" />}{active ? "Deactivate" : "Activate"}
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={refresh} disabled={refreshing} aria-label="Refresh" title="Refresh">
                <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
              </Button>
            </div>
          </div>
          <div className="flex min-h-5 flex-wrap gap-x-6 gap-y-2 text-sm">
            {!student && !match && info.isPending && <Skeleton className="h-4 w-80 max-w-full" />}
            {contact.phone && <Contact icon={Phone} href={`tel:${contact.phone}`}>{contact.phone}</Contact>}
            {contact.email && <Contact icon={Mail} href={`mailto:${contact.email}`}>{contact.email}</Contact>}
            {contact.nic && <Contact icon={IdCard}>{contact.nic}</Contact>}
            {contact.city && <Contact icon={MapPin}>{contact.city}</Contact>}
          </div>
        </CardContent>
      </Card>

      <StudentRecordTabs record={record} />

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`${active ? "Deactivate" : "Activate"} the account of ${name ?? record.number}?`}
        description={active ? "The student cannot log in to the portal after this. Courses and payments stay as they are." : "The student can log in to the portal again."}
        confirmLabel={active ? "Deactivate account" : "Activate account"}
        destructive={active}
        onConfirm={changeStatus}
      />
    </div>
  );
}

function FindStudent() {
  const params = useSearchParams();
  const number = params.get("student") ?? "";
  const urlText = params.get("q") ?? "";
  const [text, setText] = useState(urlText);
  const [recent, setRecent] = useState<RecentStudent[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  // The text that this page put in the address itself
  const written = useRef(urlText);

  useEffect(() => setRecent(readRecentStudents()), []);

  // The browser's back button, or a link from another page
  useEffect(() => {
    if (urlText !== written.current) {
      written.current = urlText;
      setText(urlText);
    }
  }, [urlText]);

  const go = (q: string, student = "", replace = false) => {
    const query = new URLSearchParams({ ...(q && { q }), ...(student && { student }) }).toString();
    written.current = q;
    window.history[replace ? "replaceState" : "pushState"](null, "", query ? `?${query}` : window.location.pathname);
  };

  const term = useDebouncedValue(text.trim(), 250);
  // On a link to one student, the search for the number gives the name and contacts first
  const search = useQuery({
    queryKey: ["student-search", number || term],
    queryFn: ({ signal }) => searchStudents(number || term, signal),
    enabled: number !== "" || term.length >= MIN_LENGTH,
    placeholderData: number ? undefined : keepPreviousData,
    staleTime: 60_000,
  });
  const students = search.data?.students;
  const match = number ? students?.find((s) => s.username.toUpperCase() === number.toUpperCase()) : undefined;
  const settled = term === text.trim() && !search.isPlaceholderData && search.isSuccess;

  const type = (value: string) => {
    setText(value);
    // Typing goes from a record back to the list
    go(value.trim(), "", number === "");
  };
  const open = (student: { username: string }) => go(text.trim(), student.username);
  const clear = () => {
    type("");
    inputRef.current?.focus();
  };

  const searching = text.trim().length >= MIN_LENGTH;
  const first = students?.[0];

  return (
    <div className="space-y-6 p-4 pb-20 md:p-8">
      <PageHeader title="Find Student" description="Find a student by number, name, NIC, phone or email, and see the full record." />

      <form role="search" className="relative max-w-3xl" onSubmit={(event) => {
        event.preventDefault();
        if (!number && settled && first && (first.exact || students.length === 1)) open(first);
      }}>
        <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input ref={inputRef} autoFocus aria-label="Find a student" placeholder="Student number, name, NIC, phone or email" autoComplete="off" spellCheck={false}
          className="h-12 bg-card pl-12 pr-12 text-base md:text-base" value={text} onChange={(event) => type(event.target.value)} />
        <span className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center">
          {!number && searching && search.isFetching && <Loader2 className="mr-2 h-4 w-4 animate-spin text-muted-foreground" aria-label="Searching" />}
          {text && <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={clear} aria-label="Clear" title="Clear"><X className="h-4 w-4" /></Button>}
        </span>
      </form>

      {number ? (
        <StudentView key={number} number={number} match={match} onLoaded={(student) => setRecent(saveRecentStudent(student))} />
      ) : searching ? (
        <div className={cn("space-y-3 transition-opacity", search.isPlaceholderData && "opacity-60")}>
          <DataTable
            rows={students}
            columns={columns}
            getRowId={(s) => s.username}
            rowAction={(s) => () => open(s)}
            loading={search.isPending}
            error={search.isError ? search.error.message : undefined}
            onRetry={() => search.refetch()}
            filters={[{ key: "status", label: "Account", value: (s) => (isActive(s.status) ? "Active" : "Inactive"), options: ["Active", "Inactive"] }]}
            saveColumnsAs="find-student"
            emptyTitle={`No student matches "${term}"`}
            emptyDescription="Check the spelling, or try the student number, NIC or phone number."
          />
          {search.data?.more && <p className="text-sm text-muted-foreground">Only the first {search.data.students.length} students are shown. Type more to find the right one.</p>}
        </div>
      ) : recent.length > 0 ? (
        <section className="max-w-3xl space-y-2">
          <h2 className="text-sm font-semibold">Opened before</h2>
          <ul className="divide-y rounded-lg border bg-card">
            {recent.map((student) => (
              <li key={student.username}>
                <button type="button" onClick={() => open(student)} className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                  <span className="min-w-0 font-medium">{student.name}</span>
                  <span className="shrink-0 text-muted-foreground">{student.username}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <div className="max-w-3xl rounded-lg border bg-card">
          <EmptyState icon={UserSearch} title="Search for a student" description="Type at least 2 letters or numbers. A part is enough, such as the last digits of the student number." />
        </div>
      )}
    </div>
  );
}

export default function FindStudentPage() {
  return <Suspense><FindStudent /></Suspense>;
}
