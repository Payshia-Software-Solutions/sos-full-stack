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
import { finalizeConvocationList, unfinalizeConvocationList } from '@/lib/actions/convocation-finalize';

const formatDate = (s: string) => {
    const d = new Date(s.replace(' ', 'T'));
    return isNaN(d.getTime()) ? s : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

/**
 * Convocation-level "list finalized" flag. Finalized: students see ceremony numbers and confirmed
 * bookings. Bookings themselves are not changed. Finalize asks to type FINALIZE; Unfinalize reverses it.
 */
export function FinalizeListButton({ convocationId, finalizedAt, size = 'sm' }: {
    convocationId: string; finalizedAt?: string | null; size?: 'sm' | 'default';
}) {
    const queryClient = useQueryClient();
    const [busy, setBusy] = useState(false);
    const [dialog, setDialog] = useState<'finalize' | 'unfinalize' | null>(null);
    const [typed, setTyped] = useState('');
    const confirmed = typed.trim().toUpperCase() === 'FINALIZE';

    const run = async (action: 'finalize' | 'unfinalize') => {
        setBusy(true);
        try {
            if (action === 'finalize') {
                await finalizeConvocationList(convocationId);
                toast({ title: 'List finalized', description: 'Students now see their ceremony numbers.' });
            } else {
                await unfinalizeConvocationList(convocationId);
                toast({ title: 'List unfinalized', description: 'Students see "Not Finalized" again.' });
            }
            setDialog(null);
            await queryClient.invalidateQueries({ queryKey: ['convocationCeremonies'] });
        } catch (e) {
            toast({ variant: 'destructive', title: action === 'finalize' ? 'Finalize failed' : 'Unfinalize failed', description: (e as Error).message });
        } finally {
            setBusy(false);
        }
    };

    return (
        <>
            {finalizedAt ? (
                <Button variant="outline" size={size} disabled={busy} onClick={() => setDialog('unfinalize')}
                    className="border-emerald-500/50 text-emerald-600" title="List finalized. Click to unfinalize.">
                    <CheckCircle2 className="mr-2 h-4 w-4" /> Finalized {formatDate(finalizedAt)}
                </Button>
            ) : (
                <Button variant="outline" size={size} disabled={busy} onClick={() => { setTyped(''); setDialog('finalize'); }}>
                    <ListChecks className="mr-2 h-4 w-4" /> Finalize list
                </Button>
            )}

            <AlertDialog open={dialog === 'finalize'} onOpenChange={open => { if (!open && !busy) setDialog(null); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Finalize the convocation list?</AlertDialogTitle>
                        <AlertDialogDescription asChild>
                            <div className="space-y-3 text-sm">
                                <p>Students will see their ceremony numbers and confirmed bookings on their booking page and PDF.</p>
                                <p>Bookings are not changed. You can unfinalize later.</p>
                                <div className="space-y-1.5 pt-1">
                                    <label htmlFor="finalize-confirm" className="font-medium text-foreground">Type <b>FINALIZE</b> to confirm</label>
                                    <Input id="finalize-confirm" value={typed} onChange={e => setTyped(e.target.value)} placeholder="FINALIZE" autoComplete="off" disabled={busy} />
                                </div>
                            </div>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
                        <Button onClick={() => run('finalize')} disabled={busy || !confirmed}>
                            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Finalize
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={dialog === 'unfinalize'} onOpenChange={open => { if (!open && !busy) setDialog(null); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Unfinalize the convocation list?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Students will see &quot;Not Finalized&quot; instead of their ceremony number. Bookings are not changed.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
                        <Button variant="destructive" onClick={() => run('unfinalize')} disabled={busy}>
                            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Unlock className="mr-2 h-4 w-4" />} Unfinalize
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}
