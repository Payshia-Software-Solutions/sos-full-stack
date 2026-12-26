"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye } from "lucide-react";
import { DataTable, EmptyState, FormField, PageHeader, RowButton, RowButtons, SearchSelect, StatusBadge, type DataTableColumn } from "@/components/admin/ui";
import { PrescriptionPaper } from "@/components/d-pad/PrescriptionPaper";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { getBatches } from "@/lib/actions/courses";
import { assignDpadPrescriptionToCourse, getDpadAllCourseAssignments, getDpadAllPrescriptions, unassignDpadPrescriptionFromCourse } from "@/lib/actions/games";
import { batchNumber } from "@/lib/batches";
import { coversOf, type DpadPrescription } from "@/lib/d-pad";

export default function DpadCourseAssignmentsPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [batch, setBatch] = useState("");
  const [preview, setPreview] = useState<DpadPrescription | null>(null);

  const batches = useQuery({ queryKey: ["adminBatches"], queryFn: getBatches });
  const prescriptions = useQuery<DpadPrescription[]>({ queryKey: ["dpadAllPrescriptions"], queryFn: getDpadAllPrescriptions });
  const assignments = useQuery<{ course_code: string; prescription_id: string }[]>({ queryKey: ["dpadCourseAssignments"], queryFn: getDpadAllCourseAssignments });

  const options = useMemo(() => [...(batches.data ?? [])]
    .sort((a, b) => batchNumber(b.courseCode) - batchNumber(a.courseCode))
    .map((item) => ({ value: item.courseCode, label: item.name || item.courseCode, note: item.courseCode })), [batches.data]);
  const given = useMemo(() => new Set(assignments.data?.filter((item) => item.course_code === batch).map((item) => item.prescription_id)), [assignments.data, batch]);
  const isGiven = (row: DpadPrescription) => given.has(row.prescription_id);

  const toggle = useMutation({
    mutationFn: async ({ row, give }: { row: DpadPrescription; give: boolean }) => {
      if (give && !user?.username) throw new Error("Sign in again to change this.");
      await (give ? assignDpadPrescriptionToCourse(row.prescription_id, batch, user!.username) : unassignDpadPrescriptionFromCourse(row.prescription_id, batch));
      await queryClient.invalidateQueries({ queryKey: ["dpadCourseAssignments"] });
    },
    onSuccess: (_, { row, give }) => toast({ title: give ? `${row.prescription_id} given to ${batch}` : `${row.prescription_id} taken from ${batch}` }),
    onError: (error: Error) => toast({ variant: "destructive", title: "Nothing was changed", description: error.message }),
  });

  const columns: DataTableColumn<DpadPrescription>[] = [
    {
      key: "given", header: "Given", sortValue: (row) => (isGiven(row) ? 0 : 1),
      cell: (row) => (
        <Switch checked={isGiven(row)} aria-label={`Give ${row.prescription_id} to ${batch}`}
          disabled={toggle.isPending} onCheckedChange={(give) => toggle.mutate({ row, give })} />
      ),
    },
    { key: "id", header: "Prescription", cell: (row) => <span className="font-medium">{row.prescription_id}</span>, sortValue: (row) => row.prescription_id },
    { key: "patient", header: "Patient", cell: (row) => row.Pres_Name || "-", sortValue: (row) => row.Pres_Name },
    { key: "covers", header: "Covers", align: "right", cell: (row) => <span title={row.drugs_list}>{coversOf(row).length}</span>, sortValue: (row) => coversOf(row).length },
    { key: "status", header: "Status", cell: (row) => <StatusBadge status={row.prescription_status} />, sortValue: (row) => row.prescription_status },
    {
      key: "actions", header: "Actions", align: "right",
      cell: (row) => <RowButtons><RowButton label={`Look at ${row.prescription_id}`} icon={Eye} onClick={() => setPreview(row)} /></RowButtons>,
    },
  ];

  const problem = prescriptions.error ?? assignments.error;

  return (
    <div className="space-y-6 p-4 pb-20 md:p-8">
      <PageHeader title="D-Pad for batches" description="Choose which prescriptions the students of a batch get." />

      <div className="w-full sm:w-96">
        <FormField id="batch" label="Batch" hint={batch && assignments.data ? `${given.size} prescriptions given.` : undefined}>
          <SearchSelect id="batch" value={batch} onChange={setBatch} options={options} placeholder="Select a batch" searchPlaceholder="Search batches"
            emptyText={batches.isPending ? "Loading batches..." : batches.isError ? "Could not load the batches." : "No batch found."} />
        </FormField>
      </div>

      {batch === "" ? (
        <Card><EmptyState title="Select a batch" description="The prescriptions to give it show here." /></Card>
      ) : (
        <DataTable
          key={batch}
          rows={assignments.data && prescriptions.data}
          columns={columns}
          getRowId={(row) => row.prescription_id}
          rowAction={(row) => () => setPreview(row)}
          loading={prescriptions.isPending || assignments.isPending}
          error={problem?.message}
          onRetry={() => { prescriptions.refetch(); assignments.refetch(); }}
          searchText={(row) => `${row.prescription_id} ${row.Pres_Name}`}
          searchPlaceholder="Search prescription or patient"
          filters={[
            { key: "given", label: "Given", value: (row) => (isGiven(row) ? "yes" : "no"), options: [{ value: "yes", label: "Given" }, { value: "no", label: "Not given" }] },
            { key: "status", label: "Status", value: (row) => row.prescription_status, options: ["Active", "In-Active"] },
          ]}
          emptyTitle="No prescriptions yet"
          emptyDescription="Add one on the D-Pad page first."
        />
      )}

      <Dialog open={preview !== null} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto bg-card sm:max-w-xl" aria-describedby={undefined}>
          <DialogHeader><DialogTitle>Prescription {preview?.prescription_id}</DialogTitle></DialogHeader>
          {preview && <PrescriptionPaper prescription={preview} className="overflow-hidden rounded-lg border" />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
