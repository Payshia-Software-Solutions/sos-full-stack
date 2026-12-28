"use client";

import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, ChevronRight, Copy, CreditCard, IdCard, KeyRound, Loader2, LogIn, Mail, MapPin, MoreHorizontal, Phone, RefreshCw, Search, Ticket, UserCheck, UserPlus, UserSearch, UserX, X } from "lucide-react";
import { StudentAvatar } from "@/components/admin/students/StudentAvatar";
import { StudentJourney } from "@/components/admin/students/StudentJourney";
import { facts, lkr, studentInfoKey, StudentProfile, StudentRecordTabs, useStudentRecord } from "@/components/admin/students/StudentRecord";
import { ConfirmDialog, DataTable, EmptyState, StatusBadge, type DataTableColumn } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { toast } from "@/hooks/use-toast";
import { ADMIN_PAGES } from "@/lib/admin-pages";
import { searchStudents, updateUserStatus } from "@/lib/actions/users";
import { readRecentStudents, saveRecentStudent, type RecentStudent } from "@/lib/recent-students";
import type { StudentSearchResult } from "@/lib/types";
import { backToList } from "@/lib/student-link";
import { cn } from "@/lib/utils";

const MIN_LENGTH = 2;
/** The login refuses only this status. */
const isActive = (status: string | null | undefined) => status?.trim().toLowerCase() !== "inactive";

/** The newest batch codes. The rest are counted, with all of them in the tooltip. */
function Batches({ codes }: { codes: string | null }) {
  const all = codes?.split(",").map((code) => code.trim()).filter(Boolean) ?? [];
  if (all.length === 0) return <span className="text-muted-foreground">Not enrolled</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-1 max-md:justify-end" title={all.join(", ")}>
      {all.slice(0, 2).map((code) => <span key={code} className="whitespace-nowrap rounded border bg-muted/50 px-1.5 py-0.5 text-xs">{code}</span>)}
      {all.length > 2 && <span className="text-xs text-muted-foreground">+{all.length - 2}<span className="sr-only"> more</span></span>}
    </span>
  );
}

const columns = (open: (student: StudentSearchResult) => void): DataTableColumn<StudentSearchResult>[] => [
  {
    key: "student", header: "Student", sortValue: (s) => s.full_name,
    cell: (s) => (
      <div className="flex items-center gap-3">
        <StudentAvatar name={s.full_name} className="max-md:hidden" />
        <div className="min-w-0">
          <button type="button" onClick={() => open(s)} className="rounded text-left font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:text-right">{s.full_name}</button>
          <p className="text-xs text-muted-foreground">{facts(s.username, s.userlevel !== "Student" && "staff user")}</p>
        </div>
      </div>
    ),
  },
  { key: "nic", header: "NIC", sortValue: (s) => s.nic, cell: (s) => s.nic || "-", optional: "shown" },
  { key: "phone", header: "Phone", sortValue: (s) => s.phone, cell: (s) => s.phone || "-", optional: "shown" },
  { key: "email", header: "Email", sortValue: (s) => s.email, cell: (s) => <span className="break-all">{s.email || "-"}</span>, optional: "hidden" },
  { key: "city", header: "City", sortValue: (s) => s.city, cell: (s) => s.city || "-", optional: "hidden" },
  { key: "courses", header: "Batches", sortValue: (s) => s.courses, cell: (s) => <Batches codes={s.courses} />, optional: "shown" },
  { key: "status", header: "Account", sortValue: (s) => s.status, cell: (s) => <StatusBadge status={isActive(s.status) ? "Active" : "Inactive"} /> },
];

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      toast({ variant: "destructive", title: "Could not copy", description: "The browser did not allow it. Select the text and copy it." });
    }
  };
  const Icon = copied ? Check : Copy;
  return (
    <button type="button" onClick={copy} aria-label={copied ? `${label} copied` : `Copy ${label}`} title={copied ? "Copied" : `Copy ${label}`}
      className="shrink-0 rounded p-1 text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Icon className="h-3.5 w-3.5" />
    </button>
  );
}

const Contact = ({ icon: Icon, label, value, href }: { icon: typeof Phone; label?: string; value: string; href?: string }) => (
  <span className="inline-flex min-w-0 items-center gap-1.5">
    <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
    {href ? <a href={href} className="break-all hover:underline">{value}</a> : <span className="break-words">{value}</span>}
    {label && <CopyButton text={value} label={label} />}
  </span>
);

/** One figure of the strip below the name. It opens the tab with the details. */
function Figure({ label, value, alert = false, loading, onClick }: { label: string; value: ReactNode; alert?: boolean; loading: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="bg-card px-4 py-3 text-left sm:px-6 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
      <span className="block text-xs text-muted-foreground">{label}</span>
      {loading ? <Skeleton className="my-1 h-5 w-20" /> : <span className={cn("block text-lg font-semibold tabular-nums", alert && "text-destructive dark:text-red-400")}>{value}</span>}
    </button>
  );
}

/** The full record of one student. `match` is the search row, so the name and contacts show before the record loads. */
function StudentView({ number, match, onLoaded }: { number: string; match?: StudentSearchResult; onLoaded: (student: RecentStudent) => void }) {
  const queryClient = useQueryClient();
  const { can } = useAdminAccess();
  const record = useStudentRecord(number);
  const [confirming, setConfirming] = useState(false);
  const [tab, setTab] = useState("payments");
  const { info, refresh, refreshing } = record;

  const student = info.data?.studentInfo;
  const name = student?.full_name || match?.full_name;
  const active = isActive(student ? student.status : match?.status);
  const courses = info.data ? Object.values(info.data.studentEnrollments) : [];
  const due = Number(info.data?.studentBalance.studentBalance ?? 0);
  const slips = info.data?.pendingPaymentRequests?.length ?? 0;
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
      <Card className="overflow-hidden">
        <div className="flex flex-col justify-between gap-4 p-4 sm:p-6 lg:flex-row lg:items-start">
          <div className="flex min-w-0 items-start gap-4">
            <StudentAvatar name={name} className="h-14 w-14 text-lg max-sm:hidden" />
            <div className="min-w-0 space-y-2">
              <div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h2 className="break-words text-xl font-semibold">{name || (info.isPending ? <Skeleton className="h-7 w-56" /> : record.number)}</h2>
                  {(student || match) && <StatusBadge status={active ? "Active" : "Inactive"} />}
                </div>
                <p className="flex items-center gap-1 text-sm text-muted-foreground">{record.number}<CopyButton text={record.number} label="student number" /></p>
              </div>
              <div className="flex min-h-5 flex-wrap gap-x-5 gap-y-1 text-sm">
                {!student && !match && info.isPending && <Skeleton className="h-4 w-80 max-w-full" />}
                {contact.phone && <Contact icon={Phone} label="phone number" value={contact.phone} href={`tel:${contact.phone}`} />}
                {contact.email && <Contact icon={Mail} label="email" value={contact.email} href={`mailto:${contact.email}`} />}
                {contact.nic && <Contact icon={IdCard} label="NIC" value={contact.nic} />}
                {contact.city && <Contact icon={MapPin} value={contact.city} />}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {can("/admin/manage/payment-update") && (
              <Button asChild size="sm"><Link href={`/admin/manage/payment-update?student_id=${encodeURIComponent(record.number)}`}><CreditCard className="mr-2 h-4 w-4" />Add payment</Link></Button>
            )}
            {can("/admin/tickets") && (
              <Button asChild variant="outline" size="sm"><Link href={`/admin/tickets/create?student_number=${encodeURIComponent(record.number)}&name=${encodeURIComponent(name ?? "")}`}><Ticket className="mr-2 h-4 w-4" />New ticket</Link></Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="w-9 px-0" aria-label="More actions" title="More actions">
                  {refreshing && student ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreHorizontal className="h-4 w-4" />}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={refresh} disabled={refreshing}><RefreshCw className="mr-2 h-4 w-4" />Refresh</DropdownMenuItem>
                {(student || match) && (
                  <DropdownMenuItem onSelect={() => setConfirming(true)} className={cn(active && "text-destructive focus:text-destructive dark:text-red-400 dark:focus:text-red-400")}>
                    {active ? <UserX className="mr-2 h-4 w-4" /> : <UserCheck className="mr-2 h-4 w-4" />}{active ? "Deactivate account" : "Activate account"}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        {/* When the record cannot load, the tabs below say so */}
        {(info.data || info.isPending) && (
          // The 1px gaps show the border colour, so the lines stay right in 2 and in 4 columns
          <div className="grid grid-cols-2 gap-px border-t bg-border lg:grid-cols-4">
            <Figure loading={!info.data} label={due < 0 ? "Paid too much" : "Balance due"} value={lkr(Math.abs(due))} alert={due > 0} onClick={() => setTab("payments")} />
            <Figure loading={!info.data} label="Slips to check" value={slips} onClick={() => setTab("payments")} />
            <Figure loading={!info.data} label="Courses" value={courses.length} onClick={() => setTab("courses")} />
            <Figure loading={!info.data} label="Ready for a certificate" value={`${courses.filter((course) => course.certificate_eligibility).length} of ${courses.length}`} onClick={() => setTab("courses")} />
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <StudentRecordTabs record={record} tab={tab} onTabChange={setTab} profile={false} journey={<StudentJourney record={record} />} />
        <aside aria-labelledby="student-profile" className="space-y-4">
          <h2 id="student-profile" className="flex h-[2.625rem] items-center text-sm font-semibold">Profile</h2>
          <StudentProfile info={info} narrow />
        </aside>
      </div>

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

/** What staff often come here to do next. The titles and descriptions come from the list of admin pages. */
const TASK_ICONS: Record<string, typeof Phone> = {
  "/admin/manage/enroll": UserPlus,
  "/admin/manage/password-reset": KeyRound,
  "/admin/manage/login-as": LogIn,
  "/admin/account-activation": UserCheck,
};
const TASKS = ADMIN_PAGES.filter((page) => page.href in TASK_ICONS);

const ROW_STYLE = "flex w-full items-center gap-3 px-4 py-3 text-left text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

/** Below the search box while nothing is searched: the last students, and other student pages. */
function StartPanels({ recent, onOpen }: { recent: RecentStudent[]; onOpen: (student: RecentStudent) => void }) {
  const { can } = useAdminAccess();
  const tasks = TASKS.filter((page) => can(page.href));
  const arrow = <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />;

  return (
    <div className={cn("grid grid-cols-1 items-start gap-6", tasks.length > 0 && "lg:grid-cols-2")}>
      <Card className="overflow-hidden">
        <h2 className="border-b px-4 py-3 text-sm font-semibold">Recent students</h2>
        {recent.length > 0 ? (
          <ul className="divide-y">
            {recent.map((student) => (
              <li key={student.username}>
                <button type="button" onClick={() => onOpen(student)} className={ROW_STYLE}>
                  <StudentAvatar name={student.name} />
                  <span className="min-w-0">
                    <span className="block break-words font-medium">{student.name}</span>
                    <span className="block text-xs text-muted-foreground">{student.username}</span>
                  </span>
                  {arrow}
                </button>
              </li>
            ))}
          </ul>
        ) : <EmptyState icon={UserSearch} title="No recent students" description="The students you open show here until you close this tab." />}
      </Card>

      {tasks.length > 0 && (
        <Card className="overflow-hidden">
          <h2 className="border-b px-4 py-3 text-sm font-semibold">Student tasks</h2>
          <ul className="divide-y">
            {tasks.map(({ href, title, description }) => {
              const Icon = TASK_ICONS[href];
              return (
                <li key={href}>
                  <Link href={href} className={ROW_STYLE}>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted"><Icon className="h-4 w-4 text-muted-foreground" aria-hidden /></span>
                    <span className="min-w-0">
                      <span className="block font-medium">{title}</span>
                      <span className="block text-xs text-muted-foreground">{description}</span>
                    </span>
                    {arrow}
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}

function FindStudent() {
  const params = useSearchParams();
  const number = params.get("student") ?? "";
  const urlText = params.get("q") ?? "";
  const list = backToList(params.get("from"));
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
      {/* The same in every state, so the box does not move while you type */}
      <Card className="px-4 py-8 text-center sm:px-8">
        <h1 className="font-headline text-3xl font-semibold">Find Student</h1>
        <p className="mt-1 text-muted-foreground">Search once to see payments, courses, certificates and tickets.</p>
        <form role="search" className="relative mx-auto mt-6 max-w-3xl text-left" onSubmit={(event) => {
          event.preventDefault();
          if (!number && settled && first && (first.exact || students.length === 1)) open(first);
        }}>
          <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input ref={inputRef} autoFocus aria-label="Find a student" placeholder="Student number, name, NIC, phone or email" autoComplete="off" spellCheck={false}
            className="h-12 bg-background pl-12 pr-12 text-base md:text-base" value={text} onChange={(event) => type(event.target.value)} />
          <span className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center">
            {!number && searching && search.isFetching && <Loader2 className="mr-2 h-4 w-4 animate-spin text-muted-foreground" aria-label="Searching" />}
            {text && <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={clear} aria-label="Clear" title="Clear"><X className="h-4 w-4" /></Button>}
          </span>
        </form>
        <p className="mt-3 text-xs text-muted-foreground">A part is enough, such as the last digits of the student number.</p>
      </Card>

      {number ? (
        <div className="space-y-3">
          {list ? (
            <Button asChild variant="ghost" size="sm" className="-ml-3 text-muted-foreground"><Link href={list.href}><ArrowLeft className="mr-2 h-4 w-4" />Back to {list.title}</Link></Button>
          ) : (
            <Button variant="ghost" size="sm" className="-ml-3 text-muted-foreground" onClick={() => go(text.trim())}>
              <ArrowLeft className="mr-2 h-4 w-4" />{searching ? "Back to results" : "Back to search"}
            </Button>
          )}
          <StudentView key={number} number={number} match={match} onLoaded={(student) => setRecent(saveRecentStudent(student))} />
        </div>
      ) : searching ? (
        <div className={cn("space-y-3 transition-opacity", search.isPlaceholderData && "opacity-60")}>
          <DataTable
            rows={students}
            columns={columns(open)}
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
      ) : <StartPanels recent={recent} onOpen={open} />}
    </div>
  );
}

export default function FindStudentPage() {
  return <Suspense><FindStudent /></Suspense>;
}
