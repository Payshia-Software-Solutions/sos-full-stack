'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Eraser, Hash, Info, Loader2, RotateCcw, Search } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
    AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { toast } from '@/hooks/use-toast';
import { getConvocationCeremonies } from '@/lib/actions/certificates';
import { getFinalReport } from '@/lib/actions/convocation-report';
import { assignCeremonyNumbersWithProgress, clearConvocationCeremonyNumbers } from '@/lib/actions/convocation-finalize';
import { buildCeremonyRows, ceremonyNumberErrors, keepCurrentNumbers, type CeremonyRow } from '@/lib/convocation/ceremony-numbers';
import type { ConvocationCeremony } from '@/lib/types';
import { cn } from '@/lib/utils';

const norm = (v: string) => v.trim().toUpperCase();

/**
 * Auto ceremony numbers: the final student list (same order as the student list PDF) with a suggested
 * number per booking. Numbers can be edited, then "Assign & confirm" saves them and sets the bookings
 * to confirmed. Payment status is not changed.
 */
export default function ConvocationCeremonyNumbersPage() {
    const searchParams = useSearchParams();
    const ceremonyId = searchParams.get('ceremonyId') || '';
    const queryClient = useQueryClient();

    const { data: ceremonies } = useQuery<ConvocationCeremony[]>({ queryKey: ['convocationCeremonies'], queryFn: getConvocationCeremonies });
    const ceremony = ceremonies?.find(c => String(c.id) === ceremonyId);

    const { data: report, isLoading, error, refetch } = useQuery({
        queryKey: ['convocationFinalReport', ceremonyId],
        queryFn: () => getFinalReport(ceremonyId),
        enabled: !!ceremonyId,
        refetchOnWindowFocus: false,
    });

    const rows = useMemo(() => (report ? buildCeremonyRows(report) : []), [report]);
    const [values, setValues] = useState<Record<string, string>>({});
    const [session, setSession] = useState('');
    const [search, setSearch] = useState('');
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [typed, setTyped] = useState('');
    const [busy, setBusy] = useState(false);
    const [progress, setProgress] = useState<{ saved: number; total: number } | null>(null);
    const [clearOpen, setClearOpen] = useState(false);
    const [clearTyped, setClearTyped] = useState('');
    const savedCutoff = report?.overview.list_cutoff_at ?? null;

    // Start from the suggested numbers whenever the list loads
    useEffect(() => {
        setValues(Object.fromEntries(rows.map(r => [r.reference_number, r.suggested])));
        if (rows.length && !rows.some(r => String(r.session) === session)) setSession(String(rows[0].session));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rows]);

    const sessions = Array.from(new Set(rows.map(r => r.session)));
    // Position of each booking in its session's list (1-based)
    const positions = useMemo(() => {
        const count = new Map<number, number>();
        return new Map(rows.map(r => {
            const n = (count.get(r.session) ?? 0) + 1;
            count.set(r.session, n);
            return [r.reference_number, n];
        }));
    }, [rows]);
    const errors = useMemo(
        () => ceremonyNumberErrors(rows.map(r => ({ reference_number: r.reference_number, session: r.session, value: values[r.reference_number] ?? '' }))),
        [rows, values],
    );
    const errorCount = Object.keys(errors).length;
    const changedCount = rows.filter(r => norm(values[r.reference_number] ?? '') !== norm(r.current)).length;

    const q = search.trim().toLowerCase();
    const visible = rows.filter(r => String(r.session) === session && (!q
        || [r.reference_number, r.student_number, r.name, r.batch, values[r.reference_number] ?? ''].some(v => v.toLowerCase().includes(q))));

    const setAll = (pick: (r: CeremonyRow) => string) => setValues(Object.fromEntries(rows.map(r => [r.reference_number, pick(r)])));

    const assign = async () => {
        setBusy(true);
        try {
            const res = await assignCeremonyNumbersWithProgress(ceremonyId, rows.map(r => ({
                reference_number: r.reference_number, ceremony_number: norm(values[r.reference_number] ?? ''), session: r.session,
            })), (saved, total) => setProgress({ saved, total }));
            toast({ title: 'Ceremony numbers assigned', description: `${res.count} bookings numbered and confirmed. Payments were not changed.` });
            setConfirmOpen(false);
            await queryClient.invalidateQueries({ queryKey: ['convocationRegistrations'] });
            await refetch();
        } catch (e) {
            toast({ variant: 'destructive', title: 'Assign failed', description: (e as Error).message });
            await refetch();
        } finally {
            setBusy(false);
            setProgress(null);
        }
    };

    const clearAll = async () => {
        setBusy(true);
        try {
            const res = await clearConvocationCeremonyNumbers(ceremonyId);
            toast({ title: 'Ceremony numbers removed', description: `${res.count} bookings are back to pending with no number.` });
            setClearOpen(false);
            await queryClient.invalidateQueries({ queryKey: ['convocationRegistrations'] });
            await refetch();
        } catch (e) {
            toast({ variant: 'destructive', title: 'Remove failed', description: (e as Error).message });
        } finally {
            setBusy(false);
        }
    };

    let lastList = '';
    return (
        <div className="p-4 md:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <Button asChild variant="ghost" size="icon">
                        <Link href={ceremonyId ? `/admin/manage/convocation?ceremonyId=${ceremonyId}` : '/admin/manage/convocation-ceremonies'}>
                            <ArrowLeft className="h-4 w-4" />
                        </Link>
                    </Button>
                    <div>
                        <div className="flex items-center gap-2">
                            <h1 className="text-2xl font-bold">Ceremony Numbers</h1>
                            <ListOrderInfo />
                        </div>
                        <p className="text-muted-foreground text-sm">
                            {ceremony?.convocation_name ?? 'Convocation'}: numbers in the final student list order. Edit if needed, then assign and confirm.
                        </p>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" onClick={() => setAll(r => r.suggested)} disabled={!rows.length || busy}>
                        <RotateCcw className="mr-2 h-4 w-4" /> Use list order
                    </Button>
                    <Button variant="outline" onClick={() => setValues(keepCurrentNumbers(rows))} disabled={!rows.length || busy}
                        title="Numbered bookings keep their number; new bookings get the next free number of their session">
                        Keep current numbers
                    </Button>
                    <Button variant="outline" className="text-destructive" onClick={() => { setClearTyped(''); setClearOpen(true); }}
                        disabled={!rows.length || busy}>
                        <Eraser className="mr-2 h-4 w-4" /> Remove all numbers
                    </Button>
                    <Button onClick={() => { setTyped(''); setConfirmOpen(true); }} disabled={!rows.length || errorCount > 0 || busy}>
                        <Hash className="mr-2 h-4 w-4" /> Assign &amp; confirm ({rows.length})
                    </Button>
                </div>
            </div>

            {!ceremonyId && <p className="text-muted-foreground">Open this page from a convocation&apos;s registrations page.</p>}
            {isLoading && <div className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading the final list…</div>}
            {error && <p className="text-destructive">{(error as Error).message}</p>}

            {rows.length > 0 && (
                <>
                    <div className="flex flex-wrap items-center gap-3">
                        <Tabs value={session} onValueChange={setSession}>
                            <TabsList>
                                {sessions.map(s => (
                                    <TabsTrigger key={s} value={String(s)}>Session {s} ({rows.filter(r => r.session === s).length})</TabsTrigger>
                                ))}
                            </TabsList>
                        </Tabs>
                        <div className="relative w-72">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search booking, student, name, number…" className="pl-8" />
                        </div>
                        <span className="text-xs text-muted-foreground">
                            {savedCutoff ? `List cutoff ${savedCutoff.slice(0, 10)}: later bookings at the bottom, in booking order` : 'No list cutoff (set it in the ceremony settings)'}
                        </span>
                        <span className="text-sm text-muted-foreground">{changedCount} differ from the current number</span>
                        {errorCount > 0 && <Badge variant="destructive">{errorCount} to fix</Badge>}
                    </div>

                    <div className="rounded-md border overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-12">#</TableHead>
                                    <TableHead>Booking ID</TableHead>
                                    <TableHead>Student ID</TableHead>
                                    <TableHead>Name on Certificate</TableHead>
                                    <TableHead>Batch</TableHead>
                                    <TableHead className="text-right">Result %</TableHead>
                                    <TableHead>Grade</TableHead>
                                    <TableHead>Payment</TableHead>
                                    <TableHead>Current No.</TableHead>
                                    <TableHead className="w-40">New No.</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {visible.map(r => {
                                    const header = r.list !== lastList;
                                    lastList = r.list;
                                    const value = values[r.reference_number] ?? '';
                                    const err = errors[r.reference_number];
                                    const changed = norm(value) !== norm(r.current);
                                    const position = positions.get(r.reference_number);
                                    return [
                                        header && (
                                            <TableRow key={`h-${r.list}`} className="bg-muted/50 hover:bg-muted/50">
                                                <TableCell colSpan={10} className="font-semibold text-primary">{r.list}</TableCell>
                                            </TableRow>
                                        ),
                                        <TableRow key={r.reference_number}>
                                            <TableCell className="text-muted-foreground">{position}</TableCell>
                                            <TableCell className="font-mono">#{r.reference_number}</TableCell>
                                            <TableCell className="font-mono">{r.student_number}</TableCell>
                                            <TableCell>{r.name}</TableCell>
                                            <TableCell className="text-xs">
                                                {r.batches.length ? (
                                                    <div className="space-y-0.5">
                                                        {r.batches.map(b => (
                                                            <div key={b.code} className="flex items-center gap-2 whitespace-nowrap">
                                                                <span className="font-mono">{b.code}</span>
                                                                {b.result !== null && (
                                                                    <span className="text-muted-foreground">{b.result.toFixed(2)} · <span className="font-semibold text-foreground">{b.grade}</span></span>
                                                                )}
                                                            </div>
                                                        ))}
                                                    </div>
                                                ) : <span className="text-muted-foreground">-</span>}
                                            </TableCell>
                                            <TableCell className="text-right">{r.result === null ? '-' : r.result.toFixed(2)}</TableCell>
                                            <TableCell>{r.grade}</TableCell>
                                            <TableCell className="capitalize text-xs">{r.payment_status}</TableCell>
                                            <TableCell className="font-mono">{r.current || <span className="text-muted-foreground">-</span>}</TableCell>
                                            <TableCell>
                                                <Input
                                                    value={value}
                                                    onChange={e => setValues(v => ({ ...v, [r.reference_number]: e.target.value }))}
                                                    className={cn('h-8 font-mono uppercase', err ? 'border-destructive' : changed ? 'border-amber-500' : '')}
                                                    disabled={busy}
                                                />
                                                {err && <p className="text-[11px] text-destructive mt-0.5">{err}</p>}
                                            </TableCell>
                                        </TableRow>,
                                    ];
                                })}
                            </TableBody>
                        </Table>
                    </div>
                </>
            )}

            <AlertDialog open={confirmOpen} onOpenChange={open => { if (!busy) setConfirmOpen(open); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Assign ceremony numbers?</AlertDialogTitle>
                        <AlertDialogDescription asChild>
                            <div className="space-y-3 text-sm">
                                <ul className="space-y-1">
                                    {sessions.map(s => <li key={s}>Session {s}: <b>{rows.filter(r => r.session === s).length}</b> bookings</li>)}
                                </ul>
                                <p><b>{changedCount}</b> bookings get a different number from the one they have now.</p>
                                <p>All these bookings are set to <b>confirmed</b>. Payment status is not changed.</p>
                                {progress && (
                                    <div className="space-y-1.5">
                                        <Progress value={progress.total ? (progress.saved / progress.total) * 100 : 0} />
                                        <p className="text-xs text-muted-foreground">
                                            {progress.saved === 0 ? 'Checking the numbers…' : `Saved ${progress.saved} of ${progress.total}`}
                                        </p>
                                    </div>
                                )}
                                <div className="space-y-1.5 pt-1">
                                    <label htmlFor="assign-confirm" className="font-medium text-foreground">Type <b>ASSIGN</b> to confirm</label>
                                    <Input id="assign-confirm" value={typed} onChange={e => setTyped(e.target.value)} placeholder="ASSIGN" autoComplete="off" disabled={busy} />
                                </div>
                            </div>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
                        <Button onClick={assign} disabled={busy || norm(typed) !== 'ASSIGN'}>
                            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Assign &amp; confirm
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <AlertDialog open={clearOpen} onOpenChange={open => { if (!busy) setClearOpen(open); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Remove all ceremony numbers?</AlertDialogTitle>
                        <AlertDialogDescription asChild>
                            <div className="space-y-3 text-sm">
                                <p>Every active booking of this convocation loses its ceremony number and goes back to <b>pending</b>. Payment status is not changed.</p>
                                <div className="space-y-1.5 pt-1">
                                    <label htmlFor="clear-confirm" className="font-medium text-foreground">Type <b>REMOVE</b> to confirm</label>
                                    <Input id="clear-confirm" value={clearTyped} onChange={e => setClearTyped(e.target.value)} placeholder="REMOVE" autoComplete="off" disabled={busy} />
                                </div>
                            </div>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
                        <Button variant="destructive" onClick={clearAll} disabled={busy || norm(clearTyped) !== 'REMOVE'}>
                            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Remove all
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

/** The i button: how the ceremony number order is built. Same rules as the final student list. */
function ListOrderInfo() {
    const steps: [string, string][] = [
        ['Per session', 'Each session is numbered on its own: session 1 gets 1M, 2M, … and session 2 gets 1E, 2E, …'],
        ['Merits first', 'Students with a merit medal in any course, highest result first.'],
        ['Advanced + Certificate', 'Students booked for both. Ranked by the Advanced result.'],
        ['Then each course', 'Advanced, then Certificate, then the other courses. Workshops are not graded and go by booking id.'],
        ['Inside a list', 'Grade by grade (A+ first). Same grade: the earlier booking id comes first, not the higher %.'],
        ['Late bookings', 'If a list cutoff is set, bookings made after it come after everyone else, in booking time order.'],
        ['Not in the list', 'Active bookings with no matching enrollment come last, by booking id.'],
    ];
    return (
        <Dialog>
            <DialogTrigger asChild>
                <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full" aria-label="How the list is generated" title="How the list is generated">
                    <Info className="h-4 w-4" />
                </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle>How the list is generated</DialogTitle>
                    <DialogDescription>Same order as the final student list PDF. Each booking appears once, in the first list it fits.</DialogDescription>
                </DialogHeader>
                <ol className="space-y-3">
                    {steps.map(([title, text], i) => (
                        <li key={title} className="flex gap-3">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">{i + 1}</span>
                            <div>
                                <p className="text-sm font-semibold">{title}</p>
                                <p className="text-sm text-muted-foreground">{text}</p>
                            </div>
                        </li>
                    ))}
                </ol>
                <p className="rounded-md bg-muted p-3 text-xs text-muted-foreground">
                    Use list order puts these numbers back. Keep current numbers keeps the numbers already given and adds new bookings at the end.
                </p>
            </DialogContent>
        </Dialog>
    );
}
