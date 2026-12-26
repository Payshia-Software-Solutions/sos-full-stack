"use client";

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getCertificateDuplicates, type CertificateDuplicate, type CertificateDuplicateClaim } from '@/lib/actions/certificates';
import { Student360Drawer } from '@/components/admin/Student360Drawer';
import { Button } from '@/components/ui/button';
import { DataTable, PageHeader, StatCard, StatusBadge, type DataTableColumn, type DataTableFilter } from '@/components/admin/ui';
import { Copy, CopyX, RefreshCw, Users } from 'lucide-react';
import { cn } from '@/lib/utils';

const KIND_LABEL: Record<CertificateDuplicate['kind'], string> = {
    booking_order: 'Booking + Order',
    order_order: 'Order + Order',
    booking_booking: 'Booking + Booking',
};

const FINISHED_ORDER = ['completed', 'delivered', 'dispatched'];

function ClaimBadge({ claim }: { claim: CertificateDuplicateClaim }) {
    const status = (claim.status || '').trim();
    const finished = claim.type === 'order' && FINISHED_ORDER.includes(status.toLowerCase());
    return (
        <div
            className={cn(
                'inline-flex flex-col rounded-md border px-2 py-1 text-xs leading-tight',
                claim.type === 'booking'
                    ? 'border-purple-300 bg-purple-50 text-purple-900 dark:bg-purple-950/40 dark:text-purple-200'
                    : 'border-sky-300 bg-sky-50 text-sky-900 dark:bg-sky-950/40 dark:text-sky-200',
                finished && 'opacity-70'
            )}
        >
            <span className="font-semibold flex items-center gap-1.5">
                {claim.type === 'booking' ? `Booking Ref #${claim.reference}` : `Order #${claim.reference}`}
                <span
                    className={cn('font-mono text-[10px] font-normal', !claim.batch && 'italic text-muted-foreground')}
                    title={claim.batch ? 'Batch saved on this record' : 'No batch saved on this record'}
                >
                    {claim.batch || 'no batch'}
                </span>
            </span>
            <span className="text-muted-foreground">
                {status || 'No status'}
                {claim.type === 'booking' && claim.payment_status ? ` · payment ${claim.payment_status}` : ''}
                {claim.type === 'order' && claim.created_at ? ` · ${claim.created_at.slice(0, 10)}` : ''}
            </span>
        </div>
    );
}

const needsAction = (d: CertificateDuplicate) => d.needs_action;

/** Need action: an order that is not finished yet, or two bookings, so part of the duplicate can still be stopped. */
const stateOf = (d: CertificateDuplicate) => (needsAction(d) ? 'Need action' : 'Already issued');

const FILTERS: DataTableFilter<CertificateDuplicate>[] = [
    { key: 'state', label: 'State', value: stateOf, options: ['Need action', 'Already issued'] },
    { key: 'kind', label: 'Kind', value: (d) => d.kind, options: Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label })) },
];

const COLUMNS: DataTableColumn<CertificateDuplicate>[] = [
    { key: 'student', header: 'Student', cell: (d) => <span className="font-medium">{d.student_number}</span>, sortValue: (d) => d.student_number },
    { key: 'course', header: 'Course', cell: (d) => d.course_name, sortValue: (d) => d.course_name },
    { key: 'kind', header: 'Kind', cell: (d) => <span className="whitespace-nowrap">{KIND_LABEL[d.kind]}</span>, sortValue: (d) => d.kind },
    {
        key: 'claims', header: 'Claims',
        cell: (d) => <div className="flex flex-wrap gap-2 max-md:justify-end">{d.claims.map(c => <ClaimBadge key={`${c.type}-${c.reference}`} claim={c} />)}</div>,
    },
    { key: 'state', header: 'State', cell: (d) => <StatusBadge status={stateOf(d)} tone={needsAction(d) ? 'warning' : 'neutral'} />, sortValue: stateOf },
];

export default function CertificateDuplicatesPage() {
    const [drawerStudent, setDrawerStudent] = useState<string | null>(null);
    const duplicates = useQuery<CertificateDuplicate[]>({
        queryKey: ['certificateDuplicates'],
        queryFn: getCertificateDuplicates,
        staleTime: 1000 * 60,
    });
    const all = duplicates.data ?? [];
    const loading = duplicates.isPending;

    return (
        <div className="space-y-8 p-4 pb-20 md:p-8">
            <PageHeader title="Certificate Duplicates"
                description="Students whose certificate for one course is claimed more than once, through convocation bookings or certificate orders. New duplicates are blocked; these are the older ones." />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <StatCard label="Need action" value={all.filter(needsAction).length} icon={CopyX} loading={loading} />
                <StatCard label="All duplicates" value={all.length} icon={Copy} loading={loading} />
                <StatCard label="Students affected" value={new Set(all.map(d => d.student_number)).size} icon={Users} loading={loading} />
            </div>

            <DataTable
                rows={duplicates.data}
                columns={COLUMNS}
                getRowId={(d) => `${d.student_number}-${d.course_id}`}
                rowAction={(d) => () => setDrawerStudent(d.student_number)}
                loading={loading}
                error={duplicates.error?.message}
                onRetry={duplicates.refetch}
                searchText={(d) => [d.student_number, d.course_name, ...d.claims.map(c => `#${c.reference}`)].join(' ')}
                searchPlaceholder="Search by student number, course or ref #"
                filters={FILTERS}
                startFilters={{ state: 'Need action' }}
                groupings={[
                    { key: 'course', label: 'Course', value: (d) => d.course_name },
                    { key: 'kind', label: 'Kind', value: (d) => KIND_LABEL[d.kind] },
                    { key: 'state', label: 'State', value: stateOf },
                ]}
                toolbar={
                    <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => duplicates.refetch()} disabled={duplicates.isFetching} aria-label="Refresh" title="Refresh">
                        <RefreshCw className={cn('h-4 w-4', duplicates.isFetching && 'animate-spin')} />
                    </Button>
                }
                emptyTitle="No duplicates"
                emptyDescription="Every student has one claim for each certificate."
            />

            {drawerStudent && (
                <Student360Drawer
                    open
                    onOpenChange={open => { if (!open) setDrawerStudent(null); }}
                    studentNumber={drawerStudent}
                />
            )}
        </div>
    );
}
