
"use client";

import { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { format, parseISO } from 'date-fns';
import { getConvocationCeremonies, createConvocationCeremony, updateConvocationCeremony, deleteConvocationCeremony } from '@/lib/actions/certificates';
import type { ConvocationCeremony } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ConfirmDialog, DataTable, PageHeader, RowButton, RowButtons, StatusBadge, type DataTableColumn } from '@/components/admin/ui';
import { PlusCircle, Edit, Trash2, Loader2 } from 'lucide-react';
import { CeremonyPanel } from '@/components/admin/convocation/CeremonyPanel';
import { useAuth } from '@/contexts/AuthContext';
import { Switch } from '@/components/ui/switch';
import { CsvUploadDialog } from '@/components/admin/convocation/CsvUploadDialog';


const ceremonyFormSchema = z.object({
    convocation_name: z.string().min(5, "Event name must be at least 5 characters."),
    held_on: z.string().min(1, "Event date is required."),
    session_count: z.coerce.number().min(1, "There must be at least 1 session."),
    parent_seats: z.coerce.number().min(0, "Parent seats cannot be negative."),
    parent_seat_price: z.coerce.number().min(0, "Parent seat price cannot be negative.").default(750),
    refreshment_tokens: z.coerce.number().min(0, "Refreshment tokens cannot be negative.").default(0),
    refreshment_token_price: z.coerce.number().min(0, "Token price cannot be negative.").default(0),
    student_seats: z.coerce.number().min(0, "Student seats cannot be negative."),
    session_2: z.coerce.number().min(0, "Session 2 seats cannot be negative."),
    accept_booking: z.boolean().default(true),
    // Student list cutoff (YYYY-MM-DD, end of day): later bookings go to the bottom of the list. '' = none
    list_cutoff_at: z.string().default(''),
});

type CeremonyFormValues = z.infer<typeof ceremonyFormSchema>;

const CeremonyForm = ({ ceremony, onClose }: { ceremony?: ConvocationCeremony | null; onClose: () => void; }) => {
    const queryClient = useQueryClient();
    const { user } = useAuth();

    const form = useForm<CeremonyFormValues>({
        resolver: zodResolver(ceremonyFormSchema),
        defaultValues: {
            convocation_name: ceremony?.convocation_name || '',
            held_on: ceremony ? format(parseISO(ceremony.held_on), 'yyyy-MM-dd') : '',
            session_count: ceremony ? parseInt(ceremony.session_count, 10) : 1,
            parent_seats: ceremony ? parseInt(ceremony.parent_seats, 10) : 0,
            parent_seat_price: ceremony?.parent_seat_price ? parseFloat(ceremony.parent_seat_price) : 750,
            refreshment_tokens: ceremony?.refreshment_tokens ? parseInt(ceremony.refreshment_tokens, 10) : 0,
            refreshment_token_price: ceremony?.refreshment_token_price ? parseFloat(ceremony.refreshment_token_price) : 0,
            student_seats: ceremony ? parseInt(ceremony.student_seats, 10) : 0,
            session_2: ceremony ? parseInt(ceremony.session_2, 10) : 0,
            accept_booking: ceremony ? String(ceremony.accept_booking) === '1' : true,
            list_cutoff_at: ceremony?.list_cutoff_at ? ceremony.list_cutoff_at.slice(0, 10) : '',
        },
    });
    
    const mutation = useMutation({
        mutationFn: (data: CeremonyFormValues) => {
            if (!user?.username) throw new Error("User not authenticated");
            // Send the cutoff only when it changed: the form shows the date part only, and resending an
            // unchanged cutoff would be refused once ceremony numbers are assigned
            const savedCutoff = ceremony?.list_cutoff_at ? ceremony.list_cutoff_at.slice(0, 10) : '';
            const { list_cutoff_at, ...rest } = data;
            const payload = {
                ...rest,
                ...(list_cutoff_at !== savedCutoff ? { list_cutoff_at } : {}),
                created_by: user.username,
                created_at: new Date().toISOString(),
            };

            if (ceremony?.id) {
                return updateConvocationCeremony(ceremony.id, payload);
            }
            return createConvocationCeremony(payload);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['convocationCeremonies'] });
            queryClient.invalidateQueries({ queryKey: ['convocation-summary'] });
            toast({ title: 'Success', description: `Ceremony ${ceremony ? 'updated' : 'created'} successfully.` });
            onClose();
        },
        onError: (error: Error) => {
            toast({ variant: 'destructive', title: 'Error', description: error.message });
        },
    });
    
    const onSubmit = (data: CeremonyFormValues) => {
        mutation.mutate(data);
    };

    return (
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-2">
                <Label htmlFor="convocation_name">Event Name</Label>
                <Input id="convocation_name" {...form.register('convocation_name')} />
                {form.formState.errors.convocation_name && <p className="text-sm text-destructive">{form.formState.errors.convocation_name.message}</p>}
            </div>
             <div className="space-y-2">
                <Label htmlFor="held_on">Event Date</Label>
                <Input id="held_on" type="date" {...form.register('held_on')} />
                {form.formState.errors.held_on && <p className="text-sm text-destructive">{form.formState.errors.held_on.message}</p>}
            </div>
            <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                    <Label htmlFor="session_count">Session Count</Label>
                    <Input id="session_count" type="number" min="1" {...form.register('session_count')} />
                    {form.formState.errors.session_count && <p className="text-sm text-destructive">{form.formState.errors.session_count.message}</p>}
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="student_seats">Student Seats (Session 1)</Label>
                    <Input id="student_seats" type="number" {...form.register('student_seats')} />
                    {form.formState.errors.student_seats && <p className="text-sm text-destructive">{form.formState.errors.student_seats.message}</p>}
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="session_2">Session 2 Seats {form.watch('session_count') < 2 && '(Inactive)'}</Label>
                    <Input id="session_2" type="number" disabled={Number(form.watch('session_count')) < 2} {...form.register('session_2')} />
                    {form.formState.errors.session_2 && <p className="text-sm text-destructive">{form.formState.errors.session_2.message}</p>}
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="parent_seats">Extra Guest Seats (per session)</Label>
                    <Input id="parent_seats" type="number" {...form.register('parent_seats')} />
                    {form.formState.errors.parent_seats && <p className="text-sm text-destructive">{form.formState.errors.parent_seats.message}</p>}
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="parent_seat_price">Parent Seat Price (LKR)</Label>
                    <Input id="parent_seat_price" type="number" step="50" {...form.register('parent_seat_price')} />
                    {form.formState.errors.parent_seat_price && <p className="text-sm text-destructive">{form.formState.errors.parent_seat_price.message}</p>}
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="refreshment_tokens">Total Refreshment Tokens Capacity</Label>
                    <Input id="refreshment_tokens" type="number" {...form.register('refreshment_tokens')} />
                    {form.formState.errors.refreshment_tokens && <p className="text-sm text-destructive">{form.formState.errors.refreshment_tokens.message}</p>}
                </div>
                 <div className="space-y-2">
                    <Label htmlFor="refreshment_token_price">Refreshment Token Price (LKR, 0 if free)</Label>
                    <Input id="refreshment_token_price" type="number" step="10" {...form.register('refreshment_token_price')} />
                    {form.formState.errors.refreshment_token_price && <p className="text-sm text-destructive">{form.formState.errors.refreshment_token_price.message}</p>}
                </div>
                <div className="space-y-2">
                    <Label htmlFor="list_cutoff_at">Student List Cutoff Date</Label>
                    <Input id="list_cutoff_at" type="date" readOnly={!!ceremony?.list_finalized_at} className={ceremony?.list_finalized_at ? "opacity-60 cursor-not-allowed" : undefined} {...form.register('list_cutoff_at')} />
                    {ceremony?.list_finalized_at
                        ? <p className="text-xs text-amber-600 dark:text-amber-400">The student list is finalized, so the cutoff is locked. Un-finalize the list to change it.</p>
                        : <p className="text-xs text-muted-foreground">Bookings after this day go to the bottom of the final list, in booking order. Leave empty for none.</p>}
                </div>
            </div>
            <div className="md:col-span-2 flex items-center space-x-2 pt-4">
                <Controller
                    name="accept_booking"
                    control={form.control}
                    render={({ field }) => (
                        <Switch
                            id="accept_booking"
                            checked={field.value}
                            onCheckedChange={field.onChange}
                        />
                    )}
                />
                <Label htmlFor="accept_booking" className="cursor-pointer">Accept new bookings for this convocation</Label>
            </div>
            <DialogFooter>
                <DialogClose asChild><Button type="button" variant="outline" disabled={mutation.isPending}>Cancel</Button></DialogClose>
                <Button type="submit" disabled={mutation.isPending}>
                    {mutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {ceremony ? 'Save Changes' : 'Create Ceremony'}
                </Button>
            </DialogFooter>
        </form>
    );
};


/** Of all sessions */
const seatsOf = (c: ConvocationCeremony) => Number(c.student_seats) + (Number(c.session_count) > 1 ? Number(c.session_2) : 0);
const bookingOf = (c: ConvocationCeremony) => (String(c.accept_booking) === '1' ? 'Open' : 'Closed');

const PAGE_PATH = '/admin/manage/convocation-ceremonies';

/** The next ceremony, or the last one held when none is planned. Expects the newest first. */
const defaultCeremony = (newestFirst: ConvocationCeremony[]) => {
    const today = format(new Date(), 'yyyy-MM-dd');
    return newestFirst.filter((c) => c.held_on.slice(0, 10) >= today).pop() ?? newestFirst[0];
};

export default function ManageConvocationCeremoniesPage() {
    const queryClient = useQueryClient();
    const router = useRouter();
    const ceremonyId = useSearchParams().get('ceremonyId');
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [selectedCeremony, setSelectedCeremony] = useState<ConvocationCeremony | null>(null);
    const [ceremonyToDelete, setCeremonyToDelete] = useState<ConvocationCeremony | null>(null);
    const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
    const [ceremonyForUpload, setCeremonyForUpload] = useState<ConvocationCeremony | null>(null);

    const ceremonies = useQuery<ConvocationCeremony[]>({
        queryKey: ['convocationCeremonies'],
        queryFn: getConvocationCeremonies,
    });
    
    const rows = useMemo(() => ceremonies.data && [...ceremonies.data].sort((a, b) => b.held_on.localeCompare(a.held_on)), [ceremonies.data]);
    const shown = rows && (rows.find((c) => String(c.id) === ceremonyId) ?? defaultCeremony(rows));

    const handleCreate = () => {
        setSelectedCeremony(null);
        setIsFormOpen(true);
    };

    const handleEdit = (ceremony: ConvocationCeremony) => {
        setSelectedCeremony(ceremony);
        setIsFormOpen(true);
    };

    const columns: DataTableColumn<ConvocationCeremony>[] = [
        { key: 'name', header: 'Event', cell: (c) => <span className={c === shown ? 'font-semibold text-primary' : 'font-medium'}>{c.convocation_name}</span>, sortValue: (c) => c.convocation_name },
        { key: 'date', header: 'Date', cell: (c) => <span className="whitespace-nowrap">{c.held_on?.slice(0, 10)}</span>, sortValue: (c) => c.held_on },
        { key: 'cutoff', header: 'List cutoff', cell: (c) => <span className="whitespace-nowrap">{c.list_cutoff_at?.slice(0, 10) ?? 'Not set'}</span>, optional: 'hidden' },
        { key: 'finalized', header: 'Student list', cell: (c) => <StatusBadge status={c.list_finalized_at ? 'Finalized' : 'Not finalized'} tone={c.list_finalized_at ? 'success' : 'neutral'} />, optional: 'shown' },
        { key: 'sessions', header: 'Sessions', align: 'right', cell: (c) => c.session_count, optional: 'hidden' },
        { key: 'seats', header: 'Student seats', align: 'right', cell: (c) => seatsOf(c).toLocaleString(), sortValue: seatsOf, optional: 'shown' },
        { key: 'price', header: 'Parent seat (LKR)', align: 'right', cell: (c) => Number(c.parent_seat_price || 750).toLocaleString(), optional: 'hidden' },
        { key: 'tokens', header: 'Tokens', align: 'right', cell: (c) => c.refreshment_tokens || '0', optional: 'hidden' },
        { key: 'booking', header: 'Booking', cell: (c) => <StatusBadge status={bookingOf(c)} tone={bookingOf(c) === 'Open' ? 'success' : 'neutral'} /> },
        {
            key: 'actions', header: 'Actions', align: 'right',
            cell: (c) => (
                <RowButtons>
                    <RowButton label={`Edit ${c.convocation_name}`} icon={Edit} onClick={() => handleEdit(c)} />
                    <RowButton label={`Delete ${c.convocation_name}`} icon={Trash2} destructive onClick={() => setCeremonyToDelete(c)} />
                </RowButtons>
            ),
        },
    ];

    return (
        <div className="p-4 md:p-8 space-y-8 pb-20">
            <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{selectedCeremony ? 'Edit' : 'Create'} Convocation Ceremony</DialogTitle>
                        <DialogDescription>{selectedCeremony ? 'Modify the details of the ceremony.' : 'Add a new convocation event.'}</DialogDescription>
                    </DialogHeader>
                    <CeremonyForm 
                        key={selectedCeremony ? `${selectedCeremony.id}-${selectedCeremony.parent_seat_price}-${selectedCeremony.refreshment_tokens}` : 'new'} 
                        ceremony={selectedCeremony} 
                        onClose={() => setIsFormOpen(false)} 
                    />
                </DialogContent>
            </Dialog>

            <CsvUploadDialog 
                open={isUploadDialogOpen}
                onOpenChange={setIsUploadDialogOpen}
                convocationId={ceremonyForUpload?.id || ''}
                convocationName={ceremonyForUpload?.convocation_name || ''}
            />

            <ConfirmDialog open={ceremonyToDelete !== null} onOpenChange={(open) => !open && setCeremonyToDelete(null)}
                title="Delete this ceremony?" description={`"${ceremonyToDelete?.convocation_name}" is deleted for good.`}
                confirmLabel="Delete ceremony" destructive
                onConfirm={async () => {
                    await deleteConvocationCeremony(ceremonyToDelete!.id);
                    queryClient.invalidateQueries({ queryKey: ['convocationCeremonies'] });
                    toast({ title: 'Ceremony deleted' });
                }} />

            <PageHeader title="Convocation Ceremonies" description="Bookings, student list and certificates of each convocation."
                actions={<Button onClick={handleCreate}><PlusCircle className="mr-2 h-4 w-4" /> Add Ceremony</Button>} />

            {shown && (
                <CeremonyPanel key={shown.id} ceremony={shown} onEdit={() => handleEdit(shown)}
                    onUpload={() => { setCeremonyForUpload(shown); setIsUploadDialogOpen(true); }} />
            )}

            <div className="space-y-3">
            <div>
                <h2 className="text-lg font-semibold">All ceremonies</h2>
                <p className="text-sm text-muted-foreground">Click a ceremony to show it above.</p>
            </div>
            <DataTable
                rows={rows}
                columns={columns}
                getRowId={(c) => String(c.id)}
                rowAction={(c) => () => router.push(`${PAGE_PATH}?ceremonyId=${c.id}`)}
                saveColumnsAs="convocation-ceremonies"
                loading={ceremonies.isPending}
                error={ceremonies.error?.message}
                onRetry={ceremonies.refetch}
                searchText={(c) => c.convocation_name}
                searchPlaceholder="Search by name"
                filters={[{ key: 'booking', label: 'Booking', value: bookingOf, options: ['Open', 'Closed'] }]}
                emptyTitle="No ceremonies yet"
                emptyDescription="Use Add Ceremony to add the first one."
            />
            </div>
        </div>
    );
}
