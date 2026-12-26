"use client";

import { useEffect, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import {
  Award,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  PackageCheck,
  ShieldCheck,
  Ticket,
  Truck,
  UserPen,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import { CeremonySummary } from "@/components/admin/convocation/CeremonySummary";
import { Reveal } from "@/components/admin/dashboard/Reveal";
import { PeriodPicker, usePeriod } from "@/components/admin/PeriodPicker";
import { StatCard } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { useAdminAccess } from "@/hooks/use-admin-access";
import {
  getDashboardBatches,
  getDashboardConvocation,
  getDashboardEnrollments,
  getDashboardIncome,
  getDashboardSummary,
  percentChange,
  type MonthTotal,
  type QueueKey,
} from "@/lib/actions/admin-dashboard";
import { getPaymentReport, reportTotals, showDays } from "@/lib/payment-report";
import { readLastQueues, saveLastQueues } from "@/lib/dashboard-queues";

const CHART_COLUMNS = ["h-[45%]", "h-[60%]", "h-[50%]", "h-[75%]", "h-[65%]", "h-[85%]", "h-[55%]", "h-[70%]", "h-[90%]", "h-[60%]", "h-[80%]", "h-[35%]"];

/** Takes the same space as MonthlyChart. */
function ChartPlaceholder() {
  return (
    <div>
      <div className="flex h-56 items-end gap-2 pb-7 pl-10 pt-5">
        {CHART_COLUMNS.map((height, i) => (
          <div key={i} className="flex h-full flex-1 items-end justify-center">
            <Skeleton className={`w-full max-w-6 rounded-b-none ${height}`} />
          </div>
        ))}
      </div>
      <div className="mt-2 flex h-5 items-center"><Skeleton className="h-3 w-28" /></div>
    </div>
  );
}

// recharts is large, so it loads after the page
const MonthlyChart = dynamic(() => import("@/components/admin/dashboard/MonthlyChart"), {
  ssr: false,
  loading: () => <ChartPlaceholder />,
});

const QUEUES: { key: QueueKey; title: string; href: string; icon: LucideIcon }[] = [
  { key: "account_activations", title: "New accounts to activate", href: "/admin/account-activation", icon: UserPlus },
  { key: "payment_requests", title: "Payment requests to approve", href: "/admin/manage/payment-requests", icon: CreditCard },
  { key: "winpharma_grading", title: "WinPharma submissions to grade", href: "/admin/manage/winpharma-submissions", icon: ClipboardCheck },
  { key: "certificate_orders", title: "Certificate orders pending", href: "/admin/manage/certificate-orders", icon: Award },
  { key: "delivery_processing", title: "Deliveries to pack", href: "/admin/manage/delivery-orders", icon: Truck },
  { key: "delivery_packed", title: "Packed, waiting to send", href: "/admin/manage/delivery-orders", icon: PackageCheck },
  { key: "tickets_unassigned", title: "Open tickets with no assignee", href: "/admin/tickets?status=Open", icon: Ticket },
  { key: "kyc", title: "Documents to verify (KYC)", href: "/admin/manage/document-verification", icon: ShieldCheck },
  { key: "profile_edits", title: "Profile edits to review", href: "/admin/manage/profile-edits", icon: UserPen },
];

const TICKET_STATUSES = [
  { status: "Open", label: "Open" },
  { status: "In Progress", label: "In progress" },
  { status: "Snooze", label: "Snoozed" },
  { status: "Closed", label: "Closed" },
];

const lkr = new Intl.NumberFormat("en-LK", { style: "currency", currency: "LKR", maximumFractionDigits: 0 });

const formatAge = (days: number) => (days === 0 ? "today" : days === 1 ? "1 day ago" : `${days.toLocaleString()} days ago`);

/** Leave value undefined while it loads. A note (also just `true`) then keeps its line free. */
function Stat({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  const loading = value === undefined;
  return (
    <div>
      <p className="text-sm text-muted-foreground">{label}</p>
      {loading ? <div className="flex h-8 items-center"><Skeleton className="h-6 w-24 max-w-full" /></div> : <p className="text-2xl font-bold tabular-nums">{value}</p>}
      {note && (loading ? <div className="flex h-4 items-center"><Skeleton className="h-3 w-32 max-w-full" /></div> : <p className="text-xs text-muted-foreground">{note}</p>)}
    </div>
  );
}

function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm text-destructive" role="alert">
      <span>{message}</span>
      <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>
    </div>
  );
}

function SectionLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center text-sm font-medium text-primary hover:underline">
      {children}
      <ChevronRight className="h-4 w-4" />
    </Link>
  );
}

const TOP_BATCHES = 5;

function ChangeText({ now, before }: { now: number; before: number }) {
  const change = percentChange(now, before);
  if (change === null) return <span className="text-muted-foreground">-</span>;
  return <span className={change < 0 ? "text-destructive dark:text-red-400" : "text-primary"}>{change > 0 ? "+" : ""}{change}%</span>;
}

/** Course payments of one period: the totals, and the batches that brought the most. */
function FinanceCard() {
  const { period, picker } = usePeriod();
  const { data, isError, error, refetch } = useQuery({
    queryKey: ["paymentReport", period?.from, period?.to, period?.previousFrom, period?.previousTo],
    queryFn: () => getPaymentReport(period!),
    enabled: period !== null,
    staleTime: 5 * 60_000,
  });
  const totals = data && reportTotals(data);
  const top = data?.filter(({ received }) => received > 0).slice(0, TOP_BATCHES);
  const others = data ? data.filter(({ received }) => received > 0).length - TOP_BATCHES : 0;

  return (
    <Card className="min-w-0 shadow-lg">
      <CardHeader className="flex flex-col gap-4 space-y-0 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <CardTitle>Financial report</CardTitle>
          <CardDescription>{period ? `Course payments, ${showDays(period.from, period.to)}.` : "Course payments"}</CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <PeriodPicker {...picker} />
          <SectionLink href="/admin/manage/payment-history">Full report</SectionLink>
        </div>
      </CardHeader>
      <CardContent>
        {!period ? (
          <p className="text-sm text-muted-foreground">Choose a first day and a last day.</p>
        ) : isError && !data ? (
          <LoadError message={error.message} onRetry={() => refetch()} />
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
              <Stat label="Received" value={totals && lkr.format(totals.received)}
                note={totals ? (
                  totals.previous_received > 0
                    ? <><ChangeText now={totals.received} before={totals.previous_received} /> from {lkr.format(totals.previous_received)}, {showDays(period.previousFrom, period.previousTo)}</>
                    : `Nothing received ${showDays(period.previousFrom, period.previousTo)}`
                ) : true} />
              <Stat label="Payments" value={totals?.payments.toLocaleString()}
                note={totals ? (totals.payments > 0 ? `Average ${lkr.format(totals.received / totals.payments)}` : "No payments") : true} />
              <Stat label="Discounts" value={totals && lkr.format(totals.discounts)} note={totals ? "Given with these payments" : true} />
              <Stat label="Free cards" value={totals && lkr.format(totals.free_amount)} note={totals ? `${totals.free_cards.toLocaleString()} given, not counted as received` : true} />
            </div>
            {!top || top.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="py-2 pr-4 font-medium">Batch</th>
                      <th className="w-40 py-2 pr-4 font-medium">Share</th>
                      <th className="py-2 pr-4 text-right font-medium">Received</th>
                      <th className="py-2 pr-4 text-right font-medium">Change</th>
                      <th className="py-2 text-right font-medium" title="What the students of the batch still have to pay today, whatever the period">Balance due</th>
                    </tr>
                  </thead>
                  <tbody>
                    {top && totals ? top.map((batch) => {
                      const share = (batch.received / totals.received) * 100;
                      return (
                        <tr key={batch.course_code} className="border-b last:border-0">
                          <td className="py-2.5 pr-4"><span className="font-medium">{batch.course_name}</span> <span className="text-muted-foreground">{batch.course_code}</span></td>
                          <td className="py-2.5 pr-4">
                            <div className="flex items-center gap-2">
                              <Progress value={share} className="h-2" aria-label={`${batch.course_code} share of the money received`} />
                              <span className="w-9 shrink-0 text-right tabular-nums text-muted-foreground">{Math.round(share)}%</span>
                            </div>
                          </td>
                          <td className="whitespace-nowrap py-2.5 pr-4 text-right font-medium tabular-nums">{lkr.format(batch.received)}</td>
                          <td className="py-2.5 pr-4 text-right tabular-nums"><ChangeText now={batch.received} before={batch.previous_received} /></td>
                          <td className="whitespace-nowrap py-2.5 text-right tabular-nums">{lkr.format(batch.owed)}</td>
                        </tr>
                      );
                    }) : Array.from({ length: TOP_BATCHES }, (_, i) => (
                      <tr key={i} className="border-b last:border-0">
                        <td className="py-2.5 pr-4"><div className="flex h-5 items-center"><Skeleton className="h-3.5 w-72 max-w-full" /></div></td>
                        <td className="py-2.5 pr-4"><Skeleton className="h-2 w-full" /></td>
                        {[0, 1, 2].map((cell) => <td key={cell} className="py-2.5 pr-4 last:pr-0"><Skeleton className="ml-auto h-3.5 w-20" /></td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {others > 0 && <p className="pt-2 text-xs text-muted-foreground">{others === 1 ? "1 more batch" : `${others} more batches`} in the full report.</p>}
              </div>
            ) : <p className="text-sm text-muted-foreground">Nothing was paid in this period.</p>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** A card that loads its own data, so one slow or failed query does not hold back the page. */
function QueryCard<T>({ title, description, link, queryKey, queryFn, placeholder, children }: {
  title: string;
  description?: string;
  link?: ReactNode;
  queryKey: string;
  queryFn: () => Promise<T>;
  /** Shown while it loads, in the shape of the real content */
  placeholder: ReactNode;
  children: (data: T) => ReactNode;
}) {
  const { data, isError, error, refetch } = useQuery({ queryKey: [queryKey], queryFn, staleTime: 5 * 60_000 });

  return (
    <Card className="min-w-0 shadow-lg">
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
        <div className="space-y-1.5">
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {link}
      </CardHeader>
      <CardContent>
        {data !== undefined ? children(data) : isError ? (
          <LoadError message={error.message} onRetry={() => refetch()} />
        ) : placeholder}
      </CardContent>
    </Card>
  );
}

const CONVOCATION_PLACEHOLDER = (
  <div className="space-y-6">
    <div>
      <div className="flex h-6 items-center"><Skeleton className="h-4 w-48" /></div>
      <div className="flex h-5 items-center"><Skeleton className="h-3 w-72 max-w-full" /></div>
    </div>
    <CeremonySummary />
  </div>
);

const BATCHES_PLACEHOLDER = (
  <div className="divide-y">
    {/* The server sends the 6 newest */}
    {["w-56", "w-44", "w-64", "w-48", "w-60", "w-40"].map((width, i) => (
      <div key={i} className="flex justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
        <div className="min-w-0">
          <div className="flex h-5 items-center"><Skeleton className={`h-3.5 max-w-full ${width}`} /></div>
          <div className="flex h-4 items-center"><Skeleton className="h-3 w-36" /></div>
        </div>
        <div className="flex h-5 items-center"><Skeleton className="h-3.5 w-20" /></div>
      </div>
    ))}
  </div>
);

function ConvocationCard() {
  return (
    <QueryCard title="Next convocation" link={<SectionLink href="/admin/manage/convocation">Bookings</SectionLink>}
      queryKey="admin-dashboard-convocation" queryFn={getDashboardConvocation} placeholder={CONVOCATION_PLACEHOLDER}>
      {(c) => c ? (
        <div className="space-y-6">
          <div>
            <p className="font-medium">{c.name}</p>
            <p className="text-sm text-muted-foreground">
              {format(parseISO(c.held_on), "d MMMM yyyy")} · {c.days_left === 0 ? "today" : c.days_left === 1 ? "tomorrow" : `in ${c.days_left} days`} · booking is {c.accept_booking ? "open" : "closed"}
            </p>
          </div>
          <CeremonySummary data={c} />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No ceremony is planned.</p>
      )}
    </QueryCard>
  );
}

function BatchesCard() {
  return (
    <QueryCard title="Newest batches" link={<SectionLink href="/admin/manage/batches">All batches</SectionLink>}
      queryKey="admin-dashboard-batches" queryFn={getDashboardBatches} placeholder={BATCHES_PLACEHOLDER}>
      {(batches) => batches.length > 0 ? (
        <ul className="divide-y">
          {batches.map((b) => (
            <li key={b.id} className="flex items-start justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="text-sm font-medium">{b.course_name}</p>
                <p className="text-xs text-muted-foreground">
                  {b.course_code}
                  {b.completion_date && ` · completion ${format(parseISO(b.completion_date), "d MMM yyyy")}`}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-semibold tabular-nums">{b.students.toLocaleString()} students</p>
                {b.new_this_week > 0 && <p className="text-xs text-muted-foreground">{b.new_this_week.toLocaleString()} new in 7 days</p>}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">There are no batches.</p>
      )}
    </QueryCard>
  );
}

const enrollments = (n: number) => `${n.toLocaleString()} ${n === 1 ? "enrollment" : "enrollments"}`;

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const { can } = useAdminAccess();
  const { data, isError, error, refetch } = useQuery({
    queryKey: ["admin-dashboard-summary"],
    queryFn: getDashboardSummary,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  });

  const showMoney = user?.userlevel === "Admin" && can("/admin/manage/payment-history");
  const queues = QUEUES.filter(({ href }) => can(href));
  // Until the counts are here, show the cards that had work last time, so the number of cards stays the same
  const [lastQueues] = useState(readLastQueues);
  const hasWork = (key: QueueKey) => (data ? data.queues[key].count > 0 : lastQueues?.includes(key) ?? true);
  const shown = queues.filter(({ key }) => hasWork(key));
  const clear = queues.filter(({ key }) => !hasWork(key));

  useEffect(() => {
    if (data) saveLastQueues(QUEUES.filter(({ key }) => data.queues[key].count > 0).map(({ key }) => key));
  }, [data]);

  return (
    <div className="space-y-8 p-4 pb-20 md:p-8">
      <header>
        <h1 className="font-headline text-3xl font-semibold">Admin Dashboard</h1>
        <p className="text-muted-foreground">
          Work that is waiting for staff.
          {data && ` Updated ${format(new Date(data.generated_at), "h:mm a")}.`}
        </p>
      </header>

      {isError && !data ? (
        <LoadError message={error.message} onRetry={() => refetch()} />
      ) : (
        <section aria-label="Work waiting" aria-busy={!data} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {shown.map(({ key, title, href, icon }) => {
              const queue = data?.queues[key];
              return (
                <Reveal key={key}>
                  <StatCard label={title} href={href} icon={icon} loading={!queue}
                    value={queue?.count.toLocaleString()}
                    note={queue
                      ? `${queue.new_this_week.toLocaleString()} new in 7 days${queue.oldest_days !== null ? ` · oldest ${formatAge(queue.oldest_days)}` : ""}`
                      : true} />
                </Reveal>
              );
            })}
          </div>
          {clear.length > 0 && !data && <div className="flex h-5 items-center"><Skeleton className="h-3 w-96 max-w-full" /></div>}
          {clear.length > 0 && data && (
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              Nothing waiting: {clear.map(({ title }) => title).join(", ")}
            </p>
          )}
        </section>
      )}

      {showMoney && <Reveal><FinanceCard /></Reveal>}

      <section aria-label="Trends" className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {showMoney && (
          <Reveal>
            <QueryCard title="Income by month" description="Course payments received in the last 12 months, in LKR." queryKey="admin-dashboard-income" queryFn={getDashboardIncome} placeholder={<ChartPlaceholder />}>
              {(data: MonthTotal[]) => <MonthlyChart data={data} name="Income" formatValue={(n) => lkr.format(n)} />}
            </QueryCard>
          </Reveal>
        )}
        {can("/admin/manage/enroll") && (
          <Reveal>
            <QueryCard title="Enrollments by month" description="Students added to a batch in the last 12 months." queryKey="admin-dashboard-enrollments" queryFn={getDashboardEnrollments} placeholder={<ChartPlaceholder />}>
              {(data: MonthTotal[]) => <MonthlyChart data={data} name="Enrollments" formatValue={enrollments} />}
            </QueryCard>
          </Reveal>
        )}
        {can("/admin/manage/convocation") && <Reveal className="lg:col-span-2"><ConvocationCard /></Reveal>}
        {can("/admin/manage/batches") && <Reveal><BatchesCard /></Reveal>}
        {(data || !isError) && (
          <div className="space-y-6">
          {can("/admin/manage/leads") && <Reveal><Card className="shadow-lg">
            <CardHeader className="flex flex-row items-start justify-between space-y-0">
              <CardTitle>Leads</CardTitle>
              <SectionLink href="/admin/manage/leads">All leads</SectionLink>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-4">
                <Stat label="Total" value={data?.leads.total.toLocaleString()} note={data ? `${data.leads.new_this_week.toLocaleString()} new in 7 days` : true} />
                <Stat label="To follow up" value={data?.leads.follow_up.toLocaleString()} />
                <Stat label="Converted" value={data && `${data.leads.conversion_rate}%`} note={data ? `${data.leads.converted.toLocaleString()} leads` : true} />
              </div>
            </CardContent>
          </Card></Reveal>}

          {can("/admin/tickets") && <Reveal><Card className="shadow-lg">
            <CardHeader className="flex flex-row items-start justify-between space-y-0">
              <CardTitle>Support tickets</CardTitle>
              {can("/admin/tickets/performance") && <SectionLink href="/admin/tickets/performance">Staff performance</SectionLink>}
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {TICKET_STATUSES.map(({ status, label }) => (
                  <Link key={status} href={`/admin/tickets?status=${encodeURIComponent(status)}`} className="rounded-md hover:text-primary">
                    <Stat label={label} value={data && (data.tickets[status] ?? 0).toLocaleString()} />
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card></Reveal>}
          </div>
        )}
      </section>
    </div>
  );
}
