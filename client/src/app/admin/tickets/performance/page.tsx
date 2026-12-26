"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle, Clock, Users } from "lucide-react";
import { StudentDeskHeader } from "@/components/admin/student-desk-header";
import { DataTable, StatCard, StatusBadge, type DataTableColumn } from "@/components/admin/ui";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getAdminTickets } from "@/lib/actions/tickets";
import { getStaffMembers } from "@/lib/actions/users";
import { compareTickets, isTicketResolved, ticketAge, ticketsByStaff, ticketStatus, workload, type StaffTickets } from "@/lib/tickets";
import type { StaffMember, Ticket } from "@/lib/types";

const DAY = 24 * 60 * 60 * 1000;

const COLUMNS: DataTableColumn<StaffTickets>[] = [
  {
    key: "name", header: "Staff member", sortValue: (row) => row.staff.name,
    cell: (row) => <><span className="font-medium">{row.staff.name}</span> <span className="text-muted-foreground">{row.staff.username}</span></>,
  },
  { key: "email", header: "Email", cell: (row) => <span className="break-all">{row.staff.email || "-"}</span>, optional: "hidden" },
  {
    key: "workload", header: "Workload", sortValue: (row) => row.active,
    cell: (row) => {
      const { label, tone } = workload(row.active);
      return <StatusBadge status={label} tone={tone} />;
    },
  },
  { key: "assigned", header: "Assigned", align: "right", total: true, cell: (row) => row.tickets.length, sortValue: (row) => row.tickets.length },
  { key: "active", header: "Active", align: "right", total: true, cell: (row) => row.active, sortValue: (row) => row.active },
  { key: "urgent", header: "Urgent", align: "right", total: true, cell: (row) => row.urgent, sortValue: (row) => row.urgent, optional: "shown" },
  { key: "resolved", header: "Resolved", align: "right", total: true, cell: (row) => row.resolved, sortValue: (row) => row.resolved },
  { key: "rate", header: "Resolved %", align: "right", cell: (row) => (row.rate === null ? "-" : `${row.rate}%`), sortValue: (row) => row.rate },
  { key: "rating", header: "Rating", align: "right", cell: (row) => row.rating?.toFixed(1) ?? "-", sortValue: (row) => row.rating, optional: "hidden" },
];

const ticketPath = (ticket: Ticket) => `/admin/tickets/${ticket.id}`;

const TICKET_COLUMNS: DataTableColumn<Ticket>[] = [
  { key: "id", header: "#", cell: (t) => <span className="text-muted-foreground">{t.id}</span>, sortValue: (t) => Number(t.id) },
  {
    key: "subject", header: "Subject", sortValue: (t) => t.subject,
    cell: (t) => (
      <div className="md:max-w-xs md:truncate" title={t.subject}>
        <Link href={ticketPath(t)} className="font-medium hover:text-primary hover:underline">{t.subject}</Link>
      </div>
    ),
  },
  { key: "category", header: "Category", cell: (t) => t.category, sortValue: (t) => t.category },
  {
    key: "status", header: "Status", sortValue: (t) => ticketStatus(t.status).label,
    cell: (t) => {
      const { label, tone } = ticketStatus(t.status);
      return <StatusBadge status={label} tone={tone} />;
    },
  },
  { key: "created", header: "Created", cell: (t) => <span className="whitespace-nowrap">{ticketAge(t.createdAt)}</span>, sortValue: (t) => t.createdAt },
];

export default function StaffPerformancePage() {
  const router = useRouter();
  const [days, setDays] = useState("all");
  const [openStaffId, setOpenStaffId] = useState<string | null>(null);

  const tickets = useQuery<Ticket[]>({ queryKey: ["admin-tickets"], queryFn: getAdminTickets });
  const staff = useQuery<StaffMember[]>({ queryKey: ["staffMembers"], queryFn: getStaffMembers, staleTime: 1000 * 60 * 5 });
  const loading = tickets.isPending || staff.isPending;

  const inPeriod = useMemo(() => {
    if (days === "all") return tickets.data;
    const since = Date.now() - Number(days) * DAY;
    return tickets.data?.filter((t) => t.createdAt && new Date(t.createdAt).getTime() >= since);
  }, [tickets.data, days]);

  const rows = useMemo(() => staff.data && inPeriod && ticketsByStaff(staff.data, inPeriod), [staff.data, inPeriod]);

  const active = inPeriod?.filter((t) => !isTicketResolved(t.status)) ?? [];
  const total = inPeriod?.length ?? 0;
  const unassigned = active.filter((t) => !t.assignedTo || t.assignedTo.toLowerCase() === "unassigned").length;
  const stat = (value: string | number) => (rows ? value : "-");

  const openRow = rows?.find((row) => row.staff.id === openStaffId);

  return (
    <div className="space-y-8 p-4 pb-20 md:p-8">
      <StudentDeskHeader activeTab="performance" />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Staff with tickets" value={stat(`${rows?.filter((row) => row.tickets.length > 0).length} / ${rows?.length}`)} icon={Users} loading={loading} />
        <StatCard label="Resolved" value={stat(total ? `${Math.round(((total - active.length) / total) * 100)}%` : "-")} icon={CheckCircle} loading={loading} />
        <StatCard label="Active tickets" value={stat(active.length)} note={rows && `${unassigned} assigned to nobody`} icon={Clock} loading={loading} />
        <StatCard label="Urgent" value={stat(active.filter((t) => t.priority === "High").length)} icon={AlertTriangle} loading={loading} />
      </div>

      <DataTable
        rows={rows}
        columns={COLUMNS}
        getRowId={(row) => row.staff.id}
        rowAction={(row) => () => setOpenStaffId(row.staff.id)}
        saveColumnsAs="staff-performance"
        loading={loading}
        error={(tickets.error ?? staff.error)?.message}
        onRetry={() => { tickets.refetch(); staff.refetch(); }}
        searchText={({ staff: { name, username, email } }) => [name, username, email].join(" ")}
        searchPlaceholder="Search by name, username or email"
        filters={[{ key: "workload", label: "Workload", value: (row) => workload(row.active).label, options: ["Heavy", "Moderate", "Balanced", "Available"] }]}
        toolbar={
          <Select value={days} onValueChange={setDays}>
            <SelectTrigger className="h-9 w-36" aria-label="Tickets created"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All time</SelectItem>
              <SelectItem value="30">Last 30 days</SelectItem>
              <SelectItem value="7">Last 7 days</SelectItem>
            </SelectContent>
          </Select>
        }
        emptyTitle="No staff members yet"
      />

      <Dialog open={openRow !== undefined} onOpenChange={(open) => !open && setOpenStaffId(null)}>
        <DialogContent className="max-h-[85vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Tickets of {openRow?.staff.name}</DialogTitle>
            <DialogDescription>{days === "all" ? "Every ticket assigned to them." : `Tickets from the last ${days} days.`}</DialogDescription>
          </DialogHeader>
          {openRow && (
            <DataTable
              rows={[...openRow.tickets].sort(compareTickets)}
              columns={TICKET_COLUMNS}
              getRowId={(t) => String(t.id)}
              rowAction={(t) => () => router.push(ticketPath(t))}
              searchText={(t) => `#${t.id} ${t.subject}`}
              searchPlaceholder="Search by ticket # or subject"
              pageSize={25}
              emptyTitle="No tickets"
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
