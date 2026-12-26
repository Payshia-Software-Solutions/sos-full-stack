"use client";

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card } from '@/components/ui/card';
import { ConfirmDialog, DataTable, EmptyState, RowButton, RowButtons, StatusBadge, type DataTableColumn } from '@/components/admin/ui';
import { Button } from '@/components/ui/button';
import { Package, PlusCircle, Edit2, Trash2, Loader2, Save } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { toast } from '@/hooks/use-toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';

import { getDeliverySettingsForCourse, createDeliverySetting, updateDeliverySetting, deleteDeliverySetting } from '@/lib/actions/delivery';
import { getCourses } from '@/lib/actions/courses';
import type { DeliverySetting, Course } from '@/lib/types';

export default function DeliverySettingsTab() {
    const [selectedCourseCode, setSelectedCourseCode] = useState<string>('');
    const queryClient = useQueryClient();

    const { data: allCourses, isLoading: isLoadingCourses } = useQuery<Course[]>({
        queryKey: ['allCourses'],
        queryFn: getCourses,
        staleTime: Infinity,
    });

    const [toDelete, setToDelete] = useState<DeliverySetting | null>(null);
    const settings = useQuery<DeliverySetting[]>({
        queryKey: ['deliverySettings', selectedCourseCode],
        queryFn: () => getDeliverySettingsForCourse(selectedCourseCode),
        enabled: !!selectedCourseCode,
    });

    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [editingSetting, setEditingSetting] = useState<DeliverySetting | null>(null);
    const [formData, setFormData] = useState({
        delivery_title: '',
        value: '',
        icon: 'Package',
        is_active: true,
    });

    const resetForm = () => {
        setFormData({
            delivery_title: '',
            value: '',
            icon: 'Package',
            is_active: true,
        });
        setEditingSetting(null);
    };

    const handleOpenEdit = (setting: DeliverySetting) => {
        setEditingSetting(setting);
        setFormData({
            delivery_title: setting.delivery_title,
            value: setting.value,
            icon: setting.icon || 'Package',
            is_active: setting.is_active === '1',
        });
        setIsDialogOpen(true);
    };

    const handleOpenCreate = () => {
        resetForm();
        setIsDialogOpen(true);
    };

    const createMutation = useMutation({
        mutationFn: createDeliverySetting,
        onSuccess: () => {
            toast({ title: 'Success', description: 'Delivery package created successfully.' });
            queryClient.invalidateQueries({ queryKey: ['deliverySettings', selectedCourseCode] });
            setIsDialogOpen(false);
        },
        onError: (error: Error) => {
            toast({ variant: 'destructive', title: 'Error', description: error.message });
        }
    });

    const updateMutation = useMutation({
        mutationFn: ({ id, data }: { id: string, data: Partial<DeliverySetting> }) => updateDeliverySetting(id, data),
        onSuccess: () => {
            toast({ title: 'Success', description: 'Delivery package updated successfully.' });
            queryClient.invalidateQueries({ queryKey: ['deliverySettings', selectedCourseCode] });
            setIsDialogOpen(false);
        },
        onError: (error: Error) => {
            toast({ variant: 'destructive', title: 'Error', description: error.message });
        }
    });

    const statusOf = (setting: DeliverySetting) => (setting.is_active === '1' ? 'Active' : 'Inactive');

    const columns: DataTableColumn<DeliverySetting>[] = [
        { key: 'title', header: 'Title', cell: (setting) => <span className="font-medium">{setting.delivery_title}</span>, sortValue: (setting) => setting.delivery_title },
        { key: 'price', header: 'Price (LKR)', align: 'right', cell: (setting) => parseFloat(setting.value).toLocaleString(), sortValue: (setting) => Number(setting.value) },
        { key: 'status', header: 'Status', cell: (setting) => <StatusBadge status={statusOf(setting)} />, sortValue: statusOf },
        {
            key: 'actions', header: 'Actions', align: 'right',
            cell: (setting) => (
                <RowButtons>
                    <RowButton label={`Edit ${setting.delivery_title}`} icon={Edit2} onClick={() => handleOpenEdit(setting)} />
                    <RowButton label={`Delete ${setting.delivery_title}`} icon={Trash2} destructive onClick={() => setToDelete(setting)} />
                </RowButtons>
            ),
        },
    ];

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedCourseCode) return;

        const payload = {
            course_id: selectedCourseCode, // Using course code for now as course_id
            delivery_title: formData.delivery_title,
            value: formData.value,
            icon: formData.icon,
            is_active: formData.is_active ? '1' : '0',
        };

        if (editingSetting) {
            updateMutation.mutate({ id: editingSetting.id, data: payload });
        } else {
            createMutation.mutate(payload);
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
                <div className="w-full md:w-72">
                    <Label htmlFor="course-select" className="mb-2 block">Select Course</Label>
                    <Select value={selectedCourseCode} onValueChange={setSelectedCourseCode}>
                        <SelectTrigger id="course-select">
                            <SelectValue placeholder="Choose a course to view packages..." />
                        </SelectTrigger>
                        <SelectContent>
                            {isLoadingCourses ? (
                                <SelectItem value="loading" disabled>Loading courses...</SelectItem>
                            ) : (
                                allCourses?.map(course => (
                                    <SelectItem key={course.id} value={course.courseCode}>
                                        {course.name} ({course.courseCode})
                                    </SelectItem>
                                ))
                            )}
                        </SelectContent>
                    </Select>
                </div>
                
                {selectedCourseCode && (
                     <Dialog open={isDialogOpen} onOpenChange={(open) => {
                         setIsDialogOpen(open);
                         if(!open) resetForm();
                     }}>
                        <DialogTrigger asChild>
                            <Button onClick={handleOpenCreate}>
                                <PlusCircle className="w-4 h-4 mr-2" /> Add Package
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <form onSubmit={handleSubmit}>
                                <DialogHeader>
                                    <DialogTitle>{editingSetting ? 'Edit' : 'Create'} Delivery Package</DialogTitle>
                                    <DialogDescription>Setup a delivery option for this course.</DialogDescription>
                                </DialogHeader>
                                <div className="space-y-4 py-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="title">Title (e.g., Full Study Material)</Label>
                                        <Input id="title" required value={formData.delivery_title} onChange={(e) => setFormData({...formData, delivery_title: e.target.value})} placeholder="Enter title" />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="value">Price / Value (LKR)</Label>
                                        <Input id="value" type="number" required value={formData.value} onChange={(e) => setFormData({...formData, value: e.target.value})} placeholder="e.g. 3000" />
                                    </div>
                                    <div className="flex items-center space-x-2 pt-2">
                                        <Switch id="active" checked={formData.is_active} onCheckedChange={(c) => setFormData({...formData, is_active: c})} />
                                        <Label htmlFor="active">Active (Available for students)</Label>
                                    </div>
                                </div>
                                <DialogFooter>
                                    <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
                                    <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending}>
                                        {(createMutation.isPending || updateMutation.isPending) ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />} Save
                                    </Button>
                                </DialogFooter>
                            </form>
                        </DialogContent>
                    </Dialog>
                )}
            </div>

            {selectedCourseCode ? (
                <DataTable
                    key={selectedCourseCode}
                    rows={settings.data}
                    columns={columns}
                    getRowId={(setting) => String(setting.id)}
                    rowAction={(setting) => () => handleOpenEdit(setting)}
                    loading={settings.isPending}
                    error={settings.error?.message}
                    onRetry={settings.refetch}
                    emptyTitle="No delivery packages for this course"
                    emptyDescription="Use Add Package to add the first one."
                />
            ) : (
                <Card><EmptyState title="Select a course" description="Its delivery packages show here." icon={Package} /></Card>
            )}
            <ConfirmDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}
                title="Delete this package?" description={`Students can no longer order "${toDelete?.delivery_title}". Existing orders do not change.`}
                confirmLabel="Delete package" destructive
                onConfirm={async () => {
                    await deleteDeliverySetting(toDelete!.id);
                    queryClient.invalidateQueries({ queryKey: ['deliverySettings', selectedCourseCode] });
                    toast({ title: 'Package deleted' });
                }} />
        </div>
    );
}
