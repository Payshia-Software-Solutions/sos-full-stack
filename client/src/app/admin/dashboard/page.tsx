"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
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
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { useAdminAccess } from "@/hooks/use-admin-access";
import {
  getDashboardFinance,
  getDashboardSummary,
  percentChange,
  type QueueKey,
} from "@/lib/actions/admin-dashboard";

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

function Stat({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="text-2xl font-bold tabular-nums">{value}</p>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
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

function FinanceCard() {
  const { data, isError, error, refetch } = useQuery({
    queryKey: ["admin-dashboard-finance"],
    queryFn: getDashboardFinance,
    staleTime: 5 * 60_000,
  });
  const change = data ? percentChange(data.this_month, data.last_month_to_date) : null;

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-start justify-between space-y-0">
        <div className="space-y-1.5">
          <CardTitle>Course payments</CardTitle>
          <CardDescription>Money received, not counting free cards.</CardDescription>
        </div>
        <SectionLink href="/admin/manage/payment-history">History</SectionLink>
      </CardHeader>
      <CardContent>
        {data ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
            <Stat
              label="This month so far"
              value={lkr.format(data.this_month)}
              note={
                change === null
                  ? "Nothing to compare with last month"
                  : `${change >= 0 ? "+" : ""}${change}% vs same days last month (${lkr.format(data.last_month_to_date)})`
              }
            />
            <Stat label="Last month" value={lkr.format(data.last_month)} note="Full month" />
            <Stat label="Still owed by students" value={lkr.format(data.outstanding)} note="All course fees, less payments and discounts" />
          </div>
        ) : isError ? (
          <LoadError message={error.message} onRetry={() => refetch()} />
        ) : (
          <Skeleton className="h-16 w-full" />
        )}
      </CardContent>
    </Card>
  );
}

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const { can } = useAdminAccess();
  const { data, isError, error, refetch } = useQuery({
    queryKey: ["admin-dashboard-summary"],
    queryFn: getDashboardSummary,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  });

  const queues = QUEUES.filter(({ href }) => can(href));
  const waiting = data ? queues.filter(({ key }) => data.queues[key].count > 0) : [];
  const clear = data ? queues.filter(({ key }) => data.queues[key].count === 0) : [];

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
        <section aria-label="Work waiting" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {!data && queues.map(({ key }) => <Skeleton key={key} className="h-32 w-full" />)}
            {data && waiting.map(({ key, title, href, icon: Icon }) => {
              const queue = data.queues[key];
              return (
                <Link key={key} href={href} className="group block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <Card className="h-full transition-colors group-hover:border-primary">
                    <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0 p-4 pb-2">
                      <CardTitle className="text-sm font-medium">{title}</CardTitle>
                      <Icon className="h-5 w-5 shrink-0 text-muted-foreground group-hover:text-primary" />
                    </CardHeader>
                    <CardContent className="p-4 pt-0">
                      <p className="text-3xl font-bold tabular-nums">{queue.count.toLocaleString()}</p>
                      <p className="text-xs text-muted-foreground">
                        {queue.new_this_week.toLocaleString()} new in 7 days
                        {queue.oldest_days !== null && ` · oldest ${formatAge(queue.oldest_days)}`}
                      </p>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>
          {clear.length > 0 && (
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              Nothing waiting: {clear.map(({ title }) => title).join(", ")}
            </p>
          )}
        </section>
      )}

      {user?.userlevel === "Admin" && can("/admin/manage/payment-history") && <FinanceCard />}

      {(data || !isError) && (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {can("/admin/manage/leads") && <Card className="shadow-lg">
            <CardHeader className="flex flex-row items-start justify-between space-y-0">
              <CardTitle>Leads</CardTitle>
              <SectionLink href="/admin/manage/leads">All leads</SectionLink>
            </CardHeader>
            <CardContent>
              {data ? (
                <div className="grid grid-cols-3 gap-4">
                  <Stat label="Total" value={data.leads.total.toLocaleString()} note={`${data.leads.new_this_week.toLocaleString()} new in 7 days`} />
                  <Stat label="To follow up" value={data.leads.follow_up.toLocaleString()} />
                  <Stat label="Converted" value={`${data.leads.conversion_rate}%`} note={`${data.leads.converted.toLocaleString()} leads`} />
                </div>
              ) : (
                <Skeleton className="h-16 w-full" />
              )}
            </CardContent>
          </Card>}

          {can("/admin/tickets") && <Card className="shadow-lg">
            <CardHeader className="flex flex-row items-start justify-between space-y-0">
              <CardTitle>Support tickets</CardTitle>
              {can("/admin/tickets/performance") && <SectionLink href="/admin/tickets/performance">Staff performance</SectionLink>}
            </CardHeader>
            <CardContent>
              {data ? (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  {TICKET_STATUSES.map(({ status, label }) => (
                    <Link key={status} href={`/admin/tickets?status=${encodeURIComponent(status)}`} className="rounded-md hover:text-primary">
                      <Stat label={label} value={(data.tickets[status] ?? 0).toLocaleString()} />
                    </Link>
                  ))}
                </div>
              ) : (
                <Skeleton className="h-16 w-full" />
              )}
            </CardContent>
          </Card>}
        </section>
      )}
    </div>
  );
}
