"use client";

import type { ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { getDashboardIncome, percentChange, type MonthTotal } from "@/lib/actions/admin-dashboard";
import { reportTotals, type BatchReport } from "@/lib/payment-report";

export const lkr = new Intl.NumberFormat("en-LK", { style: "currency", currency: "LKR", maximumFractionDigits: 0 });

const CHART_COLUMNS = ["h-[45%]", "h-[60%]", "h-[50%]", "h-[75%]", "h-[65%]", "h-[85%]", "h-[55%]", "h-[70%]", "h-[90%]", "h-[60%]", "h-[80%]", "h-[35%]"];

/** Takes the same space as MonthlyChart. */
export function ChartPlaceholder() {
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
export const MonthlyChart = dynamic(() => import("@/components/admin/dashboard/MonthlyChart"), {
  ssr: false,
  loading: () => <ChartPlaceholder />,
});

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm text-destructive" role="alert">
      <span>{message}</span>
      <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>
    </div>
  );
}

export function SectionLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center text-sm font-medium text-primary hover:underline">
      {children}
      <ChevronRight className="h-4 w-4" />
    </Link>
  );
}

/** A card that loads its own data, so one slow or failed query does not hold back the page. */
export function QueryCard<T>({ title, description, link, queryKey, queryFn, placeholder, children }: {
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

const TOP_BATCHES = 5;

export function ChangeText({ now, before }: { now: number; before: number }) {
  const change = percentChange(now, before);
  if (change === null) return <span className="text-muted-foreground">-</span>;
  return <span className={change < 0 ? "text-destructive dark:text-red-400" : "text-primary"}>{change > 0 ? "+" : ""}{change}%</span>;
}

/** The batches that brought the most money. Leave rows undefined while they load. */
export function TopBatches({ rows }: { rows?: BatchReport[] }) {
  const totals = rows && reportTotals(rows);
  const paid = rows?.filter(({ received }) => received > 0);
  const top = paid?.slice(0, TOP_BATCHES);
  const others = paid ? paid.length - TOP_BATCHES : 0;

  return !top || top.length > 0 ? (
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
  ) : <p className="text-sm text-muted-foreground">Nothing was paid in this period.</p>;
}

export function IncomeCard() {
  return (
    <QueryCard title="Income by month" description="Course payments received in the last 12 months, in LKR." queryKey="admin-dashboard-income" queryFn={getDashboardIncome} placeholder={<ChartPlaceholder />}>
      {(data: MonthTotal[]) => <MonthlyChart data={data} name="Income" formatValue={(n) => lkr.format(n)} />}
    </QueryCard>
  );
}
