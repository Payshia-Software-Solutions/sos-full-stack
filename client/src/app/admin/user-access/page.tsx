"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { UserAccessDialog } from "@/components/admin/UserAccessDialog";
import { DataTable, PageHeader, RowButton, RowButtons, StatusBadge, type DataTableColumn } from "@/components/admin/ui";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { getStaffAccess, saveStaffAccess, type StaffAccess } from "@/lib/actions/admin-access";
import { ADMIN_PAGES } from "@/lib/admin-pages";

const STAFF_KEY = ["staff-access"];

const fullName = (staff: StaffAccess) => `${staff.fname} ${staff.lname}`.trim() || staff.username;
/** Leaves out pages that the app no longer has. */
const pageCount = (staff: StaffAccess) =>
  staff.pages === null ? ADMIN_PAGES.length : ADMIN_PAGES.filter(({ href }) => staff.pages!.includes(href)).length;

export default function UserAccessPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<StaffAccess | null>(null);
  const staff = useQuery({ queryKey: STAFF_KEY, queryFn: getStaffAccess });

  const isSelf = (s: StaffAccess) => String(user?.id) === String(s.id);

  const save = async (target: StaffAccess, pages: string[] | null, password: string) => {
    await saveStaffAccess(target.id, { pages, admin_username: user?.username ?? "", admin_password: password });
    queryClient.invalidateQueries({ queryKey: STAFF_KEY });
    toast({ title: "Access saved", description: `${fullName(target)} will see the change within 5 minutes.` });
  };

  const columns: DataTableColumn<StaffAccess>[] = [
    {
      key: "name", header: "Name", sortValue: fullName,
      cell: (s) => <><span className="font-medium">{fullName(s)}</span>{isSelf(s) && <span className="text-muted-foreground"> (you)</span>}</>,
    },
    { key: "username", header: "Username", cell: (s) => s.username, sortValue: (s) => s.username },
    { key: "level", header: "User level", cell: (s) => s.userlevel, sortValue: (s) => s.userlevel, optional: "shown" },
    {
      key: "access", header: "Access", sortValue: pageCount,
      cell: (s) => <StatusBadge status={s.pages === null ? "Full access" : `${pageCount(s)} of ${ADMIN_PAGES.length} pages`} tone={s.pages === null ? "success" : "info"} />,
    },
    { key: "by", header: "Set by", cell: (s) => s.updated_by || "-", sortValue: (s) => s.updated_by, optional: "shown" },
    { key: "at", header: "Set on", cell: (s) => <span className="whitespace-nowrap">{s.updated_at?.slice(0, 16) || "-"}</span>, sortValue: (s) => s.updated_at, optional: "shown" },
    {
      key: "actions", header: "Actions", align: "right",
      cell: (s) => (
        <RowButtons>
          <RowButton label={isSelf(s) ? "You cannot change your own access" : `Change access of ${s.username}`} icon={Pencil} disabled={isSelf(s)} onClick={() => setEditing(s)} />
        </RowButtons>
      ),
    },
  ];

  return (
    <div className="space-y-6 p-4 pb-20 md:p-8">
      <PageHeader title="User Access" description="Choose which admin pages each staff user can open." />

      <DataTable
        rows={staff.data}
        columns={columns}
        getRowId={(s) => String(s.id)}
        rowAction={(s) => (isSelf(s) ? undefined : () => setEditing(s))}
        loading={staff.isPending}
        error={staff.error?.message}
        onRetry={staff.refetch}
        searchText={(s) => `${fullName(s)} ${s.username} ${s.userlevel}`}
        searchPlaceholder="Search name, username or user level"
        filters={[{
          key: "access", label: "Access", value: (s) => (s.pages === null ? "full" : "chosen"),
          options: [{ value: "full", label: "Full access" }, { value: "chosen", label: "Chosen pages" }],
        }]}
        groupings={[{ key: "level", label: "User level", value: (s) => s.userlevel }]}
        saveColumnsAs="user-access"
        emptyTitle="No staff users"
      />

      {editing && (
        <UserAccessDialog key={editing.id} staff={editing} name={fullName(editing)} onClose={() => setEditing(null)}
          onSave={(pages, password) => save(editing, pages, password)} />
      )}
    </div>
  );
}
