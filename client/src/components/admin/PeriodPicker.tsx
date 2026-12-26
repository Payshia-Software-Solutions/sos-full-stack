"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PERIODS, customPeriod, periodOf, type PeriodKey } from "@/lib/payment-report";

type Choice = PeriodKey | "custom";

/** The chosen days, null while a day is missing or they are in the wrong order. Pass picker to PeriodPicker. */
export function usePeriod() {
  const [choice, setChoice] = useState<Choice>("this-month");
  const [days, setDays] = useState({ from: "", to: "" });
  const period = choice === "custom" ? customPeriod(days.from, days.to) : periodOf(choice);

  const choose = (next: Choice) => {
    // Start from the days on the screen, so only what differs needs a change
    if (next === "custom" && period) setDays({ from: period.from, to: period.to });
    setChoice(next);
  };

  return { period, picker: { choice, choose, days, setDays } };
}

/** A dropdown of periods, with two date fields for "Choose dates". */
export function PeriodPicker({ choice, choose, days, setDays }: ReturnType<typeof usePeriod>["picker"]) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={choice} onValueChange={(value) => choose(value as Choice)}>
        <SelectTrigger className="w-40" aria-label="Period"><SelectValue /></SelectTrigger>
        <SelectContent>
          {PERIODS.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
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
