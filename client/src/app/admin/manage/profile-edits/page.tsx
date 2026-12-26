"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CheckCheck, Eye } from "lucide-react";
import { ProfileEditDialog } from "@/components/admin/ProfileEditDialog";
import { ConfirmDialog, DataTable, PageHeader, RowButton, RowButtons, type DataTableColumn } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { approveProfileEditRequest, bulkApproveProfileEditRequests, getPendingProfileEditRequests, rejectProfileEditRequest } from "@/lib/actions/users";
import { requestName, type ProfileEditRequest } from "@/lib/profile-edits";

/** Requests to approve without looking at each one. */
type Bulk = { rows: ProfileEditRequest[]; everyone: boolean; clear?: () => void };

const text = (value: unknown) => (value ? String(value) : "-");

export default function ProfileEditRequestsPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [open, setOpen] = useState<ProfileEditRequest | null>(null);
  const [bulk, setBulk] = useState<Bulk | null>(null);

  const requests = useQuery<ProfileEditRequest[]>({ queryKey: ["profileEditRequests"], queryFn: getPendingProfileEditRequests });

  const adminName = () => {
    if (!user?.name) throw new Error("Sign in again to approve.");
    return user.name;
  };

  const refresh = (rows: ProfileEditRequest[]) => {
    queryClient.invalidateQueries({ queryKey: ["profileEditRequests"] });
    rows.forEach((row) => queryClient.invalidateQueries({ queryKey: ["studentDetails", row.username] }));
  };

  const approve = async (row: ProfileEditRequest) => {
    await approveProfileEditRequest(row.id, adminName());
    refresh([row]);
    toast({ title: "Changes approved", description: `The profile of ${row.username} is updated.` });
  };

  const reject = async (row: ProfileEditRequest) => {
    await rejectProfileEditRequest(row.id);
    refresh([row]);
    toast({ title: "Changes rejected", description: `The profile of ${row.username} stays as it is.` });
  };

  // Always sends the ids: a request that came after the list loaded was not seen, so it is not approved
  const approveBulk = async ({ rows, clear }: Bulk) => {
    const result = await bulkApproveProfileEditRequests(rows.map((row) => row.id), adminName());
    if (!result.success) throw new Error(result.message);
    clear?.();
    refresh(rows);
    toast({ title: `${result.approved_count} approved` });
  };

  const columns: DataTableColumn<ProfileEditRequest>[] = [
    {
      key: "student", header: "Student", sortValue: requestName,
      cell: (row) => <><span className="font-medium">{requestName(row)}</span> <span className="text-muted-foreground">{row.username}</span></>,
    },
    { key: "certificate", header: "Name on certificate", cell: (row) => text(row.name_on_certificate), sortValue: (row) => row.name_on_certificate, optional: "shown" },
    { key: "nic", header: "NIC", cell: (row) => text(row.nic), sortValue: (row) => row.nic, optional: "shown" },
    { key: "phone", header: "Phone", cell: (row) => text(row.telephone_1), sortValue: (row) => row.telephone_1, optional: "shown" },
    { key: "email", header: "Email", cell: (row) => <span className="break-all">{text(row.e_mail)}</span>, sortValue: (row) => row.e_mail, optional: "hidden" },
    { key: "city", header: "City", cell: (row) => text(row.city), sortValue: (row) => row.city, optional: "hidden" },
    { key: "asked", header: "Asked", cell: (row) => <span className="whitespace-nowrap">{row.updated_at.slice(0, 16)}</span>, sortValue: (row) => row.updated_at },
    {
      key: "actions", header: "Actions", align: "right",
      cell: (row) => (
        <RowButtons>
          <RowButton label={`Review ${row.username}`} icon={Eye} onClick={() => setOpen(row)} />
          <RowButton label={`Approve ${row.username}`} icon={Check} onClick={() => setBulk({ rows: [row], everyone: false })} />
        </RowButtons>
      ),
    },
  ];

  const count = bulk?.rows.length ?? 0;
  const pending = requests.data ?? [];

  return (
    <div className="space-y-6 p-4 pb-20 md:p-8">
      <PageHeader title="Profile Edits" description="Changes that students want in their profile. Open one to compare it with the profile as it is now."
        actions={pending.length > 1 && (
          <Button variant="outline" onClick={() => setBulk({ rows: pending, everyone: true })}><CheckCheck className="mr-2 h-4 w-4" />Approve all {pending.length}</Button>
        )} />

      <DataTable
        rows={requests.data}
        columns={columns}
        getRowId={(row) => String(row.id)}
        rowAction={(row) => () => setOpen(row)}
        loading={requests.isPending}
        error={requests.error?.message}
        onRetry={requests.refetch}
        searchText={(row) => [row.username, row.full_name, row.first_name, row.last_name, row.name_on_certificate, row.nic, row.city, row.e_mail, row.telephone_1, row.telephone_2].join(" ")}
        searchPlaceholder="Search name, student number, NIC or phone"
        bulkActions={(rows, clear) => <Button size="sm" onClick={() => setBulk({ rows, everyone: false, clear })}><Check className="mr-2 h-4 w-4" />Approve</Button>}
        saveColumnsAs="profile_edits"
        emptyTitle="Nothing to review"
        emptyDescription="New requests from students show here."
      />

      {open && <ProfileEditDialog key={open.id} request={open} onClose={() => setOpen(null)} onApprove={() => approve(open)} onReject={() => reject(open)} />}

      <ConfirmDialog
        open={bulk !== null}
        onOpenChange={(next) => !next && setBulk(null)}
        title={count === 1 ? `Approve the changes of ${bulk?.rows[0].username}?` : `Approve ${bulk?.everyone ? "all " : ""}${count} requests?`}
        description="This changes the official details of the student, such as the name on certificates. It cannot be undone."
        confirmLabel={count === 1 ? "Approve changes" : `Approve ${count} requests`}
        typeToConfirm={bulk?.everyone ? "APPROVE" : undefined}
        onConfirm={() => approveBulk(bulk!)}
      />
    </div>
  );
}
