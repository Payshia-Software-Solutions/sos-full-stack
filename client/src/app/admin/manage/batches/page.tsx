"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Edit, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog, DataTable, PageHeader, RowButton, RowButtons, type DataTableColumn } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { deleteBatch, getBatches } from "@/lib/actions/courses";
import type { Batch } from "@/lib/types";

const editPath = (batch: Batch) => `/admin/manage/batches/edit/${batch.id}`;

function ManageBatches() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const courseId = useSearchParams().get("courseId");
  const [toDelete, setToDelete] = useState<Batch | null>(null);
  const batches = useQuery<Batch[]>({ queryKey: ["allBatches"], queryFn: getBatches, staleTime: 1000 * 60 * 5 });
  const rows = courseId ? batches.data?.filter((batch) => String(batch.parent_course_id) === courseId) : batches.data;

  const columns: DataTableColumn<Batch>[] = [
    {
      key: "name", header: "Batch name", sortValue: (batch) => batch.name,
      cell: (batch) => <Link href={editPath(batch)} className="font-medium hover:text-primary hover:underline">{batch.name}</Link>,
    },
    { key: "code", header: "Batch code", cell: (batch) => batch.courseCode, sortValue: (batch) => batch.courseCode },
    {
      key: "fee", header: "Fee (LKR)", align: "right", sortValue: (batch) => Number(batch.fee),
      cell: (batch) => Number(batch.fee).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    },
    {
      key: "actions", header: "Actions", align: "right",
      cell: (batch) => (
        <RowButtons>
          <RowButton label={`Edit ${batch.name}`} icon={Edit} href={editPath(batch)} />
          <RowButton label={`Delete ${batch.name}`} icon={Trash2} destructive onClick={() => setToDelete(batch)} />
        </RowButtons>
      ),
    },
  ];

  return (
    <div className="space-y-8 p-4 pb-20 md:p-8">
      <PageHeader title="Batches"
        description={courseId ? <>Batches of one course. <Link href="/admin/manage/batches" className="text-primary hover:underline">Show all batches</Link></> : "Every batch, its code and its fee."}
        actions={<Button asChild><Link href="/admin/manage/batches/create"><Plus className="mr-2 h-4 w-4" />Add Batch</Link></Button>} />
      <DataTable
        rows={rows}
        columns={columns}
        getRowId={(batch) => String(batch.id)}
        rowAction={(batch) => () => router.push(editPath(batch))}
        loading={batches.isPending}
        error={batches.error?.message}
        onRetry={batches.refetch}
        searchText={(batch) => [batch.name, batch.courseCode].join(" ")}
        searchPlaceholder="Search by name or code"
        emptyTitle="No batches yet"
        emptyDescription="Use Add Batch to add the first one."
      />
      <ConfirmDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}
        title="Delete this batch?" description={`"${toDelete?.name}" is deleted for good.`}
        confirmLabel="Delete batch" destructive
        onConfirm={async () => {
          await deleteBatch(toDelete!.id);
          queryClient.invalidateQueries({ queryKey: ["allBatches"] });
          toast({ title: "Batch deleted" });
        }} />
    </div>
  );
}

export default function ManageBatchesPage() {
  return <Suspense><ManageBatches /></Suspense>;
}
