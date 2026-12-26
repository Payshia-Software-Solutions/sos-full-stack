"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Edit2, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog, DataTable, FormDialog, FormField, PageHeader, RowButton, RowButtons, type DataTableColumn } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { createWinpharmaCommonReason, deleteWinpharmaCommonReason, getWinpharmaCommonReasons, updateWinpharmaCommonReason } from "@/lib/actions/games";

type Reason = { id: string | number; reason: string };

export default function WinPharmaCommonReasonsPage() {
  const queryClient = useQueryClient();
  /** The reason in the popup. No id: a new one. */
  const [draft, setDraft] = useState<{ id?: Reason["id"]; reason: string } | null>(null);
  const [toDelete, setToDelete] = useState<Reason | null>(null);

  const reasons = useQuery<Reason[]>({ queryKey: ["winpharmaCommonReasons"], queryFn: getWinpharmaCommonReasons });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["winpharmaCommonReasons"] });

  const save = async () => {
    const { id, reason } = draft!;
    const data = { reason, is_active: 1, created_by: "admin", created_at: new Date().toISOString().slice(0, 19).replace("T", " ") };
    await (id === undefined ? createWinpharmaCommonReason(data) : updateWinpharmaCommonReason(id, data));
    refresh();
    toast({ title: id === undefined ? "Reason added" : "Reason saved" });
  };

  const columns: DataTableColumn<Reason>[] = [
    { key: "id", header: "#", cell: (item) => <span className="text-muted-foreground">{item.id}</span>, sortValue: (item) => Number(item.id) },
    { key: "reason", header: "Reason", cell: (item) => <div className="font-medium md:line-clamp-2" title={item.reason}>{item.reason}</div>, sortValue: (item) => item.reason },
    {
      key: "actions", header: "Actions", align: "right",
      cell: (item) => (
        <RowButtons>
          <RowButton label={`Edit reason ${item.id}`} icon={Edit2} onClick={() => setDraft(item)} />
          <RowButton label={`Delete reason ${item.id}`} icon={Trash2} destructive onClick={() => setToDelete(item)} />
        </RowButtons>
      ),
    },
  ];

  return (
    <div className="space-y-6 p-4 pb-20 md:p-8">
      <PageHeader title="Common Reasons" description="Ready-made feedback to pick when grading WinPharma submissions."
        actions={<Button onClick={() => setDraft({ reason: "" })}><Plus className="mr-2 h-4 w-4" />Add reason</Button>} />

      <DataTable
        rows={reasons.data}
        columns={columns}
        getRowId={(item) => String(item.id)}
        rowAction={(item) => () => setDraft(item)}
        loading={reasons.isPending}
        error={reasons.error?.message}
        onRetry={reasons.refetch}
        searchText={(item) => item.reason}
        searchPlaceholder="Search reasons"
        emptyTitle="No reasons yet"
        emptyDescription="Use Add reason to add the first one."
      />

      <FormDialog open={draft !== null} onOpenChange={(open) => !open && setDraft(null)}
        title={draft?.id === undefined ? "Add reason" : `Edit reason ${draft.id}`}
        submitLabel={draft?.id === undefined ? "Add reason" : "Save reason"}
        submitDisabled={!draft?.reason.trim()}
        onSubmit={save}>
        {draft && (
          <FormField id="reason" label="Reason" required hint="Students see it exactly as it is here.">
            <Textarea id="reason" value={draft.reason} onChange={(event) => setDraft({ ...draft, reason: event.target.value })}
              className="min-h-60" aria-describedby="reason-message" />
          </FormField>
        )}
      </FormDialog>

      <ConfirmDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}
        title="Delete this reason?" description={`"${toDelete?.reason}" can no longer be picked when grading.`}
        confirmLabel="Delete reason" destructive
        onConfirm={async () => {
          await deleteWinpharmaCommonReason(toDelete!.id);
          refresh();
          toast({ title: "Reason deleted" });
        }} />
    </div>
  );
}
