"use client";

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { getCertificateDuplicates, type CertificateDuplicate, type CertificateDuplicateClaim } from '@/lib/actions/certificates';
import { Student360Drawer } from '@/components/admin/Student360Drawer';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertCircle, ArrowLeft, CopyX, RefreshCw, Search } from 'lucide-react';
import { cn } from '@/lib/utils';

type KindFilter = 'all' | CertificateDuplicate['kind'];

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

export default function CertificateDuplicatesPage() {
    const router = useRouter();
    const [needsActionOnly, setNeedsActionOnly] = useState(true);
    const [kind, setKind] = useState<KindFilter>('all');
    const [search, setSearch] = useState('');
    const [drawerStudent, setDrawerStudent] = useState<string | null>(null);

    const { data, isLoading, isError, error, refetch, isFetching } = useQuery<CertificateDuplicate[]>({
        queryKey: ['certificateDuplicates'],
        queryFn: getCertificateDuplicates,
        staleTime: 1000 * 60,
    });

    const all = data ?? [];
    const counts = useMemo(() => ({
        total: all.length,
        needsAction: all.filter(d => d.needs_action).length,
        students: new Set(all.map(d => d.student_number)).size,
    }), [all]);

    const rows = useMemo(() => {
        const q = search.trim().toUpperCase();
        return all.filter(d =>
            (!needsActionOnly || d.needs_action) &&
            (kind === 'all' || d.kind === kind) &&
            (!q ||
                d.student_number.includes(q) ||
                d.course_name.toUpperCase().includes(q) ||
                d.claims.some(c => c.reference === q.replace(/^#/, '')))
        );
    }, [all, needsActionOnly, kind, search]);

    return (
        <div className="p-4 md:p-8 space-y-6 pb-20">
            <header className="flex flex-col md:flex-row justify-between md:items-start gap-4">
                <div>
                    <Button onClick={() => router.back()} variant="ghost" className="mb-2 h-auto p-0 text-sm text-muted-foreground hover:text-foreground">
                        <ArrowLeft className="mr-2 h-4 w-4" /> Back
                    </Button>
                    <h1 className="text-3xl font-headline font-semibold flex items-center gap-2">
                        <CopyX className="h-7 w-7 text-primary" /> Certificate Duplicates
                    </h1>
                    <p className="text-muted-foreground max-w-2xl">
                        Students whose certificate for one course is claimed more than once, through convocation
                        bookings and/or certificate orders. Each student should get one certificate per course.
                        New duplicates are now blocked; this list shows the older ones.
                    </p>
                </div>
                <Button variant="outline" onClick={() => refetch()} disabled={isFetching}>
                    <RefreshCw className={cn('mr-2 h-4 w-4', isFetching && 'animate-spin')} /> Refresh
                </Button>
            </header>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Card>
                    <CardHeader className="pb-2"><CardDescription>Need action</CardDescription></CardHeader>
                    <CardContent><p className="text-3xl font-bold text-amber-600">{isLoading ? '…' : counts.needsAction}</p></CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-2"><CardDescription>All duplicates</CardDescription></CardHeader>
                    <CardContent><p className="text-3xl font-bold">{isLoading ? '…' : counts.total}</p></CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-2"><CardDescription>Students affected</CardDescription></CardHeader>
                    <CardContent><p className="text-3xl font-bold">{isLoading ? '…' : counts.students}</p></CardContent>
                </Card>
            </div>

            <Card className="shadow-lg">
                <CardHeader className="space-y-4">
                    <div>
                        <CardTitle>Duplicate claims</CardTitle>
                        <CardDescription>
                            &quot;Need action&quot; means part of the duplicate can still be stopped: an order is not yet
                            Completed, Delivered or Dispatched, or the student has two bookings. Click a student to open their 360 view.
                        </CardDescription>
                    </div>
                    <div className="flex flex-col lg:flex-row gap-3 lg:items-center">
                        <div className="relative flex-1 max-w-sm">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                placeholder="Student number, course or ref #"
                                className="pl-8"
                            />
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <Button size="sm" variant={needsActionOnly ? 'default' : 'outline'} onClick={() => setNeedsActionOnly(true)}>
                                Need action
                            </Button>
                            <Button size="sm" variant={!needsActionOnly ? 'default' : 'outline'} onClick={() => setNeedsActionOnly(false)}>
                                Show all
                            </Button>
                            <span className="mx-1 w-px bg-border hidden sm:block" />
                            {(['all', 'booking_order', 'order_order', 'booking_booking'] as KindFilter[]).map(k => (
                                <Button key={k} size="sm" variant={kind === k ? 'secondary' : 'ghost'} onClick={() => setKind(k)}>
                                    {k === 'all' ? 'All kinds' : KIND_LABEL[k]}
                                </Button>
                            ))}
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    {isLoading && (
                        <div className="space-y-3">
                            {[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-14 w-full" />)}
                        </div>
                    )}

                    {isError && (
                        <Alert variant="destructive">
                            <AlertCircle className="h-4 w-4" />
                            <AlertTitle>Could not load duplicates</AlertTitle>
                            <AlertDescription>{(error as Error).message}</AlertDescription>
                        </Alert>
                    )}

                    {!isLoading && !isError && rows.length === 0 && (
                        <p className="text-center py-10 text-muted-foreground">
                            {all.length === 0 ? 'No duplicates found.' : 'No duplicates match these filters.'}
                        </p>
                    )}

                    {!isLoading && !isError && rows.length > 0 && (
                        <>
                            <p className="text-xs text-muted-foreground mb-2">Showing {rows.length} of {all.length}</p>
                            <div className="rounded-md border overflow-x-auto">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Student</TableHead>
                                            <TableHead>Course</TableHead>
                                            <TableHead>Kind</TableHead>
                                            <TableHead>Claims</TableHead>
                                            <TableHead className="text-right">State</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {rows.map(d => (
                                            <TableRow key={`${d.student_number}-${d.course_id}`}>
                                                <TableCell>
                                                    <button
                                                        type="button"
                                                        onClick={() => setDrawerStudent(d.student_number)}
                                                        className="font-mono font-semibold text-primary hover:underline"
                                                    >
                                                        {d.student_number}
                                                    </button>
                                                </TableCell>
                                                <TableCell className="min-w-[200px]">{d.course_name}</TableCell>
                                                <TableCell className="whitespace-nowrap">
                                                    <Badge variant="outline">{KIND_LABEL[d.kind]}</Badge>
                                                </TableCell>
                                                <TableCell>
                                                    <div className="flex flex-wrap gap-2">
                                                        {d.claims.map(c => <ClaimBadge key={`${c.type}-${c.reference}`} claim={c} />)}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="text-right whitespace-nowrap">
                                                    {d.needs_action
                                                        ? <Badge className="bg-amber-500 hover:bg-amber-500 text-white">Need action</Badge>
                                                        : <Badge variant="secondary">Already issued</Badge>}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        </>
                    )}
                </CardContent>
            </Card>

            {drawerStudent && (
                <Student360Drawer
                    open={!!drawerStudent}
                    onOpenChange={open => { if (!open) setDrawerStudent(null); }}
                    studentNumber={drawerStudent}
                />
            )}
        </div>
    );
}
