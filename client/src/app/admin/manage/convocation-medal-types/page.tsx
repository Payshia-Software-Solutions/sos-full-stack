"use client";

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { 
    getConvocationMedalTypes, 
    createConvocationMedalType, 
    updateConvocationMedalType, 
    deleteConvocationMedalType 
} from '@/lib/actions/certificates';
import type { ConvocationMedalType } from '@/lib/types';
import { ConfirmDialog, DataTable, PageHeader, RowButton, RowButtons, StatusBadge, type DataTableColumn } from '@/components/admin/ui';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { PlusCircle, Edit, Trash2, Loader2, Award } from 'lucide-react';
import { cn } from '@/lib/utils';

const COLOR_OPTIONS = [
    { label: 'Gold (Highest Honor / 1st Place)', value: 'gold', badgeClass: 'bg-amber-100 text-amber-900 border-amber-300 ring-1 ring-amber-400/30' },
    { label: 'Silver (Excellence / 2nd Place)', value: 'silver', badgeClass: 'bg-slate-100 text-slate-800 border-slate-300 ring-1 ring-slate-400/30' },
    { label: 'Bronze (Merit / 3rd Place)', value: 'bronze', badgeClass: 'bg-orange-100 text-orange-900 border-orange-300 ring-1 ring-orange-400/30' },
    { label: 'Purple (Special Recognition)', value: 'purple', badgeClass: 'bg-purple-100 text-purple-900 border-purple-300 ring-1 ring-purple-400/30' },
    { label: 'Blue (Dean’s Honor)', value: 'blue', badgeClass: 'bg-blue-100 text-blue-900 border-blue-300 ring-1 ring-blue-400/30' },
    { label: 'Emerald (Distinction)', value: 'emerald', badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300 ring-1 ring-emerald-400/30' },
];

export const getMedalBadgeClass = (color?: string | null) => {
    switch (color?.toLowerCase()) {
        case 'silver':
            return 'bg-slate-100 text-slate-800 border-slate-300';
        case 'bronze':
            return 'bg-amber-100 text-amber-900 border-amber-300';
        case 'purple':
            return 'bg-purple-100 text-purple-900 border-purple-300';
        case 'blue':
            return 'bg-blue-100 text-blue-900 border-blue-300';
        case 'emerald':
            return 'bg-emerald-100 text-emerald-900 border-emerald-300';
        case 'gold':
        default:
            return 'bg-yellow-100 text-yellow-900 border-yellow-400';
    }
};

const medalSchema = z.object({
    name: z.string().min(2, "Medal name must be at least 2 characters."),
    description: z.string().optional(),
    color: z.string().default('gold'),
    is_active: z.boolean().default(true),
});

type MedalFormValues = z.infer<typeof medalSchema>;

const statusOf = (medal: ConvocationMedalType) => (String(medal.is_active) === '1' || medal.is_active === true ? 'Active' : 'Inactive');

export default function ConvocationMedalTypesPage() {
    const queryClient = useQueryClient();
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [selectedMedal, setSelectedMedal] = useState<ConvocationMedalType | null>(null);
    const [medalToDelete, setMedalToDelete] = useState<ConvocationMedalType | null>(null);

    const medalTypes = useQuery<ConvocationMedalType[]>({
        queryKey: ['convocationMedalTypes'],
        queryFn: () => getConvocationMedalTypes(false),
    });

    const form = useForm<MedalFormValues>({
        resolver: zodResolver(medalSchema),
        defaultValues: {
            name: '',
            description: '',
            color: 'gold',
            is_active: true,
        },
    });

    const handleCreate = () => {
        setSelectedMedal(null);
        form.reset({
            name: '',
            description: '',
            color: 'gold',
            is_active: true,
        });
        setIsFormOpen(true);
    };

    const handleEdit = (medal: ConvocationMedalType) => {
        setSelectedMedal(medal);
        form.reset({
            name: medal.name,
            description: medal.description || '',
            color: medal.color || 'gold',
            is_active: String(medal.is_active) === '1' || medal.is_active === true,
        });
        setIsFormOpen(true);
    };

    const saveMutation = useMutation({
        mutationFn: (data: MedalFormValues) => {
            const payload = {
                name: data.name,
                description: data.description,
                color: data.color,
                is_active: data.is_active ? 1 : 0,
            };
            if (selectedMedal?.id) {
                return updateConvocationMedalType(selectedMedal.id, payload);
            }
            return createConvocationMedalType(payload);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['convocationMedalTypes'] });
            toast({ 
                title: 'Success', 
                description: `Medal type ${selectedMedal ? 'updated' : 'created'} successfully.` 
            });
            setIsFormOpen(false);
        },
        onError: (err: Error) => {
            toast({ variant: 'destructive', title: 'Error', description: err.message });
        },
    });

    const columns: DataTableColumn<ConvocationMedalType>[] = [
        { key: 'id', header: '#', cell: (medal) => <span className="text-muted-foreground">{medal.id}</span>, sortValue: (medal) => Number(medal.id) },
        {
            key: 'name', header: 'Medal', sortValue: (medal) => medal.name,
            cell: (medal) => (
                <Badge variant="outline" className={cn('gap-1.5 border', getMedalBadgeClass(medal.color))}>
                    <Award className="h-3.5 w-3.5 shrink-0" />{medal.name}
                </Badge>
            ),
        },
        { key: 'description', header: 'Description', cell: (medal) => medal.description || '-', optional: 'shown' },
        { key: 'color', header: 'Color', cell: (medal) => <span className="capitalize">{medal.color || 'gold'}</span>, sortValue: (medal) => medal.color, optional: 'hidden' },
        { key: 'status', header: 'Status', cell: (medal) => <StatusBadge status={statusOf(medal)} />, sortValue: statusOf },
        { key: 'created', header: 'Created', cell: (medal) => <span className="whitespace-nowrap">{medal.created_at?.slice(0, 10) ?? '-'}</span>, sortValue: (medal) => medal.created_at, optional: 'shown' },
        {
            key: 'actions', header: 'Actions', align: 'right',
            cell: (medal) => (
                <RowButtons>
                    <RowButton label={`Edit ${medal.name}`} icon={Edit} onClick={() => handleEdit(medal)} />
                    <RowButton label={`Delete ${medal.name}`} icon={Trash2} destructive onClick={() => setMedalToDelete(medal)} />
                </RowButtons>
            ),
        },
    ];

    const onSubmit = (data: MedalFormValues) => {
        saveMutation.mutate(data);
    };

    const watchColor = form.watch('color');
    const watchName = form.watch('name');

    return (
        <div className="space-y-8 p-4 pb-20 md:p-8">
            <PageHeader title="Medal Types" description="The awards that a convocation booking can have."
                actions={<Button onClick={handleCreate}><PlusCircle className="mr-2 h-4 w-4" />Add Medal Type</Button>} />

            <DataTable
                rows={medalTypes.data}
                columns={columns}
                getRowId={(medal) => String(medal.id)}
                rowAction={(medal) => () => handleEdit(medal)}
                saveColumnsAs="medal-types"
                loading={medalTypes.isPending}
                error={medalTypes.error?.message}
                onRetry={medalTypes.refetch}
                searchText={(medal) => `${medal.name} ${medal.description ?? ''}`}
                searchPlaceholder="Search by name or description"
                filters={[{ key: 'status', label: 'Status', value: statusOf, options: ['Active', 'Inactive'] }]}
                emptyTitle="No medal types yet"
                emptyDescription="Use Add Medal Type to add the first one."
            />

            {/* Create / Edit Dialog */}
            <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Award className="w-5 h-5 text-amber-600" />
                            {selectedMedal ? 'Edit' : 'Create'} Medal Type
                        </DialogTitle>
                        <DialogDescription>
                            Define the award name, description, and preview color theme.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 pt-2">
                        {/* Live Preview Box */}
                        <div className="p-4 rounded-xl border bg-muted/30 flex flex-col items-center justify-center gap-2">
                            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Live Preview</span>
                            <Badge 
                                variant="outline" 
                                className={cn(
                                    "px-3 py-1.5 text-sm font-bold gap-1.5 shadow-sm border",
                                    getMedalBadgeClass(watchColor)
                                )}
                            >
                                <Award className="w-4 h-4 shrink-0" />
                                {watchName || "Sample Medal Name"}
                            </Badge>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="name">Medal Name *</Label>
                            <Input 
                                id="name" 
                                placeholder="e.g. Gold Medal, Silver Medal, Batch Top..." 
                                {...form.register('name')} 
                            />
                            {form.formState.errors.name && (
                                <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
                            )}
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="color">Color Theme</Label>
                            <Select 
                                value={form.watch('color')} 
                                onValueChange={(val) => form.setValue('color', val)}
                            >
                                <SelectTrigger id="color">
                                    <SelectValue placeholder="Select color theme..." />
                                </SelectTrigger>
                                <SelectContent>
                                    {COLOR_OPTIONS.map(opt => (
                                        <SelectItem key={opt.value} value={opt.value}>
                                            <div className="flex items-center gap-2">
                                                <div className={cn("w-3 h-3 rounded-full border", opt.badgeClass)} />
                                                <span>{opt.label}</span>
                                            </div>
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="description">Description (Optional)</Label>
                            <Textarea 
                                id="description" 
                                rows={2} 
                                placeholder="Eligibility criteria or explanation of this award..." 
                                {...form.register('description')} 
                            />
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t">
                            <div className="space-y-0.5">
                                <Label htmlFor="is_active" className="text-sm">Active Status</Label>
                                <p className="text-[11px] text-muted-foreground">Available for student convocation bookings</p>
                            </div>
                            <Switch 
                                id="is_active" 
                                checked={form.watch('is_active')} 
                                onCheckedChange={(val) => form.setValue('is_active', val)} 
                            />
                        </div>

                        <DialogFooter className="pt-4 border-t">
                            <Button type="button" variant="outline" onClick={() => setIsFormOpen(false)}>
                                Cancel
                            </Button>
                            <Button type="submit" disabled={saveMutation.isPending} className="font-semibold">
                                {saveMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                {selectedMedal ? 'Save Changes' : 'Create Medal Type'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <ConfirmDialog open={medalToDelete !== null} onOpenChange={(open) => !open && setMedalToDelete(null)}
                title="Delete this medal type?" description={`"${medalToDelete?.name}" can no longer be picked for new bookings. Existing bookings keep it.`}
                confirmLabel="Delete medal type" destructive
                onConfirm={async () => {
                    await deleteConvocationMedalType(medalToDelete!.id);
                    queryClient.invalidateQueries({ queryKey: ['convocationMedalTypes'] });
                    toast({ title: 'Medal type deleted' });
                }} />
        </div>
    );
}
