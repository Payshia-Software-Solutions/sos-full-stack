"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FormDialog } from "@/components/admin/ui";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/hooks/use-toast";
import { assignStudents, FOLLOW_UP_KEY } from "@/lib/actions/student-follow-up";
import type { FollowUp } from "@/lib/student-follow-up";
import type { ProgressRow } from "@/lib/student-progress";

const MAX_STUDENTS = 1000;

/** Gives students to staff to call. With more than one staff member they are shared evenly. */
export function AssignStudentsDialog({ rows, staff, onClose, onDone }: { rows: ProgressRow[]; staff: FollowUp["staff"]; onClose: () => void; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [chosen, setChosen] = useState<string[]>([]);
  const people = new Set(rows.map(({ number }) => number)).size;
  const each = chosen.length > 0 ? Math.ceil(people / chosen.length) : 0;

  return (
    <FormDialog
      open
      size="sm"
      onOpenChange={(open) => !open && onClose()}
      title={`Assign ${people.toLocaleString("en-US")} ${people === 1 ? "student" : "students"}`}
      description="Choose who calls them. A student who is with somebody else in the same batch moves to the new person."
      submitLabel="Assign students"
      submitDisabled={chosen.length === 0 || rows.length > MAX_STUDENTS}
      onSubmit={async () => {
        const { assigned, kept, skipped } = await assignStudents(rows, chosen);
        await queryClient.invalidateQueries({ queryKey: FOLLOW_UP_KEY });
        toast({
          title: `${assigned.toLocaleString("en-US")} assigned`,
          description: [
            kept > 0 && `${kept} were with this person already.`,
            skipped.length > 0 && `${skipped.length} not assigned, because somebody else has them in another batch: ${skipped.slice(0, 5).map((one) => `${one.number} (${one.staff_name})`).join(", ")}${skipped.length > 5 ? " and more" : ""}.`,
          ].filter(Boolean).join(" ") || undefined,
        });
        onDone();
      }}
    >
      {rows.length > MAX_STUDENTS && <p className="mb-4 text-sm text-destructive dark:text-red-400" role="alert">Choose {MAX_STUDENTS.toLocaleString("en-US")} at most. Use the filters to make the list smaller.</p>}
      <ul className="divide-y rounded-lg border">
        {staff.map(({ id, name, can_open }) => (
          <li key={id}>
            <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 text-sm has-[:disabled]:cursor-not-allowed has-[:disabled]:text-muted-foreground">
              <Checkbox checked={chosen.includes(id)} disabled={!can_open} onCheckedChange={(on) => setChosen((ids) => (on ? [...ids, id] : ids.filter((one) => one !== id)))} />
              <span className="min-w-0">
                <span className="block font-medium">{name}</span>
                {!can_open && <span className="block text-xs">Cannot open Student Follow-up. Give the page in User Access.</span>}
              </span>
            </label>
          </li>
        ))}
      </ul>
      {chosen.length > 1 && <p className="mt-3 text-sm text-muted-foreground">Up to {each.toLocaleString("en-US")} for each person.</p>}
    </FormDialog>
  );
}
