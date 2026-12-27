"use client";

import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";

/** tick: the short name under the point. notes: small lines under the title. */
export type CompletionPoint = { key: string; tick: string; title: string; notes: string[]; rate: number };

/** A line of completion rates from 0 to 100%. With onOpen a click opens the point above or below the pointer. */
export default function CompletionChart({ data, onOpen }: { data: CompletionPoint[]; onOpen?: (key: string) => void }) {
  const ticks = new Map(data.map(({ key, tick }) => [key, tick]));
  return (
    <div>
      <ChartContainer config={{ rate: { label: "Completion rate", color: "hsl(var(--chart-1))" } }} className="aspect-auto h-64 w-full">
        <LineChart data={data} margin={{ top: 8, right: 24, left: 0, bottom: 0 }} accessibilityLayer className={onOpen && "cursor-pointer"}
          onClick={onOpen && ((chart) => { const point = chart?.activePayload?.[0]?.payload as CompletionPoint | undefined; if (point) onOpen(point.key); })}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="key" tickFormatter={(key) => ticks.get(key) ?? ""} tickLine={false} axisLine={false} tickMargin={8} minTickGap={8} padding={{ left: 16 }} />
          <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(rate) => `${rate}%`} tickLine={false} axisLine={false} width={44} />
          <ChartTooltip
            isAnimationActive={false}
            content={({ active, payload }) => {
              const row = active ? (payload?.[0]?.payload as CompletionPoint | undefined) : undefined;
              return row ? (
                <div className="max-w-64 rounded-md border bg-popover px-3 py-2 text-popover-foreground shadow-md">
                  <p className="text-sm font-semibold tabular-nums">{row.rate}%</p>
                  <p className="text-xs">{row.title}</p>
                  {row.notes.map((note) => <p key={note} className="text-xs text-muted-foreground">{note}</p>)}
                </div>
              ) : null;
            }}
          />
          <Line dataKey="rate" type="linear" stroke="var(--color-rate)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" isAnimationActive={false}
            dot={{ r: 4, fill: "var(--color-rate)", stroke: "hsl(var(--card))", strokeWidth: 2 }} activeDot={{ r: 6, fill: "var(--color-rate)", stroke: "hsl(var(--card))", strokeWidth: 2 }} />
        </LineChart>
      </ChartContainer>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Show as a table</summary>
        <table className="mt-2 w-full">
          <thead className="sr-only"><tr><th>Name</th><th>Completion rate</th></tr></thead>
          <tbody>
            {[...data].reverse().map(({ key, title, notes, rate }) => (
              <tr key={key} className="border-t">
                <td className="py-1.5">
                  {onOpen ? <button type="button" onClick={() => onOpen(key)} className="rounded text-left hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{title}</button> : title}
                  <p className="text-xs text-muted-foreground">{notes.join(". ")}</p>
                </td>
                <td className="py-1.5 text-right align-top tabular-nums">{rate}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
