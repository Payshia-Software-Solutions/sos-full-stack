'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ListChecks, Loader2, Unlock } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { toast } from '@/hooks/use-toast';
import { getFinalReport } from '@/lib/actions/convocation-report';
import { finalizeConvocationList, unfinalizeConvocationList } from '@/lib/actions/convocation-finalize';
import { assignCeremonyNumbers, type CeremonyNumber } from '@/lib/convocation/ceremony-numbers';

const formatDate = (s: string) => {
    const d = new Date(s.replace(' ', 'T'));
    return isNaN(d.getTime()) ? s : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

/**
 * Finalize the convocation's student list: ceremony numbers in the final student list order
 * (1M.. for session 1, 1E.. for session 2), bookings confirmed, numbers shown to students.
 * When finalized: shows the date and an Unfinalize action.
 */
export function FinalizeListButton({ convocationId, finalizedAt, size = 'sm' }: {
    convocationId: string; finalizedAt?: string | null; size?: 'sm' | 'default';
}) {
    const queryClient = useQueryClient();
    const [busy, setBusy] = useState(false);
    const [preview, setPreview] = useState<CeremonyNumber[] | null>(null);
    const [typed, setTyped] = useState('');
    const confirmed = typed.trim().toUpperCase() === 'FINALIZE';
    const [confirmUnfinalize, setConfirmUnfinalize] = useState(false);

    // Ceremony (finalized date) and registrations (numbers, confirmed status) both change
    const refresh = () => Promise.all([
        queryClient.invalidateQueries({ queryKey: ['convocationCeremonies'] }),
        queryClient.invalidateQueries({ queryKey: ['convocationRegistrations'] }),
    ]);

    const openPreview = async () => {
        setBusy(true);
        try {
            setTyped('');
            setPreview(assignCeremonyNumbers(await getFinalReport(convocationId)));
        } catch (e) {
            toast({ variant: 'destructive', title: 'Could not prepare the list', description: (e as Error).message });
        } finally {
            setBusy(false);
        }
    };

    const finalize = async () => {
        if (!preview || !confirmed) return;
        setBusy(true);
        try {
            const res = await finalizeConvocationList(convocationId, preview);
            toast({ title: 'List finalized', description: `${res.count} bookings got ceremony numbers and are confirmed.` });
            setPreview(null);
            await refresh();
        } catch (e) {
            toast({ variant: 'destructive', title: 'Finalize failed', description: (e as Error).message });
        } finally {
            setBusy(false);
        }
    };

    const unfinalize = async () => {
        setBusy(true);
        try {
            await unfinalizeConvocationList(convocationId);
            toast({ title: 'List unfinalized', description: 'Students see "Not Finalized" again.' });
            setConfirmUnfinalize(false);
            await refresh();
        } catch (e) {
            toast({ variant: 'destructive', title: 'Unfinalize failed', description: (e as Error).message });
        } finally {
            setBusy(false);
        }
    };

    const bySession = new Map<number, CeremonyNumber[]>();
    (preview ?? []).forEach(n => bySession.set(n.session, [...(bySession.get(n.session) ?? []), n]));

    return (
        <>
            {finalizedAt ? (
                <Button variant="outline" size={size} disabled={busy} onClick={() => setConfirmUnfinalize(true)}
                    className="border-emerald-500/50 text-emerald-600" title="List finalized. Click to unfinalize.">
                    <CheckCircle2 className="mr-2 h-4 w-4" /> Finalized {formatDate(finalizedAt)}
                </Button>
            ) : (
                <Button variant="outline" size={size} disabled={busy} onClick={openPreview}>
                    {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ListChecks className="mr-2 h-4 w-4" />}
                    Finalize list
                </Button>
            )}

            <AlertDialog open={preview !== null} onOpenChange={open => { if (!open && !busy) setPreview(null); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Finalize the student list?</AlertDialogTitle>
                        <AlertDialogDescription asChild>
                            <div className="space-y-3 text-sm">
                                <p>Every active booking gets a ceremony number in the final student list order and is set to <b>confirmed</b>. Students will see their number.</p>
                                <ul className="space-y-1">
                                    {[...bySession.entries()].map(([s, list]) => (
                                        <li key={s}>Session {s}: <b>{list.length}</b> bookings ({list[0].ceremony_number} to {list[list.length - 1].ceremony_number})</li>
                                    ))}
                                </ul>
                                <p className="text-amber-600">Finalizing again later renumbers everyone. Numbers already printed or sent may change.</p>
                                <div className="space-y-1.5 pt-1">
                                    <label htmlFor="finalize-confirm" className="font-medium text-foreground">Type <b>FINALIZE</b> to confirm</label>
                                    <Input id="finalize-confirm" value={typed} onChange={e => setTyped(e.target.value)} placeholder="FINALIZE" autoComplete="off" disabled={busy} />
                                </div>
                            </div>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
                        <Button onClick={finalize} disabled={busy || !preview?.length || !confirmed}>
                            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Finalize ({preview?.length ?? 0})
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={confirmUnfinalize} onOpenChange={open => { if (!busy) setConfirmUnfinalize(open); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Unfinalize the student list?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Students will see &quot;Not Finalized&quot; instead of their ceremony number. Stored numbers stay until you finalize again, which renumbers everyone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
                        <Button variant="destructive" onClick={unfinalize} disabled={busy}>
                            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Unlock className="mr-2 h-4 w-4" />} Unfinalize
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}
