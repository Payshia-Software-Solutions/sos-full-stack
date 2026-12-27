"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FormDialog, FormField } from "@/components/admin/ui";
import { Input } from "@/components/ui/input";
import { getPayRates, savePayRates, type PaidWork, type RateChange, type Rates } from "@/lib/actions/staff-activity";

const WORK: { action: PaidWork; label: string }[] = [
  { action: "activation", label: "Activation" },
  { action: "winpharma_grading", label: "WinPharma completed" },
];
const EVERYONE = "0";

const asText = (rate: number | null) => (rate === null ? "" : String(rate));

/** The rates of one month. Only what was changed is saved. */
export function PayRatesDialog({ firstMonth, onClose }: { firstMonth: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [month, setMonth] = useState(firstMonth);
  /** What was typed, by "user action" */
  const [typed, setTyped] = useState<Record<string, string>>({});
  const rates = useQuery({ queryKey: ["staff-pay-rates", month], queryFn: () => getPayRates(month), enabled: month !== "" });

  const people = rates.data ? [{ user_id: EVERYONE, staff_name: "Everyone", username: "", rates: rates.data.everyone }, ...rates.data.staff] : [];
  const changes: RateChange[] = people.flatMap((person) => WORK.flatMap(({ action }) => {
    const text = typed[`${person.user_id} ${action}`]?.trim();
    return text === undefined || text === asText(person.rates[action]) ? [] : [{ user_id: person.user_id, action, rate: text === "" ? null : Number(text) }];
  }));

  const field = (person: { user_id: string; staff_name: string; rates: Rates }, action: PaidWork, label: string) => {
    const key = `${person.user_id} ${action}`;
    const everyone = typed[`${EVERYONE} ${action}`] ?? asText(rates.data!.everyone[action]);
    return (
      <Input
        type="number" inputMode="decimal" min={0} max={100000} step="0.01" className="text-right"
        aria-label={`${label}, ${person.staff_name}`}
        placeholder={person.user_id === EVERYONE ? "No rate" : everyone || "No rate"}
        value={typed[key] ?? asText(person.rates[action])}
        onChange={(event) => setTyped({ ...typed, [key]: event.target.value })}
      />
    );
  };

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Pay rates"
      description="LKR for one piece of work. A rate counts from the chosen month until you set another one in a later month. Leave a staff member empty to use the rate for everyone."
      submitLabel="Save rates"
      submitDisabled={changes.length === 0}
      onSubmit={async () => {
        await savePayRates(month, changes);
        await Promise.all(["staff-pay-rates", "staff-activity"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
      }}
    >
      <div className="space-y-4">
        <div className="w-full sm:w-48">
          <FormField id="rate-month" label="From month">
            <Input id="rate-month" type="month" min="2020-01" value={month} onChange={(event) => { setMonth(event.target.value); setTyped({}); }} />
          </FormField>
        </div>
        {rates.isLoading && <p className="text-sm text-muted-foreground">Loading the rates...</p>}
        {rates.error && <p role="alert" className="text-sm text-destructive">{rates.error.message}</p>}
        {rates.data && (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left">
                <th className="py-2 pr-3 font-medium">Staff member</th>
                {WORK.map(({ action, label }) => <th key={action} className="w-1/3 px-1 py-2 text-right font-medium">{label}</th>)}
              </tr>
            </thead>
            <tbody>
              {people.map((person) => (
                <tr key={person.user_id} className={person.user_id === EVERYONE ? "border-b bg-muted/50 font-medium" : "border-b"}>
                  <td className="px-2 py-2">{person.staff_name} <span className="text-muted-foreground">{person.username}</span></td>
                  {WORK.map(({ action, label }) => <td key={action} className="px-1 py-2">{field(person, action, label)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </FormDialog>
  );
}
