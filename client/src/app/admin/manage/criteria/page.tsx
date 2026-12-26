"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Edit, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog, DataTable, PageHeader, RowButton, RowButtons, StatusBadge, type DataTableColumn } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { deleteCriteriaList, getCriteriaLists } from "@/lib/actions/criteria";
import type { CriteriaList } from "@/lib/types";

const editPath = (criteria: CriteriaList) => `/admin/manage/criteria/edit/${criteria.id}`;
const statusOf = (criteria: CriteriaList) => (Number(criteria.is_active) === 1 ? "Active" : "Inactive");

export default function ManageCriteriaPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [toDelete, setToDelete] = useState<CriteriaList | null>(null);
  const criteria = useQuery<CriteriaList[]>({ queryKey: ["criteriaLists"], queryFn: getCriteriaLists });

  const columns: DataTableColumn<CriteriaList>[] = [
    { key: "id", header: "#", cell: (row) => <span className="text-muted-foreground">{row.id}</span>, sortValue: (row) => Number(row.id) },
    {
      key: "name", header: "Criteria name", sortValue: (row) => row.list_name,
      cell: (row) => <Link href={editPath(row)} className="font-medium hover:text-primary hover:underline">{row.list_name}</Link>,
    },
    { key: "moq", header: "Required value", align: "right", cell: (row) => row.moq, sortValue: (row) => Number(row.moq) },
    { key: "status", header: "Status", cell: (row) => <StatusBadge status={statusOf(row)} />, sortValue: statusOf },
    {
      key: "actions", header: "Actions", align: "right",
      cell: (row) => (
        <RowButtons>
          <RowButton label={`Edit ${row.list_name}`} icon={Edit} href={editPath(row)} />
          <RowButton label={`Delete ${row.list_name}`} icon={Trash2} destructive onClick={() => setToDelete(row)} />
        </RowButtons>
      ),
    },
  ];

  return (
    <div className="space-y-8 p-4 pb-20 md:p-8">
      <PageHeader title="Certificate Criteria" description="What a student must meet to get a certificate. New criteria may also need logic in the server's evaluation script."
        actions={<Button asChild><Link href="/admin/manage/criteria/create"><Plus className="mr-2 h-4 w-4" />Add Criteria</Link></Button>} />
      <DataTable
        rows={criteria.data}
        columns={columns}
        getRowId={(row) => String(row.id)}
        rowAction={(row) => () => router.push(editPath(row))}
        loading={criteria.isPending}
        error={criteria.error?.message}
        onRetry={criteria.refetch}
        searchText={(row) => row.list_name}
        searchPlaceholder="Search by name"
        filters={[{ key: "status", label: "Status", value: statusOf, options: ["Active", "Inactive"] }]}
        emptyTitle="No criteria yet"
        emptyDescription="Use Add Criteria to add the first one."
      />
      <ConfirmDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}
        title="Delete these criteria?" description={`"${toDelete?.list_name}" is deleted for good. First make sure that no course uses it.`}
        confirmLabel="Delete criteria" destructive
        onConfirm={async () => {
          await deleteCriteriaList(String(toDelete!.id));
          queryClient.invalidateQueries({ queryKey: ["criteriaLists"] });
          toast({ title: "Criteria deleted" });
        }} />
    </div>
  );
}
