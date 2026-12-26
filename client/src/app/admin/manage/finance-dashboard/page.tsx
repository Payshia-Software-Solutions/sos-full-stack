"use client";

import { useQuery } from "@tanstack/react-query";
import { format, parseISO, subDays } from "date-fns";
import { BadgePercent, Banknote, Clock, CreditCard, Gift, Scale } from "lucide-react";
import { ChangeText, IncomeCard, LoadError, QueryCard, SectionLink, TopBatches, lkr } from "@/components/admin/dashboard/DashboardCards";
import { Reveal } from "@/components/admin/dashboard/Reveal";
import { PeriodPicker, usePeriod } from "@/components/admin/PeriodPicker";
import { PageHeader, StatCard } from "@/components/admin/ui";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminAccess } from "@/hooks/use-admin-access";
import { getDashboardSummary } from "@/lib/actions/admin-dashboard";
import { customPeriod, getPaymentReport, getPaymentsBetween, reportTotals, showDays, type BatchReport } from "@/lib/payment-report";

const HISTORY = "/admin/manage/payment-history";
const REQUESTS = "/admin/manage/payment-requests";
const LIST_LENGTH = 6;
const LATEST_DAYS = 30;

const ROWS_PLACEHOLDER = (
  <div className="divide-y">
    {Array.from({ length: LIST_LENGTH }, (_, i) => (
      <div key={i} className="flex justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
        <div className="min-w-0 flex-1">
          <div className="flex h-5 items-center"><Skeleton className="h-3.5 w-56 max-w-full" /></div>
          <div className="flex h-4 items-center"><Skeleton className="h-3 w-36 max-w-full" /></div>
        </div>
        <div className="flex h-5 items-center"><Skeleton className="h-3.5 w-20" /></div>
      </div>
    ))}
  </div>
);

function Row({ title, note, amount, amountNote }: { title: string; note: string; amount: number; amountNote: string }) {
  return (
    <li className="flex items-start justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-muted-foreground">{note}</p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-sm font-semibold tabular-nums">{lkr.format(amount)}</p>
        <p className="text-xs text-muted-foreground">{amountNote}</p>
      </div>
    </li>
  );
}

function BalanceList({ rows }: { rows: BatchReport[] }) {
  const owing = rows.filter(({ owed }) => owed > 0).sort((a, b) => b.owed - a.owed).slice(0, LIST_LENGTH);
  if (owing.length === 0) return <p className="text-sm text-muted-foreground">No balance is due in these batches.</p>;
  return (
    <ul className="divide-y">
      {owing.map((b) => (
        <Row key={b.course_code} title={b.course_name} note={b.course_code} amount={b.owed}
          amountNote={`${b.owing_students.toLocaleString()} of ${b.enrolled.toLocaleString()} students`} />
      ))}
    </ul>
  );
}

const getLatestPayments = async () => {
  const day = (date: Date) => format(date, "yyyy-MM-dd");
  const today = new Date();
  const payments = await getPaymentsBetween(customPeriod(day(subDays(today, LATEST_DAYS - 1)), day(today))!);
  // Free cards are waivers, not money received
  return payments.filter((p) => !/free card/i.test(p.payment_type ?? "")).slice(0, LIST_LENGTH);
};

function LatestPaymentsCard({ link }: { link: boolean }) {
  return (
    <QueryCard title="Latest payments" description={`The newest in the last ${LATEST_DAYS} days.`}
      link={link && <SectionLink href={HISTORY}>All payments</SectionLink>}
      queryKey="finance-latest-payments" queryFn={getLatestPayments} placeholder={ROWS_PLACEHOLDER}>
      {(payments) => payments.length > 0 ? (
        <ul className="divide-y">
          {payments.map((p) => (
            <Row key={p.id} title={p.student_id} note={`${p.course_name} · ${p.receipt_number}`} amount={Number(p.paid_amount)}
              amountNote={format(parseISO(p.paid_date), "d MMM yyyy")} />
          ))}
        </ul>
      ) : <p className="text-sm text-muted-foreground">Nothing was paid in the last {LATEST_DAYS} days.</p>}
    </QueryCard>
  );
}

/** Its own query, so a failure here does not hide the money figures. */
function RequestsCard() {
  const { data, isError } = useQuery({ queryKey: ["admin-dashboard-summary"], queryFn: getDashboardSummary, staleTime: 60_000 });
  const queue = data?.queues.payment_requests;
  return (
    <StatCard label="Requests to approve" icon={Clock} href={REQUESTS} loading={!queue && !isError}
      value={queue?.count.toLocaleString() ?? "-"}
      note={queue ? `${queue.new_this_week.toLocaleString()} new in 7 days` : isError ? "The count did not load." : true} />
  );
}

export default function FinanceDashboardPage() {
  const { can } = useAdminAccess();
  const { period, picker } = usePeriod();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["paymentReport", period?.from, period?.to, period?.previousFrom, period?.previousTo],
    queryFn: () => getPaymentReport(period!),
    enabled: period !== null,
    staleTime: 60_000,
  });
  const totals = data && reportTotals(data);
  const historyHref = can(HISTORY) ? HISTORY : undefined;
  const money = (amount: number | undefined) => (amount === undefined ? "-" : lkr.format(amount));
  const failed = isError && !data;

  return (
    <div className="space-y-8 p-4 pb-20 md:p-8">
      <PageHeader title="Finance Dashboard"
        description={period ? `Course payments, ${showDays(period.from, period.to)}.` : "Choose a first day and a last day."}
        actions={<PeriodPicker {...picker} />} />

      {failed && <LoadError message={error.message} onRetry={() => refetch()} />}

      <section aria-label="Totals" aria-busy={isLoading} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Received" icon={Banknote} href={historyHref} loading={isLoading} value={money(totals?.received)}
          note={totals && period ? (
            totals.previous_received > 0
              ? <><ChangeText now={totals.received} before={totals.previous_received} /> from {lkr.format(totals.previous_received)}, {showDays(period.previousFrom, period.previousTo)}</>
              : `Nothing received ${showDays(period.previousFrom, period.previousTo)}`
          ) : isLoading} />
        <StatCard label="Payments" icon={CreditCard} loading={isLoading} value={totals?.payments.toLocaleString() ?? "-"}
          note={totals ? totals.payments > 0 && `Average ${lkr.format(totals.received / totals.payments)}` : isLoading} />
        <StatCard label="Balance due today" icon={Scale} loading={isLoading} value={money(totals?.owed)}
          note={totals ? "In batches with payments in this period or the one before" : isLoading} />
        <StatCard label="Discounts" icon={BadgePercent} loading={isLoading} value={money(totals?.discounts)}
          note={totals ? "Given with these payments" : isLoading} />
        <StatCard label="Free cards" icon={Gift} loading={isLoading} value={money(totals?.free_amount)}
          note={totals ? `${totals.free_cards.toLocaleString()} given, not counted as received` : isLoading} />
        {can(REQUESTS) && <RequestsCard />}
      </section>

      <section aria-label="Details" className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {(data || isLoading) && (
          <Reveal className="lg:col-span-2">
            <Card className="min-w-0 shadow-lg">
              <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
                <div className="space-y-1.5">
                  <CardTitle>Top batches</CardTitle>
                  <CardDescription>The batches that brought the most money in this period.</CardDescription>
                </div>
                {historyHref && <SectionLink href={historyHref}>Full report</SectionLink>}
              </CardHeader>
              <CardContent><TopBatches rows={data} /></CardContent>
            </Card>
          </Reveal>
        )}
        <Reveal className="lg:col-span-2"><IncomeCard /></Reveal>
        {(data || isLoading) && (
          <Reveal>
            <Card className="min-w-0 shadow-lg">
              <CardHeader>
                <CardTitle>Highest balances due</CardTitle>
                <CardDescription>What students still have to pay today, by batch.</CardDescription>
              </CardHeader>
              <CardContent>{data ? <BalanceList rows={data} /> : ROWS_PLACEHOLDER}</CardContent>
            </Card>
          </Reveal>
        )}
        <Reveal><LatestPaymentsCard link={!!historyHref} /></Reveal>
      </section>
    </div>
  );
}
