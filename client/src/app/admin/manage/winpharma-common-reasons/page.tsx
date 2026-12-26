"use client";

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
    getWinpharmaCommonReasons,
    createWinpharmaCommonReason,
    updateWinpharmaCommonReason,
    deleteWinpharmaCommonReason
} from '@/lib/actions/games';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { toast } from '@/hooks/use-toast';
import { ConfirmDialog, DataTable, PageHeader, RowButton, RowButtons, type DataTableColumn } from '@/components/admin/ui';
import { Plus, Edit2, Trash2, Loader2 } from 'lucide-react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';

type Reason = { id: string | number; reason: string };

export default function WinPharmaCommonReasonsPage() {
    const queryClient = useQueryClient();

    // Dialog States
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [isEditOpen, setIsEditOpen] = useState(false);

    // Form States
    const [newReasonText, setNewReasonText] = useState("");
    const [editReasonData, setEditReasonData] = useState<{ id: string | number, reason: string } | null>(null);
    const [toDelete, setToDelete] = useState<Reason | null>(null);

    // Fetch Data
    const reasons = useQuery<Reason[]>({
        queryKey: ['winpharmaCommonReasons'],
        queryFn: getWinpharmaCommonReasons,
    });

    // Mutations
    const createMutation = useMutation({
        mutationFn: async (reason: string) => {
            return createWinpharmaCommonReason({
                reason: reason,
                is_active: 1,
                created_by: "admin",
                created_at: new Date().toISOString().slice(0, 19).replace('T', ' ')
            });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['winpharmaCommonReasons'] });
            toast({ title: "Reason Created", description: "The new feedback reason has been added." });
            setIsAddOpen(false);
            setNewReasonText("");
        },
        onError: (err: any) => toast({ variant: "destructive", title: "Error", description: err.message })
    });

    const updateMutation = useMutation({
        mutationFn: async ({ id, reason }: { id: string | number, reason: string }) => {
            return updateWinpharmaCommonReason(id, {
                reason: reason,
                is_active: 1,
                created_by: "admin",
                created_at: new Date().toISOString().slice(0, 19).replace('T', ' ')
            });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['winpharmaCommonReasons'] });
            toast({ title: "Reason Updated", description: "The feedback reason has been updated successfully." });
            setIsEditOpen(false);
            setEditReasonData(null);
        },
        onError: (err: any) => toast({ variant: "destructive", title: "Error", description: err.message })
    });

    // Handlers
    const handleCreate = (e: React.FormEvent) => {
        e.preventDefault();
        if (!newReasonText.trim()) return;
        createMutation.mutate(newReasonText);
    };

    const handleUpdate = (e: React.FormEvent) => {
        e.preventDefault();
        if (!editReasonData || !editReasonData.reason.trim()) return;
        updateMutation.mutate(editReasonData);
    };

    const openEdit = (item: Reason) => {
        setEditReasonData(item);
        setIsEditOpen(true);
    };

    const columns: DataTableColumn<Reason>[] = [
        { key: "id", header: "#", cell: (item) => <span className="text-muted-foreground">{item.id}</span>, sortValue: (item) => Number(item.id) },
        { key: "reason", header: "Reason", cell: (item) => <div className="font-medium md:line-clamp-2" title={item.reason}>{item.reason}</div>, sortValue: (item) => item.reason },
        {
            key: "actions", header: "Actions", align: "right",
            cell: (item) => (
                <RowButtons>
                    <RowButton label={`Edit reason ${item.id}`} icon={Edit2} onClick={() => openEdit(item)} />
                    <RowButton label={`Delete reason ${item.id}`} icon={Trash2} destructive onClick={() => setToDelete(item)} />
                </RowButtons>
            ),
        },
    ];

    return (
        <div className="space-y-8 p-4 pb-20 md:p-8">
            <PageHeader title="Common Reasons" description="Ready-made feedback to pick when grading WinPharma submissions."
                actions={<Button onClick={() => setIsAddOpen(true)}><Plus className="mr-2 h-4 w-4" />Add Reason</Button>} />

            <DataTable
                rows={reasons.data}
                columns={columns}
                getRowId={(item) => String(item.id)}
                rowAction={(item) => () => openEdit(item)}
                loading={reasons.isPending}
                error={reasons.error?.message}
                onRetry={reasons.refetch}
                searchText={(item) => item.reason}
                searchPlaceholder="Search reasons"
                emptyTitle="No reasons yet"
                emptyDescription="Use Add Reason to add the first one."
            />

            {/* CREATE DIALOG */}
            <Dialog open={isAddOpen} onOpenChange={(open) => {
                setIsAddOpen(open);
                if (!open) setNewReasonText(""); // Reset on close
            }}>
                <DialogContent className="sm:max-w-[500px] border-none shadow-2xl rounded-[2rem] bg-background">
                    <DialogHeader className="space-y-4">
                        <DialogTitle className="text-2xl font-black">Add Evaluation Reason</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleCreate} className="space-y-6 pt-4">
                        <div className="space-y-3">
                            <Label htmlFor="reason" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Reason Template Text</Label>
                            <Textarea 
                                id="reason" 
                                value={newReasonText}
                                onChange={(e) => setNewReasonText(e.target.value)}
                                placeholder="Enter the feedback exactly as it should appear..." 
                                className="min-h-[120px] rounded-2xl resize-none font-medium bg-zinc-50 dark:bg-zinc-900 border-none focus-visible:ring-2 focus-visible:ring-primary/50"
                                required 
                            />
                        </div>
                        <div className="flex justify-end gap-3 pt-2">
                            <Button type="button" variant="ghost" onClick={() => setIsAddOpen(false)} className="rounded-xl">Cancel</Button>
                            <Button type="submit" disabled={createMutation.isPending || !newReasonText.trim()} className="rounded-xl bg-primary text-white hover:bg-primary/90 px-8">
                                {createMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Reason"}
                            </Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>

            {/* EDIT DIALOG */}
            <Dialog open={isEditOpen} onOpenChange={(open) => {
                setIsEditOpen(open);
                if (!open) setEditReasonData(null);
            }}>
                <DialogContent className="sm:max-w-[500px] border-none shadow-2xl rounded-[2rem] bg-background">
                    <DialogHeader className="space-y-4">
                        <DialogTitle className="text-2xl font-black">Edit Reason #{editReasonData?.id}</DialogTitle>
                    </DialogHeader>
                    {editReasonData && (
                        <form onSubmit={handleUpdate} className="space-y-6 pt-4">
                            <div className="space-y-3">
                                <Label htmlFor="edit-reason" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Modify Text</Label>
                                <Textarea 
                                    id="edit-reason" 
                                    value={editReasonData.reason}
                                    onChange={(e) => setEditReasonData({ ...editReasonData, reason: e.target.value })}
                                    className="min-h-[120px] rounded-2xl resize-none font-medium bg-zinc-50 dark:bg-zinc-900 border-none focus-visible:ring-2 focus-visible:ring-primary/50"
                                    required 
                                />
                            </div>
                            <div className="flex justify-end gap-3 pt-2">
                                <Button type="button" variant="ghost" onClick={() => setIsEditOpen(false)} className="rounded-xl">Cancel</Button>
                                <Button type="submit" disabled={updateMutation.isPending || !editReasonData.reason.trim()} className="rounded-xl bg-primary text-white hover:bg-primary/90 px-8">
                                    {updateMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Update Record"}
                                </Button>
                            </div>
                        </form>
                    )}
                </DialogContent>
            </Dialog>

            <ConfirmDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}
                title="Delete this reason?" description={`"${toDelete?.reason}" can no longer be picked when grading.`}
                confirmLabel="Delete reason" destructive
                onConfirm={async () => {
                    await deleteWinpharmaCommonReason(toDelete!.id);
                    queryClient.invalidateQueries({ queryKey: ['winpharmaCommonReasons'] });
                    toast({ title: "Reason deleted" });
                }} />
        </div>
    );
}
