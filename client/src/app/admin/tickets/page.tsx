"use client";

import { Suspense, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle, Clock, LifeBuoy, Lock, RefreshCw } from "lucide-react";
import { StudentDeskHeader } from "@/components/admin/student-desk-header";
import { DataTable, StatCard, StatusBadge, type DataTableColumn, type DataTableFilter, type DataTableGrouping } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { getAdminTickets } from "@/lib/actions/tickets";
import { compareTickets, isTicketResolved, priorityRank, ticketAge, ticketStatus } from "@/lib/tickets";
import type { Ticket } from "@/lib/types";
import { cn } from "@/lib/utils";

const ticketPath = (ticket: Ticket) => `/admin/tickets/${ticket.id}`;

const searchTicket = (ticket: Ticket) =>
  [`#${ticket.id}`, ticket.subject, ticket.studentName, ticket.studentNumber, ticket.description].join(" ");

const studentLabel = ({ studentName, studentNumber }: Ticket) =>
  studentName && studentNumber && studentName !== studentNumber ? `${studentName} (${studentNumber})` : studentName || studentNumber || "-";

const priorityLabel = (priority: string) => (priority === "High" ? "Urgent" : priority);

const COLUMNS: DataTableColumn<Ticket>[] = [
  { key: "id", header: "#", cell: (t) => <span className="text-muted-foreground">{t.id}</span>, sortValue: (t) => Number(t.id) },
  {
    key: "subject", header: "Subject", sortValue: (t) => t.subject,
    cell: (t) => (
      <div className="md:max-w-48 md:truncate min-[1440px]:max-w-[17rem] min-[1800px]:max-w-xl" title={t.subject}>
        <Link href={ticketPath(t)} className="font-medium hover:text-primary hover:underline">{t.subject}</Link>
        {t.isLocked && <Lock className="ml-1.5 inline h-3.5 w-3.5 text-muted-foreground" aria-label="Locked by staff" />}
        {t.description && <span className="ml-2 text-muted-foreground max-md:hidden">{t.description}</span>}
      </div>
    ),
  },
  { key: "student", header: "Student", cell: (t) => <div className="md:max-w-36 md:truncate 2xl:max-w-44" title={studentLabel(t)}>{studentLabel(t)}</div>, sortValue: studentLabel },
  { key: "category", header: "Category", cell: (t) => t.category, sortValue: (t) => t.category, optional: "shown" },
  {
    key: "priority", header: "Priority", sortValue: (t) => priorityRank(t.priority), optional: "shown",
    cell: (t) => (t.priority === "High" ? <StatusBadge status="Urgent" tone="danger" /> : t.priority),
  },
  {
    key: "assigned", header: "Assigned to", sortValue: (t) => t.assignedTo, optional: "shown",
    cell: (t) => t.assignedTo || <span className="text-muted-foreground">Nobody</span>,
  },
  {
    key: "status", header: "Status",
    cell: (t) => {
      const { label, tone } = ticketStatus(t.status);
      return <StatusBadge status={label} tone={tone} />;
    },
  },
  {
    key: "created", header: "Created", sortValue: (t) => t.createdAt, optional: "shown",
    cell: (t) => <span className="whitespace-nowrap" title={t.createdAt}>{ticketAge(t.createdAt)}</span>,
  },
];

const GROUPINGS: DataTableGrouping<Ticket>[] = [
  { key: "status", label: "Status", value: (t) => ticketStatus(t.status).label },
  { key: "category", label: "Category", value: (t) => t.category },
  { key: "priority", label: "Priority", value: (t) => priorityLabel(t.priority) },
  { key: "assigned", label: "Assigned to", value: (t) => t.assignedTo },
  { key: "student", label: "Student", value: studentLabel },
  { key: "month", label: "Month", value: (t) => t.createdAt?.slice(0, 7) },
];

/** What the list starts with. Other pages link here with ?status=Open and similar. */
const startFilters = (status: string | null): Record<string, string> => {
  if (status && isTicketResolved(status)) return { show: "Resolved" };
  if (status === "Open" || status === "In Progress" || status === "Snooze") return { status: ticketStatus(status).label };
  return { show: "Active" };
};

function TicketsPageContent() {
  const router = useRouter();
  const status = useSearchParams().get("status");
  const { user } = useAuth();
  const { data, isPending, isFetching, error, refetch } = useQuery({ queryKey: ["admin-tickets"], queryFn: getAdminTickets });

  const tickets = useMemo(() => data && [...data].sort(compareTickets), [data]);
  const active = tickets?.filter((t) => !isTicketResolved(t.status)) ?? [];

  const username = user?.username;
  const filters = useMemo((): DataTableFilter<Ticket>[] => [
    { key: "show", label: "Show", value: (t) => (isTicketResolved(t.status) ? "Resolved" : "Active"), options: ["Active", "Resolved"] },
    { key: "status", label: "Status", value: (t) => ticketStatus(t.status).label, options: ["Open", "In Progress", "Waiting"] },
    {
      key: "assigned", label: "Assigned to", options: ["Me", "Nobody", "Others"],
      value: (t) => (!t.assignedTo ? "Nobody" : t.assignedTo === username ? "Me" : "Others"),
    },
    { key: "priority", label: "Priority", value: (t) => priorityLabel(t.priority), options: ["Urgent", "Medium", "Low"] },
    { key: "category", label: "Category", value: (t) => t.category, options: [...new Set(tickets?.map((t) => t.category))].sort() },
  ], [tickets, username]);

  const stat = (count: number) => (tickets ? count.toLocaleString() : "-");

  return (
    <div className="space-y-8 p-4 pb-20 md:p-8">
      <StudentDeskHeader activeTab="tickets" />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Active" value={stat(active.length)} icon={Clock} loading={isPending} />
        <StatCard label="Urgent" value={stat(active.filter((t) => t.priority === "High").length)} icon={AlertTriangle} loading={isPending} />
        <StatCard label="Resolved" value={stat((tickets?.length ?? 0) - active.length)} icon={CheckCircle} loading={isPending} />
        <StatCard label="Total" value={stat(tickets?.length ?? 0)} icon={LifeBuoy} loading={isPending} />
      </div>

      <DataTable
        key={status}
        rows={tickets}
        columns={COLUMNS}
        getRowId={(t) => String(t.id)}
        rowAction={(t) => () => router.push(ticketPath(t))}
        saveColumnsAs="tickets"
        loading={isPending}
        error={error?.message}
        onRetry={refetch}
        searchText={searchTicket}
        searchPlaceholder="Search by ticket #, subject or student"
        filters={filters}
        startFilters={startFilters(status)}
        groupings={GROUPINGS}
        pageSize={25}
        toolbar={
          <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => refetch()} disabled={isFetching} aria-label="Refresh" title="Refresh">
            <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} />
          </Button>
        }
        emptyTitle="No tickets yet"
        emptyDescription="Use Log Ticket to add one for a student."
      />
    </div>
  );
}

export default function AdminTicketsPage() {
  return (
    <Suspense>
      <TicketsPageContent />
    </Suspense>
  );
}
