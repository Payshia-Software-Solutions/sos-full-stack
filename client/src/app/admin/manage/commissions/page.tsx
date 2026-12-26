
"use client";

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { useRouter } from 'next/navigation';
import { DataTable, PageHeader, type DataTableColumn } from '@/components/admin/ui';
import { Briefcase } from 'lucide-react';
import { getStaffMembers } from '@/lib/actions/users';
import type { StaffMember } from '@/lib/types';
import Link from 'next/link';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const editPath = (staff: StaffMember) => `/admin/manage/commissions/${staff.id}`;

const COLUMNS: DataTableColumn<StaffMember>[] = [
  {
    key: "name", header: "Staff member", sortValue: (staff) => staff.name,
    cell: (staff) => <Link href={editPath(staff)} className="font-medium hover:text-primary hover:underline">{staff.name}</Link>,
  },
  { key: "email", header: "Email", cell: (staff) => <span className="break-all">{staff.email || "-"}</span>, sortValue: (staff) => staff.email },
];

function StaffList() {
  const router = useRouter();
  const staff = useQuery<StaffMember[]>({ queryKey: ["staffMembersForCommissions"], queryFn: getStaffMembers });
  return (
    <DataTable
      rows={staff.data}
      columns={COLUMNS}
      getRowId={(member) => String(member.id)}
      rowAction={(member) => () => router.push(editPath(member))}
      loading={staff.isPending}
      error={staff.error?.message}
      onRetry={staff.refetch}
      searchText={(member) => `${member.name} ${member.email}`}
      searchPlaceholder="Search by name or email"
      emptyTitle="No staff members yet"
    />
  );
}

function ManagementCommissionsTab() {
    return (
        <Card className="shadow-lg">
            <CardHeader>
                <CardTitle>Management Commissions</CardTitle>
                <CardDescription>Define hierarchical commission structures for tasks.</CardDescription>
            </CardHeader>
            <CardContent>
                 <div className="p-4 md:p-8 space-y-8 pb-20 flex items-center justify-center min-h-full">
                  <Card className="w-full max-w-lg text-center shadow-none border-dashed">
                    <CardHeader>
                      <div className="mx-auto bg-primary/10 p-4 rounded-full w-fit">
                        <Briefcase className="w-10 h-10 text-primary" />
                      </div>
                      <CardTitle className="mt-4">Coming Soon</CardTitle>
                       <CardDescription>This feature is under construction.</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <p className="text-muted-foreground">The ability to define commission hierarchies for management will be available here.</p>
                    </CardContent>
                  </Card>
                </div>
            </CardContent>
        </Card>
    );
}

export default function ManageCommissionsPage() {
    return (
        <div className="p-4 md:p-8 space-y-8 pb-20">
            <PageHeader title="Commissions" description="The commission rates of each staff member. Click a name to set the rates." />

            <Tabs defaultValue="staff" className="w-full">
                <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="staff">Staff Rates</TabsTrigger>
                    <TabsTrigger value="management">Management Commissions</TabsTrigger>
                </TabsList>
                <TabsContent value="staff" className="mt-6">
                    <StaffList />
                </TabsContent>
                <TabsContent value="management" className="mt-6">
                    <ManagementCommissionsTab />
                </TabsContent>
            </Tabs>
        </div>
    );
}
