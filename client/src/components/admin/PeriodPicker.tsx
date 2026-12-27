"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { format } from "date-fns";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PERIODS, customPeriod, periodOf, type PeriodKey } from "@/lib/payment-report";

type Choice = PeriodKey | "custom" | "all";

/** Before the first record, so it has no real limit. */
export const FIRST_DAY = "2000-01-01";

/** The chosen days, null while a day is missing or they are in the wrong order. Pass picker to PeriodPicker. */
export function usePeriod(start: { choice: Choice; from: string; to: string } = { choice: "this-month", from: "", to: "" }) {
  const [choice, setChoice] = useState<Choice>(start.choice);
  const [days, setDays] = useState({ from: start.from, to: start.to });
  const period = choice === "all" ? { from: FIRST_DAY, to: format(new Date(), "yyyy-MM-dd") } : choice === "custom" ? customPeriod(days.from, days.to) : periodOf(choice);

  const choose = (next: Choice) => {
    // Start from the days on the screen, so only what differs needs a change
    if (next === "custom" && period) setDays({ from: period.from, to: period.to });
    setChoice(next);
  };

  return { period, picker: { choice, choose, days, setDays } };
}

/**
 * usePeriod that keeps the choice in the address, so a reload and the pages that get query show the same days.
 * query is empty for this month. The page needs a Suspense around it.
 */
export function usePeriodInAddress() {
  const params = useSearchParams();
  const [start] = useState(() => {
    const [from, to, saved] = [params.get("from") ?? "", params.get("to") ?? "", params.get("period")];
    const choice: Choice = customPeriod(from, to) ? "custom" : saved === "all" ? "all" : PERIODS.find(({ value }) => value === saved)?.value ?? "this-month";
    return { choice, from, to };
  });
  const result = usePeriod(start);
  const { choice, days } = result.picker;
  const query = choice === "this-month" || !result.period ? "" : `?${new URLSearchParams(choice === "custom" ? days : { period: choice })}`;

  useEffect(() => {
    if (window.location.search !== query) window.history.replaceState(null, "", window.location.pathname + query);
  }, [query]);

  return { ...result, query };
}

/** A dropdown of periods, with two date fields for "Choose dates". anyTime adds a choice without limits. */
export function PeriodPicker({ choice, choose, days, setDays, anyTime }: ReturnType<typeof usePeriod>["picker"] & { anyTime?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={choice} onValueChange={(value) => choose(value as Choice)}>
        <SelectTrigger className="w-40" aria-label="Period"><SelectValue /></SelectTrigger>
        <SelectContent>
          {PERIODS.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
          {anyTime && <SelectItem value="all">Any time</SelectItem>}
          <SelectItem value="custom">Choose dates</SelectItem>
        </SelectContent>
      </Select>
      {choice === "custom" && (
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          <Input type="date" className="w-full sm:w-36" aria-label="First day" max={days.to || undefined} value={days.from} onChange={(e) => setDays({ ...days, from: e.target.value })} />
          <span className="text-sm text-muted-foreground">to</span>
          <Input type="date" className="w-full sm:w-36" aria-label="Last day" min={days.from || undefined} value={days.to} onChange={(e) => setDays({ ...days, to: e.target.value })} />
        </div>
      )}
    </div>
  );
}
