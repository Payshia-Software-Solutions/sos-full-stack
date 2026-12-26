"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle, Clock, MessageCircle, Percent, Phone, RefreshCw, Users } from "lucide-react";
import { useBatches } from "@/components/admin/leads/CoursePicker";
import { StudentDeskHeader } from "@/components/admin/student-desk-header";
import { DataTable, StatCard, StatusBadge, type DataTableColumn, type DataTableFilter, type DataTableGrouping } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { getLeads, getLeadStats, type Lead } from "@/lib/actions/leads";
import { LEAD_SOURCES, LEAD_STAGES, leadStage, sourceLabel, whatsAppUrl } from "@/lib/leads";
import { cn } from "@/lib/utils";

const FILTERS: DataTableFilter<Lead>[] = [
  { key: "stage", label: "Stage", value: (lead) => leadStage(lead.status).value, options: LEAD_STAGES },
  { key: "source", label: "Source", value: (lead) => lead.source, options: LEAD_SOURCES },
];

const searchLead = (lead: Lead) => [lead.full_name, lead.phone_number, lead.email, lead.student_number].join(" ");

const editPath = (lead: Lead) => `/admin/manage/leads/edit/${lead.id}`;

export default function LeadManagementPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const leads = useQuery({ queryKey: ["leads"], queryFn: () => getLeads() });
  const stats = useQuery({ queryKey: ["leadStats"], queryFn: getLeadStats });
  const { data: batches = [] } = useBatches();

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["leads"] });
    queryClient.invalidateQueries({ queryKey: ["leadStats"] });
  };

  const courseNames = new Map(batches.flatMap((batch) => [[String(batch.id), batch.name], [batch.courseCode, batch.name]] as const));
  const courseName = ({ course_id }: Lead) =>
    course_id && course_id !== "general" ? courseNames.get(course_id) ?? course_id : "General inquiry";

  const groupings: DataTableGrouping<Lead>[] = [
    { key: "stage", label: "Stage", value: (lead) => leadStage(lead.status).label },
    { key: "source", label: "Source", value: (lead) => sourceLabel(lead.source) },
    { key: "course", label: "Course", value: courseName },
    { key: "assigned", label: "Assigned to", value: (lead) => lead.assigned_to },
    { key: "month", label: "Month", value: (lead) => lead.created_at.slice(0, 7) },
  ];

  const columns: DataTableColumn<Lead>[] = [
    {
      key: "name", header: "Name", sortValue: (lead) => lead.full_name,
      cell: (lead) => (
        <Link href={editPath(lead)} className="font-medium hover:text-primary hover:underline">{lead.full_name}</Link>
      ),
    },
    {
      key: "phone", header: "Phone",
      cell: (lead) => lead.phone_number || <span className="text-muted-foreground">No phone</span>,
    },
    { key: "email", header: "Email", cell: (lead) => <span className="break-all">{lead.email || "-"}</span>, optional: "hidden" },
    { key: "source", header: "Source", cell: (lead) => sourceLabel(lead.source), sortValue: (lead) => sourceLabel(lead.source), optional: "shown" },
    {
      key: "stage", header: "Stage",
      cell: (lead) => {
        const { label, tone } = leadStage(lead.status);
        return <StatusBadge status={label} tone={tone} />;
      },
    },
    { key: "course", header: "Course", cell: courseName, sortValue: courseName, optional: "shown" },
    { key: "assigned", header: "Assigned to", cell: (lead) => lead.assigned_to || "-", sortValue: (lead) => lead.assigned_to, optional: "shown" },
    {
      key: "created", header: "Inquiry date", optional: "shown", sortValue: (lead) => lead.created_at,
      cell: (lead) => <span className="whitespace-nowrap">{lead.created_at.slice(0, 10)}</span>,
    },
    {
      key: "actions", header: "Reach", align: "right",
      cell: (lead) => {
        const chat = whatsAppUrl(lead.phone_number, `Hello ${lead.full_name}, thank you for inquiring about our courses at Pharmacollege.`);
        return (
          <div className="flex items-center justify-end gap-1">
            {chat && (
              <Button variant="ghost" size="icon" className="h-7 w-7 max-md:h-9 max-md:w-9" asChild>
                <a href={chat} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${lead.full_name}`} title="WhatsApp"><MessageCircle className="h-4 w-4" /></a>
              </Button>
            )}
            {lead.phone_number && (
              <Button variant="ghost" size="icon" className="h-7 w-7 max-md:h-9 max-md:w-9" asChild>
                <a href={`tel:${lead.phone_number}`} aria-label={`Call ${lead.full_name}`} title="Call"><Phone className="h-4 w-4" /></a>
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  const stat = (value: number | undefined, unit = "") => (value === undefined ? "-" : `${value.toLocaleString()}${unit}`);

  return (
    <div className="space-y-8 p-4 pb-20 md:p-8">
      <StudentDeskHeader activeTab="leads" />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total inquiries" value={stat(stats.data?.total_leads)} icon={Users} loading={stats.isPending} />
        <StatCard label="Follow-up" value={stat(stats.data?.follow_up_count)} icon={Clock} loading={stats.isPending} />
        <StatCard label="Enrolled (won)" value={stat(stats.data?.converted_count)} icon={CheckCircle} loading={stats.isPending} />
        <StatCard label="Conversion" value={stat(stats.data?.conversion_rate, "%")} icon={Percent} loading={stats.isPending} />
      </div>

      <DataTable
        rows={leads.data}
        columns={columns}
        getRowId={(lead) => String(lead.id)}
        rowAction={(lead) => () => router.push(editPath(lead))}
        saveColumnsAs="leads"
        loading={leads.isPending}
        error={leads.error?.message}
        onRetry={refresh}
        searchText={searchLead}
        searchPlaceholder="Search by name, phone or email"
        filters={FILTERS}
        groupings={groupings}
        pageSize={25}
        toolbar={
          <Button variant="ghost" size="icon" className="h-9 w-9" onClick={refresh} disabled={leads.isFetching} aria-label="Refresh" title="Refresh">
            <RefreshCw className={cn("h-4 w-4", leads.isFetching && "animate-spin")} />
          </Button>
        }
        emptyTitle="No leads yet"
        emptyDescription="Use New Lead to add the first inquiry."
      />
    </div>
  );
}
