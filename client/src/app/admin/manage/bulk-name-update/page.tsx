"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { NameInput } from "@/components/admin/CertificateNameEdit";
import { DataTable, PageHeader, type DataTableColumn } from "@/components/admin/ui";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { getAllUserFullDetails, updateCertificateName } from "@/lib/api";
import type { UserFullDetails } from "@/lib/types";

export default function BulkNameUpdatePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const students = useQuery<UserFullDetails[]>({
    queryKey: ["allStudentDetails"],
    queryFn: getAllUserFullDetails,
    staleTime: 1000 * 60 * 5,
  });

  const saveName = async ({ username }: UserFullDetails, name: string) => {
    if (!user?.username) return;
    try {
      await updateCertificateName({ student_number: username, name_on_certificate: name, updated_by: user.username });
      queryClient.setQueryData<UserFullDetails[]>(["allStudentDetails"], (rows) =>
        rows?.map((row) => (row.username === username ? { ...row, name_on_certificate: name } : row)));
      toast({ title: `Name of ${username} saved` });
    } catch (error) {
      toast({ variant: "destructive", title: `Could not save the name of ${username}`, description: (error as Error).message });
    }
  };

  const columns: DataTableColumn<UserFullDetails>[] = [
    { key: "username", header: "Student number", cell: (student) => <span className="font-medium">{student.username}</span>, sortValue: (student) => student.username },
    { key: "name", header: "Full name", cell: (student) => student.full_name, sortValue: (student) => student.full_name },
    {
      key: "certificate", header: "Name on certificate",
      cell: (student) => <NameInput value={student.name_on_certificate} label={`name on certificate for ${student.username}`} onSave={(name) => saveName(student, name)} />,
    },
  ];

  return (
    <div className="space-y-8 p-4 pb-20 md:p-8">
      <PageHeader title="Bulk Name Update" description="The name printed on each student's certificate. Each name is saved on its own." />
      <DataTable
        rows={students.data}
        columns={columns}
        getRowId={(student) => String(student.id)}
        loading={students.isPending}
        error={students.error?.message}
        onRetry={students.refetch}
        searchText={(student) => [student.username, student.name_on_certificate, student.full_name].join(" ")}
        searchPlaceholder="Search by student number or name"
        pageSize={25}
        emptyTitle="No students yet"
      />
    </div>
  );
}
