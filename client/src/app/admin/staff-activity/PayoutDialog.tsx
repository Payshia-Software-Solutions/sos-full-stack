"use client";

import { useState } from "react";
import { format } from "date-fns";
import { useQueryClient } from "@tanstack/react-query";
import { FormDialog, FormField } from "@/components/admin/ui";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PAYOUT_METHODS, savePayout, type PayoutMethod, type StaffMonth } from "@/lib/actions/staff-activity";
import { lkr, monthName } from "@/lib/staff-report";

/** Records that a staff member was paid for one month. It starts with all that is left for the month. */
export function PayoutDialog({ userId, name, month, onClose }: { userId: string; name: string; month: StaffMonth; onClose: () => void }) {
  const queryClient = useQueryClient();
  const today = format(new Date(), "yyyy-MM-dd");
  const [amount, setAmount] = useState(month.balance.toFixed(2));
  const [paidDate, setPaidDate] = useState(today);
  const [method, setMethod] = useState<PayoutMethod>("Cash");
  const [note, setNote] = useState("");
  const tooMuch = Number(amount) > month.balance;

  return (
    <FormDialog
      open
      size="sm"
      onOpenChange={(open) => !open && onClose()}
      title={`Record payout for ${monthName(month.month)}`}
      description={`${name}. Payable LKR ${lkr(month.payable)}, paid LKR ${lkr(month.paid)}, left LKR ${lkr(month.balance)}. This only records the payment. It does not send money.`}
      submitLabel="Record payout"
      submitDisabled={!(Number(amount) > 0) || tooMuch || !paidDate}
      onSubmit={async () => {
        await savePayout(userId, { month: month.month, amount: Number(amount), paid_date: paidDate, method, note });
        await queryClient.invalidateQueries({ queryKey: ["staff-activity"] });
      }}
    >
      <div className="space-y-4">
        <FormField id="payout-amount" label="Amount (LKR)" error={tooMuch ? `Only LKR ${lkr(month.balance)} is left for this month` : undefined}>
          <Input id="payout-amount" type="number" inputMode="decimal" min={0.01} step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} />
        </FormField>
        <FormField id="payout-date" label="Paid on">
          <Input id="payout-date" type="date" required min="2020-01-01" max={today} value={paidDate} onChange={(event) => setPaidDate(event.target.value)} />
        </FormField>
        <FormField id="payout-method" label="Method">
          <Select value={method} onValueChange={(value) => setMethod(value as PayoutMethod)}>
            <SelectTrigger id="payout-method"><SelectValue /></SelectTrigger>
            <SelectContent>{PAYOUT_METHODS.map((one) => <SelectItem key={one} value={one}>{one}</SelectItem>)}</SelectContent>
          </Select>
        </FormField>
        <FormField id="payout-note" label="Note (optional)">
          <Input id="payout-note" maxLength={190} placeholder="Bank reference or voucher number" value={note} onChange={(event) => setNote(event.target.value)} />
        </FormField>
      </div>
    </FormDialog>
  );
}
