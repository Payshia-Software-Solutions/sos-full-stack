"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { CheckCircle2, ChevronDown, Circle, CircleDashed, CircleDot } from "lucide-react";
import { facts, Loaded, type useStudentRecord } from "@/components/admin/students/StudentRecord";
import { StatusBadge } from "@/components/admin/ui";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { getStudentJourney } from "@/lib/actions/student-journey";
import { accountSteps, courseJourney, type Journey, type JourneyCourse, type JourneyStep, type StepState } from "@/lib/student-journey";
import type { ApiPaymentRecord } from "@/lib/types";
import { cn } from "@/lib/utils";

const ICONS: Record<StepState, { icon: typeof Circle; label: string; className: string }> = {
  done: { icon: CheckCircle2, label: "Done", className: "text-green-700 dark:text-green-300" },
  open: { icon: CircleDot, label: "Not finished", className: "text-amber-700 dark:text-amber-300" },
  todo: { icon: Circle, label: "Not started", className: "text-muted-foreground" },
  missing: { icon: CircleDashed, label: "Not recorded", className: "text-muted-foreground" },
};

function Step({ step, current, number }: { step: JourneyStep; current: boolean; number: string }) {
  const { can } = useAdminAccess();
  const { icon: Icon, label, className } = ICONS[step.state];
  const href = step.key === "payment" ? `${step.href}?student_id=${encodeURIComponent(number)}` : step.href;
  const when = step.date ?? (step.date === null ? "Date not recorded" : step.state === "missing" && !step.detail ? "Not recorded" : null);

  return (
    <li className={cn("flex items-start gap-3 px-4 py-3 text-sm", current && "bg-accent/60")} aria-current={current ? "step" : undefined}>
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", className)} role="img" aria-label={label} />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {href && can(href)
            ? <Link href={href} className="rounded font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{step.title}</Link>
            : <span className="font-medium">{step.title}</span>}
          {current && <StatusBadge status="Now here" tone="info" />}
        </p>
        {step.detail && <p className="break-words text-muted-foreground">{step.detail}</p>}
      </div>
      <div className="max-w-[40%] shrink-0 text-right">
        {when && <p className={cn("tabular-nums", !step.date && "text-muted-foreground")}>{when}</p>}
        {step.by !== undefined && <p className="break-words text-xs text-muted-foreground">{step.by ? `by ${step.by}` : "Name not recorded"}</p>}
      </div>
    </li>
  );
}

const Steps = ({ steps, current, number }: { steps: JourneyStep[]; current?: JourneyStep; number: string }) => (
  <ol className="divide-y border-t">
    {steps.map((step) => <Step key={step.key} step={step} current={step.key === current?.key} number={number} />)}
  </ol>
);

function CourseJourney({ course, journey, open, number }: { course: JourneyCourse; journey: Journey; open: boolean; number: string }) {
  const { steps, current, next, idleDays } = journey;
  const figures = [
    { label: "Now at", value: current?.title ?? "Finished" },
    { label: "Next", value: next },
    ...(current ? [{ label: "Last activity", value: idleDays === null ? "Not recorded" : idleDays === 0 ? "Today" : `${idleDays} ${idleDays === 1 ? "day" : "days"} ago` }] : []),
  ];
  return (
    <details open={open} className="group overflow-hidden rounded-lg border bg-card">
      <summary className="cursor-pointer list-none px-4 py-3 text-sm hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <span className="flex items-start justify-between gap-4">
          <span className="min-w-0">
            <span className="block font-semibold">{course.batch_name || course.course_code}</span>
            <span className="block text-muted-foreground">{facts(course.course_code, `${steps.filter(({ state }) => state === "done").length} of ${steps.length} steps done`)}</span>
          </span>
          <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
        </span>
        <span className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {figures.map(({ label, value }) => (
            <span key={label} className="min-w-0">
              <span className="block text-xs text-muted-foreground">{label}</span>
              <span className="block break-words font-medium">{value}</span>
            </span>
          ))}
        </span>
      </summary>
      <Steps steps={steps} current={current} number={number} />
    </details>
  );
}

/** Every step of a student, from the first inquiry to the certificate. It only shows what is saved. */
export function StudentJourney({ record: { number, info, bookings, orders } }: { record: ReturnType<typeof useStudentRecord> }) {
  const journey = useQuery({ queryKey: ["student-journey", number], queryFn: () => getStudentJourney(number), staleTime: 3 * 60_000, retry: 1 });

  return (
    <Loaded query={journey}>{(records) => (
      <div className="space-y-6">
        <section className="overflow-hidden rounded-lg border bg-card">
          <h3 className="px-4 py-3 text-sm font-semibold">Before the course</h3>
          <Steps steps={accountSteps(records)} number={number} />
        </section>
        <Loaded query={info}>{(data) => (
          <Loaded query={bookings}>{(bookingRows) => (
            <Loaded query={orders}>{(orderRows) => {
              // Newest enrollment first
              const courses = (Object.values(data.studentEnrollments) as JourneyCourse[]).sort((a, b) => Number(b.id) - Number(a.id));
              if (courses.length === 0) {
                return <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">Next: enroll the student in a course.</p>;
              }
              const shared = {
                records, courses, bookings: bookingRows, orders: orderRows, today: format(new Date(), "yyyy-MM-dd"),
                receipts: Object.values<ApiPaymentRecord>(data.studentBalance.paymentRecords ?? {}),
              };
              return (
                <div className="space-y-4">
                  {courses.map((course, index) => <CourseJourney key={course.id} course={course} journey={courseJourney(course, shared)} open={index === 0} number={number} />)}
                </div>
              );
            }}</Loaded>
          )}</Loaded>
        )}</Loaded>
      </div>
    )}</Loaded>
  );
}
