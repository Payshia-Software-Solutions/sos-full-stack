"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, UserCheck } from "lucide-react";
import { DataTable, PageHeader, type DataTableColumn } from "@/components/admin/ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { getAllStudents } from "@/lib/actions/users";
import type { ApiStaffMember, UserProfile } from "@/lib/types";

const fullName = (student: ApiStaffMember) => `${student.fname ?? ""} ${student.lname ?? ""}`.trim();

export default function LoginAsPage() {
  const { loginAsStudent, user: adminUser } = useAuth();
  const students = useQuery<ApiStaffMember[]>({
    queryKey: ["allStudentsForLoginAs"],
    queryFn: getAllStudents,
    staleTime: 1000 * 60 * 10,
  });

  const newestFirst = useMemo(
    () => students.data && [...students.data].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
    [students.data]
  );

  const handleLoginAs = (student: ApiStaffMember) => {
    if (adminUser?.role !== "staff") {
      toast({ variant: "destructive", title: "Permission denied", description: "Only staff can use this feature." });
      return;
    }
    const profile: UserProfile = {
      id: student.id,
      username: student.username,
      name: fullName(student),
      email: student.email,
      role: "student",
      verification_status: (student as any).verification_status || "Unverified",
      avatar: `https://placehold.co/100x100.png?text=${(student.fname ?? "").charAt(0)}${(student.lname ?? "").charAt(0)}`,
      joinedDate: student.created_at,
    };
    toast({ title: `Logging in as ${profile.name}`, description: "You will be redirected to the student dashboard." });
    loginAsStudent(profile);
  };

  // No rowAction: a click on a row must not start a student session by mistake
  const columns: DataTableColumn<ApiStaffMember>[] = [
    { key: "name", header: "Student", cell: (student) => <span className="font-medium">{fullName(student)}</span>, sortValue: fullName },
    { key: "username", header: "Student number", cell: (student) => student.username, sortValue: (student) => student.username },
    {
      key: "joined", header: "Joined", sortValue: (student) => student.created_at, optional: "shown",
      cell: (student) => <span className="whitespace-nowrap">{student.created_at?.slice(0, 10) || "-"}</span>,
    },
    {
      key: "actions", header: "Actions", align: "right",
      cell: (student) => (
        <Button size="sm" variant="outline" className="h-7 max-md:h-9" onClick={() => handleLoginAs(student)}>
          <UserCheck className="mr-2 h-4 w-4" />Login as
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-8 p-4 pb-20 md:p-8">
      <PageHeader title="Login As Student" description="See the app the way a student sees it." />
      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>You act as the real student</AlertTitle>
        <AlertDescription>What you do there changes the student&apos;s own account.</AlertDescription>
      </Alert>
      <DataTable
        rows={newestFirst}
        columns={columns}
        getRowId={(student) => String(student.id)}
        saveColumnsAs="login-as"
        loading={students.isPending}
        error={students.error?.message}
        onRetry={students.refetch}
        searchText={(student) => `${student.username} ${fullName(student)}`}
        searchPlaceholder="Search by student number or name"
        emptyTitle="No students yet"
      />
    </div>
  );
}
