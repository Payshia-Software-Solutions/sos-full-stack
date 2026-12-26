
"use client";

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
import { ConfirmDialog, DataTable, PageHeader, RowButton, RowButtons, type DataTableColumn } from '@/components/admin/ui';
import { PlusCircle, Edit, Trash2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getStaffMembers } from '@/lib/actions/users';
import type { StaffMember } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';

interface Commission {
    id: string;
    task: string;
    rate: number;
}

// MOCK DATA: In a real app, this would be fetched from an API per staff member
const staffCommissionData: Record<string, Commission[]> = {
    'staff1': [
        { id: '1', task: 'Student Registration', rate: 500.00 },
        { id: '2', task: 'Ticket Solve (Level 1)', rate: 50.00 },
    ],
    'staff2': [
        { id: '3', task: 'Student Registration', rate: 450.00 },
        { id: '4', task: 'Ticket Solve (Level 2)', rate: 100.00 },
    ],
    'staff3': [],
};

const CommissionForm = ({ commission, onSave, onClose }: { commission: Commission | null; onSave: (commission: Commission) => void; onClose: () => void; }) => {
    const [task, setTask] = useState(commission?.task || '');
    const [rate, setRate] = useState<number | string>(commission?.rate || '');

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const numericRate = parseFloat(String(rate));
        if (!task || isNaN(numericRate) || numericRate < 0) {
            toast({ variant: 'destructive', title: 'Invalid Input', description: 'Please provide a valid task name and a positive rate.' });
            return;
        }
        onSave({ id: commission?.id || `new-${Date.now()}`, task, rate: numericRate });
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
                <Label htmlFor="task-name">Task Name</Label>
                <Input id="task-name" value={task} onChange={(e) => setTask(e.target.value)} placeholder="e.g., Student Registration" />
            </div>
            <div className="space-y-2">
                <Label htmlFor="task-rate">Commission Rate (LKR)</Label>
                <Input id="task-rate" type="number" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="e.g., 500.00" step="0.01" />
            </div>
            <DialogFooter>
                <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
                <Button type="submit">Save</Button>
            </DialogFooter>
        </form>
    );
};

export default function StaffCommissionDetailsPage() {
    const params = useParams();
    const staffId = params.staffId as string;

    const { data: staffMembers, isLoading: isLoadingStaff } = useQuery<StaffMember[]>({
        queryKey: ['staffMembersForCommissions'],
        queryFn: getStaffMembers,
    });

    const staffMember = staffMembers?.find(s => s.id === staffId);
    
    // MOCK: In a real app, this would be a `useQuery` to fetch commissions for `staffId`
    const [commissions, setCommissions] = useState<Commission[]>([]);
    useEffect(() => {
        if(staffId) {
             setCommissions(staffCommissionData[staffId] || []);
        }
    }, [staffId]);


    const [isFormOpen, setIsFormOpen] = useState(false);
    const [selectedCommission, setSelectedCommission] = useState<Commission | null>(null);
    const [commissionToDelete, setCommissionToDelete] = useState<Commission | null>(null);

    const handleCreate = () => {
        setSelectedCommission(null);
        setIsFormOpen(true);
    };

    const handleEdit = (commission: Commission) => {
        setSelectedCommission(commission);
        setIsFormOpen(true);
    };
    
    const handleSave = (commissionData: Commission) => {
        if (selectedCommission) {
            setCommissions(prev => prev.map(c => c.id === commissionData.id ? commissionData : c));
            toast({ title: "Commission Updated", description: `The rate for "${commissionData.task}" has been updated.` });
        } else {
            setCommissions(prev => [...prev, commissionData]);
            toast({ title: "Commission Added", description: `A new commission for "${commissionData.task}" has been added.` });
        }
        setIsFormOpen(false);
    }
    
    const handleDelete = (id: string) => {
        setCommissions(prev => prev.filter(c => c.id !== id));
        toast({ title: "Commission Deleted" });
    }

    const columns: DataTableColumn<Commission>[] = [
        { key: "task", header: "Task", cell: (item) => <span className="font-medium">{item.task}</span>, sortValue: (item) => item.task },
        { key: "rate", header: "Rate (LKR)", align: "right", cell: (item) => item.rate.toFixed(2), sortValue: (item) => item.rate },
        {
            key: "actions", header: "Actions", align: "right",
            cell: (item) => (
                <RowButtons>
                    <RowButton label={`Edit ${item.task}`} icon={Edit} onClick={() => handleEdit(item)} />
                    <RowButton label={`Delete ${item.task}`} icon={Trash2} destructive onClick={() => setCommissionToDelete(item)} />
                </RowButtons>
            ),
        },
    ];

    if(isLoadingStaff) {
        return <div className="p-8"><Skeleton className="h-64 w-full" /></div>
    }

    if(!staffMember) {
        return <div className="p-8 text-center">Staff member not found.</div>
    }


  return (
    <div className="p-4 md:p-8 space-y-8 pb-20">
      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent><DialogHeader><DialogTitle>{selectedCommission ? "Edit" : "Create"} Commission</DialogTitle><DialogDescription>Define a commissionable task and its rate for {staffMember.name}.</DialogDescription></DialogHeader><CommissionForm commission={selectedCommission} onSave={handleSave} onClose={() => setIsFormOpen(false)} /></DialogContent>
      </Dialog>
      <ConfirmDialog open={!!commissionToDelete} onOpenChange={() => setCommissionToDelete(null)}
        title="Delete this rate?" description={`The commission for "${commissionToDelete?.task}" is removed.`}
        confirmLabel="Delete rate" destructive onConfirm={() => handleDelete(commissionToDelete!.id)} />

      <PageHeader title={`Commissions of ${staffMember.name}`} description="What this staff member earns for each task."
        actions={<Button onClick={handleCreate}><PlusCircle className="mr-2 h-4 w-4" /> Add Rate</Button>} />

      <DataTable
        rows={commissions}
        columns={columns}
        getRowId={(item) => item.id}
        rowAction={(item) => () => handleEdit(item)}
        emptyTitle="No commission rates yet"
        emptyDescription="Use Add Rate to add the first one."
      />
    </div>
  );
}
