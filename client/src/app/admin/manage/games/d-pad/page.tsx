"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Edit, FileText, KeyRound, Plus } from "lucide-react";
import { PrescriptionDialog } from "@/components/admin/d-pad/PrescriptionDialog";
import { DataTable, PageHeader, RowButton, RowButtons, type DataTableColumn } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import { getDpadAllPrescriptions, updateDpadPrescriptionStatus } from "@/lib/actions/games";
import { coversOf, type DpadPrescription } from "@/lib/d-pad";

const numberOf = (row: DpadPrescription) => parseInt(row.prescription_id.replace(/\D/g, "")) || 0;
const isActive = (row: DpadPrescription) => row.prescription_status === "Active";

export default function DpadPrescriptionsPage() {
  const queryClient = useQueryClient();
  /** The prescription in the popup, or "new". */
  const [editing, setEditing] = useState<DpadPrescription | "new" | null>(null);

  const prescriptions = useQuery<DpadPrescription[]>({ queryKey: ["dpadAllPrescriptions"], queryFn: getDpadAllPrescriptions });

  const toggle = useMutation({
    mutationFn: async (row: DpadPrescription) => {
      const result = await updateDpadPrescriptionStatus(row.prescription_id, isActive(row) ? "In-Active" : "Active");
      if (result.status !== "success") throw new Error(result.message);
      await queryClient.invalidateQueries({ queryKey: ["dpadAllPrescriptions"] });
    },
    onSuccess: (_, row) => toast({ title: `${row.prescription_id} is now ${isActive(row) ? "In-Active" : "Active"}` }),
    onError: (error: Error) => toast({ variant: "destructive", title: "The status was not changed", description: error.message }),
  });

  const columns: DataTableColumn<DpadPrescription>[] = [
    { key: "id", header: "Prescription", cell: (row) => <span className="font-medium">{row.prescription_id}</span>, sortValue: numberOf },
    { key: "patient", header: "Patient", cell: (row) => row.Pres_Name || "-", sortValue: (row) => row.Pres_Name },
    { key: "age", header: "Age", align: "right", cell: (row) => row.Pres_Age || "-", sortValue: (row) => Number(row.Pres_Age), optional: "hidden" },
    { key: "date", header: "Date", cell: (row) => <span className="whitespace-nowrap">{row.pres_date || "-"}</span>, sortValue: (row) => row.pres_date, optional: "shown" },
    { key: "doctor", header: "Doctor", cell: (row) => row.doctor_name || "-", sortValue: (row) => row.doctor_name, optional: "shown" },
    { key: "covers", header: "Covers", align: "right", cell: (row) => <span title={row.drugs_list}>{coversOf(row).length}</span>, sortValue: (row) => coversOf(row).length },
    {
      key: "status", header: "Active", sortValue: (row) => row.prescription_status,
      cell: (row) => (
        <Switch checked={isActive(row)} aria-label={`${row.prescription_id} is active`}
          disabled={toggle.isPending && toggle.variables.prescription_id === row.prescription_id} onCheckedChange={() => toggle.mutate(row)} />
      ),
    },
    {
      key: "actions", header: "Actions", align: "right",
      cell: (row) => (
        <RowButtons>
          <RowButton label={`Correct answers of ${row.prescription_id}`} icon={KeyRound} href={`/admin/manage/games/d-pad/${row.prescription_id}`} />
          <RowButton label={`Edit ${row.prescription_id}`} icon={Edit} onClick={() => setEditing(row)} />
        </RowButtons>
      ),
    },
  ];

  return (
    <div className="space-y-6 p-4 pb-20 md:p-8">
      <PageHeader title="D-Pad" description="Prescriptions of the dispensing game, and the correct answers for their covers."
        actions={
          <>
            <Button variant="outline" asChild><Link href="/admin/manage/game-reports?game=dpad"><FileText className="mr-2 h-4 w-4" />Report</Link></Button>
            <Button variant="outline" asChild><Link href="/admin/manage/games/d-pad/course-assignments"><BookOpen className="mr-2 h-4 w-4" />Batches</Link></Button>
            <Button onClick={() => setEditing("new")}><Plus className="mr-2 h-4 w-4" />Add prescription</Button>
          </>
        } />

      <DataTable
        rows={prescriptions.data}
        columns={columns}
        getRowId={(row) => row.prescription_id}
        rowAction={(row) => () => setEditing(row)}
        loading={prescriptions.isPending}
        error={prescriptions.error?.message}
        onRetry={prescriptions.refetch}
        searchText={(row) => [row.prescription_id, row.Pres_Name, row.prescription_name, row.doctor_name, row.drugs_list, row.drugs_written_list, row.notes].join(" ")}
        searchPlaceholder="Search patient, doctor or medicine"
        filters={[{ key: "status", label: "Status", value: (row) => row.prescription_status, options: ["Active", "In-Active"] }]}
        saveColumnsAs="dpad_prescriptions"
        emptyTitle="No prescriptions yet"
        emptyDescription="Use Add prescription to add the first one."
      />

      {editing && (
        <PrescriptionDialog key={editing === "new" ? "new" : editing.prescription_id} prescription={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}
