"use client";

import { format, parseISO } from "date-fns";
import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import type { MonthTotal } from "@/lib/actions/admin-dashboard";

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const monthName = (month: string, pattern: string) => format(parseISO(`${month}-01`), pattern);

/** Columns for the last 12 months. Only this month carries its value; hover or the table gives the others. */
export default function MonthlyChart({ data, name, formatValue }: { data: MonthTotal[]; name: string; formatValue: (n: number) => string }) {
  const last = data.length - 1;
  const rows = data.map((d, i) => ({ ...d, label: i === last ? compact.format(d.total) : "" }));
  const title = (month: string) => monthName(month, "MMMM yyyy") + (month === data[last]?.month ? " so far" : "");

  return (
    <div>
      <ChartContainer config={{ total: { label: name, color: "hsl(var(--chart-1))" } }} className="aspect-auto h-56 w-full">
        <BarChart data={rows} margin={{ top: 20, right: 4, left: 0, bottom: 0 }} accessibilityLayer>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="month" tickFormatter={(m) => monthName(m, "MMM")} tickLine={false} axisLine={false} tickMargin={8} />
          <YAxis tickFormatter={(n) => compact.format(n)} tickLine={false} axisLine={false} width={40} allowDecimals={false} />
          <ChartTooltip
            isAnimationActive={false}
            content={({ active, payload }) => {
              const row = active ? (payload?.[0]?.payload as MonthTotal | undefined) : undefined;
              return row ? (
                <div className="rounded-md border bg-popover px-3 py-2 text-popover-foreground shadow-md">
                  <p className="text-sm font-semibold tabular-nums">{formatValue(row.total)}</p>
                  <p className="text-xs text-muted-foreground">{title(row.month)}</p>
                </div>
              ) : null;
            }}
          />
          <Bar dataKey="total" fill="var(--color-total)" maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false}>
            <LabelList dataKey="label" position="top" className="fill-foreground font-medium" />
          </Bar>
        </BarChart>
      </ChartContainer>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Show as a table</summary>
        <table className="mt-2 w-full">
          <thead className="sr-only"><tr><th>Month</th><th>{name}</th></tr></thead>
          <tbody>
            {[...data].reverse().map((d) => (
              <tr key={d.month} className="border-t">
                <td className="py-1.5">{title(d.month)}</td>
                <td className="py-1.5 text-right tabular-nums">{formatValue(d.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
