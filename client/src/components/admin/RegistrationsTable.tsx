"use client";

import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CreditCard, Download, FileText, Loader2, MessageSquare } from "lucide-react";
import { DataTable, newTableQuery, RowButton, RowButtons, type DataTableColumn, type DataTableFilter } from "@/components/admin/ui";
import { RegistrationSlipsDialog } from "@/components/admin/RegistrationSlipsDialog";
import { UserActionDialog } from "@/components/admin/UserActionDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { getParentCourses } from "@/lib/actions/courses";
import { LMS_API_URL } from "@/lib/config";
import { downloadCsv, type CsvColumn } from "@/lib/csv";

type Registration = {
  id: string;
  index_number: string | null;
  first_name: string | null;
  last_name: string | null;
  email_address: string | null;
  phone_number: string | null;
  /** Id of the parent course the student chose */
  selected_course: string | null;
  aprroved_status: string;
  created_at: string | null;
  slip_paths: string | null;
  activated_by: string | null;
  activated_at: string | null;
};

const EXPORT_LIMIT = 10000;

const pad = (n: number) => String(n).padStart(2, "0");
const toDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const twoMonthsAgo = () => {
  const d = new Date();
  d.setMonth(d.getMonth() - 2);
  return toDay(d);
};

const nameOf = (r: Registration) => `${r.first_name ?? ""} ${r.last_name ?? ""}`.trim();
const minute = (time: string | null) => (time ? <span className="whitespace-nowrap">{time.slice(0, 16)}</span> : "-");

const fetchRegistrations = async (params: Record<string, string>): Promise<{ data: Registration[]; total: number }> => {
  const { status, ...rest } = params;
  const res = await fetch(`${LMS_API_URL}/temp-users/status/${status}?${new URLSearchParams(rest)}`);
  if (!res.ok) throw new Error(`The registrations did not load (HTTP ${res.status}).`);
  const { data, total } = await res.json();
  return { data: data ?? [], total: Number(total ?? 0) };
};

const csvColumns = (courseOf: (r: Registration) => string): CsvColumn<Registration>[] => [
  ["Ref ID", (r) => r.id],
  ["Index Number", (r) => r.index_number],
  ["Name", nameOf],
  ["Email", (r) => r.email_address],
  ["Phone", (r) => r.phone_number],
  ["Course", courseOf],
  ["Status", (r) => r.aprroved_status],
  ["Registered Date", (r) => r.created_at],
];

const SLIP_FILTER: DataTableFilter<Registration>[] = [
  { key: "with_slips", label: "Payment slip", options: [{ value: "1", label: "With a slip" }] },
];

/** Student registrations of one status. The server searches and pages. */
export function RegistrationsTable({ status, courses }: { status: "Not_Approved" | "Approved"; courses: any[] }) {
  const pending = status === "Not_Approved";
  const queryClient = useQueryClient();
  const [query, setQuery] = useState(() => ({ ...newTableQuery(25), filters: (pending ? { with_slips: "1" } : {}) as Record<string, string> }));
  const [from, setFrom] = useState(twoMonthsAgo);
  const [to, setTo] = useState(() => toDay(new Date()));
  const [slipsOf, setSlipsOf] = useState<string | null>(null);
  const [slipsOpen, setSlipsOpen] = useState(false);

  const conditions = { status, search: useDebouncedValue(query.search.trim()), start_date: from, end_date: to, ...query.filters };
  const params = { ...conditions, page: String(query.page), limit: String(query.pageSize) };
  const list = useQuery({
    queryKey: ["registrations", params],
    queryFn: () => fetchRegistrations(params),
    placeholderData: keepPreviousData,
  });

  const parentCourses = useQuery({ queryKey: ["parent-courses"], queryFn: getParentCourses, staleTime: 5 * 60 * 1000 });
  const courseOf = (r: Registration) => {
    if (!r.selected_course) return "";
    const course = parentCourses.data?.find((c) => String(c.id) === String(r.selected_course));
    return course?.course_name ?? `Course ID ${r.selected_course}`;
  };

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["registrations"] });

  const exportMutation = useMutation({
    mutationFn: () => fetchRegistrations({ ...conditions, page: "1", limit: String(EXPORT_LIMIT) }),
    onSuccess: ({ data }) => downloadCsv(`${pending ? "Pending_Registrations" : "Recent_Activations"}_${toDay(new Date())}.csv`, csvColumns(courseOf), data),
    onError: (e: Error) => toast({ variant: "destructive", title: "Export failed", description: e.message }),
  });

  const resendSms = useMutation({
    mutationFn: async (r: Registration) => {
      const res = await fetch(`${LMS_API_URL}/temp-users/${r.id}/resend-sms`, { method: "POST" });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || "Try again.");
    },
    onSuccess: (_, r) => toast({ title: "SMS sent again", description: nameOf(r) }),
    onError: (e: Error) => toast({ variant: "destructive", title: "SMS not sent", description: e.message }),
  });

  const changeDates = (change: () => void) => {
    change();
    setQuery({ ...query, page: 1 });
  };

  const columns: DataTableColumn<Registration>[] = [
    { key: "id", header: "Ref ID", cell: (r) => <span className="font-medium">#{r.id}</span> },
    ...(pending ? [] : [{ key: "index", header: "Index number", cell: (r: Registration) => <span className="font-medium">{r.index_number}</span> }]),
    { key: "name", header: "Name", cell: nameOf },
    { key: "email", header: "Email", cell: (r) => <span className="break-all">{r.email_address || "-"}</span>, optional: "shown" },
    { key: "phone", header: "Phone", cell: (r) => r.phone_number || "-", optional: pending ? "shown" : "hidden" },
    { key: "course", header: "Course", cell: (r) => (parentCourses.isPending ? "" : courseOf(r) || "-"), optional: pending ? "shown" : "hidden" },
    { key: "registered", header: "Registered", cell: (r) => minute(r.created_at), optional: "shown" },
    ...(pending ? [] : [
      { key: "activated_by", header: "Activated by", cell: (r: Registration) => r.activated_by || <span className="text-muted-foreground">Not recorded</span>, optional: "shown" as const },
      { key: "activated_at", header: "Activated", cell: (r: Registration) => minute(r.activated_at), optional: "hidden" as const },
    ]),
    {
      key: "actions", header: "Actions", align: "right",
      cell: (r) => (
        <RowButtons>
          {pending ? (
            <RowButton label={r.slip_paths ? `Payment slips of ${nameOf(r)}` : "No payment slip"} icon={FileText} disabled={!r.slip_paths}
              onClick={() => { setSlipsOf(r.id); setSlipsOpen(true); }} />
          ) : (
            <>
              <RowButton label={`Add a payment for ${nameOf(r)}`} icon={CreditCard} href={`/admin/manage/payment-update?student_id=${r.index_number}`} />
              <RowButton label={`Send the activation SMS to ${nameOf(r)} again`} icon={MessageSquare}
                disabled={resendSms.isPending} onClick={() => resendSms.mutate(r)} />
            </>
          )}
          <UserActionDialog user={r} courses={courses} chosenCourse={courseOf(r)} onSuccess={refresh} />
        </RowButtons>
      ),
    },
  ];

  return (
    <>
      <DataTable
        rows={list.data?.data}
        columns={columns}
        getRowId={(r) => String(r.id)}
        saveColumnsAs={pending ? "registrations-pending" : "registrations-approved"}
        remote={{ query, onQueryChange: setQuery, total: list.data?.total ?? 0, updating: list.isPlaceholderData }}
        loading={list.isPending}
        error={list.error?.message}
        onRetry={refresh}
        searchPlaceholder="Search by name, email, phone or ID"
        filters={pending ? SLIP_FILTER : undefined}
        toolbar={
          <>
            <Input type="date" aria-label="Registered from" className="h-9 w-36 max-md:w-40" value={from} max={to || undefined} onChange={(e) => changeDates(() => setFrom(e.target.value))} />
            <Input type="date" aria-label="Registered to" className="h-9 w-36 max-md:w-40" value={to} min={from || undefined} onChange={(e) => changeDates(() => setTo(e.target.value))} />
            <Button variant="outline" size="sm" className="h-9" disabled={exportMutation.isPending || parentCourses.isPending || !list.data?.total} onClick={() => exportMutation.mutate()}>
              {exportMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}Export
            </Button>
          </>
        }
        emptyTitle={pending ? "No pending registrations" : "No activated accounts"}
        emptyDescription="Only registrations between the two dates show here."
      />
      <RegistrationSlipsDialog registrationId={slipsOf} open={slipsOpen} onOpenChange={setSlipsOpen} />
    </>
  );
}
