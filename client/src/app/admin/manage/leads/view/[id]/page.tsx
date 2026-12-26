"use client";

import { use, type ReactNode } from "react";
import Link from "next/link";
import { Pencil } from "lucide-react";
import { useBatches } from "@/components/admin/leads/CoursePicker";
import { LeadHistory } from "@/components/admin/leads/LeadHistory";
import { LeadPageState } from "@/components/admin/leads/LeadPageState";
import { PageHeader, StatusBadge } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Lead } from "@/lib/actions/leads";
import { leadStage, sourceLabel } from "@/lib/leads";
import { cn } from "@/lib/utils";

/** Every step that a lead of each type can go through, in order. */
const LIFECYCLES: Record<Lead["student_type"], string[]> = {
  New: [
    "Received", "Course Info Provided", "Follow-up", "Registration Link Sent", "Registration Completed", "Payment Verified",
    "Student Registered", "Welcome Message Sent", "Study Pack Ordered", "Study Pack Dispatched", "Added to WhatsApp / LMS",
    "Course Started", "Progress Monitoring", "Assessment Verified", "Certificate Approved", "Certificate Printed",
    "Certificate Issued", "Alumni Updated", "Lost",
  ],
  Old: ["Verify Details", "Identify Requirement", "Offer Next Batch", "Registration Process", "Completed", "Lost"],
  Ongoing: ["Verify Details", "Identify Issue", "Assign Department", "Escalate to Manager", "Student Confirmation", "Ticket Closed"],
};

export default function ViewLeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <LeadPageState id={id}>{(lead) => <LeadDetails lead={lead} />}</LeadPageState>;
}

const Detail = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="min-w-0">
    <dt className="text-sm text-muted-foreground">{label}</dt>
    <dd className="break-words">{children || "-"}</dd>
  </div>
);

function LeadDetails({ lead }: { lead: Lead }) {
  const { data: batches = [] } = useBatches();
  const stage = leadStage(lead.status);
  const steps = LIFECYCLES[lead.student_type] ?? LIFECYCLES.Ongoing;
  const current = steps.indexOf(lead.status);
  const course = lead.course_id && lead.course_id !== "general"
    ? batches.find((batch) => batch.courseCode === lead.course_id || String(batch.id) === lead.course_id)?.name ?? lead.course_id
    : "General inquiry";

  return (
    <>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-3">{lead.full_name}<StatusBadge status={stage.label} tone={stage.tone} /></span>}
        description={`${lead.student_type} student. Source: ${sourceLabel(lead.source)}. Added ${lead.created_at.slice(0, 10)}`}
        actions={<Button asChild><Link href={`/admin/manage/leads/edit/${lead.id}`}><Pencil className="mr-2 h-4 w-4" />Edit lead</Link></Button>}
      />

      <Card className="space-y-3 p-4 md:p-6">
        <h2 className="font-semibold">Progress</h2>
        <ol className="flex flex-wrap gap-2 text-sm">
          {steps.map((step, i) => (
            <li key={step} aria-current={i === current ? "step" : undefined}
              className={cn(
                "rounded-md border px-3 py-1.5",
                i === current ? "border-primary bg-primary text-primary-foreground"
                  : i < current && lead.status !== "Lost" ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground"
              )}>
              {i + 1}. {step}
            </li>
          ))}
        </ol>
      </Card>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
        <Card className="space-y-6 p-4 md:p-6 xl:col-span-2">
          <h2 className="font-semibold">Details</h2>
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Detail label="Phone">{lead.phone_number}</Detail>
            <Detail label="Email">{lead.email}</Detail>
            <Detail label="Student number">{lead.student_number}</Detail>
            <Detail label="Course or batch">{course}</Detail>
            <Detail label="Assigned to">{lead.assigned_to}</Detail>
            {lead.student_type === "Old" && (
              <>
                <Detail label="Requirement">{lead.requirement_type}</Detail>
                <Detail label="Course completed">{Number(lead.course_completed) ? "Yes" : "No"}</Detail>
              </>
            )}
            {lead.student_type === "Ongoing" && (
              <>
                <Detail label="Issue">{lead.issue_type}</Detail>
                <Detail label="Department">{lead.assigned_department}</Detail>
              </>
            )}
            <div className="sm:col-span-2"><Detail label="Notes"><span className="whitespace-pre-wrap">{lead.notes || "-"}</span></Detail></div>
          </dl>
        </Card>
        <LeadHistory logs={lead.logs} />
      </div>
    </>
  );
}
