"use client";

import { LMS_API_URL } from "@/lib/config";
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { getCertificateOrders, updateCertificateName, sendCertificateNameSms } from '@/lib/actions/certificates';
import type { CertificateOrder } from '@/lib/types';
import { CERTIFICATE_NAME_LIMIT, NameInput, NameSmsButton } from '@/components/admin/CertificateNameEdit';
import { DataTable, PageHeader, StatusBadge, type DataTableColumn } from '@/components/admin/ui';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/hooks/use-toast';
import { Search, Save, Loader2, AlertTriangle, Send } from 'lucide-react';


// Cell component to check and display convocation status
const fetchConvocationStatus = async (studentNumber: string) => {
    if (!studentNumber) return null;
    try {
        const baseUrl = LMS_API_URL;
        const response = await fetch(`${baseUrl}/convocation-registrations/get-records-student-number/${studentNumber}`);
        if (response.status === 404) {
            return null; // No registration found, this is a valid state
        }
        if (!response.ok) {
            throw new Error('Failed to fetch status');
        }
        const data = await response.json();
        return data && data.registration_id ? data : null;
    } catch (error) {
        // Log the error but don't crash the cell
        console.error(`Failed to fetch convocation status for ${studentNumber}:`, error);
        throw error; // Let react-query handle the error state
    }
};

const ConvocationStatusCell = ({ studentNumber }: { studentNumber: string }) => {
    const { data, isLoading, isError } = useQuery({
        queryKey: ['convocationStatus', studentNumber],
        queryFn: () => fetchConvocationStatus(studentNumber),
        retry: (failureCount, error: any) => {
            // Don't retry for 404s, which are handled as a success(null)
            if (error?.message?.includes('404')) return false;
            return failureCount < 2;
        },
        staleTime: 1000 * 60 * 5, // Cache for 5 minutes
    });

    if (isLoading) {
        return <Skeleton className="h-5 w-28" />;
    }

    if (isError) {
        return <StatusBadge status="Check failed" tone="warning" />;
    }

    if (data) {
        return <StatusBadge status="Registered" tone="info" />;
    }

    return <span className="text-muted-foreground">Not registered</span>;
};


const getStudent = (order: CertificateOrder) => order.created_by;

export default function CertificateOrderNameEditsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const orders = useQuery<CertificateOrder[]>({
    queryKey: ['certificateOrders'],
    queryFn: getCertificateOrders,
    staleTime: 1000 * 60 * 5,
  });

  const saveName = async (order: CertificateOrder, name: string) => {
    if (!user?.username) return;
    const student = getStudent(order);
    try {
      await updateCertificateName({ student_number: student, name_on_certificate: name, updated_by: user.username });
      queryClient.setQueryData<CertificateOrder[]>(['certificateOrders'], (rows) =>
        rows?.map((row) => (getStudent(row) === student ? { ...row, name_on_certificate: name } : row)));
      toast({ title: `Name of ${student} saved` });
    } catch (error) {
      toast({ variant: 'destructive', title: `Could not save the name of ${student}`, description: (error as Error).message });
    }
  };

  const sendSms = async (order: CertificateOrder) => {
    await sendCertificateNameSms({ mobile: order.mobile, studentNameOnCertificate: order.name_on_certificate, studenNumber: getStudent(order) });
    toast({ title: `SMS sent to ${getStudent(order)}` });
  };

  const columns: DataTableColumn<CertificateOrder>[] = [
    { key: 'student', header: 'Student number', cell: (order) => <span className="font-medium">{getStudent(order)}</span>, sortValue: getStudent },
    {
      key: 'name', header: 'Name on certificate',
      cell: (order) => <NameInput value={order.name_on_certificate} limit={CERTIFICATE_NAME_LIMIT} label={`name on certificate for ${getStudent(order)}`} onSave={(name) => saveName(order, name)} />,
    },
    { key: 'convocation', header: 'Convocation', cell: (order) => <ConvocationStatusCell studentNumber={getStudent(order)} />, optional: 'shown' },
    {
      key: 'sms', header: 'SMS', align: 'right',
      cell: (order) => <NameSmsButton studentNumber={getStudent(order)} phone={order.mobile} name={order.name_on_certificate} onSend={() => sendSms(order)} />,
    },
  ];

  return (
    <div className="space-y-8 p-4 pb-20 md:p-8">
      <PageHeader title="Certificate Order Name Edits" description="The name on the certificate of each order. Each name is saved on its own." />
      <DataTable
        rows={orders.data}
        columns={columns}
        getRowId={(order) => String(order.id)}
        saveColumnsAs="certificate-order-names"
        loading={orders.isPending}
        error={orders.error?.message}
        onRetry={orders.refetch}
        searchText={(order) => `${getStudent(order)} ${order.name_on_certificate}`}
        searchPlaceholder="Search by student number or name"
        pageSize={25}
        emptyTitle="No certificate orders yet"
      />
    </div>
  );
}
