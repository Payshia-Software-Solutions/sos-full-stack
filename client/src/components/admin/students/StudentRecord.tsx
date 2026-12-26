"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { StatusBadge } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { getCertificateOrdersByStudent, getConvocationCeremonies, getConvocationRegistrationsByStudent } from "@/lib/actions/certificates";
import { getTickets } from "@/lib/actions/tickets";
import { getStudentFullInfo } from "@/lib/actions/users";
import type { ApiPaymentRecord, CertificateOrder, ConvocationRegistration, FullStudentData, StudentEnrollment, StudentInfo, Ticket } from "@/lib/types";
import { cn } from "@/lib/utils";

type PendingSlip = { id: string; unique_number: string; payment_reference: string | null; bank: string; paid_amount: string; paid_date: string };
type Enrollment = StudentEnrollment & {
  created_at?: string;
  medi_mind?: { completedTasks: number; totalTasks: number };
};
type FullInfo = Omit<FullStudentData, "studentEnrollments" | "studentInfo"> & {
  studentInfo: StudentInfo & { civil_status?: string; birth_day?: string | null };
  studentEnrollments: Record<string, Enrollment>;
  pendingPaymentRequests?: PendingSlip[];
};

const MINUTES = 60_000;
const BOC_CODES = ["1", "7010"];

const lkr = (amount: number | string | null | undefined) => `LKR ${Number(amount || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const day = (date: string | null | undefined) => (date && !date.startsWith("0000") ? date.slice(0, 10) : "-");
/** Leaves out what is not known. */
export const facts = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" · ");
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1).replace(/-/g, " ");

function Section({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">{title}{count ? <span className="font-normal text-muted-foreground"> {count}</span> : null}</h3>
      {children}
    </section>
  );
}

function List({ empty, children }: { empty: string; children: ReactNode[] }) {
  return children.length > 0
    ? <ul className="divide-y rounded-lg border">{children}</ul>
    : <p className="rounded-lg border px-4 py-3 text-sm text-muted-foreground">{empty}</p>;
}

function Row({ title, note, amount, status }: { title: ReactNode; note?: string; amount?: string; status?: string | null }) {
  return (
    <li className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
      <div className="min-w-0">
        <p className="break-words font-medium">{title}</p>
        {note && <p className="break-words text-muted-foreground">{note}</p>}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        {amount && <p className="font-medium tabular-nums">{amount}</p>}
        {status && <StatusBadge status={status} />}
      </div>
    </li>
  );
}

/** One request of the panel: its placeholder, its error with a retry, or its content. */
function Loaded<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.isError) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm" role="alert">
        <span className="text-destructive dark:text-red-400">{query.error.message}</span>
        <Button variant="outline" size="sm" onClick={() => query.refetch()}>Try again</Button>
      </div>
    );
  }
  return (
    <div className="divide-y rounded-lg border" role="status" aria-label="Loading">
      {[0, 1, 2].map((row) => (
        <div key={row} className="flex items-center justify-between px-4 py-3">
          <div className="space-y-2"><Skeleton className="h-4 w-44" /><Skeleton className="h-3 w-28" /></div>
          <Skeleton className="h-5 w-20" />
        </div>
      ))}
    </div>
  );
}

function Payments({ info }: { info: FullInfo }) {
  const { studentBalance: balance } = info;
  const slips = info.pendingPaymentRequests ?? [];
  const receipts = Object.values<ApiPaymentRecord>(balance.paymentRecords ?? {}).sort((a, b) => (b.paid_date ?? "").localeCompare(a.paid_date ?? ""));
  const due = Number(balance.studentBalance);

  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { label: "Course fees", value: lkr(balance.totalPaymentAmount) },
          { label: "Paid, with discounts", value: lkr(balance.TotalStudentPaymentRecords) },
          { label: due < 0 ? "Paid too much" : "Balance due", value: lkr(Math.abs(due)), alert: due > 0 },
        ].map(({ label, value, alert }) => (
          <div key={label} className="rounded-lg border px-4 py-3">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className={cn("text-lg font-semibold tabular-nums", alert && "text-destructive dark:text-red-400")}>{value}</dd>
          </div>
        ))}
      </dl>
      <Section title="Payment slips to check" count={slips.length}>
        <List empty="No slip is waiting.">
          {slips.map((slip) => (
            <Row key={slip.id} title={slip.payment_reference || "No reference"} amount={lkr(slip.paid_amount)} status="Pending"
              note={facts(BOC_CODES.includes(String(slip.bank)) ? "BOC" : slip.bank && `Bank ${slip.bank}`, `paid ${day(slip.paid_date)}`)} />
          ))}
        </List>
      </Section>
      <Section title="Receipts" count={receipts.length}>
        <List empty="No payment is recorded.">
          {receipts.map((receipt) => (
            <Row key={receipt.id} title={receipt.receipt_number || "No receipt number"} amount={lkr(receipt.paid_amount)} status={receipt.payment_status}
              note={facts(receipt.course_code, day(receipt.paid_date), receipt.payment_type?.trim(), Number(receipt.discount_amount) > 0 && `discount ${lkr(receipt.discount_amount)}`)} />
          ))}
        </List>
      </Section>
    </div>
  );
}

function Course({ course }: { course: Enrollment }) {
  const criteria = course.criteria_details ?? [];
  const assignments = course.assignment_grades?.assignments ?? [];
  const due = Number(course.studentBalance);
  const games = [
    { name: "Ceylon Pharmacy", value: `${course.ceylon_pharmacy?.recoveredCount ?? 0} patients saved` },
    { name: "Pharma Hunter", value: `${course.pharma_hunter?.ProgressValue ?? 0}%` },
    { name: "Pharma Hunter Pro", value: `${course.pharma_hunter_pro?.progressValue ?? 0}%` },
    { name: "Medi Mind", value: `${course.medi_mind?.completedTasks ?? 0} of ${course.medi_mind?.totalTasks ?? 0} tasks` },
  ];

  return (
    <article className="rounded-lg border text-sm">
      <header className="flex items-start justify-between gap-4 border-b px-4 py-3">
        <div className="min-w-0">
          <h3 className="font-semibold">{course.batch_name || course.course_code}</h3>
          <p className="text-muted-foreground">{facts(course.course_code, course.created_at && `enrolled ${day(course.created_at)}`, due > 0 && `${lkr(due)} due`)}</p>
        </div>
        <StatusBadge status={course.certificate_eligibility ? "Certificate ready" : "Certificate not ready"} tone={course.certificate_eligibility ? "success" : "warning"} />
      </header>
      <div className="grid grid-cols-1 gap-x-8 gap-y-4 px-4 py-3 sm:grid-cols-2">
        <div>
          <h4 className="pb-1 text-muted-foreground">Needed for the certificate</h4>
          {criteria.length === 0 && <p>Nothing is set.</p>}
          {criteria.map(({ id, list_name, evaluation }) => (
            <p key={id} className="flex justify-between gap-4 py-0.5">
              <span className="min-w-0">{list_name}</span>
              <span className={cn("shrink-0 tabular-nums", evaluation.completed ? "text-green-700 dark:text-green-300" : "text-destructive dark:text-red-400")}>
                {evaluation.requiredValue > 0 ? `${evaluation.currentValue}, needs ${evaluation.requiredValue}` : evaluation.completed ? "Done" : "Not done"}
              </span>
            </p>
          ))}
        </div>
        <div>
          <h4 className="pb-1 text-muted-foreground">Games</h4>
          {games.map(({ name, value }) => <p key={name} className="flex justify-between gap-4 py-0.5"><span>{name}</span><span className="tabular-nums">{value}</span></p>)}
        </div>
        {assignments.length > 0 && (
          <div className="sm:col-span-2">
            <h4 className="flex justify-between gap-4 pb-1 text-muted-foreground"><span>Assignments</span><span>Average {course.assignment_grades.average_grade}%</span></h4>
            {assignments.map(({ assignment_id, assignment_name, grade }) => (
              <p key={assignment_id} className="flex justify-between gap-4 py-0.5"><span className="min-w-0">{assignment_name}</span><span className="tabular-nums">{grade}</span></p>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}

/** Tickets load only when their tab is open. */
function Tickets({ number }: { number: string }) {
  const { can } = useAdminAccess();
  const tickets = useQuery<Ticket[]>({ queryKey: ["student-360-tickets", number], queryFn: () => getTickets(number), staleTime: MINUTES, retry: 1 });
  return (
    <Loaded query={tickets}>
      {(rows) => (
        <List empty="No ticket.">
          {[...rows].sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? "")).map((ticket) => (
            <Row key={ticket.id} status={ticket.status} note={facts(`Ticket ${ticket.id}`, ticket.category, day(ticket.createdAt), ticket.assignedTo && `with ${ticket.assignedTo}`)}
              title={can("/admin/tickets") ? <Link href={`/admin/tickets/${ticket.id}`} className="hover:underline">{ticket.subject}</Link> : ticket.subject} />
          ))}
        </List>
      )}
    </Loaded>
  );
}

function Profile({ student }: { student: FullInfo["studentInfo"] }) {
  const details: [label: string, value: string | null | undefined][] = [
    ["Full name", student.full_name],
    ["Name with initials", student.name_with_initials],
    ["Name on certificate", student.name_on_certificate],
    ["Student ID", student.student_id],
    ["NIC", student.nic],
    ["Birthday", day(student.birth_day)],
    ["Gender", student.gender],
    ["Title", student.civil_status],
    ["Phone", student.telephone_1],
    ["Second phone", student.telephone_2],
    ["Email", student.e_mail],
    ["Address", [student.address_line_1, student.address_line_2, student.city, student.postal_code].map((part) => part?.trim()).filter(Boolean).join(", ")],
  ];
  return (
    <dl className="grid grid-cols-1 gap-x-8 rounded-lg border px-4 py-1 sm:grid-cols-2">
      {details.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[9rem_minmax(0,1fr)] gap-4 py-2 text-sm">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="break-words">{value?.trim() || "-"}</dd>
        </div>
      ))}
    </dl>
  );
}

export const studentInfoKey = (number: string) => ["student-360-full-info", number];

/** Loads the record of one student. An empty number loads nothing. */
export function useStudentRecord(studentNumber: string) {
  const number = studentNumber.trim().toUpperCase();
  const enabled = number !== "";

  // The full record takes many seconds, so the bookings and orders load and show on their own
  const info = useQuery<FullInfo>({
    queryKey: studentInfoKey(number),
    queryFn: () => getStudentFullInfo(number),
    enabled, staleTime: 3 * MINUTES, retry: 1,
  });
  const bookings = useQuery<ConvocationRegistration[]>({
    queryKey: ["student-360-convocation", number],
    queryFn: () => getConvocationRegistrationsByStudent(number),
    enabled, staleTime: 3 * MINUTES, retry: 1,
  });
  const orders = useQuery<CertificateOrder[]>({
    queryKey: ["student-360-certificate-orders", number],
    queryFn: () => getCertificateOrdersByStudent(number),
    enabled, staleTime: 3 * MINUTES, retry: 1,
  });
  const ceremonies = useQuery({ queryKey: ["convocationCeremonies"], queryFn: getConvocationCeremonies, enabled, staleTime: 5 * MINUTES });

  const requests = [info, bookings, orders];
  return {
    number, info, bookings, orders, ceremonies,
    refreshing: requests.some((query) => query.isFetching),
    refresh: () => requests.forEach((query) => query.refetch()),
  };
}

const TABS = [["profile", "Profile"], ["payments", "Payments"], ["courses", "Courses"], ["deliveries", "Study packs"], ["certificates", "Certificates"], ["tickets", "Tickets"]];

/** The record in tabs. With `fill` the tabs stay in place and only their content scrolls, for a side panel. */
export function StudentRecordTabs({ record: { number, info, bookings, orders, ceremonies }, defaultTab = "profile", fill = false }: {
  record: ReturnType<typeof useStudentRecord>;
  defaultTab?: string;
  fill?: boolean;
}) {
  const courses = info.data ? Object.values(info.data.studentEnrollments) : [];
  const ceremonyName = (id: string) => ceremonies.data?.find((ceremony) => String(ceremony.id) === String(id))?.convocation_name ?? "Convocation";

  return (
    <Tabs defaultValue={defaultTab} className={cn(fill && "flex min-h-0 flex-1 flex-col")}>
      <div className={cn("overflow-x-auto", fill && "px-6 pt-4")}>
        <TabsList>{TABS.map(([value, label]) => <TabsTrigger key={value} value={value}>{label}</TabsTrigger>)}</TabsList>
      </div>
      <div className={fill ? "min-h-0 flex-1 overflow-y-auto px-6 py-4" : "pt-4"}>
        <TabsContent value="profile" className="mt-0">
          <Loaded query={info}>{(data) => <Profile student={data.studentInfo} />}</Loaded>
        </TabsContent>

        <TabsContent value="payments" className="mt-0">
          <Loaded query={info}>{(data) => <Payments info={data} />}</Loaded>
        </TabsContent>

        <TabsContent value="courses" className="mt-0">
          <Loaded query={info}>
            {() => courses.length > 0
              ? <div className="space-y-4">{courses.map((course) => <Course key={course.id} course={course} />)}</div>
              : <List empty="Not enrolled in any course.">{[]}</List>}
          </Loaded>
        </TabsContent>

        <TabsContent value="deliveries" className="mt-0">
          <Loaded query={info}>
            {() => (
              <List empty="No study pack was ordered.">
                {courses.flatMap((course) => course.deliveryOrders ?? []).map((order) => (
                  <Row key={order.id} title={order.delivery_title || "Study pack"} status={order.active_status}
                    note={facts(order.course_code, `ordered ${day(order.order_date)}`, order.tracking_number ? `tracking ${order.tracking_number}` : "no tracking number")} />
                ))}
              </List>
            )}
          </Loaded>
        </TabsContent>

        <TabsContent value="certificates" className="mt-0 space-y-6">
          <Section title="Convocation bookings" count={bookings.data?.length}>
            <Loaded query={bookings}>
              {(rows) => (
                <List empty="No booking.">
                  {rows.map((booking) => (
                    <Row key={booking.registration_id} title={ceremonyName(booking.convocation_id)} status={booking.payment_status && sentence(booking.payment_status)} amount={lkr(booking.payment_amount)}
                      note={facts(`Booking ${booking.reference_number}`, booking.session && `session ${booking.session}`, booking.ceremony_number && `ceremony number ${booking.ceremony_number}`, `booked ${day(booking.registered_at)}`)} />
                  ))}
                </List>
              )}
            </Loaded>
          </Section>
          <Section title="Certificate orders" count={orders.data?.length}>
            <Loaded query={orders}>
              {(rows) => (
                <List empty="No order.">
                  {rows.map((order) => (
                    <Row key={order.id} title={`Order ${order.id}`} status={order.certificate_status}
                      note={facts(order.batch_codes?.replace(/,\s*/g, ", "), order.name_on_certificate, `ordered ${day(order.created_at)}`, order.tracking_number && `tracking ${order.tracking_number}`)} />
                  ))}
                </List>
              )}
            </Loaded>
          </Section>
          <Section title="Certificates issued">
            <Loaded query={info}>
              {() => (
                <List empty="No certificate was issued.">
                  {courses.flatMap((course) => course.certificateRecords ?? []).map((record) => (
                    <Row key={record.id} title={record.certificate_id} note={facts(record.type, record.course_code, day(record.print_date))} />
                  ))}
                </List>
              )}
            </Loaded>
          </Section>
        </TabsContent>

        <TabsContent value="tickets" className="mt-0"><Tickets number={number} /></TabsContent>
      </div>
    </Tabs>
  );
}
