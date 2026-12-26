"use client";

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { getConvocationNameRows, getLatestConvocationNameRows, getConvocationCeremonies, updateCertificateName, sendCertificateNameSms, type ConvocationNameRow } from '@/lib/actions/certificates';
import type { ConvocationCeremony } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CERTIFICATE_NAME_LIMIT, NameInput, NameSmsButton } from '@/components/admin/CertificateNameEdit';
import { DataTable, PageHeader, type DataTableColumn } from '@/components/admin/ui';
import { toast } from '@/hooks/use-toast';
import { Search, Save, Loader2, AlertTriangle, Send } from 'lucide-react';

type NameField = 'name_on_certificate' | 'name_with_initials';

export default function ConvocationNameEditsPage() {
    const { user } = useAuth();
    const username = user?.username;
    const queryClient = useQueryClient();
    // '' until the user picks one: then the page shows the convocation held last.
    const [pickedId, setPickedId] = useState<string>(useSearchParams().get('ceremonyId') || '');

    // The dropdown list and the latest convocation's names load in parallel.
    const { data: ceremonies } = useQuery<ConvocationCeremony[]>({
        queryKey: ['convocationCeremonies'],
        queryFn: getConvocationCeremonies,
        staleTime: 1000 * 60 * 10,
    });
    const latest = useQuery({
        queryKey: ['convocationNameRows', 'latest'],
        queryFn: getLatestConvocationNameRows,
        staleTime: 1000 * 60 * 5,
    });
    const latestId = latest.data?.convocation_id != null ? String(latest.data.convocation_id) : '';
    const convocationId = pickedId || latestId;
    const usingLatest = !pickedId || pickedId === latestId;

    const picked = useQuery<ConvocationNameRow[]>({
        queryKey: ['convocationNameRows', pickedId],
        queryFn: () => getConvocationNameRows(pickedId),
        enabled: !!pickedId && !usingLatest,
        staleTime: 1000 * 60 * 5,
    });

    const rows = usingLatest ? latest.data?.rows : picked.data;
    const active = usingLatest ? latest : picked;

    const saveName = async (studentNumber: string, field: NameField, value: string) => {
        if (!username) return;
        try {
            await updateCertificateName({ student_number: studentNumber, [field]: value, updated_by: username });
            // Names live on the student profile, so update every booking of that student.
            const patch = (list?: ConvocationNameRow[]) =>
                list?.map(r => (r.student_number === studentNumber ? { ...r, [field]: value } : r));
            queryClient.setQueryData<Awaited<ReturnType<typeof getLatestConvocationNameRows>>>(
                ['convocationNameRows', 'latest'], (old) => (old ? { ...old, rows: patch(old.rows) ?? [] } : old)
            );
            queryClient.setQueriesData<ConvocationNameRow[]>(
                { predicate: q => q.queryKey[0] === 'convocationNameRows' && q.queryKey[1] !== 'latest' },
                (old) => patch(old) ?? old
            );
            toast({ title: `Name of ${studentNumber} saved` });
        } catch (e) {
            toast({ variant: 'destructive', title: `Could not save the name of ${studentNumber}`, description: (e as Error).message });
        }
    };

    const sendSms = async (row: ConvocationNameRow) => {
        await sendCertificateNameSms({ mobile: row.telephone_1!, studentNameOnCertificate: row.name_on_certificate, studenNumber: row.student_number });
        toast({ title: `SMS sent to ${row.student_number}` });
    };

    const columns: DataTableColumn<ConvocationNameRow>[] = [
        { key: 'student', header: 'Student number', cell: (row) => <span className="font-medium">{row.student_number}</span>, sortValue: (row) => row.student_number },
        {
            key: 'certificate', header: 'Name on certificate',
            cell: (row) => <NameInput value={row.name_on_certificate} limit={CERTIFICATE_NAME_LIMIT} label={`name on certificate for ${row.student_number}`} onSave={(name) => saveName(row.student_number, 'name_on_certificate', name)} />,
        },
        {
            key: 'initials', header: 'Name with initials',
            cell: (row) => <NameInput value={row.name_with_initials} label={`name with initials for ${row.student_number}`} onSave={(name) => saveName(row.student_number, 'name_with_initials', name)} />,
        },
        {
            key: 'sms', header: 'SMS', align: 'right',
            cell: (row) => <NameSmsButton studentNumber={row.student_number} phone={row.telephone_1} name={row.name_on_certificate} onSend={() => sendSms(row)} />,
        },
    ];

    return (
        <div className="space-y-8 p-4 pb-20 md:p-8">
            <PageHeader title="Convocation Name Edits" description="The names of the students in one convocation. Each name is saved on its own." />
            <DataTable
                key={convocationId}
                rows={rows}
                columns={columns}
                getRowId={(row) => String(row.registration_id)}
                loading={active.isPending}
                error={active.error?.message}
                onRetry={active.refetch}
                searchText={(row) => [row.student_number, row.name_on_certificate, row.name_with_initials].join(' ')}
                searchPlaceholder="Search by student number or name"
                pageSize={25}
                toolbar={
                    <Select value={convocationId} onValueChange={setPickedId}>
                        <SelectTrigger className="h-9 w-56" aria-label="Convocation"><SelectValue placeholder="Select convocation" /></SelectTrigger>
                        <SelectContent>
                            {ceremonies?.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.convocation_name}</SelectItem>)}
                        </SelectContent>
                    </Select>
                }
                emptyTitle="No bookings in this convocation"
            />
        </div>
    );
}
