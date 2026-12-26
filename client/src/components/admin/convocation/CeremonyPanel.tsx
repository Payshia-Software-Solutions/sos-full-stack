"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { Award, ChevronRight, Edit, FileUp, GraduationCap, Hash, Medal, Package, Printer, UserPen, Users, type LucideIcon } from "lucide-react";
import { StatusBadge } from "@/components/admin/ui";
import { CeremonySummary } from "@/components/admin/convocation/CeremonySummary";
import { EligibleCoursesDialog } from "@/components/admin/convocation/EligibleCoursesDialog";
import { FinalReportButton } from "@/components/admin/convocation/FinalReportButton";
import { FinalizeListButton } from "@/components/admin/convocation/FinalizeListButton";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { getConvocationSummary } from "@/lib/actions/admin-dashboard";
import type { ConvocationCeremony } from "@/lib/types";

const daysText = (days: number) => {
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  return days > 0 ? `in ${days} days` : "finished";
};

type TaskProps = { title: string; description: string; icon: LucideIcon };

function TaskText({ title, description, icon: Icon }: TaskProps) {
  return (
    <>
      <Icon className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground">{description}</span>
      </span>
      <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
    </>
  );
}

const taskClass = "group flex w-full items-start gap-3 rounded-md px-2 py-2.5 text-left hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** A page of the ceremony. Left out when the user may not open it. */
function TaskLink({ href, disabled = false, ...task }: TaskProps & { href: string; disabled?: boolean }) {
  const { can } = useAdminAccess();
  if (can(href) && disabled) return <div className="flex items-start gap-3 px-2 py-2.5 opacity-60"><TaskText {...task} /></div>;
  return can(href) ? <Link href={href} className={taskClass}><TaskText {...task} /></Link> : null;
}

function TaskGroup({ title, children, footer }: { title: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <section className="flex flex-col rounded-lg border p-3">
      <h3 className="px-2 pb-1 text-sm font-semibold">{title}</h3>
      <div className="flex-1">{children}</div>
      {footer && <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t px-2 pt-3">{footer}</div>}
    </section>
  );
}

/** Everything staff do for one ceremony, in the order the work happens. */
export function CeremonyPanel({ ceremony, onEdit, onUpload }: { ceremony: ConvocationCeremony; onEdit: () => void; onUpload: () => void }) {
  const id = String(ceremony.id);
  const summary = useQuery({ queryKey: ["convocation-summary", id], queryFn: () => getConvocationSummary(id), staleTime: 60_000 });
  const [showEligible, setShowEligible] = useState(false);
  const open = String(ceremony.accept_booking) === "1";
  const finalizedAt = ceremony.list_finalized_at;

  return (
    <Card>
      <CardHeader className="flex flex-col justify-between gap-4 space-y-0 sm:flex-row sm:items-start">
        <div className="space-y-2">
          <CardTitle>{ceremony.convocation_name}</CardTitle>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>
              {format(parseISO(ceremony.held_on), "d MMMM yyyy")}
              {summary.data && ` · ${daysText(summary.data.days_left)}`}
            </span>
            <StatusBadge status={open ? "Booking open" : "Booking closed"} tone={open ? "success" : "neutral"} />
            <StatusBadge status={finalizedAt ? "List finalized" : "List not finalized"} tone={finalizedAt ? "success" : "neutral"} />
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={onEdit}><Edit className="mr-2 h-4 w-4" />Edit ceremony</Button>
      </CardHeader>
      <CardContent className="space-y-6">
        {summary.data ? <CeremonySummary data={summary.data} /> : summary.isError ? (
          <div className="flex flex-wrap items-center gap-3 text-sm text-destructive" role="alert">
            The booking numbers did not load.
            <Button variant="outline" size="sm" onClick={() => summary.refetch()}>Try again</Button>
          </div>
        ) : <CeremonySummary />}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <TaskGroup title="Bookings">
            <TaskLink title="Registrations" description="Check bookings, sessions and payments." icon={Users} href={`/admin/manage/convocation?ceremonyId=${id}`} />
            <TaskLink title="Packages" description="Set the prices and what each package includes." icon={Package} href={`/admin/manage/convocation-ceremonies/${id}`} />
            <button type="button" className={taskClass} onClick={() => setShowEligible(true)}>
              <TaskText title="Newly eligible courses" description="Add a course that a student completed after booking." icon={GraduationCap} />
            </button>
          </TaskGroup>

          <TaskGroup title="Student list" footer={
            <>
              <p className="min-w-0 flex-1 basis-40 text-xs text-muted-foreground">
                {finalizedAt
                  ? `Finalized on ${format(parseISO(finalizedAt.replace(" ", "T")), "d MMM yyyy")}. Students see their ceremony numbers.`
                  : "Finalize the list to show students their ceremony numbers."}
              </p>
              <FinalizeListButton convocationId={id} finalizedAt={finalizedAt} showDate={false} />
            </>
          }>
            <TaskLink title="Medals" description="Set the medal rules and see who gets one." icon={Medal} href={`/admin/manage/convocation-medals?ceremonyId=${id}`} />
            <TaskLink title="Ceremony numbers" description="Give each student a number." icon={Hash} href={`/admin/manage/convocation-ceremony-numbers?ceremonyId=${id}`} />
            <button type="button" className={taskClass} onClick={onUpload}>
              <TaskText title="Upload numbers" description="Set the ceremony numbers from a CSV file." icon={FileUp} />
            </button>
          </TaskGroup>

          <TaskGroup title="Certificates and reports" footer={
            <>
              <p className="min-w-0 flex-1 basis-40 text-xs text-muted-foreground">Summary, student lists and podium lists.</p>
              <FinalReportButton convocationId={id} sessionCount={Number(ceremony.session_count)} />
            </>
          }>
            <TaskLink title="Name edits" description="Correct the names on the certificates." icon={UserPen} href={`/admin/manage/convocation-name-edits?ceremonyId=${id}`} />
            <TaskLink title="Generate certificates" description={open ? "Issue a certificate for each booking." : "Only while booking is open."} disabled={!open} icon={Award} href={`/admin/manage/convocation-generate?ceremonyId=${id}`} />
            <TaskLink title="Print certificates" description={open ? "Print certificates and transcripts, one course at a time." : "Only while booking is open."} disabled={!open} icon={Printer} href={`/admin/manage/convocation-generate?ceremonyId=${id}&print=1`} />
          </TaskGroup>
        </div>
      </CardContent>
      <EligibleCoursesDialog ceremonyId={id} open={showEligible} onOpenChange={setShowEligible} />
    </Card>
  );
}
