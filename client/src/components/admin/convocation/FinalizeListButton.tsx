'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ListChecks } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/admin/ui';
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
export function FinalizeListButton({ convocationId, finalizedAt, size = 'sm', showDate = true }: {
    convocationId: string; finalizedAt?: string | null; size?: 'sm' | 'default';
    /** false when the page already says that the list is finalized: the button then reads "Unfinalize". */
    showDate?: boolean;
}) {
    const queryClient = useQueryClient();
    const [busy, setBusy] = useState(false);
    const [dialog, setDialog] = useState<'finalize' | 'unfinalize' | null>(null);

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
            await queryClient.invalidateQueries({ queryKey: ['convocationCeremonies'] });
        } finally {
            setBusy(false);
        }
    };

    return (
        <>
            {finalizedAt && !showDate ? (
                <Button variant="outline" size={size} disabled={busy} onClick={() => setDialog('unfinalize')}>Unfinalize</Button>
            ) : finalizedAt ? (
                <Button variant="outline" size={size} disabled={busy} onClick={() => setDialog('unfinalize')}
                    className="border-emerald-500/50 text-emerald-600" title="List finalized. Click to unfinalize.">
                    <CheckCircle2 className="mr-2 h-4 w-4" /> Finalized {formatDate(finalizedAt)}
                </Button>
            ) : (
                <Button variant="outline" size={size} disabled={busy} onClick={() => setDialog('finalize')}>
                    <ListChecks className="mr-2 h-4 w-4" /> Finalize list
                </Button>
            )}

            <ConfirmDialog
                open={dialog === 'finalize'}
                onOpenChange={() => setDialog(null)}
                title="Finalize the convocation list?"
                description="Students will see their ceremony numbers and confirmed bookings on their booking page and PDF. Bookings are not changed. You can unfinalize later."
                typeToConfirm="FINALIZE"
                confirmLabel="Finalize list"
                onConfirm={() => run('finalize')}
            />

            <ConfirmDialog
                open={dialog === 'unfinalize'}
                onOpenChange={() => setDialog(null)}
                title="Unfinalize the convocation list?"
                description={'Students will see "Not Finalized" instead of their ceremony number. Bookings are not changed.'}
                confirmLabel="Unfinalize list"
                destructive
                onConfirm={() => run('unfinalize')}
            />
        </>
    );
}
